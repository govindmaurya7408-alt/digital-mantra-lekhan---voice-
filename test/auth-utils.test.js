"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const authUtils = require("../auth-utils.js");
const authLib = require("../lib/auth.js");
const profileI18n = require("../profile-i18n.js");

test("calculateAge computes exact completed years and rejects future or invalid dates", () => {
  const refDate = new Date(2026, 11, 13); // 13 December 2026
  const exact = authUtils.calculateAge("2006-10-30", refDate);
  assert.equal(exact.valid, true);
  assert.equal(exact.age, 20);

  const beforeBirthday = authUtils.calculateAge("2006-12-20", refDate);
  assert.equal(beforeBirthday.valid, true);
  assert.equal(beforeBirthday.age, 19);

  const future = authUtils.calculateAge("2027-01-01", refDate);
  assert.equal(future.valid, false);
  assert.match(future.error, /future/i);

  const invalid = authUtils.calculateAge("2026-02-30", refDate);
  assert.equal(invalid.valid, false);
});

test("validateMobileNumber defaults to +91 and supports international formats", () => {
  const inValid = authUtils.validateMobileNumber("+91", "9876543210");
  assert.equal(inValid.valid, true);
  assert.equal(inValid.formatted, "+919876543210");

  const inShort = authUtils.validateMobileNumber("+91", "12345");
  assert.equal(inShort.valid, false);

  const intl = authUtils.validateMobileNumber("+44", "7911123456");
  assert.equal(intl.valid, true);
  assert.equal(intl.formatted, "+447911123456");
});

test("validateRegistrationInput validates required fields, passwords, and terms", () => {
  const refDate = new Date(2026, 11, 13);
  const ok = authUtils.validateRegistrationInput({
    firstName: "Govind",
    middleName: "",
    lastName: "Maurya",
    countryCode: "+91",
    mobileNumber: "9876543210",
    email: "Govind@Gmail.com",
    dateOfBirth: "2006-10-30",
    password: "Password123",
    confirmPassword: "Password123",
    acceptTerms: true
  }, refDate);
  assert.equal(ok.valid, true);
  assert.equal(ok.data.email, "govind@gmail.com");
  assert.equal(ok.data.age, 20);

  const mismatch = authUtils.validateRegistrationInput({
    firstName: "Govind",
    lastName: "Maurya",
    countryCode: "+91",
    mobileNumber: "9876543210",
    email: "govind@gmail.com",
    dateOfBirth: "2006-10-30",
    password: "Password123",
    confirmPassword: "Different123",
    acceptTerms: true
  }, refDate);
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.error, /do not match/i);
});

test("scrypt password hashing and HTTP-only session cookies verify securely", () => {
  const hash = authLib.hashPassword("MySecretPass123");
  assert.ok(hash.includes(":"));
  assert.equal(authLib.verifyPassword("MySecretPass123", hash), true);
  assert.equal(authLib.verifyPassword("WrongPass123", hash), false);

  const cookie = authLib.buildSessionCookie({ headers: {} }, "user-123", "test@gmail.com", true);
  assert.match(cookie, /mantra_session=/);
  assert.match(cookie, /HttpOnly/);
  const session = authLib.getSessionUser({ headers: { cookie } });
  assert.equal(session.userId, "user-123");
  assert.equal(session.email, "test@gmail.com");
});

test("auth.html and index (1).html include required registration, profile, and journey sections", () => {
  const authHtml = fs.readFileSync(require.resolve("../auth.html"), "utf8");
  for (const id of [
    "regFirstName", "regMiddleName", "regLastName", "regCountryCode",
    "regMobileNumber", "regEmail", "regDateOfBirth", "regAge",
    "regPassword", "regConfirmPassword", "regAcceptTerms"
  ]) {
    assert.match(authHtml, new RegExp(`id="${id}"`));
  }

  const indexHtml = fs.readFileSync(require.resolve("../index (1).html"), "utf8");
  for (const id of [
    "profileView", "profileForm", "profileJourneySection", "profilePasswordForm",
    "authLink", "profileMenu"
  ]) {
    assert.match(indexHtml, new RegExp(`id="${id}"`));
  }
});

test("profile-i18n covers Hindi, English, and Sanskrit with identical keys", () => {
  const langs = Object.keys(profileI18n.translations).sort();
  assert.deepEqual(langs, ["en", "hi", "sa"]);
  const enKeys = Object.keys(profileI18n.translations.en).sort();
  for (const lang of langs) {
    assert.deepEqual(Object.keys(profileI18n.translations[lang]).sort(), enKeys);
  }
});
