Refactor the entire `unihub-cf` backend (Hono + @hono/node-server + MongoDB `unihub_db` + TypeScript, npm) into a clean, modular architecture and fix all TypeScript errors.

Target folder structure:
src/
├── index.ts
├── config/env.ts
├── db/client.ts
├── middleware/
│   ├── cors.ts
│   ├── error-handler.ts
│   └── logger.ts
├── validators/
│   ├── common.ts
│   ├── users.validator.ts
│   ├── pitches.validator.ts
│   ├── tasks.validator.ts
│   ├── curriculum.validator.ts
│   └── classroom.validator.ts
├── types/domain.ts
├── services/
│   ├── pitches.service.ts
│   └── tasks.service.ts
└── routes/
    ├── health.route.ts
    ├── users.route.ts
    ├── pitches.route.ts
    ├── workspaces.route.ts
    ├── tasks.route.ts
    ├── curriculum.route.ts
    └── classroom.route.ts

Requirements:
1. Create `src/validators/common.ts` with `HttpError`, `assertObjectId(id, label)`, `readJsonBody<T>(c)` (handling unknown `c.req.json()` safely so destructuring never produces TS errors), and `parsePagination()`.
2. Create typed validators for users, pitches, tasks, curriculum, and classroom in `src/validators/*.validator.ts`, matching all existing required fields, status enums, and `ObjectId` checks.
3. Create `src/middleware/cors.ts`, `src/middleware/logger.ts`, and `src/middleware/error-handler.ts` (mapping `HttpError` to its status/payload and returning clean JSON for unexpected errors).
4. Move MongoDB singleton (`MONGO_DB_URI`, `unihub_db`) to `src/db/client.ts` and env parsing to `src/config/env.ts`.
5. Keep all route handlers in `src/routes/*.route.ts` thin, preserving exact URLs, query params, HTTP status codes, and response shapes for the Next.js frontend. Ensure `DELETE /api/curriculum-resources/:id` validates `ObjectId`.
6. Mount all routes and middleware in `src/index.ts`.
7. Run `npm run typecheck` (`tsc --noEmit`) and fix any remaining TypeScript errors until it exits with 0.