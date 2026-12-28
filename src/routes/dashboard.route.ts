import { Hono, type Context } from "hono";
import { HttpError } from "../validators/common.js";
import { getDb } from "../db/client.js";
import { requireAuth, getAuthUser, isInternalCall } from "../middleware/auth.js";
import { getDashboardStats } from "../services/dashboard.service.js";

export const dashboardRoute = new Hono();

function resolveRole(c: Context, paramRole: string): string {
  const user = getAuthUser(c);
  if (paramRole === "admin" && !isInternalCall(c)) {
    return user ? "member" : "public";
  }
  return paramRole;
}

dashboardRoute.get("/stats", requireAuth, async (c: Context) => {
  const role = resolveRole(c, c.req.query("role") || "public");
  const user = getAuthUser(c);
  const db = await getDb();
  const email = c.req.header("x-user-email")?.trim();
  return c.json(await getDashboardStats(db, role, user?.id, email));
});

dashboardRoute.get("/faculty", requireAuth, async (c: Context) => {
  const user = getAuthUser(c);
  if (!user) {
    throw new HttpError("Unauthorized", 401, { success: false, error: "Unauthorized" });
  }
  const db = await getDb();
  const email = c.req.header("x-user-email")?.trim();
  return c.json(await getDashboardStats(db, "faculty", user.id, email));
});

dashboardRoute.get("/admin", requireAuth, async (c: Context) => {
  if (!isInternalCall(c)) {
    throw new HttpError("Forbidden: admin dashboard requires internal call", 403, {
      success: false,
      error: "Forbidden",
    });
  }
  const db = await getDb();
  return c.json(await getDashboardStats(db, "admin", undefined, undefined));
});

dashboardRoute.get("/student", requireAuth, async (c: Context) => {
  const user = getAuthUser(c);
  if (!user) {
    throw new HttpError("Unauthorized", 401, { success: false, error: "Unauthorized" });
  }
  const db = await getDb();
  const email = c.req.header("x-user-email")?.trim();
  return c.json(await getDashboardStats(db, "student", user.id, email));
});
