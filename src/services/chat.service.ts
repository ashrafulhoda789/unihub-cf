import { Db, type Document, Filter, ObjectId } from "mongodb";
import { HttpError } from "../validators/common.js";
import {
  isValidObjectIdHex,
  type ChatQueryInput,
  type CreateMessageInput,
} from "../validators/chat.validator.js";

export const CHAT_MESSAGES_COLLECTION = "workspace_messages";
export const PITCHES_COLLECTION = "pitches";
export const WORKSPACES_COLLECTION = "workspaces";

export interface WorkspaceMessageDoc extends Document {
  _id?: ObjectId;
  workspaceId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  clientTempId: string | null;
  createdAt: Date;
}

export interface ChatMessageDTO {
  _id: string;
  workspaceId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  clientTempId: string | null;
  createdAt: Date;
}

let indexesEnsured = false;
let indexesPromise: Promise<void> | null = null;

function extractId(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (value instanceof ObjectId) return value.toHexString();
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return (
      extractId(obj._id) ??
      extractId(obj.userId) ??
      extractId(obj.id) ??
      extractId(obj.$oid)
    );
  }
  return null;
}

function toMessageDTO(doc: Record<string, unknown>): ChatMessageDTO {
  return {
    _id: extractId(doc._id) ?? "",
    workspaceId: String(doc.workspaceId ?? ""),
    senderId: String(doc.senderId ?? ""),
    senderName: String(doc.senderName ?? "Member"),
    senderRole: String(doc.senderRole ?? "Member"),
    body: String(doc.body ?? ""),
    clientTempId: (doc.clientTempId as string | null) ?? null,
    createdAt: (doc.createdAt as Date) ?? new Date(),
  };
}

export async function ensureChatIndexesOnce(db: Db): Promise<void> {
  if (indexesEnsured) return;
  if (!indexesPromise) {
    const col = db.collection<WorkspaceMessageDoc>(CHAT_MESSAGES_COLLECTION);
    indexesPromise = Promise.all([
      col.createIndex(
        { workspaceId: 1, _id: -1 },
        { name: "workspace_messages_cursor_desc" }
      ),
      col.createIndex(
        { workspaceId: 1, clientTempId: 1 },
        {
          name: "workspace_messages_client_temp_unique",
          unique: true,
          partialFilterExpression: { clientTempId: { $type: "string" } },
        }
      ),
    ])
      .then(() => {
        indexesEnsured = true;
      })
      .catch((err) => {
        indexesPromise = null;
        throw err;
      });
  }
  await indexesPromise;
}

export async function resolveWorkspaceMembership(
  db: Db,
  workspaceId: string,
  userId: string
): Promise<{ canonicalWorkspaceId: string; role: string }> {
  const trimmed = workspaceId.trim();
  const oid = isValidObjectIdHex(trimmed) ? new ObjectId(trimmed) : null;
  const matchValues: Array<string | ObjectId> = oid ? [trimmed, oid] : [trimmed];

  const pitchFilter = {
    $or: [
      { _id: { $in: matchValues as unknown as ObjectId[] } },
      { workspaceId: { $in: matchValues } },
    ],
  } as Filter<Document>;

  const pitch = await db.collection<Document>(PITCHES_COLLECTION).findOne(pitchFilter, {
    projection: { _id: 1, workspaceId: 1, supervisorId: 1, members: 1 },
  });

  let canonicalWorkspaceId = trimmed;
  let supervisorId: string | null = null;
  let members: Array<Record<string, unknown>> = [];

  if (pitch) {
    canonicalWorkspaceId =
      extractId(pitch.workspaceId) ?? extractId(pitch._id) ?? trimmed;
    supervisorId = extractId(pitch.supervisorId);
    members = Array.isArray(pitch.members)
      ? (pitch.members as Array<Record<string, unknown>>)
      : [];
  } else {
    const wsFilter = {
      _id: { $in: matchValues as unknown as ObjectId[] },
    } as Filter<Document>;

    const ws = await db.collection<Document>(WORKSPACES_COLLECTION).findOne(wsFilter, {
      projection: { _id: 1, supervisorId: 1, members: 1 },
    });
    if (!ws) {
      throw new HttpError("Workspace not found", 404, {
        success: false,
        error: "Workspace not found",
      });
    }
    canonicalWorkspaceId = extractId(ws._id) ?? trimmed;
    supervisorId = extractId(ws.supervisorId);
    members = Array.isArray(ws.members)
      ? (ws.members as Array<Record<string, unknown>>)
      : [];
  }

  const uid = String(userId);
  const isSupervisor = supervisorId !== null && supervisorId === uid;
  const matched = members.find(
    (m) => extractId(m.userId) === uid || extractId(m.id) === uid
  );

  if (!isSupervisor && !matched) {
    throw new HttpError("Workspace members only", 403, {
      success: false,
      accessDenied: true,
      error: "Workspace members only",
    });
  }

  const role = isSupervisor
    ? "Supervisor"
    : String(matched?.roleInTeam ?? matched?.role ?? "Member");

  return { canonicalWorkspaceId, role };
}

export async function listWorkspaceMessages(
  db: Db,
  workspaceId: string,
  userId: string,
  query: ChatQueryInput
): Promise<ChatMessageDTO[]> {
  await ensureChatIndexesOnce(db);
  const { canonicalWorkspaceId } = await resolveWorkspaceMembership(
    db,
    workspaceId,
    userId
  );

  const col = db.collection<WorkspaceMessageDoc>(CHAT_MESSAGES_COLLECTION);
  const filter: Filter<WorkspaceMessageDoc> = {
    workspaceId: canonicalWorkspaceId,
  };

  if (query.after) {
    filter._id = { $gt: new ObjectId(query.after) };
    const docs = await col
      .find(filter)
      .sort({ _id: 1 })
      .limit(query.limit)
      .toArray();
    return docs.map((d) =>
      toMessageDTO(d as unknown as Record<string, unknown>)
    );
  }

  if (query.before) {
    filter._id = { $lt: new ObjectId(query.before) };
  }

  const docs = await col
    .find(filter)
    .sort({ _id: -1 })
    .limit(query.limit)
    .toArray();
  return docs
    .reverse()
    .map((d) => toMessageDTO(d as unknown as Record<string, unknown>));
}

export async function createWorkspaceMessage(
  db: Db,
  params: {
    workspaceId: string;
    senderId: string;
    defaultSenderName: string;
    input: CreateMessageInput;
  }
): Promise<{ status: 200 | 201; message: ChatMessageDTO }> {
  await ensureChatIndexesOnce(db);
  const { canonicalWorkspaceId, role } = await resolveWorkspaceMembership(
    db,
    params.workspaceId,
    params.senderId
  );

  const col = db.collection<WorkspaceMessageDoc>(CHAT_MESSAGES_COLLECTION);

  if (params.input.clientTempId) {
    const existing = await col.findOne({
      workspaceId: canonicalWorkspaceId,
      clientTempId: params.input.clientTempId,
    });
    if (existing) {
      return {
        status: 200,
        message: toMessageDTO(existing as unknown as Record<string, unknown>),
      };
    }
  }

  const doc: WorkspaceMessageDoc = {
    workspaceId: canonicalWorkspaceId,
    senderId: params.senderId,
    senderName: params.input.senderName || params.defaultSenderName || "Member",
    senderRole: role,
    body: params.input.body,
    clientTempId: params.input.clientTempId,
    createdAt: new Date(),
  };

  try {
    const res = await col.insertOne(doc);
    return {
      status: 201,
      message: toMessageDTO({ _id: res.insertedId, ...doc }),
    };
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000 && params.input.clientTempId) {
      const existing = await col.findOne({
        workspaceId: canonicalWorkspaceId,
        clientTempId: params.input.clientTempId,
      });
      if (existing) {
        return {
          status: 200,
          message: toMessageDTO(existing as unknown as Record<string, unknown>),
        };
      }
    }
    throw err;
  }
}