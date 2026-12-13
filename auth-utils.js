(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.MantraAuthUtils = api;
}(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const COUNTRY_CODES = [
    { code: "+91", label: "India (+91)", minDigits: 10, maxDigits: 10 },
    { code: "+1", label: "USA / Canada (+1)", minDigits: 10, maxDigits: 10 },
    { code: "+44", label: "UK (+44)", minDigits: 10, maxDigits: 11 },
    { code: "+61", label: "Australia (+61)", minDigits: 9, maxDigits: 9 },
    { code: "+971", label: "UAE (+971)", minDigits: 9, maxDigits: 9 },
    { code: "+65", label: "Singapore (+65)", minDigits: 8, maxDigits: 8 },
    { code: "+977", label: "Nepal (+977)", minDigits: 10, maxDigits: 10 },
    { code: "OTHER", label: "Other International", minDigits: 6, maxDigits: 15 }
  ];

  function normalizeEmail(email) {
    return typeof email === "string" ? email.trim().toLowerCase() : "";
  }

  function isValidEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized || normalized.length > 254) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
  }

  function parseIsoDate(dateString) {
    if (typeof dateString !== "string") return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year
      || date.getUTCMonth() !== month - 1
      || date.getUTCDate() !== day
    ) {
      return null;
    }
    return { year, month, day };
  }

  function calculateAge(dateOfBirth, referenceDate = new Date()) {
    const dob = parseIsoDate(dateOfBirth);
    if (!dob) {
      return { valid: false, age: null, error: "Please enter a valid date of birth." };
    }
    const refYear = referenceDate.getFullYear();
    const refMonth = referenceDate.getMonth() + 1;
    const refDay = referenceDate.getDate();

    if (
      dob.year > refYear
      || (dob.year === refYear && dob.month > refMonth)
      || (dob.year === refYear && dob.month === refMonth && dob.day > refDay)
    ) {
      return { valid: false, age: null, error: "Date of birth cannot be in the future." };
    }

    let age = refYear - dob.year;
    if (refMonth < dob.month || (refMonth === dob.month && refDay < dob.day)) {
      age -= 1;
    }

    if (age < 0 || age > 130) {
      return { valid: false, age: null, error: "Please enter a valid date of birth." };
    }

    return { valid: true, age, error: "" };
  }

  function validateMobileNumber(countryCode, rawNumber) {
    const code = typeof countryCode === "string" && countryCode.trim() ? countryCode.trim() : "+91";
    const digits = typeof rawNumber === "string" ? rawNumber.replace(/\D/g, "") : "";
    const rule = COUNTRY_CODES.find(item => item.code === code) || COUNTRY_CODES[COUNTRY_CODES.length - 1];

    if (!digits) {
      return { valid: false, formatted: "", error: "Mobile number is required." };
    }
    if (digits.length < rule.minDigits || digits.length > rule.maxDigits) {
      const rangeText = rule.minDigits === rule.maxDigits
        ? `${rule.minDigits} digits`
        : `${rule.minDigits}-${rule.maxDigits} digits`;
      return {
        valid: false,
        formatted: "",
        error: `Please enter a valid ${rangeText} mobile number for ${rule.label}.`
      };
    }
    const prefix = code === "OTHER" ? "+" : code;
    return { valid: true, formatted: `${prefix}${digits}`, error: "" };
  }

  function evaluatePasswordStrength(password) {
    if (typeof password !== "string" || !password) {
      return { valid: false, score: 0, label: "", error: "Password is required." };
    }
    if (password.length < 8) {
      return {
        valid: false,
        score: 1,
        label: "Too short",
        error: "Password must be at least 8 characters long."
      };
    }
    let score = 1;
    if (password.length >= 10) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    const labels = ["Weak", "Weak", "Fair", "Good", "Strong", "Very strong"];
    return { valid: true, score, label: labels[score] || "Good", error: "" };
  }

  function validateRegistrationInput(input, referenceDate = new Date()) {
    const firstName = typeof input.firstName === "string" ? input.firstName.trim() : "";
    const middleName = typeof input.middleName === "string" ? input.middleName.trim() : "";
    const lastName = typeof input.lastName === "string" ? input.lastName.trim() : "";
    const email = normalizeEmail(input.email);
    const password = typeof input.password === "string" ? input.password : "";
    const confirmPassword = typeof input.confirmPassword === "string" ? input.confirmPassword : "";
    const acceptTerms = Boolean(input.acceptTerms);

    if (!firstName) return { valid: false, error: "First name is required." };
    if (!lastName) return { valid: false, error: "Last name is required." };

    const mobile = validateMobileNumber(input.countryCode || "+91", input.mobileNumber);
    if (!mobile.valid) return { valid: false, error: mobile.error };

    if (!isValidEmail(email)) return { valid: false, error: "Please enter a valid Gmail or email address." };

    const ageResult = calculateAge(input.dateOfBirth, referenceDate);
    if (!ageResult.valid) return { valid: false, error: ageResult.error };

    const passwordCheck = evaluatePasswordStrength(password);
    if (!passwordCheck.valid) return { valid: false, error: passwordCheck.error };

    if (password !== confirmPassword) {
      return { valid: false, error: "Password and Confirm Password do not match." };
    }

    if (!acceptTerms) {
      return { valid: false, error: "Please accept the Privacy Policy to create your account." };
    }

    return {
      valid: true,
      data: {
        firstName: firstName.slice(0, 80),
        middleName: middleName.slice(0, 80),
        lastName: lastName.slice(0, 80),
        countryCode: input.countryCode || "+91",
        mobileNumber: mobile.formatted,
        email,
        dateOfBirth: input.dateOfBirth.trim(),
        age: ageResult.age,
        password
      }
    };
  }

  function validateProfileUpdateInput(input, referenceDate = new Date()) {
    const firstName = typeof input.firstName === "string" ? input.firstName.trim() : "";
    const middleName = typeof input.middleName === "string" ? input.middleName.trim() : "";
    const lastName = typeof input.lastName === "string" ? input.lastName.trim() : "";

    if (!firstName) return { valid: false, error: "First name is required." };
    if (!lastName) return { valid: false, error: "Last name is required." };

    const mobile = validateMobileNumber(input.countryCode || "+91", input.mobileNumber);
    if (!mobile.valid) return { valid: false, error: mobile.error };

    const ageResult = calculateAge(input.dateOfBirth, referenceDate);
    if (!ageResult.valid) return { valid: false, error: ageResult.error };

    return {
      valid: true,
      data: {
        firstName: firstName.slice(0, 80),
        middleName: middleName.slice(0, 80),
        lastName: lastName.slice(0, 80),
        countryCode: input.countryCode || "+91",
        mobileNumber: mobile.formatted,
        dateOfBirth: input.dateOfBirth.trim(),
        age: ageResult.age
      }
    };
  }

  function formatFullName(user) {
    if (!user) return "";
    return [user.firstName, user.middleName, user.lastName].filter(Boolean).join(" ").trim();
  }

  function getUserInitials(user) {
    if (!user) return "ॐ";
    const first = (user.firstName || "").trim()[0] || "";
    const last = (user.lastName || "").trim()[0] || "";
    return (first + last).toUpperCase() || "ॐ";
  }

  return {
    COUNTRY_CODES,
    normalizeEmail,
    isValidEmail,
    calculateAge,
    validateMobileNumber,
    evaluatePasswordStrength,
    validateRegistrationInput,
    validateProfileUpdateInput,
    formatFullName,
    getUserInitials
  };
}));
