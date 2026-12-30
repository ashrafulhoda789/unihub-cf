import { ObjectId } from "mongodb";
import { HttpError } from "./common.js";

export interface PatchUserBody {
  userId: string;
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  image?: string | null;
}

export function parsePatchUserBody(body: unknown): PatchUserBody {
  const b = body as Record<string, unknown>;
  if (!b.userId || typeof b.userId !== "string" || !ObjectId.isValid(b.userId)) {
    throw new HttpError("Valid User ID is required", 400, {
      success: false,
      message: "Valid User ID is required",
    });
  }
  return {
    userId: b.userId,
    name: b.name as string | undefined,
    email: b.email as string | undefined,
    avatar: b.avatar as string | undefined,
    image: b.image as string | undefined,
  };
}

export function assertUserId(id: unknown, label = "User ID") {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError(`Invalid ${label}`, 400, { success: false, error: `Invalid ${label}` });
  }
  return id;
}

// Additive helper: safe lookup ID validation supporting both ObjectId and string IDs (BetterAuth).
export function parseLookupUserId(id: unknown, label = "User ID"): string {
  if (typeof id !== "string" || id.trim() === "") {
    throw new HttpError(`Invalid ${label}`, 400, { success: false, error: `Invalid ${label}` });
  }
  const trimmed = id.trim();
  // Accept any non-empty string id (ObjectId or BetterAuth string id).
  return trimmed;
}
