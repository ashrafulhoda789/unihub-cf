import { Collection, Db, Document, ObjectId } from "mongodb";

const DASHBOARD_LIMIT = 20;
const RECENT_LIMIT = 10;
const LATEST_LIMIT = 5;

function oid(userId: string | undefined): ObjectId | null {
  if (!userId) return null;
  try {
    return new ObjectId(userId);
  } catch {
    return null;
  }
}

function ownerOrMemberFilter(userId: string | undefined): Record<string, unknown> {
  const id = oid(userId);
  if (!id) return {};
  return {
    $or: [{ createdBy: id }, { "members.userId": id }, { supervisorId: id }],
  };
}

function pendingRequestsFilter(userId: string | undefined): Record<string, unknown> {
  const id = oid(userId);
  if (!id) return {};
  return { joinRequests: { $elemMatch: { userId: id, status: "PENDING" } } };
}

async function dailyCounts(
  users: Collection<Document>,
  curriculum: Collection<Document>,
  classroom: Collection<Document>,
  days: number
): Promise<Array<{ date: string; users: number; resources: number }>> {
  const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const dateExpr = {
    $dateToString: {
      format: "%Y-%m-%d",
      date: { $ifNull: ["$createdAt", "$updatedAt"] },
    },
  };
  const byCol = async (col: Collection<Document>, kind: "users" | "resources") => {
    const rows = await col
      .aggregate([
        {
          $match: {
            $or: [
              { createdAt: { $gte: from } },
              { updatedAt: { $gte: from } },
            ],
          },
        },
        { $group: { _id: dateExpr, count: { $sum: 1 } } },
      ])
      .toArray();
    return rows.map((r) => ({ date: String(r._id), [kind]: r.count as number }));
  };
  const [usersRows, currRows, classRows] = await Promise.all([
    byCol(users, "users"),
    byCol(curriculum, "resources"),
    byCol(classroom, "resources"),
  ]);
  const map = new Map<string, { users: number; resources: number }>();
  for (const r of usersRows) {
    const d = map.get(r.date) ?? { users: 0, resources: 0 };
    d.users = Number(r.users);
    map.set(r.date, d);
  }
  for (const r of [...currRows, ...classRows]) {
    const d = map.get(r.date) ?? { users: 0, resources: 0 };
    d.resources = Number(r.resources);
    map.set(r.date, d);
  }
  return [...map.entries()]
    .map(([date, v]) => ({ date, ...v }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

async function latestResourcesCombined(
  curriculum: Collection<Document>,
  classroom: Collection<Document>
): Promise<Document[]> {
  const [curr, clas] = await Promise.all([
    curriculum.find().sort({ createdAt: -1 }).limit(LATEST_LIMIT).toArray(),
    classroom.find().sort({ createdAt: -1 }).limit(LATEST_LIMIT).toArray(),
  ]);
  const merged = [
    ...curr.map((d) => ({ ...d, source: "curriculum" })),
    ...clas.map((d) => ({ ...d, source: "classroom" })),
  ];
  return merged
    .sort(
      (a, b) =>
        new Date((b as Document).createdAt || 0).getTime() -
        new Date((a as Document).createdAt || 0).getTime()
    )
    .slice(0, LATEST_LIMIT);
}

export async function getDashboardStats(
  db: Db,
  role: string | undefined,
  userId: string | undefined,
  userEmail: string | undefined = undefined
) {
  const pitches = db.collection("pitches");
  const users = db.collection("user");
  const curriculum = db.collection("curriculum_resources");
  const classroom = db.collection("classroom_resources");
  const tasks = db.collection("tasks");
  const workspaces = db.collection("workspaces");

  const id = oid(userId);
  const isAdmin = role === "admin";
  const myFilter = ownerOrMemberFilter(userId);
  const pendingFilter = pendingRequestsFilter(userId);

  const [
    totalPitches,
    pitchesByStatus,
    myPitchesCount,
    pendingRequestsCount,
    totalWorkspaces,
    totalTasksCount,
    recentPitches,
  ] = await Promise.all([
    pitches.countDocuments({}),
    pitches
      .aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
    id ? pitches.countDocuments(myFilter) : 0,
    id ? pitches.countDocuments(pendingFilter) : 0,
    workspaces.countDocuments({}),
    tasks.countDocuments({}),
    pitches
      .find({}, {
        projection: {
          _id: 1, title: 1, category: 1, status: 1, createdBy: 1, createdAt: 1,
          isFinalized: 1, workspaceId: 1,
        },
      })
      .sort({ createdAt: -1 })
      .limit(DASHBOARD_LIMIT)
      .toArray(),
  ]);

  const byStatus: Record<string, number> = {};
  for (const row of pitchesByStatus) {
    byStatus[String(row._id || "UNKNOWN")] = Number(row.count);
  }

  const base = {
    success: true,
    role: isAdmin ? "admin" : id ? (role === "faculty" ? "faculty" : "student") : "public",
    counts: {
      totalPitches,
      pitchesByStatus: byStatus,
      myPitches: myPitchesCount,
      pendingRequests: pendingRequestsCount,
      totalWorkspaces,
      totalTasks: totalTasksCount,
    },
    recentPitches,
    pendingRequests: [],
  };

  if (isAdmin) {
    const [totalUsers, curriculumCount, classroomCount] = await Promise.all([
      users.countDocuments({}),
      curriculum.countDocuments({}),
      classroom.countDocuments({}),
    ]);
    const [growth7d, growth30d] = await Promise.all([
      dailyCounts(users, curriculum, classroom, 7),
      dailyCounts(users, curriculum, classroom, 30),
    ]);
    const latestPitches = await pitches
      .find({}, {
        projection: { _id: 1, title: 1, category: 1, status: 1, createdAt: 1 },
      })
      .sort({ createdAt: -1 })
      .limit(LATEST_LIMIT)
      .toArray();
    const latestResources = await latestResourcesCombined(curriculum, classroom);
    return {
      ...base,
      totalUsers,
      totalPitches,
      curriculumResourcesCount: curriculumCount,
      classroomResourcesCount: classroomCount,
      growthSeries: { "7d": growth7d, "30d": growth30d },
      latestPitches,
      latestResources,
    };
  }

  if (role === "faculty") {
    const userDoc = userId
      ? await users.findOne({ _id: new ObjectId(userId) }, { projection: { email: 1 } })
      : null;
    const resolvedEmail = userEmail || (userDoc?.email as string | undefined);
    const uploadedByValues: (string | ObjectId)[] = [];
    if (userId) uploadedByValues.push(userId);
    if (resolvedEmail) uploadedByValues.push(resolvedEmail);

    const curriculumQuery: Record<string, unknown> = {};
    if (uploadedByValues.length) {
      curriculumQuery.$or = uploadedByValues.map((v) =>
        typeof v === "string"
          ? { uploadedBy: { $regex: `^${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }
          : { uploadedBy: v }
      );
    }
    const classroomQuery: Record<string, unknown> = {};
    if (uploadedByValues.length) {
      classroomQuery.$or = uploadedByValues.map((v) =>
        typeof v === "string"
          ? { uploadedBy: { $regex: `^${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }
          : { uploadedBy: v }
      );
    }

    const [createdCurriculumCount, classroomResourcesCount] = await Promise.all([
      curriculum.countDocuments(curriculumQuery),
      classroom.countDocuments(classroomQuery),
    ]);
    const recentJoinRequestStatuses = id
      ? await pitches
          .aggregate([
            { $match: { $or: [{ createdBy: id }, { supervisorId: id }, { "members.userId": id }] } },
            { $unwind: "$joinRequests" },
            {
              $project: {
                pitchId: "$_id",
                title: 1,
                category: 1,
                status: "$joinRequests.status",
                createdAt: "$joinRequests.createdAt",
              },
            },
            { $sort: { createdAt: -1 } },
            { $limit: RECENT_LIMIT },
          ])
          .toArray()
      : [];
    return {
      ...base,
      assignedPitchesCount: myPitchesCount,
      createdCurriculumCount,
      classroomResourcesCount,
      recentJoinRequestStatuses,
    };
  }

  // student (default)
  const [totalTasks, completedTasks] = await Promise.all([
    id ? tasks.countDocuments({ assignedTo: id }) : 0,
    id ? tasks.countDocuments({ assignedTo: id, status: "DONE" }) : 0,
  ]);
  const newAssignedTasks = id
    ? await tasks
        .find({ assignedTo: id }, {
          projection: { _id: 1, title: 1, status: 1, workspaceId: 1, createdAt: 1, dueDate: 1 },
        })
        .sort({ createdAt: -1 })
        .limit(DASHBOARD_LIMIT)
        .toArray()
    : [];
  const pitchJoiningRequests = id
    ? await pitches
        .aggregate([
          {
            $match: {
              $or: [
                { createdBy: id },
                { "members.userId": id, roleInTeam: { $regex: "lead", $options: "i" } },
              ],
            },
          },
          { $unwind: "$joinRequests" },
          {
            $project: {
              requestId: "$joinRequests._id",
              pitchId: "$_id",
              pitchTitle: "$title",
              pitchCategory: "$category",
              applicantName: "$joinRequests.applicantName",
              applicantEmail: "$joinRequests.applicantEmail",
              role: "$joinRequests.role",
              message: {
                $ifNull: ["$joinRequests.message", {
                  $ifNull: ["$joinRequests.statement", {
                    $ifNull: ["$joinRequests.note", ""],
                  }],
                }],
              },
              status: "$joinRequests.status",
              createdAt: "$joinRequests.createdAt",
            },
          },
          { $sort: { createdAt: -1 } },
          { $limit: RECENT_LIMIT },
        ])
        .toArray()
    : [];
  return {
    ...base,
    assignedPitchesCount: myPitchesCount,
    totalTasks,
    completedTasks,
    newAssignedTasks,
    pitchJoiningRequests,
  };
}
