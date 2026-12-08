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
      if (raw.length > 256 * 1024) {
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
    const collection = db.collection("user_streaks");

    if (request.method === "GET") {
      const userId = resolveUserId(request);
      const streak = await collection.findOne({ userId }, { projection: { _id: 0 } });
      sendJson(response, 200, { streak: streak || null });
      return;
    }

    if (request.method === "POST" || request.method === "PUT" || request.method === "PATCH") {
      const body = await readJsonBody(request);
      const userId = resolveUserId(request, body);
      const now = new Date().toISOString();

      const streak = {
        userId,
        currentStreak: Number.isFinite(body.currentStreak) ? body.currentStreak : 0,
        longestStreak: Number.isFinite(body.longestStreak) ? body.longestStreak : 0,
        totalLines: Number.isFinite(body.totalLines) ? body.totalLines : 0,
        coins: Number.isFinite(body.coins) ? body.coins : 0,
        completedDays: Array.isArray(body.completedDays) ? body.completedDays : [],
        achievements: Array.isArray(body.achievements) ? body.achievements : [],
        dailyRecords: body.dailyRecords && typeof body.dailyRecords === "object" ? body.dailyRecords : {},
        updatedAt: now
      };

      await collection.updateOne(
        { userId },
        { $set: streak },
        { upsert: true }
      );
      sendJson(response, 200, { streak });
      return;
    }

    response.writeHead(405, { Allow: "GET, POST, PUT, PATCH" });
    response.end();
  } catch (error) {
    console.error("MongoDB /api/streaks error:", error);
    sendJson(response, 500, { error: "Database operation failed." });
  }
};
