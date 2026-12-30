import { Hono, type Context } from "hono";
import { ObjectId, type Document, type Filter } from "mongodb";
import { HttpError, readJsonBody } from "../validators/common.js";
import { parsePatchUserBody, parseLookupUserId } from "../validators/users.validator.js";
import { getDb } from "../db/client.js";
import { getUserId } from "../middleware/auth.js";

function buildUserLookupFilter(safeId: string): Filter<Document> {
  const clauses: Filter<Document>[] = [{ id: safeId } as Filter<Document>];

  if (ObjectId.isValid(safeId)) {
    clauses.unshift({ _id: new ObjectId(safeId) } as Filter<Document>);
  } else {
    clauses.push({ _id: safeId as unknown as ObjectId } as Filter<Document>);
  }

  return { $or: clauses } as Filter<Document>;
}

function normalizeRole(role: unknown): string {
  return String(role ?? "").trim().toUpperCase();
}

export const usersRoute = new Hono();

usersRoute.get("/", async (c: Context) => {
  const db = await getDb();
  const usersCollection = db.collection("user");
  const data = await usersCollection.find().toArray();
  return c.json(data);
});

// PUBLIC PROFILE (STUDENT/FACULTY ONLY)
usersRoute.get("/:id/public-profile", async (c: Context) => {
  const id = parseLookupUserId(c.req.param("id"), "User ID");
  const db = await getDb();
  const usersCollection = db.collection("user");

  const user = await usersCollection.findOne(buildUserLookupFilter(id), {
    projection: {
      password: 0,
      emailVerified: 0,
      tokens: 0,
      email: 0,
    },
  });

  if (!user) {
    throw new HttpError("Public profile not available", 404, {
      success: false,
      message: "Public profile not available",
    });
  }

  const role = normalizeRole(user.role);
  if (role !== "STUDENT" && role !== "FACULTY") {
    throw new HttpError("Public profile not available", 404, {
      success: false,
      message: "Public profile not available",
    });
  }

  const idStr = user._id ? String(user._id) : String(user.id ?? id);

  // Read-only summaries of authored/involved pitches
  let authoredPitches: unknown[] = [];
  let involvedPitches: unknown[] = [];
  try {
    const pitches = db.collection("pitch");
    authoredPitches = await pitches.find({ authorId: idStr }).toArray();
  } catch {
    authoredPitches = [];
  }
  try {
    const pitches = db.collection("pitch");
    involvedPitches = await pitches.find({ "members.userId": idStr }).toArray();
  } catch {
    involvedPitches = [];
  }

  return c.json({
    id: idStr,
    name: user.name,
    role,
    image: user.image ?? user.avatar ?? null,
    avatar: user.avatar ?? user.image ?? null,
    institution: user.institution ?? user.university ?? null,
    university: user.university ?? user.institution ?? null,
    headline: user.headline ?? null,
    bio: user.bio ?? null,
    department: user.department ?? null,
    semester: user.semester ?? null,
    designation: user.designation ?? null,
    skills: user.skills ?? [],
    interests: user.interests ?? [],
    availability: user.availability ?? null,
    links: {
      github: user.githubUrl ?? user.links?.github ?? null,
      linkedin: user.linkedinUrl ?? user.links?.linkedin ?? null,
      portfolio: user.portfolioUrl ?? user.links?.portfolio ?? null,
    },
    stats: user.stats ?? {},
    authoredPitches,
    involvedPitches,
  });
});

// PATCH PROFILE (STUDENT/FACULTY ONLY)
usersRoute.patch("/profile", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const headerId = getUserId(c);
  const bodyUserId = typeof body.userId === "string" ? body.userId.trim() : "";
  const userId = (headerId || bodyUserId || null) as string | null;

  if (!userId) {
    throw new HttpError("Unauthorized", 401, {
      success: false,
      error: "Unauthorized",
      message: "Unauthorized",
    });
  }

  const safeId = parseLookupUserId(userId, "User ID");

  const db = await getDb();
  const usersCollection = db.collection("user");

  const existing = await usersCollection.findOne(buildUserLookupFilter(safeId));
  if (!existing) {
    throw new HttpError("User not found", 404, {
      success: false,
      message: "User not found",
    });
  }

  const role = normalizeRole(existing.role);
  if (role === "ADMIN") {
    throw new HttpError("Forbidden", 403, {
      success: false,
      message: "Public profile is not available for admin accounts",
    });
  }

  if (role !== "STUDENT" && role !== "FACULTY") {
    throw new HttpError("Forbidden", 403, {
      success: false,
      message: "Forbidden: invalid user role",
    });
  }

  // If both headerId and bodyUserId are present, ensure they refer to the same user
  if (headerId && bodyUserId) {
    const headerDoc = await usersCollection.findOne(
      buildUserLookupFilter(parseLookupUserId(headerId, "User ID")),
      { projection: { _id: 1, id: 1 } }
    );
    const existingIds = [existing._id, existing.id].filter(Boolean).map(String);
    const headerIds = headerDoc
      ? [headerDoc._id, headerDoc.id].filter(Boolean).map(String)
      : [String(headerId)];

    const overlaps = headerIds.some((idVal) => existingIds.includes(idVal));
    if (!overlaps) {
      throw new HttpError("Forbidden", 403, {
        success: false,
        message: "Forbidden: cannot update another user's profile",
      });
    }
  }

  const updateData: Record<string, unknown> = {};
  if (body.institution !== undefined || body.university !== undefined) {
    const inst = body.institution ?? body.university;
    updateData.institution = inst;
    updateData.university = inst;
  }
  if (body.headline !== undefined) updateData.headline = body.headline;
  if (body.bio !== undefined) updateData.bio = body.bio;
  if (body.department !== undefined) updateData.department = body.department;
  if (body.semester !== undefined) updateData.semester = body.semester;
  if (body.designation !== undefined) updateData.designation = body.designation;
  if (body.availability !== undefined) updateData.availability = body.availability;
  if (body.githubUrl !== undefined) updateData.githubUrl = body.githubUrl;
  if (body.linkedinUrl !== undefined) updateData.linkedinUrl = body.linkedinUrl;
  if (body.portfolioUrl !== undefined) updateData.portfolioUrl = body.portfolioUrl;
  if (Array.isArray(body.skills)) updateData.skills = body.skills.slice(0, 25);
  if (Array.isArray(body.interests)) updateData.interests = body.interests.slice(0, 25);
  updateData.updatedAt = new Date();

  const filter = buildUserLookupFilter(safeId);

  const result = await usersCollection.updateOne(filter, { $set: updateData });
  if (result.matchedCount === 0) {
    throw new HttpError("User not found", 404, {
      success: false,
      message: "User not found",
    });
  }

  return c.json({ success: true, message: "Profile updated successfully!" });
});

usersRoute.patch("/", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const { userId, name, email, avatar, image } = parsePatchUserBody(body);

  const updateData: Record<string, unknown> = {};
  if (name) updateData.name = name;
  if (email) updateData.email = email;

  const imageUrl = avatar || image;
  if (imageUrl) updateData.image = imageUrl;

  if (Object.keys(updateData).length === 0) {
    throw new HttpError("No profile data provided to update", 400, {
      success: false,
      message: "No profile data provided to update",
    });
  }

  updateData.updatedAt = new Date();

  const db = await getDb();
  const usersCollection = db.collection("user");

  const result = await usersCollection.updateOne(
    buildUserLookupFilter(userId),
    { $set: updateData }
  );

  if (result.matchedCount === 0) {
    throw new HttpError("User not found", 404, {
      success: false,
      message: "User not found",
    });
  }

  return c.json({ success: true, message: "Profile updated successfully!" });
});