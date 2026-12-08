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
      if (raw.length > 1024 * 1024) {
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
    const collection = db.collection("mantra_pages");

    if (request.method === "GET") {
      const userId = resolveUserId(request);
      const pages = await collection
        .find({ userId }, { projection: { _id: 0 } })
        .sort({ updatedAt: -1 })
        .toArray();
      sendJson(response, 200, { pages });
      return;
    }

    if (request.method === "POST" || request.method === "PUT" || request.method === "PATCH") {
      const body = await readJsonBody(request);
      if (!body || typeof body.id !== "string" || !body.id.trim()) {
        sendJson(response, 400, { error: "Page id is required." });
        return;
      }
      const userId = resolveUserId(request, body);
      const now = new Date().toISOString();
      const page = {
        id: body.id.trim(),
        userId,
        title: typeof body.title === "string" ? body.title.trim().slice(0, 80) : "",
        pageNumber: Number.isInteger(body.pageNumber) ? body.pageNumber : 1,
        mantraId: typeof body.mantraId === "string" ? body.mantraId : "gayatri",
        customMantra: typeof body.customMantra === "string" ? body.customMantra.slice(0, 500) : "",
        language: typeof body.language === "string" ? body.language : "hi",
        lines: Array.isArray(body.lines) ? body.lines.slice(0, 30).map(line => String(line || "")) : Array(30).fill(""),
        localTimezone: typeof body.localTimezone === "string" ? body.localTimezone : "",
        createdAt: typeof body.createdAt === "string" ? body.createdAt : now,
        updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : now
      };
      await collection.updateOne(
        { userId, id: page.id },
        { $set: page },
        { upsert: true }
      );
      sendJson(response, 200, { page });
      return;
    }

    if (request.method === "DELETE") {
      const url = new URL(request.url, "http://localhost");
      const id = url.searchParams.get("id");
      const userId = resolveUserId(request);
      if (!id) {
        sendJson(response, 400, { error: "Page id is required." });
        return;
      }
      await collection.deleteOne({ userId, id });
      sendJson(response, 200, { deleted: true, id });
      return;
    }

    response.writeHead(405, { Allow: "GET, POST, PUT, PATCH, DELETE" });
    response.end();
  } catch (error) {
    console.error("MongoDB /api/pages error:", error);
    sendJson(response, 500, { error: "Database operation failed." });
  }
};
