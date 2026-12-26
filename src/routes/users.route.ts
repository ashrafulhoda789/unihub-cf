import { Hono, type Context } from "hono";
import { ObjectId } from "mongodb";
import { HttpError } from "../validators/common.js";
import { readJsonBody } from "../validators/common.js";
import { parsePatchUserBody } from "../validators/users.validator.js";
import { getDb } from "../db/client.js";

export const usersRoute = new Hono();

usersRoute.get("/", async (c: Context) => {
  const db = await getDb();
  const usersCollection = db.collection("user");
  const data = await usersCollection.find().toArray();
  return c.json(data);
});

usersRoute.patch("/", async (c: Context) => {
  const body = await readJsonBody<Record<string, unknown>>(c);
  const { userId, name, email, avatar, image } = parsePatchUserBody(body);

  const updateData: Record<string, unknown> = {};
  if (name) updateData.name = name;
  if (email) updateData.email = email;

  const imageUrl = avatar || image;
  if (imageUrl) updateData.image = imageUrl;

  if (Object.keys(updateData).length === 0) {
    throw new HttpError("No profile data provided to update", 400, {
      success: false,
      message: "No profile data provided to update",
    });
  }

  updateData.updatedAt = new Date();

  const db = await getDb();
  const usersCollection = db.collection("user");

  const result = await usersCollection.updateOne(
    { _id: new ObjectId(userId) },
    { $set: updateData }
  );

  if (result.matchedCount === 0) {
    throw new HttpError("User not found", 404, { success: false, message: "User not found" });
  }

  return c.json({ success: true, message: "Profile updated successfully!" });
});
