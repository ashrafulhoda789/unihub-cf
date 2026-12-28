import { Db } from "mongodb";

export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    // pitches — query & sort support
    db.collection("pitches").createIndex({ createdBy: 1, createdAt: -1 }),
    db.collection("pitches").createIndex({ "members.userId": 1, createdAt: -1 }),
    db.collection("pitches").createIndex({ "joinRequests.userId": 1, "joinRequests.status": 1 }),
    db.collection("pitches").createIndex({ workspaceId: 1 }),
    db.collection("pitches").createIndex({ status: 1, createdAt: -1 }),
    db.collection("pitches").createIndex({ category: 1, createdAt: -1 }),
    db.collection("pitches").createIndex({ createdAt: -1 }),
    // workspaces
    db.collection("workspaces").createIndex({ supervisorId: 1 }),
    db.collection("workspaces").createIndex({ "members.userId": 1 }),
    db.collection("workspaces").createIndex({ pitchId: 1 }),
    // tasks
    db.collection("tasks").createIndex({ workspaceId: 1, createdAt: -1 }),
    db.collection("tasks").createIndex({ assignedTo: 1, status: 1 }),
    // curriculum_resources
    db.collection("curriculum_resources").createIndex({
      department: 1,
      semester: 1,
      createdAt: -1,
    }),
    db.collection("curriculum_resources").createIndex({ courseId: 1, uploadedBy: 1 }),
    // classroom_resources
    db.collection("classroom_resources").createIndex({
      department: 1,
      semester: 1,
      classroomCategory: 1,
      createdAt: -1,
    }),
    db.collection("classroom_resources").createIndex({ courseId: 1, uploadedBy: 1 }),
  ]);
}
