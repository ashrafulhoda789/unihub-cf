import { ObjectId } from "mongodb";
import { HttpError } from "./common.js";

export interface ChatQueryInput {
  limit: number;
  after?: string;
  before?: string;
}

export interface CreateMessageInput {
  body: string;
  clientTempId: string | null;
  senderName?: string;
}

export function isValidObjectIdHex(value: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(value) && ObjectId.isValid(value);
}

export function parseChatQuery(params: {
  limit?: string;
  after?: string;
  before?: string;
}): ChatQueryInput {
  let limit = 30;
  if (params.limit !== undefined && params.limit !== "") {
    const parsed = Number(params.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw new HttpError("Invalid limit", 400, {
        success: false,
        error: "limit must be an integer between 1 and 100",
      });
    }
    limit = parsed;
  }

  const after = params.after?.trim() || undefined;
  const before = params.before?.trim() || undefined;

  if (after && !isValidObjectIdHex(after)) {
    throw new HttpError("Invalid after cursor", 400, {
      success: false,
      error: "Invalid after cursor",
    });
  }
  if (before && !isValidObjectIdHex(before)) {
    throw new HttpError("Invalid before cursor", 400, {
      success: false,
      error: "Invalid before cursor",
    });
  }

  return { limit, after, before };
}

export function parseCreateMessageBody(raw: unknown): CreateMessageInput {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof b.body !== "string") {
    throw new HttpError("Invalid body", 400, { success: false, error: "Message body is required" });
  }
  const trimmed = b.body.trim();
  if (trimmed.length < 1 || trimmed.length > 2000) {
    throw new HttpError("Invalid body", 400, {
      success: false,
      error: "Message body must be 1..2000 characters",
    });
  }

  const clientTempId =
    typeof b.clientTempId === "string" && b.clientTempId.trim().length > 0
      ? b.clientTempId.trim().slice(0, 128)
      : null;

  const senderName =
    typeof b.senderName === "string" && b.senderName.trim().length > 0
      ? b.senderName.trim().slice(0, 120)
      : undefined;

  return { body: trimmed, clientTempId, senderName };
}