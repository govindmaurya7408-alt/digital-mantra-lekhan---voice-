"use strict";

const { getDatabase, isMongoConfigured } = require("../lib/mongodb.js");

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    if (request.body && typeof request.body === "object") {
      resolve(request.body);
      return;
    }
    let raw = "";
    request.on("data", chunk => {
      raw += chunk;
      if (raw.length > 64 * 1024) {
        reject(new Error("Request body too large."));
      }
    });
    request.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });
    request.on("error", reject);
  });
}

function resolveUserId(request, body) {
  const url = new URL(request.url, "http://localhost");
  const candidate = (body && body.userId)
    || url.searchParams.get("userId")
    || request.headers["x-user-id"]
    || "default";
  return String(candidate).trim() || "default";
}

module.exports = async function handler(request, response) {
  if (!isMongoConfigured()) {
    sendJson(response, 503, { error: "MONGODB_URI is not configured." });
    return;
  }

  try {
    const db = await getDatabase();
    const collection = db.collection("users");

    if (request.method === "GET") {
      const userId = resolveUserId(request);
      const profile = await collection.findOne({ userId }, { projection: { _id: 0 } });
      sendJson(response, 200, { profile: profile || null });
      return;
    }

    if (request.method === "POST" || request.method === "PUT" || request.method === "PATCH") {
      const body = await readJsonBody(request);
      const userId = resolveUserId(request, body);
      const now = new Date().toISOString();
      const existing = await collection.findOne({ userId });

      const updateFields = {
        userId,
        firstName: typeof body.firstName === "string" ? body.firstName.trim().slice(0, 80) : (existing?.firstName || ""),
        middleName: typeof body.middleName === "string" ? body.middleName.trim().slice(0, 80) : (existing?.middleName || ""),
        lastName: typeof body.lastName === "string" ? body.lastName.trim().slice(0, 80) : (existing?.lastName || ""),
        mobileNumber: typeof body.mobileNumber === "string" ? body.mobileNumber.trim().slice(0, 24) : (existing?.mobileNumber || ""),
        gender: typeof body.gender === "string" ? body.gender.trim() : (existing?.gender || ""),
        dateOfBirth: typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : (existing?.dateOfBirth || ""),
        preferredTimezone: typeof body.preferredTimezone === "string" ? body.preferredTimezone.trim() : (existing?.preferredTimezone || ""),
        updatedAt: now
      };
      if (typeof body.email === "string" && body.email.trim()) {
        updateFields.email = body.email.trim().toLowerCase();
      }
      if (!existing) {
        updateFields.createdAt = now;
      }

      await collection.updateOne(
        { userId },
        { $set: updateFields },
        { upsert: true }
      );
      const profile = await collection.findOne({ userId }, { projection: { _id: 0 } });
      sendJson(response, 200, { profile });
      return;
    }

    response.writeHead(405, { Allow: "GET, POST, PUT, PATCH" });
    response.end();
  } catch (error) {
    console.error("MongoDB /api/profile error:", error);
    sendJson(response, 500, { error: "Database operation failed." });
  }
};
