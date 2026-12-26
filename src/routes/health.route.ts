import { Hono, type Context } from "hono";
import { getDb } from "../db/client.js";

export const healthRoute = new Hono();

healthRoute.get("/", async (c: Context) => {
  await getDb();
  return c.json({ ok: true });
});
