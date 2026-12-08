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
    const collection = db.collection("custom_mantras");

    if (request.method === "GET") {
      const userId = resolveUserId(request);
      const records = await collection
        .find({ userId }, { projection: { _id: 0, mantra: 1, createdAt: 1 } })
        .sort({ createdAt: 1 })
        .toArray();
      sendJson(response, 200, { mantras: records.map(record => record.mantra) });
      return;
    }

    if (request.method === "POST") {
      const body = await readJsonBody(request);
      const userId = resolveUserId(request, body);
      const mantra = typeof body.mantra === "string" ? body.mantra.trim() : "";
      if (!mantra || mantra.length > 500) {
        sendJson(response, 400, { error: "A valid mantra (1-500 chars) is required." });
        return;
      }
      const existing = await collection.findOne({ userId, mantra });
      if (existing) {
        sendJson(response, 200, { mantra, alreadyExists: true });
        return;
      }
      await collection.insertOne({ userId, mantra, createdAt: new Date().toISOString() });
      sendJson(response, 201, { mantra });
      return;
    }

    response.writeHead(405, { Allow: "GET, POST" });
    response.end();
  } catch (error) {
    console.error("MongoDB /api/custom-mantras error:", error);
    sendJson(response, 500, { error: "Database operation failed." });
  }
};
