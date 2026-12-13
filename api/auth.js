"use strict";

const crypto = require("node:crypto");
const { getDatabase, isMongoConfigured } = require("../lib/mongodb.js");
const {
  hashPassword,
  verifyPassword,
  getSessionUser,
  buildSessionCookie,
  buildLogoutCookie,
  hashResetToken,
  sanitizeUserProfile
} = require("../lib/auth.js");
const {
  normalizeEmail,
  isValidEmail,
  evaluatePasswordStrength,
  validateRegistrationInput
} = require("../auth-utils.js");

function sendJson(response, statusCode, payload, extraHeaders = {}) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders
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

  const url = new URL(request.url, "http://localhost");
  const action = url.searchParams.get("action") || "session";

  try {
    const db = await getDatabase();
    const users = db.collection("users");

    if (request.method === "GET" && action === "session") {
      const session = getSessionUser(request);
      if (!session) {
        sendJson(response, 200, { authenticated: false, user: null });
        return;
      }
      const userDoc = await users.findOne({ userId: session.userId });
      if (!userDoc) {
        sendJson(response, 200, { authenticated: false, user: null }, {
          "Set-Cookie": buildLogoutCookie(request)
        });
        return;
      }
      sendJson(response, 200, {
        authenticated: true,
        user: sanitizeUserProfile(userDoc)
      });
      return;
    }

    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "GET, POST" });
      response.end();
      return;
    }

    const body = await readJsonBody(request);

    if (action === "register") {
      const validation = validateRegistrationInput(body);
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
        email,
        dateOfBirth,
        password
      } = validation.data;

      const existingEmail = await users.findOne({ email }, { projection: { _id: 1 } });
      if (existingEmail) {
        sendJson(response, 409, { error: "An account with this email address already exists. Please log in instead." });
        return;
      }

      const existingMobile = await users.findOne({ mobileNumber }, { projection: { _id: 1 } });
      if (existingMobile) {
        sendJson(response, 409, { error: "An account with this mobile number already exists." });
        return;
      }

      const userId = crypto.randomUUID();
      const now = new Date().toISOString();
      const userDoc = {
        userId,
        firstName,
        middleName,
        lastName,
        countryCode,
        mobileNumber,
        email,
        dateOfBirth,
        passwordHash: hashPassword(password),
        preferredTimezone: "",
        createdAt: now,
        updatedAt: now
      };

      await users.insertOne(userDoc);
      const cookie = buildSessionCookie(request, userId, email, true);
      sendJson(response, 201, {
        authenticated: true,
        user: sanitizeUserProfile(userDoc)
      }, { "Set-Cookie": cookie });
      return;
    }

    if (action === "login") {
      const email = normalizeEmail(body.email);
      const password = typeof body.password === "string" ? body.password : "";
      const rememberMe = Boolean(body.rememberMe);

      if (!isValidEmail(email) || !password) {
        sendJson(response, 400, { error: "Please enter both your email address and password." });
        return;
      }

      const userDoc = await users.findOne({ email });
      if (!userDoc || !userDoc.passwordHash || !verifyPassword(password, userDoc.passwordHash)) {
        sendJson(response, 401, { error: "Incorrect email address or password." });
        return;
      }

      const cookie = buildSessionCookie(request, userDoc.userId, userDoc.email, rememberMe);
      sendJson(response, 200, {
        authenticated: true,
        user: sanitizeUserProfile(userDoc)
      }, { "Set-Cookie": cookie });
      return;
    }

    if (action === "logout") {
      sendJson(response, 200, { authenticated: false, user: null }, {
        "Set-Cookie": buildLogoutCookie(request)
      });
      return;
    }

    if (action === "change-password") {
      const session = getSessionUser(request);
      if (!session) {
        sendJson(response, 401, { error: "Please log in to change your password." });
        return;
      }

      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

      if (!currentPassword) {
        sendJson(response, 400, { error: "Please enter your current password." });
        return;
      }
      const strength = evaluatePasswordStrength(newPassword);
      if (!strength.valid) {
        sendJson(response, 400, { error: strength.error });
        return;
      }
      if (newPassword !== confirmPassword) {
        sendJson(response, 400, { error: "New password and confirm password do not match." });
        return;
      }

      const userDoc = await users.findOne({ userId: session.userId });
      if (!userDoc || !verifyPassword(currentPassword, userDoc.passwordHash)) {
        sendJson(response, 401, { error: "Your current password is incorrect." });
        return;
      }

      await users.updateOne(
        { userId: session.userId },
        { $set: { passwordHash: hashPassword(newPassword), updatedAt: new Date().toISOString() } }
      );

      sendJson(response, 200, { updated: true, message: "Your password has been updated securely." });
      return;
    }

    if (action === "forgot-password") {
      const email = normalizeEmail(body.email);
      if (!isValidEmail(email)) {
        sendJson(response, 400, { error: "Please enter a valid email address." });
        return;
      }

      const userDoc = await users.findOne({ email }, { projection: { userId: 1, email: 1 } });
      if (!userDoc) {
        // Do not reveal whether an email exists
        sendJson(response, 200, {
          requested: true,
          message: "If an account exists for that email, password reset instructions are ready."
        });
        return;
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await db.collection("password_resets").deleteMany({ userId: userDoc.userId });
      await db.collection("password_resets").insertOne({
        userId: userDoc.userId,
        email: userDoc.email,
        tokenHash,
        expiresAt,
        createdAt: new Date()
      });

      const baseOrigin = request.headers && request.headers.host
        ? `${request.headers["x-forwarded-proto"] || "http"}://${request.headers.host}`
        : "";
      const resetLink = `${baseOrigin}/auth.html?mode=reset&token=${rawToken}`;

      sendJson(response, 200, {
        requested: true,
        message: "Password reset link generated (valid for 15 minutes).",
        resetLink
      });
      return;
    }

    if (action === "reset-password") {
      const token = typeof body.token === "string" ? body.token.trim() : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

      if (!token) {
        sendJson(response, 400, { error: "Reset token is missing or invalid." });
        return;
      }
      const strength = evaluatePasswordStrength(newPassword);
      if (!strength.valid) {
        sendJson(response, 400, { error: strength.error });
        return;
      }
      if (newPassword !== confirmPassword) {
        sendJson(response, 400, { error: "New password and confirm password do not match." });
        return;
      }

      const tokenHash = hashResetToken(token);
      const resetDoc = await db.collection("password_resets").findOne({ tokenHash });
      if (!resetDoc || new Date(resetDoc.expiresAt).getTime() < Date.now()) {
        sendJson(response, 400, { error: "This reset link has expired or is invalid. Please request a new one." });
        return;
      }

      await users.updateOne(
        { userId: resetDoc.userId },
        { $set: { passwordHash: hashPassword(newPassword), updatedAt: new Date().toISOString() } }
      );
      await db.collection("password_resets").deleteMany({ userId: resetDoc.userId });

      sendJson(response, 200, {
        reset: true,
        message: "Your password has been reset. You can now log in with your new password."
      });
      return;
    }

    sendJson(response, 400, { error: "Unknown auth action." });
  } catch (error) {
    console.error("MongoDB /api/auth error:", error);
    sendJson(response, 500, { error: "Authentication service failed. Please try again." });
  }
};
