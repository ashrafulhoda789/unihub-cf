export type PitchStatus = "MATCHING" | "ACTIVE" | "COMPLETED";
export type TaskStatus = "TODO" | "IN_REVIEW" | "DONE" | "BACKLOG";
export type JoinRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED";
export type CreatorRole = "STUDENT" | "FACULTY";
export type ClassroomCategory = "book" | "mid" | "final";
export type DocumentType = "syllabus" | "notes" | "question-paper" | "assignment" | "other";

export interface DomainUser {
  _id?: unknown;
  name?: string;
  email?: string;
  image?: string;
  password?: string;
  updatedAt?: Date;
}

export interface DomainPitch {
  _id?: unknown;
  title?: string;
  description?: string;
  category?: string;
  requiredSkills?: string[];
  createdBy?: unknown;
  creatorRole?: string;
  members?: Array<{ userId?: unknown; roleInTeam?: string; name?: string; email?: string; image?: string }>;
  joinRequests?: Array<{ _id?: unknown; userId?: unknown; role?: string; status?: string; message?: string; createdAt?: Date }>;
  supervisorId?: unknown;
  supervisionStatus?: string;
  status?: PitchStatus;
  expiresAt?: Date;
  isFinalized?: boolean;
  workspaceId?: unknown;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DomainTask {
  _id?: unknown;
  workspaceId?: unknown;
  title?: string;
  description?: string;
  assignedTo?: unknown[];
  status?: TaskStatus;
  attachments?: unknown[];
  submissionUrl?: string | null;
  reviewedBy?: unknown;
  dueDate?: Date | null;
  createdBy?: unknown;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DomainCurriculumResource {
  _id?: unknown;
  title?: string;
  courseName?: string;
  courseId?: string;
  documentType?: string;
  semester?: string;
  department?: string;
  description?: string;
  highlights?: string[];
  fileUrl?: string | null;
  publicId?: string | null;
  resourceLink?: string;
  uploadedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DomainClassroomResource {
  _id?: unknown;
  title?: string;
  courseName?: string;
  courseId?: string;
  documentType?: string;
  semester?: string;
  department?: string;
  classroomCategory?: ClassroomCategory;
  resources?: Array<{ fileUrl?: string; publicId?: string; fileName?: string }>;
  uploadedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
