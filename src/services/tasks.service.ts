import { Db, ObjectId } from "mongodb";
import { HttpError } from "../validators/common.js";
import type { CreateTaskBody, UpdateTaskStatusBody } from "../validators/tasks.validator.js";

export async function createTask(db: Db, body: CreateTaskBody) {
  const pitchesCollection = db.collection("pitches");
  const tasksCollection = db.collection("tasks");

  const workspace = await pitchesCollection.findOne({
    $or: [{ _id: new ObjectId(body.workspaceId) }, { workspaceId: new ObjectId(body.workspaceId) }],
  });

  if (!workspace) {
    throw new HttpError("Workspace not found", 404, { success: false, error: "Workspace not found" });
  }

  const isSupervisor =
    workspace.supervisorId && workspace.supervisorId.toString() === body.createdBy;
  const leadMember = (workspace.members || []).find(
    (m: { roleInTeam?: string }) => m.roleInTeam === "Lead Developer"
  );
  const isLeadDev = leadMember && leadMember.userId?.toString() === body.createdBy;

  if (!isSupervisor && !isLeadDev) {
    throw new HttpError(
      "Access denied: Only Supervisor or Lead Developer can create tasks.",
      403,
      {
        success: false,
        error: "Access denied: Only Supervisor or Lead Developer can create tasks.",
      }
    );
  }

  const formattedAttachments = Array.isArray(body.attachments)
    ? body.attachments
    : body.attachments
      ? [body.attachments]
      : [];

  const assignedIds = Array.isArray(body.assignedTo)
    ? body.assignedTo
        .filter((id: string) => ObjectId.isValid(id))
        .map((id: string) => new ObjectId(id))
    : [];

  const now = new Date();
  const newTask = {
    workspaceId: new ObjectId(body.workspaceId),
    title: body.title,
    description: body.description || "",
    assignedTo: assignedIds,
    status: body.status || "TODO",
    attachments: formattedAttachments,
    submissionUrl: null,
    reviewedBy: null,
    dueDate: body.dueDate ? new Date(body.dueDate) : null,
    createdBy: new ObjectId(body.createdBy),
    createdAt: now,
    updatedAt: now,
  };

  const result = await tasksCollection.insertOne(newTask);

  return {
    success: true,
    insertedId: result.insertedId,
    task: {
      ...newTask,
      _id: result.insertedId,
      assigneeDetails: [],
    },
    statusCode: 201,
  };
}

export async function updateTaskStatus(db: Db, taskId: string, body: UpdateTaskStatusBody) {
  const tasksCollection = db.collection("tasks");
  const pitchesCollection = db.collection("pitches");

  const task = await tasksCollection.findOne({ _id: new ObjectId(taskId) });
  if (!task) {
    throw new HttpError("Task not found", 404, { success: false, error: "Task not found" });
  }

  const workspace = await pitchesCollection.findOne({
    $or: [
      { _id: new ObjectId(task.workspaceId) },
      { workspaceId: new ObjectId(task.workspaceId) },
    ],
  });

  if (!workspace) {
    throw new HttpError("Associated pitch/workspace not found", 404, {
      success: false,
      error: "Associated pitch/workspace not found",
    });
  }

  if (task.status === "BACKLOG") {
    throw new HttpError(
      "Overdue items in Backlog cannot be moved directly.",
      400,
      {
        success: false,
        error: "Overdue items in Backlog cannot be moved directly.",
      }
    );
  }

  const isSupervisor =
    workspace.supervisorId && workspace.supervisorId.toString() === body.userId;

  if (body.targetStatus === "DONE" && !isSupervisor) {
    throw new HttpError(
      "Permission denied: Only the Supervisor can approve and mark tasks as DONE.",
      403,
      {
        success: false,
        error:
          "Permission denied: Only the Supervisor can approve and mark tasks as DONE.",
      }
    );
  }

  const updateFields: Record<string, unknown> = {
    status: body.targetStatus,
    updatedAt: new Date(),
  };

  if (body.targetStatus === "DONE") {
    updateFields.reviewedBy = new ObjectId(body.userId);
  }

  if (body.targetStatus === "IN_REVIEW" && body.submissionUrl) {
    updateFields.submissionUrl = body.submissionUrl;
  }

  const result = await tasksCollection.updateOne(
    { _id: new ObjectId(taskId) },
    { $set: updateFields }
  );

  return { success: true, modifiedCount: result.modifiedCount };
}

export async function deleteTask(db: Db, id: string) {
  const tasksCollection = db.collection("tasks");
  const result = await tasksCollection.deleteOne({ _id: new ObjectId(id) });

  if (result.deletedCount === 0) {
    throw new HttpError("Task not found", 404, { success: false, error: "Task not found" });
  }

  return { success: true, message: "Task deleted successfully" };
}
