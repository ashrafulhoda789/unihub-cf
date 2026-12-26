import { Hono, type Context } from "hono";
import { ObjectId } from "mongodb";
import { HttpError, parsePagination, readJsonBody, toValidObjectId } from "../validators/common.js";
import {
  parseCreateCurriculumBody,
  parseUpdateCurriculumBody,
} from "../validators/curriculum.validator.js";
import { getDb } from "../db/client.js";

export const curriculumRoute = new Hono();

// ADD NEW RESOURCE / CURRICULUM DATA (Admin & Faculty)
curriculumRoute.post("/", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseCreateCurriculumBody(body);
  const db = await getDb();
  const curriculumCollection = db.collection("curriculum_resources");

  const newResource = {
    title: parsed.title,
    courseName: parsed.courseName,
    courseId: String(parsed.courseId).toUpperCase(),
    documentType: parsed.documentType,
    semester: parsed.semester,
    department: parsed.department,
    description: parsed.description || "",
    highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
    fileUrl: parsed.fileUrl || null,
    publicId: parsed.publicId || null,
    resourceLink: parsed.resourceLink || "",
    uploadedBy: parsed.uploadedBy || "Anonymous",
    createdAt: new Date(),
  };

  const result = await curriculumCollection.insertOne(newResource);

  return c.json(
    {
      success: true,
      message: "Resource uploaded successfully!",
      insertedId: result.insertedId,
    },
    201
  );
});

// GET RESOURCES (With Department, Semester, Search & Course Filter)
curriculumRoute.get("/", async (c: Context) => {
  const department = c.req.query("department");
  const semester = c.req.query("semester");
  const courseId = c.req.query("courseId");
  const documentType = c.req.query("documentType");
  const email = c.req.query("email");
  const search = c.req.query("search");
  const q = c.req.query("q");
  const { page, limit, skip } = parsePagination(c);

  const query: Record<string, unknown> = {};

  if (email) query.uploadedBy = email;
  if (department && department !== "All") query.department = department;
  if (semester && semester !== "All") query.semester = semester;
  if (courseId) query.courseId = courseId.toUpperCase();
  if (documentType) query.documentType = documentType;

  const searchQuery = search || q;
  if (searchQuery && searchQuery.trim() !== "") {
    const regex = new RegExp(searchQuery.trim(), "i");
    query.$or = [{ title: regex }, { courseName: regex }, { courseId: regex }];
  }

  const db = await getDb();
  const curriculumCollection = db.collection("curriculum_resources");

  const total = await curriculumCollection.countDocuments(query);
  const totalPages = Math.ceil(total / limit);

  const resources = await curriculumCollection
    .find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray();

  return c.json({
    success: true,
    total,
    totalPages,
    currentPage: page,
    count: resources.length,
    data: resources,
  });
});

// GET SINGLE CURRICULUM RESOURCE BY ID
curriculumRoute.get("/:id", async (c: Context) => {
  const id = toValidObjectId(c.req.param("id"), "Resource ID format", {
    success: false,
    message: "Invalid Resource ID format",
  });
  const db = await getDb();
  const curriculumCollection = db.collection("curriculum_resources");
  const resource = await curriculumCollection.findOne({ _id: new ObjectId(id) });

  if (!resource) {
    throw new HttpError("Resource not found", 404, { success: false, message: "Resource not found" });
  }

  return c.json({ success: true, data: resource });
});

// UPDATE A RESOURCE (Admin & Faculty)
curriculumRoute.patch("/:id", async (c: Context) => {
  const id = toValidObjectId(c.req.param("id"), "Resource ID", {
    success: false,
    message: "Invalid Resource ID",
  });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseUpdateCurriculumBody(body);

  const updateFields: Record<string, unknown> = {
    ...(parsed.title && { title: parsed.title }),
    ...(parsed.courseName && { courseName: parsed.courseName }),
    ...(parsed.courseId && { courseId: String(parsed.courseId).toUpperCase() }),
    ...(parsed.documentType && { documentType: parsed.documentType }),
    ...(parsed.semester && { semester: parsed.semester }),
    ...(parsed.department && { department: parsed.department }),
    ...(parsed.description !== undefined && { description: parsed.description }),
    ...(parsed.fileUrl && { fileUrl: parsed.fileUrl }),
    ...(parsed.publicId && { publicId: parsed.publicId }),
    ...(parsed.resourceLink !== undefined && { resourceLink: parsed.resourceLink }),
    updatedBy: parsed.updatedBy || "Anonymous",
    updatedAt: new Date(),
  };

  const db = await getDb();
  const curriculumCollection = db.collection("curriculum_resources");

  const result = await curriculumCollection.updateOne({ _id: new ObjectId(id) }, { $set: updateFields });

  if (result.matchedCount === 0) {
    throw new HttpError("Resource not found", 404, { success: false, message: "Resource not found" });
  }

  return c.json({ success: true, message: "Resource updated successfully!" });
});

// DELETE RESOURCE (Admin/Faculty cleanup)
curriculumRoute.delete("/:id", async (c: Context) => {
  const id = toValidObjectId(c.req.param("id"), "Resource ID", {
    success: false,
    message: "Invalid Resource ID",
  });
  const db = await getDb();
  const curriculumCollection = db.collection("curriculum_resources");
  const result = await curriculumCollection.deleteOne({ _id: new ObjectId(id) });

  if (result.deletedCount === 0) {
    throw new HttpError("Resource not found", 404, { success: false, message: "Resource not found" });
  }

  return c.json({ success: true, message: "Resource deleted successfully" });
});
