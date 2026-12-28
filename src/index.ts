import { Hono } from "hono";
import { serve } from "@hono/node-server";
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

const app = new Hono();


app.get("/", (c) => {
  return c.html(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#0f172a" />
  <meta name="description" content="UniHub API - Backend infrastructure powering the UniHub platform." />
  <title>UniHub API | Backend Services</title>

  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }

    nav {
      height: 76px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 8%;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 11px;
      font-size: 22px;
      font-weight: 750;
      letter-spacing: -0.8px;
    }

    .logo {
      width: 38px;
      height: 38px;
      background: #0f172a;
      color: white;
      border-radius: 10px;
      display: grid;
      place-items: center;
      font-size: 19px;
    }

    .nav-label {
      color: #64748b;
      font-size: 13px;
      font-weight: 600;
    }

    main {
      width: min(100% - 40px, 1050px);
      margin: 75px auto;
      flex: 1;
    }

    .hero {
      text-align: center;
      margin-bottom: 55px;
    }

    .status {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      padding: 8px 14px;
      border: 1px solid #bbf7d0;
      background: #f0fdf4;
      color: #15803d;
      border-radius: 30px;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 25px;
    }

    .dot {
      width: 8px;
      height: 8px;
      background: #16a34a;
      border-radius: 50%;
    }

    h1 {
      font-size: clamp(38px, 6vw, 58px);
      letter-spacing: -2.8px;
      line-height: 1.12;
      margin-bottom: 20px;
    }

    .hero p {
      max-width: 570px;
      margin: auto;
      color: #64748b;
      font-size: 16px;
      line-height: 1.8;
    }

    .section-heading {
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 20px;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 15px;
    }

    .card {
      background: white;
      border: 1px solid #e2e8f0;
      border-radius: 13px;
      padding: 22px;
      transition: border-color .2s, transform .2s;
    }

    .card:hover {
      border-color: #94a3b8;
      transform: translateY(-2px);
    }

    .card-icon {
      width: 38px;
      height: 38px;
      border-radius: 9px;
      background: #f1f5f9;
      display: grid;
      place-items: center;
      margin-bottom: 17px;
      font-size: 18px;
    }

    .card h3 {
      font-size: 15px;
      margin-bottom: 8px;
    }

    .card p {
      font-size: 12px;
      color: #64748b;
      line-height: 1.6;
      margin-bottom: 14px;
    }

    .endpoint {
      display: inline-block;
      background: #f1f5f9;
      color: #334155;
      padding: 5px 8px;
      border-radius: 5px;
      font-size: 11px;
      font-family: monospace;
    }

    .info {
      margin-top: 30px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 13px;
      padding: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
    }

    .info h3 {
      font-size: 15px;
      margin-bottom: 7px;
    }

    .info p {
      color: #64748b;
      font-size: 13px;
      line-height: 1.6;
    }

    .health-link {
      text-decoration: none;
      white-space: nowrap;
      background: #0f172a;
      color: white;
      padding: 11px 16px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 650;
    }

    footer {
      border-top: 1px solid #e2e8f0;
      background: white;
      padding: 23px 8%;
      display: flex;
      justify-content: space-between;
      gap: 15px;
      color: #64748b;
      font-size: 12px;
    }

    @media (max-width: 700px) {
      nav {
        padding: 0 20px;
      }

      main {
        margin: 55px auto;
      }

      .grid {
        grid-template-columns: repeat(2, 1fr);
      }

      .info {
        align-items: flex-start;
        flex-direction: column;
      }

      footer {
        padding: 20px;
        flex-direction: column;
      }
    }

    @media (max-width: 430px) {
      .grid {
        grid-template-columns: 1fr;
      }

      h1 {
        letter-spacing: -1.5px;
      }
    }
  </style>
</head>

<body>
  <nav>
    <div class="brand">
      <div class="logo">U</div>
      UniHub
    </div>
    <span class="nav-label">API INFRASTRUCTURE</span>
  </nav>

  <main>
    <section class="hero">
      <div class="status">
        <span class="dot"></span>
        API SERVICES OPERATIONAL
      </div>

      <h1>Powering the<br />UniHub Platform.</h1>

      <p>
        Welcome to the UniHub API infrastructure.
        Our backend services power workspaces, collaboration,
        learning resources, tasks, and communication.
      </p>
    </section>

    <section>
      <h2 class="section-heading">Available API Services</h2>

      <div class="grid">
        <div class="card">
          <div class="card-icon">👤</div>
          <h3>User Management</h3>
          <p>Account management and user-related operations.</p>
          <span class="endpoint">/api/users</span>
        </div>

        <div class="card">
          <div class="card-icon">💡</div>
          <h3>Pitches</h3>
          <p>Manage ideas, pitches, and related resources.</p>
          <span class="endpoint">/api/pitches</span>
        </div>

        <div class="card">
          <div class="card-icon">🏢</div>
          <h3>Workspaces</h3>
          <p>Workspace management and collaboration.</p>
          <span class="endpoint">/api/workspaces</span>
        </div>

        <div class="card">
          <div class="card-icon">✓</div>
          <h3>Task Management</h3>
          <p>Task-related operations and workflows.</p>
          <span class="endpoint">/api/tasks</span>
        </div>

        <div class="card">
          <div class="card-icon">📚</div>
          <h3>Curriculum Resources</h3>
          <p>Learning materials and curriculum resources.</p>
          <span class="endpoint">/api/curriculum-resources</span>
        </div>

        <div class="card">
          <div class="card-icon">🎓</div>
          <h3>Classroom Resources</h3>
          <p>Educational resources and classroom operations.</p>
          <span class="endpoint">/api/classroom-resources</span>
        </div>
      </div>
    </section>

    <section class="info">
      <div>
        <h3>API Health Check</h3>
        <p>Check the availability of the UniHub backend service.</p>
      </div>

      <a class="health-link" href="/health">Check API Status →</a>
    </section>
  </main>

  <footer>
    <span>© ${new Date().getFullYear()} UniHub. All rights reserved.</span>
    <span>Built with Hono & MongoDB</span>
  </footer>
</body>
</html>`);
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

app.onError(errorHandler);

const port = env.PORT;
serve({ fetch: app.fetch, port }, () => {
  console.log(`Hono server running on http://localhost:${port}`);
});


export default app;