import { MongoClient, ServerApiVersion, type Db } from "mongodb";
import { env } from "../config/env.js";

const uri = env.MONGO_DB_URI;
const dbName = env.DB_NAME;

let client: MongoClient | null = null;
let db: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export async function getDb(): Promise<Db> {
  if (db) return db;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const c = new MongoClient(uri!, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 60000,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      monitorCommands: false,
    });
    await c.connect();
    client = c;
    db = c.db(dbName);
    connectPromise = null;
    return db;
  })();

  return connectPromise;
}

export async function closeDb(): Promise<void> {
  // Intended for explicit shutdown only. Not invoked per request so that
  // serverless warm invocations keep the cached client/db for reuse.
  if (client) {
    await client.close();
    client = null;
    db = null;
    connectPromise = null;
  }
}
