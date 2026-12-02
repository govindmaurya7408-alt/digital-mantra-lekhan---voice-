"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { thoughts, getThoughtForDate } = require("../daily-thoughts.js");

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
