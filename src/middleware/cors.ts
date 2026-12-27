import { cors } from "hono/cors";
import { env } from "../config/env.js";

const allowedOrigins = [
  env.CLIENT_URL,
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]
  .filter(Boolean)
  .map((url) => url.replace(/\/+$/, ""));

export const corsMiddleware = cors({
  origin: (origin) => {
    if (!origin) return allowedOrigins[0] || "*";
    const normalized = origin.replace(/\/+$/, "");
    return allowedOrigins.includes(normalized) ? origin : allowedOrigins[0];
  },
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization", "X-User-Id", "X-Internal-Secret"],
  credentials: true,
});