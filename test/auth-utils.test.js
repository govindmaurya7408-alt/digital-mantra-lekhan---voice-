"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { calculateAge, normalizeMobile, validateSignup } = require("../auth-utils.js");
const { isPublicSupabaseKey } = require("../auth-config-utils.js");
const profileTranslations = require("../profile-i18n.js");
const authTranslations = require("../auth-i18n.js");

test("calculateAge respects birthdays and rejects invalid or future dates", () => {
  const today = new Date(2026, 11, 1);
  assert.equal(calculateAge("2008-12-01", today), 18);
  assert.equal(calculateAge("2008-12-02", today), 17);
  assert.equal(calculateAge("2027-01-01", today), null);
  assert.equal(calculateAge("2026-02-30", today), null);
});

test("signup validation normalizes profile input and rejects mismatched credentials", () => {
  const result = validateSignup({
    firstName: "  Mira ",
    middleName: "",
    lastName: "Sharma",
    mobileNumber: "+91 (98765) 43210",
    gender: "Female",
    dateOfBirth: "1998-05-04",
    email: "MIRA@example.com",
    password: "securepass1",
    confirmPassword: "different1"
  }, new Date(2026, 11, 1));

  assert.equal(result.values.firstName, "Mira");
  assert.equal(result.values.mobileNumber, "+919876543210");
  assert.equal(result.values.email, "mira@example.com");
  assert.equal(result.errors.confirmPassword, "Passwords do not match.");
  assert.equal(normalizeMobile(" 98765-43210 "), "9876543210");
});

test("Supabase config accepts only public anon or publishable keys", () => {
  const anonPayload = Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url");
  const servicePayload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  assert.equal(isPublicSupabaseKey(`header.${anonPayload}.signature`), true);
  assert.equal(isPublicSupabaseKey("sb_publishable_example123"), true);
  assert.equal(isPublicSupabaseKey(`header.${servicePayload}.signature`), false);
  assert.equal(isPublicSupabaseKey("sb_secret_example123"), false);
});

test("profile translations cover every named site language", () => {
  const supportedLanguages = [
    "en", "hi", "sa", "bn", "as", "gu", "mr", "pa", "or", "ta", "te", "kn",
    "ml", "ur", "ks", "kok", "sd", "doi", "mai", "mni", "brx", "sat", "ne"
  ];
  const expectedKeys = Object.keys(profileTranslations.en).sort();

  assert.deepEqual(Object.keys(profileTranslations).sort(), supportedLanguages.sort());
  for (const language of supportedLanguages) {
    assert.deepEqual(Object.keys(profileTranslations[language]).sort(), expectedKeys);
  }
});

test("authentication translations cover every named site language", () => {
  const expectedLanguages = Object.keys(profileTranslations).sort();
  const expectedKeys = Object.keys(authTranslations.en).sort();

  assert.deepEqual(Object.keys(authTranslations).sort(), expectedLanguages);
  for (const language of expectedLanguages) {
    assert.deepEqual(Object.keys(authTranslations[language]).sort(), expectedKeys);
  }
});

test("authentication page only references available localized strings", () => {
  const html = fs.readFileSync(require.resolve("../auth.html"), "utf8");
  const keys = [...html.matchAll(/data-auth-i18n(?:-placeholder|-aria)?="([^"]+)"/g)]
    .map(match => match[1]);

  for (const language of Object.keys(authTranslations)) {
    const availableKeys = new Set([
      ...Object.keys(authTranslations[language]),
      ...Object.keys(profileTranslations[language])
    ]);
    for (const key of keys) {
      assert.ok(availableKeys.has(key), `${language} is missing the ${key} translation`);
    }
  }
});
