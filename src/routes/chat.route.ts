import { Hono, type Context } from "hono";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { HttpError, readJsonBody, toValidObjectId } from "../validators/common.js";
import { parseChatQuery, parseCreateMessageBody } from "../validators/chat.validator.js";
import { createWorkspaceMessage, listWorkspaceMessages } from "../services/chat.service.js";

export const chatRoute = new Hono();

chatRoute.use("*", async (c, next) => {
  const expectedSecret = (env as Record<string, unknown>).INTERNAL_API_SECRET;
  if (typeof expectedSecret === "string" && expectedSecret.length > 0) {
    const provided = c.req.header("x-internal-secret");
    if (provided !== expectedSecret) {
      throw new HttpError("Unauthorized", 401, { success: false, error: "Unauthorized" });
    }
  }
  await next();
});

chatRoute.get("/:id/messages", async (c: Context) => {
  const workspaceId = toValidObjectId(c.req.param("id"), "Workspace ID", {
    success: false,
    error: "Invalid Workspace ID",
  });
  const userId = c.req.header("x-user-id")?.trim();
  if (!userId) {
    throw new HttpError("Unauthorized", 401, { success: false, error: "Unauthorized" });
  }
  toValidObjectId(userId, "User ID", { success: false, error: "Invalid User ID" });

  const query = parseChatQuery({
    limit: c.req.query("limit"),
    after: c.req.query("after"),
    before: c.req.query("before"),
  });

  const db = await getDb();
  const messages = await listWorkspaceMessages(db, workspaceId, userId, query);
  return c.json({ messages });
});

chatRoute.post("/:id/messages", async (c: Context) => {
  const workspaceId = toValidObjectId(c.req.param("id"), "Workspace ID", {
    success: false,
    error: "Invalid Workspace ID",
  });
  const userId = c.req.header("x-user-id")?.trim();
  if (!userId) {
    throw new HttpError("Unauthorized", 401, { success: false, error: "Unauthorized" });
  }
  toValidObjectId(userId, "User ID", { success: false, error: "Invalid User ID" });

  const rawBody = await readJsonBody<Record<string, unknown>>(c);
  const input = parseCreateMessageBody(rawBody);
  const headerName = c.req.header("x-user-name")?.trim();

  const db = await getDb();
  const result = await createWorkspaceMessage(db, {
    workspaceId,
    senderId: userId,
    defaultSenderName: headerName || "Member",
    input,
  });

  return c.json({ message: result.message }, result.status);
});