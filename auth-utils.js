"use strict";

(function (root, factory) {
  const utilities = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = utilities;
  } else {
    root.MantraAuthUtils = utilities;
  }
}(typeof globalThis === "object" ? globalThis : this, function () {
  const allowedGenders = new Set(["Male", "Female", "Other", "Prefer not to say"]);

  function calculateAge(value, today = new Date()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
    const [year, month, day] = value.split("-").map(Number);
    const birthDate = new Date(year, month - 1, day);
    if (
      birthDate.getFullYear() !== year ||
      birthDate.getMonth() !== month - 1 ||
      birthDate.getDate() !== day ||
      birthDate > today
    ) return null;

    let age = today.getFullYear() - year;
    if (
      today.getMonth() < month - 1 ||
      (today.getMonth() === month - 1 && today.getDate() < day)
    ) age -= 1;
    return age;
  }

  function normalizeMobile(value) {
    return (value || "").trim().replace(/[\s().-]/g, "");
  }

  function validateSignup(details, today = new Date()) {
    const errors = {};
    const firstName = (details.firstName || "").trim();
    const middleName = (details.middleName || "").trim();
    const lastName = (details.lastName || "").trim();
    const email = (details.email || "").trim();
    const mobileNumber = normalizeMobile(details.mobileNumber);

    if (!firstName || firstName.length > 80) errors.firstName = "Enter a first name of 1–80 characters.";
    if (middleName.length > 80) errors.middleName = "Middle name must be 80 characters or fewer.";
    if (!lastName || lastName.length > 80) errors.lastName = "Enter a last name of 1–80 characters.";
    if (!/^\+?[0-9]{7,15}$/.test(mobileNumber)) errors.mobileNumber = "Enter a valid mobile number with 7–15 digits.";
    if (!allowedGenders.has(details.gender)) errors.gender = "Choose a gender option.";
    if (calculateAge(details.dateOfBirth, today) === null) errors.dateOfBirth = "Enter a valid date of birth that is not in the future.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
    if ((details.password || "").length < 8) errors.password = "Use a password with at least 8 characters.";
    if (details.password !== details.confirmPassword) errors.confirmPassword = "Passwords do not match.";

    return {
      errors,
      values: { firstName, middleName, lastName, mobileNumber, email: email.toLowerCase() }
    };
  }

  return { calculateAge, normalizeMobile, validateSignup };
}));
