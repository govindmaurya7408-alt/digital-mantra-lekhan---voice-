"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getCalendarParts,
  getTimeZones,
  getUtcOffset,
  geolocationErrorKey,
  isValidTimeZone,
  localDateKey
} = require("../local-time.js");

test("local calendar dates follow the requested IANA timezone", () => {
  const instant = new Date("2026-06-05T23:30:00.000Z");

  assert.equal(localDateKey(instant, "America/New_York"), "2026-06-05");
  assert.equal(localDateKey(instant, "Europe/London"), "2026-06-06");
  assert.equal(localDateKey(instant, "Asia/Kolkata"), "2026-06-06");
  assert.deepEqual(getCalendarParts(instant, "Asia/Tokyo"), { year: 2026, month: 6, day: 6 });
});

test("UTC offsets follow daylight-saving changes for the selected timezone", () => {
  const beforeSpringForward = new Date("2026-03-08T06:59:59.000Z");
  const afterSpringForward = new Date("2026-03-08T07:00:00.000Z");

  assert.equal(getUtcOffset(beforeSpringForward, "America/New_York"), "UTC-05:00");
  assert.equal(getUtcOffset(afterSpringForward, "America/New_York"), "UTC-04:00");
});

test("timezone options contain common IANA zones and reject invalid identifiers", () => {
  const timeZones = getTimeZones("Asia/Kolkata");

  for (const zone of ["Asia/Kolkata", "America/New_York", "Europe/London", "Asia/Tokyo", "UTC"]) {
    assert.ok(timeZones.includes(zone), `${zone} is available`);
    assert.equal(isValidTimeZone(zone), true);
  }
  assert.equal(isValidTimeZone("Not/A_Timezone"), false);
  assert.throws(() => localDateKey(new Date(), "Not/A_Timezone"), RangeError);
});

test("geolocation errors map to explicit permission, unavailable, and timeout states", () => {
  assert.equal(geolocationErrorKey(1), "locationLocationDenied");
  assert.equal(geolocationErrorKey(2), "locationLocationUnavailable");
  assert.equal(geolocationErrorKey(3), "locationLocationTimeout");
  assert.equal(geolocationErrorKey(99), "locationTimezoneFailed");
});
