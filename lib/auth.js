"use strict";

const crypto = require("node:crypto");

const SESSION_COOKIE_NAME = "mantra_session";
const REMEMBER_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const seed = process.env.MONGODB_URI || "local-mantra-lekhan-dev-secret";
  return crypto.createHash("sha256").update(`mantra-session:${seed}`).digest("hex");
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string" || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, "hex");
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function signTokenPayload(payloadObject) {
  const payload = Buffer.from(JSON.stringify(payloadObject), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifySignedToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed || !parsed.userId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== "string" || !cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch (error) {
      cookies[key] = val;
    }
  }
  return cookies;
}

function getSessionUser(request) {
  const cookies = parseCookies(request.headers && request.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  return verifySignedToken(rawToken);
}

function buildSessionCookie(request, userId, email, rememberMe) {
  const ttlSeconds = rememberMe ? REMEMBER_MAX_AGE_SECONDS : 24 * 60 * 60;
  const token = signTokenPayload({
    userId,
    email,
    exp: Date.now() + ttlSeconds * 1000
  });
  const isSecure = Boolean(
    request.headers && (
      request.headers["x-forwarded-proto"] === "https"
      || process.env.NODE_ENV === "production"
    )
  );
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax"
  ];
  if (rememberMe) {
    parts.push(`Max-Age=${REMEMBER_MAX_AGE_SECONDS}`);
  }
  if (isSecure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function buildLogoutCookie(request) {
  const isSecure = Boolean(
    request.headers && (
      request.headers["x-forwarded-proto"] === "https"
      || process.env.NODE_ENV === "production"
    )
  );
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ];
  if (isSecure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function sanitizeUserProfile(userDoc) {
  if (!userDoc) return null;
  return {
    userId: userDoc.userId,
    firstName: userDoc.firstName || "",
    middleName: userDoc.middleName || "",
    lastName: userDoc.lastName || "",
    countryCode: userDoc.countryCode || "+91",
    mobileNumber: userDoc.mobileNumber || "",
    email: userDoc.email || "",
    dateOfBirth: userDoc.dateOfBirth || "",
    preferredTimezone: userDoc.preferredTimezone || "",
    createdAt: userDoc.createdAt || "",
    updatedAt: userDoc.updatedAt || ""
  };
}

module.exports = {
  SESSION_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  getSessionUser,
  buildSessionCookie,
  buildLogoutCookie,
  hashResetToken,
  sanitizeUserProfile
};
