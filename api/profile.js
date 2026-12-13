"use strict";

const { getDatabase, isMongoConfigured } = require("../lib/mongodb.js");
const { getSessionUser, sanitizeUserProfile } = require("../lib/auth.js");
const { validateProfileUpdateInput } = require("../auth-utils.js");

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

module.exports = async function handler(request, response) {
  if (!isMongoConfigured()) {
    sendJson(response, 503, { error: "MONGODB_URI is not configured." });
    return;
  }

  const session = getSessionUser(request);
  if (!session) {
    sendJson(response, 401, { error: "Authentication required." });
    return;
  }

  try {
    const db = await getDatabase();
    const collection = db.collection("users");

    if (request.method === "GET") {
      const userDoc = await collection.findOne({ userId: session.userId });
      sendJson(response, 200, { profile: sanitizeUserProfile(userDoc) });
      return;
    }

    if (request.method === "POST" || request.method === "PUT" || request.method === "PATCH") {
      const body = await readJsonBody(request);

      // Allow lightweight timezone-only updates without requiring full profile fields
      if (body && typeof body.preferredTimezone === "string" && Object.keys(body).length === 1) {
        await collection.updateOne(
          { userId: session.userId },
          { $set: { preferredTimezone: body.preferredTimezone.trim(), updatedAt: new Date().toISOString() } }
        );
        const updated = await collection.findOne({ userId: session.userId });
        sendJson(response, 200, { profile: sanitizeUserProfile(updated) });
        return;
      }

      const validation = validateProfileUpdateInput(body);
      if (!validation.valid) {
        sendJson(response, 400, { error: validation.error });
        return;
      }

      const {
        firstName,
        middleName,
        lastName,
        countryCode,
        mobileNumber,
        dateOfBirth
      } = validation.data;

      const duplicateMobile = await collection.findOne(
        { mobileNumber, userId: { $ne: session.userId } },
        { projection: { _id: 1 } }
      );
      if (duplicateMobile) {
        sendJson(response, 409, { error: "Another account is already using this mobile number." });
        return;
      }

      await collection.updateOne(
        { userId: session.userId },
        {
          $set: {
            firstName,
            middleName,
            lastName,
            countryCode,
            mobileNumber,
            dateOfBirth,
            updatedAt: new Date().toISOString()
          }
        }
      );

      const updated = await collection.findOne({ userId: session.userId });
      sendJson(response, 200, { profile: sanitizeUserProfile(updated) });
      return;
    }

    response.writeHead(405, { Allow: "GET, POST, PUT, PATCH" });
    response.end();
  } catch (error) {
    console.error("MongoDB /api/profile error:", error);
    sendJson(response, 500, { error: "Database operation failed." });
  }
};
