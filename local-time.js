"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MantraLocalTime = api;
}(typeof window === "undefined" ? globalThis : window, function () {
  const fallbackTimeZones = Object.freeze([
    "Africa/Cairo",
    "Africa/Johannesburg",
    "America/Anchorage",
    "America/Argentina/Buenos_Aires",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Mexico_City",
    "America/New_York",
    "America/Phoenix",
    "America/Sao_Paulo",
    "America/Toronto",
    "Asia/Dubai",
    "Asia/Kathmandu",
    "Asia/Kolkata",
    "Asia/Shanghai",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Australia/Adelaide",
    "Australia/Brisbane",
    "Australia/Melbourne",
    "Australia/Perth",
    "Australia/Sydney",
    "Europe/Amsterdam",
    "Europe/Berlin",
    "Europe/Istanbul",
    "Europe/London",
    "Europe/Paris",
    "Pacific/Auckland",
    "Pacific/Honolulu",
    "UTC"
  ]);

  function isValidTimeZone(timeZone) {
    if (typeof timeZone !== "string" || !timeZone.trim()) return false;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
      return true;
    } catch {
      return false;
    }
  }

  function getDeviceTimeZone() {
    try {
      const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
      return isValidTimeZone(timeZone) ? timeZone : "UTC";
    } catch {
      return "UTC";
    }
  }

  function getTimeZones(currentTimeZone = getDeviceTimeZone()) {
    let timeZones = fallbackTimeZones;
    if (typeof Intl.supportedValuesOf === "function") {
      try {
        timeZones = Intl.supportedValuesOf("timeZone");
      } catch {
        timeZones = fallbackTimeZones;
      }
    }
    return [...new Set([...timeZones, "UTC", currentTimeZone])]
      .filter(isValidTimeZone)
      .sort((left, right) => left.localeCompare(right));
  }

  function getCalendarParts(date, timeZone = getDeviceTimeZone()) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
      throw new TypeError("A valid date is required.");
    }
    if (!isValidTimeZone(timeZone)) throw new RangeError("A valid IANA timezone is required.");
    const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return {
      year: Number(values.year),
      month: Number(values.month),
      day: Number(values.day)
    };
  }

  function localDateKey(date, timeZone = getDeviceTimeZone()) {
    const { year, month, day } = getCalendarParts(date, timeZone);
    return [
      String(year).padStart(4, "0"),
      String(month).padStart(2, "0"),
      String(day).padStart(2, "0")
    ].join("-");
  }

  function getUtcOffset(date, timeZone) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
      throw new TypeError("A valid date is required.");
    }
    if (!isValidTimeZone(timeZone)) throw new RangeError("A valid IANA timezone is required.");
    const instant = Math.floor(date.getTime() / 1000) * 1000;
    const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date(instant));
    const values = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
    const localAsUtc = Date.UTC(
      values.year,
      values.month - 1,
      values.day,
      values.hour,
      values.minute,
      values.second
    );
    const offsetMinutes = Math.round((localAsUtc - instant) / 60000);
    const sign = offsetMinutes < 0 ? "-" : "+";
    const absoluteOffset = Math.abs(offsetMinutes);
    const hours = String(Math.floor(absoluteOffset / 60)).padStart(2, "0");
    const minutes = String(absoluteOffset % 60).padStart(2, "0");
    return `UTC${sign}${hours}:${minutes}`;
  }

  function geolocationErrorKey(code) {
    if (code === 1) return "locationLocationDenied";
    if (code === 2) return "locationLocationUnavailable";
    if (code === 3) return "locationLocationTimeout";
    return "locationTimezoneFailed";
  }

  return Object.freeze({
    fallbackTimeZones,
    isValidTimeZone,
    getDeviceTimeZone,
    getTimeZones,
    getCalendarParts,
    localDateKey,
    getUtcOffset,
    geolocationErrorKey
  });
}));
