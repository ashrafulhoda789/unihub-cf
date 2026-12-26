import { ObjectId } from "mongodb";
import { HttpError } from "./common.js";
import type { ClassroomCategory } from "../types/domain.js";

export interface CreateClassroomBody {
  title: string;
  courseName: string;
  courseId: string;
  documentType: string;
  semester: string;
  department: string;
  classroomCategory: ClassroomCategory;
  resources?: unknown;
  uploadedBy?: string;
}

export function parseCreateClassroomBody(body: unknown): CreateClassroomBody {
  const b = body as Record<string, unknown>;
  const required = [
    "title",
    "courseName",
    "courseId",
    "documentType",
    "semester",
    "department",
    "classroomCategory",
  ];
  const missing = required.filter((k) => !b[k]);
  if (missing.length > 0) {
    throw new HttpError(
      "Required fields (including classroomCategory) are missing!",
      400,
      { success: false, message: "Required fields (including classroomCategory) are missing!" }
    );
  }
  return {
    title: b.title as string,
    courseName: b.courseName as string,
    courseId: b.courseId as string,
    documentType: b.documentType as string,
    semester: b.semester as string,
    department: b.department as string,
    classroomCategory: b.classroomCategory as ClassroomCategory,
    resources: b.resources,
    uploadedBy: b.uploadedBy as string | undefined,
  };
}

export interface UpdateClassroomBody {
  title?: string;
  courseName?: string;
  courseId?: string;
  documentType?: string;
  semester?: string;
  department?: string;
  classroomCategory?: ClassroomCategory;
  resources?: unknown;
  updatedBy?: string;
}

export function parseUpdateClassroomBody(body: unknown): UpdateClassroomBody {
  const b = body as Record<string, unknown>;
  return {
    title: b.title as string | undefined,
    courseName: b.courseName as string | undefined,
    courseId: b.courseId as string | undefined,
    documentType: b.documentType as string | undefined,
    semester: b.semester as string | undefined,
    department: b.department as string | undefined,
    classroomCategory: b.classroomCategory as ClassroomCategory | undefined,
    resources: b.resources,
    updatedBy: b.updatedBy as string | undefined,
  };
}

export function assertClassroomId(id: unknown) {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError("Invalid Resource ID", 400, { success: false, message: "Invalid Resource ID" });
  }
  return id;
}
