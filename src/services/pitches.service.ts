import { Db, ObjectId } from "mongodb";
import { HttpError } from "../validators/common.js";
import type {
  CreatePitchBody,
  UpdatePitchBody,
  RequestActionBody,
  SubmitJoinRequestBody,
  AssignSupervisorBody,
} from "../validators/pitches.validator.js";

export type PitchJoinRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED";

const MEMBER_LOOKUP_STAGES = [
  {
    $lookup: {
      from: "user",
      localField: "members.userId",
      foreignField: "_id",
      as: "memberUsers",
    },
  },
  {
    $addFields: {
      members: {
        $map: {
          input: "$members",
          as: "m",
          in: {
            $let: {
              vars: {
                matchedUser: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$memberUsers",
                        cond: { $eq: ["$$this._id", "$$m.userId"] },
                      },
                    },
                    0,
                  ],
                },
              },
              in: {
                userId: "$$m.userId",
                roleInTeam: "$$m.roleInTeam",
                role: "$$m.role",
                name: { $ifNull: ["$$m.name", "$$matchedUser.name"] },
                email: { $ifNull: ["$$m.email", "$$matchedUser.email"] },
                image: { $ifNull: ["$$m.image", "$$matchedUser.image"] },
              },
            },
          },
        },
      },
    },
  },
  { $project: { memberUsers: 0 } },
];

function isPitchOwner(pitch: Record<string, unknown>, userId: string): boolean {
  return Boolean(pitch.createdBy && String(pitch.createdBy) === String(userId));
}

function isPitchSupervisor(pitch: Record<string, unknown>, userId: string): boolean {
  return Boolean(pitch.supervisorId && String(pitch.supervisorId) === String(userId));
}

function isPitchLead(pitch: Record<string, unknown>, userId: string): boolean {
  const members = pitch.members as Array<{ userId?: unknown; roleInTeam?: string }> | undefined;
  return (members || []).some(
    (m) => String(m.userId) === String(userId) && String(m.roleInTeam || "").toLowerCase() === "lead developer"
  );
}

function isPitchAuthorized(pitch: unknown, userId: string, role?: string, requireLeadOrSupervisor = false): boolean {
  if (role === "admin") return true;
  const p = pitch as { createdBy?: unknown; supervisorId?: unknown; members?: Array<{ userId?: unknown; roleInTeam?: string }> };
  if (isPitchOwner(p, userId)) return true;
  if (requireLeadOrSupervisor) {
    return isPitchLead(p, userId) || isPitchSupervisor(p, userId);
  }
  return false;
}

export async function createPitch(db: Db, body: CreatePitchBody) {
  const pitchesCollection = db.collection("pitches");

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const newPitch = {
    title: body.title,
    description: body.description,
    category: body.category,
    requiredSkills: body.requiredSkills || [],
    createdBy: new ObjectId(body.createdBy),
    creatorRole: body.creatorRole || "STUDENT",
    members: [
      {
        userId: new ObjectId(body.createdBy),
        roleInTeam: body.roleInTeam || "Lead Developer",
      },
    ],
    joinRequests: [],
    supervisorId: null,
    supervisionStatus: "UNASSIGNED",
    status: "MATCHING",
    expiresAt,
    isFinalized: false,
    workspaceId: null,
    createdAt: now,
  };

  const result = await pitchesCollection.insertOne(newPitch);
  return { success: true, insertedId: result.insertedId };
}

export async function getPitches(
  db: Db,
  query: Record<string, string | undefined>,
  page: number,
  limit: number
) {
  const { category, search, status } = query;
  const skip = (page - 1) * limit;

  const matchQuery: Record<string, unknown> = {};
  if (status) matchQuery.status = status;
  if (category && category !== "All") matchQuery.category = category;
  if (search) {
    matchQuery.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { requiredSkills: { $elemMatch: { $regex: search, $options: "i" } } },
    ];
  }

  const pitchesCollection = db.collection("pitches");

  const result = await pitchesCollection
    .aggregate([
      { $match: matchQuery },
      {
        $facet: {
          metadata: [{ $count: "total" }],
          data: [
            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limit },
            ...MEMBER_LOOKUP_STAGES,
          ],
        },
      },
    ])
    .toArray();

  const total = result[0]?.metadata?.[0]?.total || 0;
  const totalPages = Math.ceil(total / limit);
  const pitches = result[0]?.data || [];

  return {
    success: true,
    total,
    totalPages,
    currentPage: page,
    count: pitches.length,
    data: pitches,
  };
}

export async function getUserPitches(db: Db, userId: string) {
  const userObjectId = new ObjectId(userId);
  const pitchesCollection = db.collection("pitches");

  const pitches = await pitchesCollection
    .find({
      $or: [{ createdBy: userObjectId }, { "members.userId": userObjectId }],
    })
    .sort({ createdAt: -1 })
    .toArray();

  return pitches;
}

export async function getUserJoinRequestStatus(
  db: Db,
  pitchId: string,
  userId: string
): Promise<{
  success: boolean;
  status: PitchJoinRequestStatus | null;
  role?: string;
}> {
  const pitchesCollection = db.collection("pitches");
  const pitch = await pitchesCollection.findOne(
    { _id: new ObjectId(pitchId) },
    { projection: { members: 1, joinRequests: 1 } }
  );

  if (!pitch) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  const userIdStr = String(userId);

  const isMember = Array.isArray(pitch.members)
    ? pitch.members.some(
        (m: { userId?: ObjectId | string }) => String(m?.userId ?? "") === userIdStr
      )
    : false;

  if (isMember) {
    return { success: true, status: "ACCEPTED" };
  }

  const matchingRequests = Array.isArray(pitch.joinRequests)
    ? pitch.joinRequests
        .filter(
          (r: { userId?: ObjectId | string }) => String(r?.userId ?? "") === userIdStr
        )
        .sort(
          (
            a: { createdAt?: Date | string },
            b: { createdAt?: Date | string }
          ) =>
            new Date(String(b?.createdAt || 0)).getTime() -
            new Date(String(a?.createdAt || 0)).getTime()
        )
    : [];

  if (matchingRequests.length === 0) {
    return { success: true, status: null };
  }

  const latest = matchingRequests[0] as { status?: string; role?: string };
  const normalizedStatus = String(latest.status || "PENDING").toUpperCase() as PitchJoinRequestStatus;

  return {
    success: true,
    status: normalizedStatus,
    role: latest.role || "",
  };
}

export async function getUserJoinRequests(
  db: Db,
  userId: string,
  q: string | undefined,
  status: string | undefined,
  category: string | undefined,
  page: number,
  limit: number
) {
  const userObjectId = new ObjectId(userId);
  const skip = (page - 1) * limit;
  const matchStatus = status && status !== "ALL" ? status.toUpperCase() : null;
  const matchCategory = category && category !== "ALL" ? category : null;
  const pitchesCollection = db.collection("pitches");

  const idMatch = {
    $or: [{ "joinRequests.userId": userObjectId }, { "joinRequests.userId": userId }],
  };

  const pipeline: Array<Record<string, unknown>> = [
    { $match: idMatch },
    { $unwind: "$joinRequests" },
    { $match: idMatch },
  ];

  if (matchStatus) {
    pipeline.push({
      $match: { $expr: { $eq: [{ $toUpper: "$joinRequests.status" }, matchStatus] } },
    });
  }

  if (matchCategory) {
    pipeline.push({ $match: { category: matchCategory } });
  }

  if (q && q.trim() !== "") {
    const regex = { $regex: q.trim(), $options: "i" };
    pipeline.push({
      $match: {
        $or: [{ title: regex }, { "joinRequests.role": regex }, { "joinRequests.message": regex }],
      },
    });
  }

  pipeline.push(
    {
      $project: {
        _id: 0,
        requestId: "$joinRequests._id",
        pitchId: "$_id",
        pitchTitle: "$title",
        category: 1,
        pitchStatus: "$status",
        role: "$joinRequests.role",
        message: "$joinRequests.message",
        status: "$joinRequests.status",
        createdAt: "$joinRequests.createdAt",
      },
    },
    {
      $facet: {
        metadata: [{ $count: "total" }],
        data: [{ $sort: { createdAt: -1 } }, { $skip: skip }, { $limit: limit }],
      },
    }
  );

  const result = await pitchesCollection.aggregate(pipeline).toArray();

  const total = result[0]?.metadata?.[0]?.total || 0;
  const totalPages = Math.ceil(total / limit) || 1;
  const data = result[0]?.data || [];

  return {
    success: true,
    total,
    totalPages,
    currentPage: page,
    limit,
    count: data.length,
    data,
  };
}

export async function getOwnerJoinRequests(
  db: Db,
  ownerId: string,
  status: string | undefined,
  page: number,
  limit: number
) {
  const matchStatus = status ? status.toUpperCase() : null;
  const skip = (page - 1) * limit;
  const pitchesCollection = db.collection("pitches");

  const incomingRequests = await pitchesCollection
    .aggregate([
      { $match: { createdBy: new ObjectId(ownerId) } },
      { $unwind: "$joinRequests" },
      ...(matchStatus ? [{ $match: { "joinRequests.status": matchStatus } }] : []),
      {
        $facet: {
          metadata: [{ $count: "total" }],
          data: [
            { $sort: { "joinRequests.createdAt": -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                _id: "$joinRequests._id",
                userId: "$joinRequests.userId",
                applicantName: "$joinRequests.applicantName",
                applicantEmail: "$joinRequests.applicantEmail",
                role: "$joinRequests.role",
                message: "$joinRequests.message",
                status: "$joinRequests.status",
                createdAt: "$joinRequests.createdAt",
                pitchId: "$_id",
                pitchTitle: "$title",
                pitchCategory: "$category",
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const total = incomingRequests[0]?.metadata?.[0]?.total || 0;
  const totalPages = Math.ceil(total / limit) || 1;
  const data = incomingRequests[0]?.data || [];

  return {
    success: true,
    total,
    totalPages,
    currentPage: page,
    limit,
    count: data.length,
    data,
  };
}

export async function getPitchById(db: Db, id: string) {
  const queryId = new ObjectId(id);
  const pitchesCollection = db.collection("pitches");

  let pitches = await pitchesCollection
    .aggregate([{ $match: { _id: queryId } }, ...MEMBER_LOOKUP_STAGES])
    .toArray();

  if (pitches.length === 0) {
    pitches = await pitchesCollection
      .aggregate([{ $match: { workspaceId: queryId } }, ...MEMBER_LOOKUP_STAGES])
      .toArray();
  }

  if (pitches.length === 0) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  return pitches[0];
}

export async function updatePitch(
  db: Db,
  id: string,
  body: UpdatePitchBody,
  userId?: string,
  role?: string
) {
  const parsedSkills = Array.isArray(body.requiredSkills)
    ? body.requiredSkills
    : String(body.requiredSkills || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const pitchesCollection = db.collection("pitches");

  if (userId) {
    const existing = await pitchesCollection.findOne(
      { _id: new ObjectId(id) },
      { projection: { createdBy: 1 } }
    );
    if (!existing) {
      throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
    }
    if (!isPitchOwner(existing, userId) && role !== "admin") {
      throw new HttpError("Forbidden: only the pitch owner can update this pitch", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  const result = await pitchesCollection.updateOne(
    { _id: new ObjectId(id) },
    {
      $set: {
        title: body.title,
        description: body.description,
        category: body.category,
        requiredSkills: parsedSkills,
        updatedAt: new Date(),
      },
    }
  );

  return { success: true, modifiedCount: result.modifiedCount };
}

export async function deletePitch(db: Db, id: string, userId?: string, role?: string) {
  const pitchesCollection = db.collection("pitches");

  if (userId) {
    const existing = await pitchesCollection.findOne(
      { _id: new ObjectId(id) },
      { projection: { createdBy: 1 } }
    );
    if (!existing) {
      throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
    }
    if (!isPitchOwner(existing, userId) && role !== "admin") {
      throw new HttpError("Forbidden: only the pitch owner can delete this pitch", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  const result = await pitchesCollection.deleteOne({ _id: new ObjectId(id) });

  if (result.deletedCount === 0) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  return { success: true, message: "Pitch deleted successfully" };
}

export async function finalizePitch(db: Db, id: string, userId?: string, role?: string) {
  const pitchesCollection = db.collection("pitches");
  const workspacesCollection = db.collection("workspaces");

  const pitch = await pitchesCollection.findOne({ _id: new ObjectId(id) });
  if (!pitch) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  if (userId) {
    const authorized = isPitchAuthorized(pitch, userId, role, true);
    if (!authorized) {
      throw new HttpError("Forbidden: only the creator, lead, or supervisor can finalize this pitch", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  const workspaceDoc = {
    pitchId: pitch._id,
    title: pitch.title,
    members: pitch.members,
    kanbanLanes: {
      backlog: [],
      todo: [],
      inReview: [],
      done: [],
    },
    createdAt: new Date(),
  };

  const workspaceResult = await workspacesCollection.insertOne(workspaceDoc);

  await pitchesCollection.updateOne(
    { _id: new ObjectId(id) },
    {
      $set: {
        isFinalized: true,
        status: "ACTIVE",
        workspaceId: workspaceResult.insertedId,
      },
    }
  );

  return { success: true, workspaceId: workspaceResult.insertedId };
}

export async function requestAction(
  db: Db,
  id: string,
  body: RequestActionBody,
  userId?: string,
  role?: string
) {
  const pitchesCollection = db.collection("pitches");

  const pitch = await pitchesCollection.findOne({ _id: new ObjectId(id) });
  if (!pitch) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  if (userId) {
    const authorized = isPitchAuthorized(pitch, userId, role, true);
    if (!authorized) {
      throw new HttpError("Forbidden: only the owner, lead, or supervisor can act on join requests", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  const targetRequest = (pitch.joinRequests || []).find(
    (r: { _id: ObjectId }) => r._id.toString() === body.requestId
  );
  if (!targetRequest) {
    throw new HttpError("Request not found", 404, { success: false, error: "Request not found" });
  }

  if (body.action === "ACCEPTED") {
    const alreadyMember = (pitch.members || []).some(
      (m: { userId: ObjectId }) =>
        String(m.userId) === String(targetRequest.userId)
    );

    const updateOps: Record<string, unknown> = {
      $set: { "joinRequests.$[elem].status": "ACCEPTED" },
    };

    if (!alreadyMember) {
      updateOps.$push = {
        members: {
          userId: new ObjectId(targetRequest.userId),
          roleInTeam: body.roleInTeam || targetRequest.role || "Developer",
        },
      };
    }

    await pitchesCollection.updateOne(
      { _id: new ObjectId(id) },
      updateOps as never,
      { arrayFilters: [{ "elem._id": targetRequest._id }] }
    );
  } else {
    await pitchesCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { "joinRequests.$[elem].status": "REJECTED" } },
      { arrayFilters: [{ "elem._id": targetRequest._id }] }
    );
  }

  return { success: true, action: body.action };
}

export async function submitJoinRequest(
  db: Db,
  pitchId: string,
  body: SubmitJoinRequestBody
) {
  const pitchesCollection = db.collection("pitches");

  const pitch = await pitchesCollection.findOne({ _id: new ObjectId(pitchId) });
  if (!pitch) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  if (pitch.isFinalized === true) {
    throw new HttpError("Team recruitment is locked for this pitch!", 400, {
      success: false,
      error: "Team recruitment is locked for this pitch!",
    });
  }

  const userIdStr = String(body.userId);

  const isMember = (pitch.members || []).some(
    (m: { userId: ObjectId }) => String(m.userId) === userIdStr
  );
  if (isMember) {
    throw new HttpError("You are already a member of this pitch!", 409, {
      success: false,
      alreadyApplied: true,
      status: "ACCEPTED",
      error: "You are already a member of this pitch!",
    });
  }

  const existingRequest = (pitch.joinRequests || []).find(
    (r: { userId: ObjectId; status?: string }) => String(r.userId) === userIdStr
  );
  if (existingRequest) {
    const status = String(existingRequest.status || "PENDING").toUpperCase();
    throw new HttpError(
      `You have already applied for this pitch (${status.toLowerCase()})!`,
      409,
      {
        success: false,
        alreadyApplied: true,
        status,
        error: `You have already applied for this pitch (${status.toLowerCase()})!`,
      }
    );
  }

  const newRequest = {
    _id: new ObjectId(),
    userId: new ObjectId(body.userId),
    applicantName: body.name || body.applicantName || "Unknown Student",
    applicantEmail: body.email || body.applicantEmail || "No email provided",
    role: body.role || "Developer",
    message: body.message || "",
    status: "PENDING" as PitchJoinRequestStatus,
    createdAt: new Date(),
  };

  await pitchesCollection.updateOne(
    { _id: new ObjectId(pitchId) },
    { $push: { joinRequests: newRequest as never } }
  );

  return {
    success: true,
    status: "PENDING" as PitchJoinRequestStatus,
    message: "Join request submitted successfully!",
  };
}

export async function getJoinRequests(
  db: Db,
  pitchId: string,
  status: string | undefined,
  page: number,
  limit: number
) {
  const matchStatus = status ? status.toUpperCase() : null;
  const skip = (page - 1) * limit;
  const pitchesCollection = db.collection("pitches");

  const pitch = await pitchesCollection.findOne(
    { _id: new ObjectId(pitchId) },
    { projection: { title: 1, joinRequests: 1 } }
  );

  if (!pitch) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  const result = await pitchesCollection
    .aggregate([
      { $match: { _id: new ObjectId(pitchId) } },
      {
        $project: {
          title: 1,
          joinRequests: {
            $filter: {
              input: "$joinRequests",
              as: "r",
              cond: matchStatus
                ? { $eq: [{ $toUpper: "$$r.status" }, matchStatus] }
                : true,
            },
          },
        },
      },
      { $unwind: { path: "$joinRequests", preserveNullAndEmptyArrays: true } },
      {
        $facet: {
          metadata: [{ $count: "total" }],
          data: [
            { $sort: { "joinRequests.createdAt": -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                _id: "$joinRequests._id",
                userId: "$joinRequests.userId",
                applicantName: "$joinRequests.applicantName",
                applicantEmail: "$joinRequests.applicantEmail",
                role: "$joinRequests.role",
                message: "$joinRequests.message",
                status: "$joinRequests.status",
                createdAt: "$joinRequests.createdAt",
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const total = result[0]?.metadata?.[0]?.total || 0;
  const totalPages = Math.ceil(total / limit) || 1;
  const data = result[0]?.data || [];

  return {
    success: true,
    pitchTitle: pitch.title,
    total,
    totalPages,
    currentPage: page,
    limit,
    count: data.length,
    data,
  };
}

export async function acceptJoinRequest(
  db: Db,
  pitchId: string,
  requestId: string,
  userId?: string,
  role?: string
) {
  const pitchesCollection = db.collection("pitches");
  const usersCollection = db.collection("user");

  const pitch = await pitchesCollection.findOne({
    _id: new ObjectId(pitchId),
    "joinRequests._id": new ObjectId(requestId),
  });

  if (!pitch) {
    throw new HttpError("Pitch or Request not found", 404, {
      success: false,
      error: "Pitch or Request not found",
    });
  }

  if (userId) {
    const authorized = isPitchAuthorized(pitch, userId, role, true);
    if (!authorized) {
      throw new HttpError("Forbidden: only the owner, lead, or supervisor can accept join requests", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  const requestObj = (pitch.joinRequests || []).find(
    (r: { _id: ObjectId }) => r._id.toString() === requestId
  );

  if (!requestObj) {
    throw new HttpError("Request object not found", 404, {
      success: false,
      error: "Request object not found",
    });
  }

  if (requestObj.status === "ACCEPTED") {
    throw new HttpError("Request already accepted", 400, {
      success: false,
      error: "Request already accepted",
    });
  }

  const user = await usersCollection.findOne({ _id: new ObjectId(requestObj.userId) });

  const alreadyMember = (pitch.members || []).some(
    (m: { userId: ObjectId }) => String(m.userId) === String(requestObj.userId)
  );

  const memberData = {
    _id: new ObjectId(),
    userId: new ObjectId(requestObj.userId),
    name: user?.name || requestObj.applicantName || "Unknown",
    email: user?.email || requestObj.applicantEmail || "No email",
    roleInTeam: requestObj.role || "Member",
    joinedAt: new Date(),
  };

  const updateOps: Record<string, unknown> = {
    $set: { "joinRequests.$.status": "ACCEPTED" },
  };
  if (!alreadyMember) {
    updateOps.$push = { members: memberData };
  }

  await pitchesCollection.updateOne(
    {
      _id: new ObjectId(pitchId),
      "joinRequests._id": new ObjectId(requestId),
    },
    updateOps as never
  );

  return {
    success: true,
    message: "Join request accepted successfully",
    member: memberData,
  };
}

export async function removeMember(
  db: Db,
  pitchId: string,
  memberUserId: string,
  userId?: string,
  role?: string
) {
  const pitchesCollection = db.collection("pitches");

  if (userId) {
    const pitch = await pitchesCollection.findOne(
      { _id: new ObjectId(pitchId) },
      { projection: { createdBy: 1, supervisorId: 1, members: 1 } }
    );
    if (!pitch) {
      throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
    }
    const authorized = isPitchAuthorized(pitch, userId, role, true);
    if (!authorized) {
      throw new HttpError("Forbidden: only the owner, lead, or supervisor can remove members", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  const result = await pitchesCollection.updateOne(
    { _id: new ObjectId(pitchId) },
    {
      $pull: {
        members: {
          $or: [{ userId: new ObjectId(memberUserId) }, { userId: memberUserId }],
        },
      } as never,
    }
  );

  if (result.modifiedCount === 0) {
    throw new HttpError("Member not found or already removed", 404, {
      success: false,
      error: "Member not found or already removed",
    });
  }

  return { success: true, message: "Member removed successfully" };
}

export async function assignSupervisor(
  db: Db,
  id: string,
  body: AssignSupervisorBody,
  userId?: string,
  role?: string
) {
  const pitchesCollection = db.collection("pitches");

  if (userId) {
    const pitch = await pitchesCollection.findOne(
      { _id: new ObjectId(id) },
      { projection: { createdBy: 1, supervisorId: 1, members: 1 } }
    );
    if (!pitch) {
      throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
    }
    const authorized = isPitchAuthorized(pitch, userId, role, true);
    if (!authorized) {
      throw new HttpError("Forbidden: only the owner, lead, or supervisor can assign a supervisor", 403, {
        success: false,
        error: "Forbidden",
      });
    }
  }

  let updateDoc: Record<string, unknown>;

  if (!body.supervisorId) {
    updateDoc = {
      $set: {
        supervisorId: null,
        supervisionStatus: "UNASSIGNED",
        supervisorDetails: null,
        updatedAt: new Date(),
      },
    };
  } else {
    updateDoc = {
      $set: {
        supervisorId: new ObjectId(body.supervisorId),
        supervisionStatus: "ASSIGNED",
        supervisorDetails: { name: body.name, email: body.email },
        updatedAt: new Date(),
      },
    };
  }

  const result = await pitchesCollection.updateOne({ _id: new ObjectId(id) }, updateDoc);

  if (result.matchedCount === 0) {
    throw new HttpError("Pitch not found", 404, { success: false, error: "Pitch not found" });
  }

  if (result.modifiedCount === 0) {
    throw new HttpError("Failed to update supervisor", 400, {
      success: false,
      error: "Failed to update supervisor",
    });
  }

  return {
    success: true,
    message: body.supervisorId
      ? "Supervisor assigned successfully!"
      : "Supervisor unassigned successfully!",
    status: body.supervisorId ? "ASSIGNED" : "UNASSIGNED",
  };
}

export async function deleteJoinRequest(db: Db, pitchId: string, requestId: string) {
  const pitchesCollection = db.collection("pitches");

  const result = await pitchesCollection.updateOne(
    { _id: new ObjectId(pitchId) },
    {
      $pull: {
        joinRequests: { _id: new ObjectId(requestId) },
      } as never,
    }
  );

  if (result.modifiedCount === 0) {
    throw new HttpError("Request not found or already deleted", 404, {
      success: false,
      error: "Request not found or already deleted",
    });
  }

  return {
    success: true,
    message: "Join request cancelled/deleted successfully",
  };
}