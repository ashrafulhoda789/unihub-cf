import { Hono, type Context } from "hono";
import { ObjectId } from "mongodb";
import { HttpError, parsePagination, readJsonBody, toValidObjectId } from "../validators/common.js";
import {
  parseCreateClassroomBody,
  parseUpdateClassroomBody,
} from "../validators/classroom.validator.js";
import { getDb } from "../db/client.js";

export const classroomRoute = new Hono();

// ADD NEW CLASSROOM RESOURCE (Admin & Faculty)
classroomRoute.post("/", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseCreateClassroomBody(body);
  const db = await getDb();
  const classroomCollection = db.collection("classroom_resources");

  const newClassroomResource = {
    title: parsed.title,
    courseName: parsed.courseName,
    courseId: String(parsed.courseId).toUpperCase(),
    documentType: parsed.documentType,
    semester: parsed.semester,
    department: parsed.department,
    classroomCategory: parsed.classroomCategory,
    resources: Array.isArray(parsed.resources) ? parsed.resources : [],
    uploadedBy: parsed.uploadedBy || "Anonymous",
    createdAt: new Date(),
  };

  const result = await classroomCollection.insertOne(newClassroomResource);

  return c.json(
    {
      success: true,
      message: "Classroom resource created successfully!",
      insertedId: result.insertedId,
    },
    201
  );
});

// GET CLASSROOM RESOURCES (Filtered by Dept, Semester, Category, Search & Pagination)
classroomRoute.get("/", async (c: Context) => {
  const department = c.req.query("department");
  const semester = c.req.query("semester");
  const classroomCategory = c.req.query("classroomCategory");
  const courseId = c.req.query("courseId");
  const email = c.req.query("email");
  const search = c.req.query("search");
  const q = c.req.query("q");
  const { page, limit, skip } = parsePagination(c);

  const query: Record<string, unknown> = {};

  if (email) query.uploadedBy = email;
  if (department && department !== "All") query.department = department;
  if (semester && semester !== "All") query.semester = semester;
  if (classroomCategory && classroomCategory !== "All") {
    query.classroomCategory = classroomCategory;
  }
  if (courseId) query.courseId = courseId.toUpperCase();

  const searchQuery = search || q;
  if (searchQuery && searchQuery.trim() !== "") {
    const regex = new RegExp(searchQuery.trim(), "i");
    query.$or = [{ title: regex }, { courseName: regex }, { courseId: regex }];
  }

  const db = await getDb();
  const classroomCollection = db.collection("classroom_resources");

  const total = await classroomCollection.countDocuments(query);
  const totalPages = Math.ceil(total / limit);

  const resources = await classroomCollection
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

// GET SINGLE CLASSROOM RESOURCE BY ID
classroomRoute.get("/:id", async (c: Context) => {
  const id = toValidObjectId(c.req.param("id"), "Resource ID format", {
    success: false,
    message: "Invalid Resource ID format",
  });
  const db = await getDb();
  const classroomCollection = db.collection("classroom_resources");
  const resource = await classroomCollection.findOne({ _id: new ObjectId(id) });

  if (!resource) {
    throw new HttpError("Resource not found", 404, { success: false, message: "Resource not found" });
  }

  return c.json({ success: true, data: resource });
});

// UPDATE A CLASSROOM RESOURCE
classroomRoute.patch("/:id", async (c: Context) => {
  const id = toValidObjectId(c.req.param("id"), "Resource ID", {
    success: false,
    message: "Invalid Resource ID",
  });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseUpdateClassroomBody(body);

  const updateFields: Record<string, unknown> = {
    ...(parsed.title && { title: parsed.title }),
    ...(parsed.courseName && { courseName: parsed.courseName }),
    ...(parsed.courseId && { courseId: String(parsed.courseId).toUpperCase() }),
    ...(parsed.documentType && { documentType: parsed.documentType }),
    ...(parsed.semester && { semester: parsed.semester }),
    ...(parsed.department && { department: parsed.department }),
    ...(parsed.classroomCategory && { classroomCategory: parsed.classroomCategory }),
    ...(Array.isArray(parsed.resources) && { resources: parsed.resources }),
    updatedBy: parsed.updatedBy || "Anonymous",
    updatedAt: new Date(),
  };

  const db = await getDb();
  const classroomCollection = db.collection("classroom_resources");

  const result = await classroomCollection.updateOne({ _id: new ObjectId(id) }, { $set: updateFields });

  if (result.matchedCount === 0) {
    throw new HttpError("Resource not found", 404, { success: false, message: "Resource not found" });
  }

  return c.json({ success: true, message: "Classroom resource updated successfully!" });
});

// DELETE A CLASSROOM RESOURCE
classroomRoute.delete("/:id", async (c: Context) => {
  const id = toValidObjectId(c.req.param("id"), "Resource ID", {
    success: false,
    message: "Invalid Resource ID",
  });
  const db = await getDb();
  const classroomCollection = db.collection("classroom_resources");
  const result = await classroomCollection.deleteOne({ _id: new ObjectId(id) });

  if (result.deletedCount === 0) {
    throw new HttpError("Resource not found", 404, { success: false, message: "Resource not found" });
  }

  return c.json({ success: true, message: "Classroom resource deleted successfully" });
});
