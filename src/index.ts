import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { env } from "./config/env.js";
import { corsMiddleware } from "./middleware/cors.js";
import { logger } from "./middleware/logger.js";
import { errorHandler } from "./middleware/error-handler.js";
import { healthRoute } from "./routes/health.route.js";
import { usersRoute } from "./routes/users.route.js";
import { pitchesRoute } from "./routes/pitches.route.js";
import { workspacesRoute } from "./routes/workspaces.route.js";
import { tasksRoute } from "./routes/tasks.route.js";
import { curriculumRoute } from "./routes/curriculum.route.js";
import { classroomRoute } from "./routes/classroom.route.js";
import { chatRoute } from "./routes/chat.route.js";
import { dashboardRoute } from "./routes/dashboard.route.js";
import { ensureIndexes } from "./db/migrate.js";
import { getDb } from "./db/client.js";

const app = new Hono();

const homepageHtml = readFileSync(
  join(process.cwd(), "src/views/homepage.html"),
  "utf-8"
).replace("{{YEAR}}", String(new Date().getFullYear()));


app.get("/", (c) => {
  return c.html(homepageHtml);
});


app.use("*", corsMiddleware);
app.use("*", logger);

app.route("/health", healthRoute);
app.route("/api/users", usersRoute);
app.route("/api/pitches", pitchesRoute);
app.route("/api/workspaces", workspacesRoute);
app.route("/api/workspaces", chatRoute);
app.route("/api/tasks", tasksRoute);
app.route("/api/curriculum-resources", curriculumRoute);
app.route("/api/classroom-resources", classroomRoute);
app.route("/api/dashboard", dashboardRoute);

app.onError(errorHandler);

// One-time index creation on cold start (idempotent, never runs per request).
(async () => {
  try {
    const db = await getDb();
    await ensureIndexes(db);
  } catch (err) {
    console.error("Startup index creation failed:", err);
  }
})();

const port = env.PORT;
serve({ fetch: app.fetch, port }, () => {
  console.log(`Hono server running on http://localhost:${port}`);
});


export default app;