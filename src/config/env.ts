import { config } from "dotenv";

config();

export const env = {
  PORT: Number(process.env.PORT) || 8000,
  MONGO_DB_URI: process.env.MONGO_DB_URI,
  DB_NAME: process.env.DB_NAME,
  CLIENT_URL: process.env.CLIENT_URL || "*",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  INTERNAL_API_SECRET: process.env.INTERNAL_API_SECRET,
};

if (!env.MONGO_DB_URI) {
  throw new Error("MONGO_DB_URI is missing in environment variables");
}
