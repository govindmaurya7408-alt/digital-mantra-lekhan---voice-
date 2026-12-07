"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  thoughts,
  sectionTranslations,
  thoughtsByLanguage,
  thoughtTranslationsByLanguage,
  getThoughtForDate,
  getLocalizedContent
} = require("../daily-thoughts.js");

test("daily spiritual thought collection has 365 unique entries", () => {
  assert.equal(thoughts.length, 365);
  assert.equal(new Set(thoughts).size, thoughts.length);
});

test("daily thought stays stable on the same local date and changes the next day", () => {
  const morning = new Date(2026, 5, 15, 8);
  const evening = new Date(2026, 5, 15, 22);
  const tomorrow = new Date(2026, 5, 16, 8);

  assert.equal(getThoughtForDate(morning), getThoughtForDate(evening));
  assert.notEqual(getThoughtForDate(morning), getThoughtForDate(tomorrow));
});

test("daily thought date follows the selected timezone rather than the device date", () => {
  const instant = new Date("2026-06-05T23:30:00.000Z");

  assert.notEqual(
    getThoughtForDate(instant, "America/New_York"),
    getThoughtForDate(instant, "Europe/London")
  );
});

test("thoughts do not repeat within any run of 365 local dates", () => {
  const start = new Date(2026, 0, 1, 12);
  const selection = Array.from({ length: 365 }, (_, offset) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset, 12);
    return getThoughtForDate(date);
  });

  assert.equal(new Set(selection).size, 365);
});

test("daily thought rejects invalid dates", () => {
  assert.throws(() => getThoughtForDate(new Date("invalid")), TypeError);
});

test("daily thought section copy exists for every language selector option", () => {
  const selectorLanguages = [
    "hi", "en", "sa", "bn", "as", "gu", "mr", "pa", "or", "ta", "te", "kn",
    "ml", "ur", "ks", "kok", "sd", "doi", "mai", "mni", "brx", "sat", "ne", "other"
  ];

  for (const language of selectorLanguages) {
    assert.equal(typeof sectionTranslations[language].heading, "string", `${language} heading`);
    assert.equal(typeof sectionTranslations[language].subtitle, "string", `${language} subtitle`);
    assert.ok(sectionTranslations[language].heading.trim());
    assert.ok(sectionTranslations[language].subtitle.trim());
  }
});

test("daily thoughts are fully translated for every interface language", () => {
  for (const language of Object.keys(sectionTranslations)) {
    const localizedThoughts = thoughtsByLanguage[language];
    assert.ok(Array.isArray(localizedThoughts), `${language} thought list`);
    assert.equal(localizedThoughts.length, thoughts.length, `${language} thought count`);
    assert.ok(
      localizedThoughts.every(thought => typeof thought === "string" && thought.trim()),
      `${language} thoughts must all be non-empty`
    );
    if (language !== "hi") {
      assert.ok(
        localizedThoughts.every((thought, index) => thought !== thoughts[index]),
        `${language} must not fall back to Hindi`
      );
    }
  }
});

test("daily selection returns each date's thought in every selected language", () => {
  const start = new Date(2026, 0, 1, 12);
  for (let offset = 0; offset < thoughts.length; offset += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset, 12);
    const index = thoughts.indexOf(getThoughtForDate(date));
    for (const language of Object.keys(sectionTranslations)) {
      const localized = getLocalizedContent(date, language);
      const expectedLanguage = language === "other" ? "en" : language;
      assert.equal(
        localized.thought,
        thoughtsByLanguage[expectedLanguage][index],
        `${date.toDateString()} ${language}`
      );
      assert.equal(localized.thoughtLanguage, expectedLanguage);
      assert.equal(localized.isThoughtFallback, false);
    }
  }
});

test("the prompt's example thought is translated for every selector language", () => {
  const sourceThought = "मंत्र लिखने के पल में बाकी चिंताओं को विराम दें।";
  const date = new Date(2026, 11, 3, 12);

  assert.equal(getThoughtForDate(date), sourceThought);
  for (const language of Object.keys(sectionTranslations)) {
    const localized = getLocalizedContent(date, language);
    if (language === "hi") {
      assert.equal(localized.thought, sourceThought);
      assert.equal(localized.thoughtLanguage, "hi");
    } else {
      assert.notEqual(localized.thought, sourceThought, `${language} thought`);
      assert.equal(localized.thoughtLanguage, language === "other" ? "en" : language);
      assert.ok(thoughtTranslationsByLanguage[language][sourceThought]);
    }
  }
});

test("unknown languages use complete fallback copy and never return missing thought text", () => {
  const localized = getLocalizedContent(new Date(2026, 5, 15), "unknown");

  assert.equal(localized.heading, sectionTranslations.en.heading);
  assert.equal(localized.subtitle, sectionTranslations.en.subtitle);
  assert.equal(typeof localized.thought, "string");
  assert.ok(localized.thought.trim());
});

test("the screenshot thought is translated for every selector language", () => {
  const sourceThought = "अपनी गति से लिखें; सच्चा अभ्यास तुलना नहीं करता।";
  const date = new Date(2026, 11, 5, 12);

  assert.equal(getThoughtForDate(date), sourceThought);
  for (const language of Object.keys(sectionTranslations)) {
    const localized = getLocalizedContent(date, language);
    if (language === "hi") {
      assert.equal(localized.thought, sourceThought);
      assert.equal(localized.thoughtLanguage, "hi");
    } else {
      assert.notEqual(localized.thought, sourceThought, `${language} thought`);
      assert.equal(localized.thoughtLanguage, language === "other" ? "en" : language);
      assert.ok(thoughtTranslationsByLanguage[language][sourceThought]);
    }
  }
});
