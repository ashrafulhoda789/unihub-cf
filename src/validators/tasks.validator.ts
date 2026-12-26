import { ObjectId } from "mongodb";
import { HttpError } from "./common.js";
import type { TaskStatus } from "../types/domain.js";

export const TASK_STATUSES: TaskStatus[] = ["TODO", "IN_REVIEW", "DONE", "BACKLOG"];

export interface CreateTaskBody {
  workspaceId: string;
  title: string;
  description?: string;
  assignedTo?: string[];
  dueDate?: string;
  status?: string;
  attachments?: unknown;
  createdBy: string;
}

export function parseCreateTaskBody(body: unknown): CreateTaskBody {
  const b = body as Record<string, unknown>;
  if (!b.workspaceId || typeof b.workspaceId !== "string" || !ObjectId.isValid(b.workspaceId)) {
    throw new HttpError("Invalid Workspace ID", 400, { success: false, error: "Invalid Workspace ID" });
  }
  if (!b.title || !String(b.title).trim()) {
    throw new HttpError("Title is required", 400, { success: false, error: "Title is required" });
  }
  if (!b.createdBy || typeof b.createdBy !== "string" || !ObjectId.isValid(b.createdBy)) {
    throw new HttpError("Invalid User ID", 400, { success: false, error: "Invalid User ID" });
  }
  return {
    workspaceId: b.workspaceId as string,
    title: String(b.title).trim(),
    description: b.description as string | undefined,
    assignedTo: Array.isArray(b.assignedTo) ? b.assignedTo : undefined,
    dueDate: b.dueDate as string | undefined,
    status: b.status as string | undefined,
    attachments: b.attachments,
    createdBy: b.createdBy as string,
  };
}

export interface UpdateTaskStatusBody {
  targetStatus: string;
  userId: string;
  submissionUrl?: string;
}

export function parseUpdateTaskStatusBody(body: unknown): UpdateTaskStatusBody {
  const b = body as Record<string, unknown>;
  if (!b.targetStatus || typeof b.targetStatus !== "string") {
    throw new HttpError("Target status is required", 400, { success: false, error: "Target status is required" });
  }
  if (!b.userId || typeof b.userId !== "string" || !ObjectId.isValid(b.userId)) {
    throw new HttpError("Invalid Task or User ID", 400, { success: false, error: "Invalid Task or User ID" });
  }
  return {
    targetStatus: b.targetStatus as string,
    userId: b.userId as string,
    submissionUrl: b.submissionUrl as string | undefined,
  };
}

export function assertTaskId(id: unknown) {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError("Invalid Task ID", 400, { success: false, error: "Invalid Task ID" });
  }
  return id;
}

export function isValidTaskStatus(status: unknown): status is TaskStatus {
  return typeof status === "string" && TASK_STATUSES.includes(status as TaskStatus);
}
