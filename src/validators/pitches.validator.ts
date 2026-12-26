import { ObjectId } from "mongodb";
import { HttpError } from "./common.js";
import type { PitchStatus, JoinRequestStatus } from "../types/domain.js";

export const PITCH_STATUSES: PitchStatus[] = ["MATCHING", "ACTIVE", "COMPLETED"];
export const JOIN_REQUEST_STATUSES: JoinRequestStatus[] = ["PENDING", "ACCEPTED", "REJECTED"];

export interface CreatePitchBody {
  title?: string;
  description?: string;
  category?: string;
  requiredSkills?: string[];
  createdBy: string;
  creatorRole?: string;
  roleInTeam?: string;
}

export function parseCreatePitchBody(body: unknown): CreatePitchBody {
  const b = body as Record<string, unknown>;
  if (!b.createdBy || typeof b.createdBy !== "string" || !ObjectId.isValid(b.createdBy)) {
    throw new HttpError("Invalid User ID", 400, { success: false, error: "Invalid User ID" });
  }
  return {
    title: b.title as string | undefined,
    description: b.description as string | undefined,
    category: b.category as string | undefined,
    requiredSkills: Array.isArray(b.requiredSkills) ? b.requiredSkills : undefined,
    createdBy: b.createdBy as string,
    creatorRole: b.creatorRole as string | undefined,
    roleInTeam: b.roleInTeam as string | undefined,
  };
}

export interface UpdatePitchBody {
  title?: string;
  description?: string;
  category?: string;
  requiredSkills?: string[];
}

export function parseUpdatePitchBody(body: unknown): UpdatePitchBody {
  const b = body as Record<string, unknown>;
  return {
    title: b.title as string | undefined,
    description: b.description as string | undefined,
    category: b.category as string | undefined,
    requiredSkills: Array.isArray(b.requiredSkills) ? b.requiredSkills : undefined,
  };
}

export interface RequestActionBody {
  requestId: string;
  action?: string;
  roleInTeam?: string;
}

export function parseRequestActionBody(body: unknown): RequestActionBody {
  const b = body as Record<string, unknown>;
  if (!b.requestId || typeof b.requestId !== "string") {
    throw new HttpError("Request ID is required", 400, { success: false, error: "Request ID is required" });
  }
  return {
    requestId: b.requestId as string,
    action: b.action as string | undefined,
    roleInTeam: b.roleInTeam as string | undefined,
  };
}

export interface SubmitJoinRequestBody {
  userId: string;
  name?: string;
  email?: string;
  applicantName?: string;
  applicantEmail?: string;
  role?: string;
  message?: string;
}

export function parseSubmitJoinRequestBody(body: unknown): SubmitJoinRequestBody {
  const b = body as Record<string, unknown>;
  if (!b.userId || typeof b.userId !== "string" || !ObjectId.isValid(b.userId)) {
    throw new HttpError("Invalid Pitch ID or User ID", 400, {
      success: false,
      error: "Invalid Pitch ID or User ID",
    });
  }
  return {
    userId: b.userId as string,
    name: b.name as string | undefined,
    email: b.email as string | undefined,
    applicantName: b.applicantName as string | undefined,
    applicantEmail: b.applicantEmail as string | undefined,
    role: b.role as string | undefined,
    message: b.message as string | undefined,
  };
}

export interface AssignSupervisorBody {
  supervisorId?: string;
  name?: string;
  email?: string;
}

export function parseAssignSupervisorBody(body: unknown): AssignSupervisorBody {
  const b = body as Record<string, unknown>;
  return {
    supervisorId: b.supervisorId as string | undefined,
    name: b.name as string | undefined,
    email: b.email as string | undefined,
  };
}

export function assertPitchId(id: unknown) {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError("Invalid Pitch ID", 400, { success: false, error: "Invalid Pitch ID" });
  }
  return id;
}

export function assertRequestId(id: unknown, label = "Request ID") {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError(`Invalid ${label}`, 400, { success: false, error: `Invalid ${label}` });
  }
  return id;
}

export function assertMemberUserId(id: unknown) {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError("Invalid Pitch or User ID", 400, {
      success: false,
      error: "Invalid Pitch or User ID",
    });
  }
  return id;
}

export function isValidStatus(status: unknown): status is PitchStatus {
  return typeof status === "string" && PITCH_STATUSES.includes(status as PitchStatus);
}

export function isValidJoinRequestStatus(status: unknown): status is JoinRequestStatus {
  return typeof status === "string" && JOIN_REQUEST_STATUSES.includes(status as JoinRequestStatus);
}
