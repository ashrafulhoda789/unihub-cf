import { Hono, type Context } from "hono";
import { HttpError, readJsonBody, parsePagination, toValidObjectId } from "../validators/common.js";
import {
  parseCreatePitchBody,
  parseUpdatePitchBody,
  parseRequestActionBody,
  parseSubmitJoinRequestBody,
  parseAssignSupervisorBody,
} from "../validators/pitches.validator.js";
import { getDb } from "../db/client.js";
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
  const db = await getDb();
  return c.json(await getOwnerJoinRequests(db, ownerId, status));
});

// GET SINGLE PITCH BY ID
pitchesRoute.get("/:id", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const db = await getDb();
  return c.json(await getPitchById(db, pitchId));
});

// UPDATE PITCH DETAILS
pitchesRoute.patch("/:id", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseUpdatePitchBody(body);
  const db = await getDb();
  return c.json(await updatePitch(db, pitchId, parsed));
});

// DELETE PITCH BY ID
pitchesRoute.delete("/:id", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", {
    success: false,
    error: "Invalid Pitch ID",
  });
  const db = await getDb();
  return c.json(await deletePitch(db, pitchId));
});

// FINALIZE TEAM & LOCK WORKSPACE
pitchesRoute.patch("/:id/finalize", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const db = await getDb();
  return c.json(await finalizePitch(db, pitchId));
});

// ACCEPT / REJECT JOIN REQUEST
pitchesRoute.patch("/:id/request-action", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", { error: "Invalid Pitch ID" });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseRequestActionBody(body);
  const db = await getDb();
  return c.json(await requestAction(db, pitchId, parsed));
});

// SUBMIT JOIN REQUEST
pitchesRoute.post("/:id/join-request", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID or User ID", {
    success: false,
    error: "Invalid Pitch ID or User ID",
  });
  const body = await readJsonBody<Record<string, unknown>>(c);
  const parsed = parseSubmitJoinRequestBody(body);
  const db = await getDb();
  return c.json(await submitJoinRequest(db, pitchId, parsed));
});

// GET ALL JOIN REQUESTS FOR A SINGLE PITCH
pitchesRoute.get("/:id/join-requests", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("id"), "Pitch ID", {
    success: false,
    error: "Invalid Pitch ID",
  });
  const status = c.req.query("status");
  const db = await getDb();
  return c.json(await getJoinRequests(db, pitchId, status));
});

// ACCEPT JOIN REQUEST & SAVE NAME/EMAIL IN MEMBERS ARRAY
pitchesRoute.patch("/:pitchId/join-requests/:requestId/accept", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("pitchId"), "ID format", {
    success: false,
    error: "Invalid ID format",
  });
  const requestId = toValidObjectId(c.req.param("requestId"), "ID format", {
    success: false,
    error: "Invalid ID format",
  });
  const db = await getDb();
  return c.json(await acceptJoinRequest(db, pitchId, requestId));
});

// REMOVE A MEMBER FROM A PITCH
pitchesRoute.delete("/:pitchId/members/:memberUserId", async (c: Context) => {
  const pitchId = toValidObjectId(c.req.param("pitchId"), "Pitch or User ID", {
    success: false,
    error: "Invalid Pitch or User ID",
  });
  const memberUserId = toValidObjectId(c.req.param("memberUserId"), "Pitch or User ID", {
    success: false,
    error: "Invalid Pitch or User ID",
  });
  const db = await getDb();
  return c.json(await removeMember(db, pitchId, memberUserId));
});

// ASSIGN / UNASSIGN SUPERVISOR
pitchesRoute.patch("/:id/assign-supervisor", async (c: Context) => {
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
  return c.json(await assignSupervisor(db, pitchId, parsed));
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
