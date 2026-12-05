"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createStore, localDateKey, dayDifference, DAILY_TARGET } = require("../streak-system.js");

function createMemoryStorage() {
  const values = new Map();
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    key: index => [...values.keys()][index] || null,
    values
  };
  Object.defineProperty(storage, "length", { get: () => values.size });
  return storage;
}

function completeDay(store, date, prefix) {
  let result;
  for (let line = 0; line < DAILY_TARGET; line += 1) {
    result = store.recordLine(`${prefix}-${line}`, date);
  }
  return result;
}

test("new streak data starts empty and four mantras do not complete the daily target", () => {
  const storage = createMemoryStorage();
  const store = createStore(storage, "new-user");
  const today = new Date(2026, 0, 3, 10);

  assert.equal(store.snapshot(today).currentStreak, 0);
  for (let line = 0; line < DAILY_TARGET - 1; line += 1) {
    store.recordLine(`line-${line}`, today);
  }

  const snapshot = store.snapshot(today);
  assert.equal(snapshot.todayCount, DAILY_TARGET - 1);
  assert.equal(snapshot.totalMantras, DAILY_TARGET - 1);
  assert.deepEqual(snapshot.completedDays, []);
  assert.equal(snapshot.currentStreak, 0);
});

test("the fifth distinct mantra completes the target while extra mantras remain unlimited", () => {
  const storage = createMemoryStorage();
  const store = createStore(storage, "target-user");
  const today = new Date(2026, 0, 3, 10);

  for (let line = 0; line < DAILY_TARGET - 1; line += 1) {
    assert.equal(store.recordLine(`line-${line}`, today).targetReached, false);
  }
  const complete = store.recordLine("line-4", today);
  assert.equal(complete.targetReached, true);
  assert.equal(complete.snapshot.currentStreak, 1);
  assert.equal(complete.snapshot.longestStreak, 1);

  assert.equal(store.recordLine("line-5", today).targetReached, false);
  assert.equal(store.recordLine("line-6", today).targetReached, false);
  const refreshed = createStore(storage, "target-user");
  assert.equal(refreshed.snapshot(today).todayCount, 7);
  assert.equal(refreshed.recordLine("line-4", today).changed, false);
  assert.equal(refreshed.snapshot(today).currentStreak, 1);
  assert.deepEqual(refreshed.snapshot(today).completedDays, ["2026-01-03"]);
});

test("repeating the same mantra on five separate lines completes the daily target", () => {
  const store = createStore(createMemoryStorage(), "repeated-mantra-user");
  const today = new Date(2026, 0, 3, 10);
  const mantra = "ॐ नमः शिवाय";
  const lines = Array.from({ length: DAILY_TARGET }, (_, index) => ({
    text: mantra,
    id: `page-1:${index}`
  }));
  let result;

  for (const line of lines) result = store.recordLine(line.id, today);

  assert.equal(lines.every(line => line.text === mantra), true);
  assert.equal(result.targetReached, true);
  assert.equal(result.snapshot.todayCount, DAILY_TARGET);
  assert.equal(result.snapshot.currentStreak, 1);
});

test("legacy five-mantra days migrate into the new streak target", () => {
  const storage = createMemoryStorage();
  const store = createStore(storage, "legacy-target");
  const dates = ["2026-01-01", "2026-01-02", "2026-01-03"];
  dates.forEach(date => {
    storage.setItem(`${store.storageKey}.day.${date}`, JSON.stringify({
      version: 1,
      date,
      lineIds: ["line-1", "line-2", "line-3", "line-4", "line-5"],
      completed: false,
      currentStreak: 0,
      longestStreak: 0,
      rewards: []
    }));
  });

  store.refresh();
  const snapshot = store.snapshot(new Date("2026-01-03T12:00:00"));

  assert.deepEqual(snapshot.completedDays, dates);
  assert.equal(snapshot.currentStreak, 3);
  assert.equal(snapshot.longestStreak, 3);
  assert.deepEqual(snapshot.rewards.map(reward => reward.id), ["streak-3"]);
});

test("consecutive target days extend the streak and award each milestone only once", () => {
  const store = createStore(createMemoryStorage(), "milestones");
  let result = completeDay(store, new Date(2026, 0, 1, 12), "day-1");
  assert.equal(result.snapshot.currentStreak, 1);

  result = completeDay(store, new Date(2026, 0, 2, 12), "day-2");
  assert.equal(result.snapshot.currentStreak, 2);

  result = completeDay(store, new Date(2026, 0, 3, 12), "day-3");
  assert.equal(result.snapshot.currentStreak, 3);
  assert.deepEqual(result.rewards.map(reward => reward.coins), [10]);

  result = completeDay(store, new Date(2026, 0, 4, 12), "day-4");
  assert.equal(result.snapshot.totalCoinsEarned, 10);
  assert.equal(result.snapshot.rewards.length, 1);
});

test("coin milestones award the configured totals once across a thirty-day streak", () => {
  const store = createStore(createMemoryStorage(), "coin-milestones");
  const awards = [];
  for (let day = 0; day < 30; day += 1) {
    const date = new Date(2026, 2, 1 + day, 12);
    const result = completeDay(store, date, `streak-${day + 1}`);
    awards.push(...result.rewards);
  }

  assert.deepEqual(awards.map(reward => reward.id), ["streak-3", "streak-7", "streak-14", "streak-30"]);
  assert.equal(awards.reduce((coins, reward) => coins + reward.coins, 0), 250);
  assert.deepEqual(awards.filter(reward => reward.badge).map(reward => reward.badge), ["Bronze", "Silver", "Gold"]);
  assert.equal(store.snapshot(new Date(2026, 2, 30, 12)).totalCoinsEarned, 250);
});

test("the 108-day achievement is recorded without changing the existing coin reward schedule", () => {
  const store = createStore(createMemoryStorage(), "long-achievement");
  let achievement = [];
  for (let day = 0; day < 108; day += 1) {
    const result = completeDay(store, new Date(2026, 0, 1 + day, 12), `long-${day + 1}`);
    achievement = result.rewards;
  }

  assert.deepEqual(achievement.map(reward => [reward.id, reward.badge, reward.coins]), [
    ["sadhana-108", "Sadhana", 0]
  ]);
  assert.equal(store.snapshot(new Date(2026, 4, 18, 12)).totalCoinsEarned, 250);
});

test("the 216-, 324-, and 1008-day achievements persist as one-time badges", () => {
  const store = createStore(createMemoryStorage(), "long-term-milestones");
  const awards = [];
  let finalSnapshot;
  for (let day = 0; day < 1008; day += 1) {
    const result = completeDay(store, new Date(2026, 0, 1 + day, 12), `long-run-${day}`);
    awards.push(...result.rewards);
    finalSnapshot = result.snapshot;
  }

  assert.ok(awards.some(reward => reward.id === "consistency-216"));
  assert.ok(awards.some(reward => reward.id === "consistency-324"));
  assert.ok(awards.some(reward => reward.id === "dedication-1008"));
  assert.equal(awards.filter(reward => reward.id === "dedication-1008").length, 1);
  assert.equal(finalSnapshot.totalCoinsEarned, 250);
  assert.equal(finalSnapshot.totalWritingDays, 1008);
});

test("a missed day resets the current streak on the next new line but preserves totals and longest streak", () => {
  const store = createStore(createMemoryStorage(), "missed-day");
  completeDay(store, new Date(2026, 1, 1, 12), "first");
  completeDay(store, new Date(2026, 1, 2, 12), "second");
  const beforeGap = store.snapshot(new Date(2026, 1, 4, 12));
  assert.equal(beforeGap.currentStreak, 2);

  store.recordLine("new-writing", new Date(2026, 1, 4, 12));
  const afterActivity = store.snapshot(new Date(2026, 1, 4, 12));
  assert.equal(afterActivity.currentStreak, 0);
  assert.equal(afterActivity.longestStreak, 2);
  assert.equal(afterActivity.totalMantras, DAILY_TARGET * 2 + 1);
  assert.equal(afterActivity.totalWritingDays, 3);
});

test("date helpers use local calendar dates across month, year, and leap-day boundaries", () => {
  assert.equal(localDateKey(new Date(2025, 11, 31, 23, 59)), "2025-12-31");
  assert.equal(dayDifference("2024-02-28", "2024-03-01"), 2);
  assert.equal(dayDifference("2025-12-31", "2026-01-01"), 1);
});

test("daily progress follows a manually selected timezone across its midnight", () => {
  const storage = createMemoryStorage();
  const timeZone = "America/New_York";
  const store = createStore(storage, "timezone-user", () => new Date(), () => timeZone);
  const beforeMidnight = new Date("2026-01-01T04:59:59.000Z");
  const afterMidnight = new Date("2026-01-01T05:00:00.000Z");

  assert.equal(localDateKey(beforeMidnight, timeZone), "2025-12-31");
  assert.equal(store.recordLine("page-1:0", beforeMidnight).changed, true);
  assert.equal(store.recordLine("page-1:0", beforeMidnight).changed, false);
  assert.equal(store.snapshot(afterMidnight).today, "2026-01-01");
  assert.equal(store.snapshot(afterMidnight).todayCount, 0);
  assert.equal(store.recordLine("page-1:0", afterMidnight).changed, true);
  assert.equal(store.snapshot(afterMidnight).totalMantras, 2);
});

test("completion history exposes actual writing dates for the calendar", () => {
  const store = createStore(createMemoryStorage(), "calendar");
  store.recordLine("a", new Date(2026, 6, 9, 8));
  store.recordLine("b", new Date(2026, 6, 9, 9));
  store.recordLine("c", new Date(2026, 6, 12, 9));

  const snapshot = store.snapshot(new Date(2026, 6, 12, 10));
  assert.equal(snapshot.totalMantras, 3);
  assert.equal(snapshot.totalWritingDays, 2);
  assert.equal(snapshot.dailyCounts["2026-07-09"], 2);
  assert.equal(snapshot.dailyCounts["2026-07-12"], 1);
});

test("the same page line can count on a new local day but not twice on one day", () => {
  const store = createStore(createMemoryStorage(), "daily-idempotency");
  const firstDay = new Date(2026, 8, 1, 10);
  const nextDay = new Date(2026, 8, 2, 10);

  assert.equal(store.recordLine("page-1:0", firstDay).changed, true);
  assert.equal(store.recordLine("page-1:0", firstDay).changed, false);
  assert.equal(store.recordLine("page-1:0", nextDay).changed, true);
  assert.equal(store.snapshot(nextDay).totalMantras, 2);
});

test("malformed persisted streak data fails explicitly", () => {
  const storage = createMemoryStorage();
  const store = createStore(storage, "invalid");
  storage.values.set(`${store.storageKey}.day.2026-01-03`, "{");

  assert.throws(() => store.refresh(), /could not be read/i);
});
