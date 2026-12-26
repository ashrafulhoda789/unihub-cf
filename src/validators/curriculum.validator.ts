import { ObjectId } from "mongodb";
import { HttpError } from "./common.js";

export interface CreateCurriculumBody {
  title: string;
  courseName: string;
  courseId: string;
  documentType: string;
  semester: string;
  department: string;
  description?: string;
  highlights?: unknown;
  fileUrl?: string;
  publicId?: string;
  resourceLink?: string;
  uploadedBy?: string;
}

export function parseCreateCurriculumBody(body: unknown): CreateCurriculumBody {
  const b = body as Record<string, unknown>;
  const required = ["title", "courseName", "courseId", "documentType", "semester", "department"];
  const missing = required.filter((k) => !b[k]);
  if (missing.length > 0) {
    throw new HttpError("Required fields are missing!", 400, {
      success: false,
      message: "Required fields are missing!",
    });
  }
  return {
    title: b.title as string,
    courseName: b.courseName as string,
    courseId: b.courseId as string,
    documentType: b.documentType as string,
    semester: b.semester as string,
    department: b.department as string,
    description: b.description as string | undefined,
    highlights: b.highlights,
    fileUrl: b.fileUrl as string | undefined,
    publicId: b.publicId as string | undefined,
    resourceLink: b.resourceLink as string | undefined,
    uploadedBy: b.uploadedBy as string | undefined,
  };
}

export interface UpdateCurriculumBody {
  title?: string;
  courseName?: string;
  courseId?: string;
  documentType?: string;
  semester?: string;
  department?: string;
  description?: string;
  fileUrl?: string;
  publicId?: string;
  resourceLink?: string;
  updatedBy?: string;
}

export function parseUpdateCurriculumBody(body: unknown): UpdateCurriculumBody {
  const b = body as Record<string, unknown>;
  return {
    title: b.title as string | undefined,
    courseName: b.courseName as string | undefined,
    courseId: b.courseId as string | undefined,
    documentType: b.documentType as string | undefined,
    semester: b.semester as string | undefined,
    department: b.department as string | undefined,
    description: b.description as string | undefined,
    fileUrl: b.fileUrl as string | undefined,
    publicId: b.publicId as string | undefined,
    resourceLink: b.resourceLink as string | undefined,
    updatedBy: b.updatedBy as string | undefined,
  };
}

export function assertCurriculumId(id: unknown) {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError("Invalid Resource ID", 400, { success: false, message: "Invalid Resource ID" });
  }
  return id;
}
