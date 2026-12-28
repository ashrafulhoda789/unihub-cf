import { Hono, type Context } from "hono";
import { ObjectId } from "mongodb";
import { HttpError, readJsonBody, parsePagination, toValidObjectId } from "../validators/common.js";
import {
  parseCreatePitchBody,
  parseUpdatePitchBody,
  parseRequestActionBody,
  parseSubmitJoinRequestBody,
  parseAssignSupervisorBody,
} from "../validators/pitches.validator.js";
import { getDb } from "../db/client.js";
import { requireAuth, getAuthUser } from "../middleware/auth.js";
import {
  createPitch,
  getPitches,
  getUserPitches,
  getUserJoinRequests,
  getOwnerJoinRequests,
  getPitchById,
  updatePitch,
  deletePitch,
  finalizePitch,
  requestAction,
  submitJoinRequest,
  getJoinRequests,
  acceptJoinRequest,
  removeMember,
  assignSupervisor,
  deleteJoinRequest,
  getUserJoinRequestStatus,
} from "../services/pitches.service.js";

export const pitchesRoute = new Hono();

// CREATE PITCH
pitchesRoute.post("/", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseCreatePitchBody(body);
  const db = await getDb();
  return c.json(await createPitch(db, parsed));
});

// GET ALL PITCHES
pitchesRoute.get("/", async (c: Context) => {
  const category = c.req.query("category");
  const search = c.req.query("search");
  const status = c.req.query("status");
  const { page, limit } = parsePagination(c);
  const db = await getDb();
  return c.json(await getPitches(db, { category, search, status }, page, limit));
});

// GET USER'S PITCHES
pitchesRoute.get("/user/:userId", async (c: Context) => {
  const userId = toValidObjectId(c.req.param("userId"), "User ID", { error: "Invalid User ID" });
  const db = await getDb();
  return c.json(await getUserPitches(db, userId));
});

// GET USER'S SENT APPLICATIONS
pitchesRoute.get("/join-requests/user/:userId", async (c: Context) => {
  const userIdParam = c.req.param("userId");
  const q = c.req.query("q");
  const status = c.req.query("status");
  const category = c.req.query("category");
  const { page, limit } = parsePagination(c);

  if (!userIdParam || userIdParam === "undefined") {
    throw new HttpError("Valid User ID is required", 400, {
      success: false,
      error: "Valid User ID is required",
    });
  }
  const userId = toValidObjectId(userIdParam, "User ID format", {
    success: false,
    error: "Invalid User ID format",
  });

  const db = await getDb();
  return c.json(await getUserJoinRequests(db, userId, q, status, category, page, limit));
});

// GET ALL INCOMING REQUESTS FOR A PITCH OWNER
pitchesRoute.get("/owner/:ownerId/join-requests", async (c: Context) => {
  const ownerId = toValidObjectId(c.req.param("ownerId"), "Owner ID", {
    success: false,
    error: "Invalid Owner ID",
  });
  const status = c.req.query("status");
  const { page, limit } = parsePagination(c);
  const db = await getDb();
  return c.json(await getOwnerJoinRequests(db, ownerId, status, page, limit));
});

// GET SINGLE PITCH BY ID
pitchesRoute.get("/:id", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const db = await getDb();
  return c.json(await getPitchById(db, pitchId));
});

// UPDATE PITCH DETAILS
pitchesRoute.patch("/:id", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseUpdatePitchBody(body);
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await updatePitch(db, pitchId, parsed, user?.id, user?.role));
});

// DELETE PITCH BY ID
pitchesRoute.delete("/:id", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", {
    success: false,
    error: "Invalid Pitch ID",
  });
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await deletePitch(db, pitchId, user?.id, user?.role));
});

// FINALIZE TEAM & LOCK WORKSPACE
pitchesRoute.patch("/:id/finalize", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await finalizePitch(db, pitchId, user?.id, user?.role));
});

// ACCEPT / REJECT JOIN REQUEST
pitchesRoute.patch("/:id/request-action", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseRequestActionBody(body);
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await requestAction(db, pitchId, parsed, user?.id, user?.role));
});

// GET CURRENT USER'S JOIN REQUEST STATUS FOR A PITCH
pitchesRoute.get("/:id/join-request/status", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", {
    success: false,
    error: "Invalid Pitch ID",
  });

  const userId =
    c.req.header("x-user-id")?.trim() || c.req.query("userId")?.trim() || "";

  if (!userId || userId === "undefined") {
    return c.json({ success: false, status: null, error: "Unauthorized" }, 401);
  }

  if (!ObjectId.isValid(userId)) {
    return c.json({ success: false, status: null, error: "Invalid User ID" }, 400);
  }

  const db = await getDb();
  const result = await getUserJoinRequestStatus(db, pitchId, userId);
  return c.json(result);
});

// SUBMIT JOIN REQUEST
pitchesRoute.post("/:id/join-request", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", {
    success: false,
    error: "Invalid Pitch ID",
  });

  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseSubmitJoinRequestBody(body);
  const db = await getDb();

  try {
    const result = await submitJoinRequest(db, pitchId, parsed);
    return c.json(result);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      const httpErr = err as HttpError & {
        status?: number;
        payload?: Record<string, unknown>;
      };
      const status = (httpErr.status ?? 400) as 400 | 404 | 409;
      return c.json(
        {
          success: false,
          error: err.message,
          ...(httpErr.payload ?? {}),
        },
        status
      );
    }
    throw err;
  }
});

// GET ALL JOIN REQUESTS FOR A SINGLE PITCH
pitchesRoute.get("/:id/join-requests", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", {
    success: false,
    error: "Invalid Pitch ID",
  });
  const status = c.req.query("status");
  const { page, limit } = parsePagination(c);
  const db = await getDb();
  return c.json(await getJoinRequests(db, pitchId, status, page, limit));
});

// ACCEPT JOIN REQUEST & SAVE NAME/EMAIL IN MEMBERS ARRAY
pitchesRoute.patch("/:pitchId/join-requests/:requestId/accept", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("pitchId"), "ID format", {
    success: false,
    error: "Invalid ID format",
  });
  const requestId = toValidObjectId(c.req.param("requestId"), "ID format", {
    success: false,
    error: "Invalid ID format",
  });
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await acceptJoinRequest(db, pitchId, requestId, user?.id, user?.role));
});

// REMOVE A MEMBER FROM A PITCH
pitchesRoute.delete("/:pitchId/members/:memberUserId", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("pitchId"), "Pitch or User ID", {
    success: false,
    error: "Invalid Pitch or User ID",
  });
  const memberUserId = toValidObjectId(c.req.param("memberUserId"), "Pitch or User ID", {
    success: false,
    error: "Invalid Pitch or User ID",
  });
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await removeMember(db, pitchId, memberUserId, user?.id, user?.role));
});

// ASSIGN / UNASSIGN SUPERVISOR
pitchesRoute.patch("/:id/assign-supervisor", requireAuth, async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseAssignSupervisorBody(body);
  if (parsed.supervisorId) {
    toValidObjectId(parsed.supervisorId, "Supervisor ID", {
      success: false,
      error: "Invalid Supervisor ID",
    });
  }
  const db = await getDb();
  const user = getAuthUser(c);
  return c.json(await assignSupervisor(db, pitchId, parsed, user?.id, user?.role));
});

// DELETE/CANCEL A JOIN REQUEST (For User)
pitchesRoute.delete("/:pitchId/join-requests/:requestId", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("pitchId"), "ID format", {
    success: false,
    error: "Invalid ID format",
  });
  const requestId = toValidObjectId(c.req.param("requestId"), "ID format", {
    success: false,
    error: "Invalid ID format",
  });
  const db = await getDb();
  return c.json(await deleteJoinRequest(db, pitchId, requestId));
});