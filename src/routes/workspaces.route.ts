import { Hono, type Context } from "hono";
import { ObjectId } from "mongodb";
import { HttpError, toValidObjectId } from "../validators/common.js";
import { getDb } from "../db/client.js";

export const workspacesRoute = new Hono();

workspacesRoute.get("/:workspaceId", async (c: Context) => {
  const workspaceId = toValidObjectId(c.req.param("workspaceId"), "IDs", {
    success: false,
    error: "Invalid IDs",
  });
  const userId = toValidObjectId(c.req.query("userId"), "IDs", {
    success: false,
    error: "Invalid IDs",
  });

  const db = await getDb();
  const workspacesCollection = db.collection("workspaces");

  const workspace = await workspacesCollection.findOne({ _id: new ObjectId(workspaceId) });

  if (!workspace) {
    throw new HttpError("Workspace not found", 404, { success: false, error: "Workspace not found" });
  }

  const isSupervisor = workspace.supervisorId?.toString() === userId;
  const isMember = (workspace.members || []).some(
    (m: { userId: ObjectId }) => m.userId.toString() === userId
  );

  if (!isSupervisor && !isMember) {
    throw new HttpError("Unauthorized Access", 403, {
      success: false,
      accessDenied: true,
      error: "Unauthorized Access",
    });
  }

  return c.json({ success: true, workspace });
});

workspacesRoute.get("/:workspaceId/tasks", async (c: Context) => {
  const workspaceId = toValidObjectId(c.req.param("workspaceId"), "Workspace ID", {
    success: false,
    error: "Invalid Workspace ID",
  });

  const targetObjId = new ObjectId(workspaceId);
  const now = new Date();

  const db = await getDb();
  const pitchesCollection = db.collection("pitches");
  const tasksCollection = db.collection("tasks");

  const workspacePitch = await pitchesCollection.findOne({
    $or: [{ _id: targetObjId }, { workspaceId: targetObjId }],
  });

  const matchingIds: ObjectId[] = [targetObjId];
  if (workspacePitch) {
    if (workspacePitch._id) matchingIds.push(new ObjectId(workspacePitch._id));
    if (workspacePitch.workspaceId) {
      matchingIds.push(new ObjectId(workspacePitch.workspaceId));
    }
  }

  await tasksCollection.updateMany(
    {
      workspaceId: { $in: matchingIds },
      dueDate: { $exists: true, $type: "date", $lt: now },
      status: { $nin: ["DONE", "BACKLOG"] },
    },
    {
      $set: { status: "BACKLOG", updatedAt: new Date() },
    }
  );

  const tasks = await tasksCollection
    .aggregate([
      { $match: { workspaceId: { $in: matchingIds } } },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "user",
          localField: "assignedTo",
          foreignField: "_id",
          as: "assigneeDetails",
        },
      },
      { $project: { "assigneeDetails.password": 0 } },
    ])
    .toArray();

  return c.json({ success: true, count: tasks.length, data: tasks });
});
