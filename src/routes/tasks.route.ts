import { Hono, type Context } from "hono";
import { HttpError, readJsonBody, toValidObjectId } from "../validators/common.js";
import {
  parseCreateTaskBody,
  parseUpdateTaskStatusBody,
} from "../validators/tasks.validator.js";
import { getDb } from "../db/client.js";
import { createTask, updateTaskStatus, deleteTask } from "../services/tasks.service.js";

export const tasksRoute = new Hono();

// CREATE A TASK
tasksRoute.post("/", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseCreateTaskBody(body);
  const db = await getDb();
  const result = await createTask(db, parsed);
  return c.json(result.task ?? result, 201);
});

// KANBAN DRAG & DROP / STATUS UPDATE
tasksRoute.patch("/:id/status", async (c: Context) => {
  const taskId = toValidObjectId(c.req.param("id"), "Task or User ID", {
    success: false,
    error: "Invalid Task or User ID",
  });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseUpdateTaskStatusBody(body);
  const db = await getDb();
  return c.json(await updateTaskStatus(db, taskId, parsed));
});

// DELETE TASK
tasksRoute.delete("/:id", async (c: Context) => {
  const taskId = toValidObjectId(c.req.param("id"), "Task ID", {
    success: false,
    error: "Invalid Task ID",
  });
  const db = await getDb();
  return c.json(await deleteTask(db, taskId));
});
