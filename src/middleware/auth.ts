import { type Context, type Next } from "hono";
import { HttpError } from "../validators/common.js";
import { env } from "../config/env.js";

export interface AuthUser {
  id: string;
  role?: string;
}

export function getUserId(c: Context): string | null {
  const header = c.req.header("x-user-id")?.trim();
  if (header && header !== "undefined" && header !== "") return header;
  return null;
}

export function getAuthUser(c: Context): AuthUser | null {
  return c.get("user");
}

function isInternalCall(c: Context): boolean {
  const expected = env.INTERNAL_API_SECRET;
  if (typeof expected !== "string" || expected.length === 0) return false;
  const provided = c.req.header("x-internal-secret");
  return provided === expected;
}

// Optional identity middleware: sets c.set("user") when x-user-id is present.
// Does NOT reject requests without it (backward-compatible with existing
// clients / server actions that do not send a user header).
export const authMiddleware = async (c: Context, next: Next) => {
  const userId = getUserId(c);
  if (userId) {
    c.set("user", { id: userId });
  }
  await next();
};

// Requires caller identity via x-user-id, or a valid x-internal-secret for
// server-to-server calls (e.g. Next.js server actions).
export const requireAuth = async (c: Context, next: Next) => {
  const userId = getUserId(c);
  if (!userId && !isInternalCall(c)) {
    throw new HttpError("Unauthorized", 401, { success: false, error: "Unauthorized" });
  }
  if (userId) {
    c.set("user", { id: userId });
  }
  await next();
};

export { isInternalCall };
