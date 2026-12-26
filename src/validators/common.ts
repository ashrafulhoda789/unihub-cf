import { ObjectId } from "mongodb";
import { type Context } from "hono";

export class HttpError extends Error {
  statusCode: number;
  payload?: Record<string, unknown>;

  constructor(message: string, statusCode = 500, payload?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.payload = payload;
  }
}

export function assertObjectId(id: unknown, label = "ID"): asserts id is string {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError(`Invalid ${label}`, 400, { success: false, error: `Invalid ${label}` });
  }
}

export function toValidObjectId(
  id: unknown,
  label = "ID",
  payload?: Record<string, unknown>
): string {
  if (typeof id !== "string" || !ObjectId.isValid(id)) {
    throw new HttpError(
      `Invalid ${label}`,
      400,
      payload ?? { success: false, error: `Invalid ${label}` }
    );
  }
  return id;
}

export async function readJsonBody<T>(c: Context): Promise<T> {
  try {
    return (await c.req.json()) as T;
  } catch {
    throw new HttpError("Invalid request body", 400, { success: false, error: "Invalid request body" });
  }
}

export function parsePagination(c: Context) {
  const pageNum = Number.parseInt(c.req.query("page") ?? "1", 10) || 1;
  const limitNum = Number.parseInt(c.req.query("limit") ?? "6", 10) || 6;
  return { page: pageNum, limit: limitNum, skip: (pageNum - 1) * limitNum };
}
