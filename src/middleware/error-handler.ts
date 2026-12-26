import { type Context } from "hono";
import { HttpError } from "../validators/common.js";

export const errorHandler = (err: unknown, c: Context) => {
  if (err instanceof HttpError) {
    const payload = err.payload ?? { success: false, error: err.message };
    const status = err.statusCode as Parameters<typeof c.json>[1];
    return c.json(payload, status);
  }

  console.error(err);
  const message = err instanceof Error ? err.message : "Internal server error";
  return c.json({ success: false, error: message }, 500);
};
