"use strict";

(function (root, factory) {
  const localTime = root && root.MantraLocalTime
    || (typeof require === "function" ? require("./local-time.js") : null);
  const api = factory(localTime);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MantraStreak = api;
}(typeof window === "undefined" ? globalThis : window, function (localTime) {
  const STORAGE_PREFIX = "mantraLekhan.streak.v2";
  const DAILY_TARGET = 5;
  const milestones = [
    { days: 3, coins: 10, id: "streak-3" },
    { days: 7, coins: 30, id: "streak-7", badge: "Bronze" },
    { days: 14, coins: 60, id: "streak-14", badge: "Silver" },
    { days: 30, coins: 150, id: "streak-30", badge: "Gold" },
    { days: 108, coins: 0, id: "sadhana-108", badge: "Sadhana" },
    { days: 216, coins: 0, id: "consistency-216", badge: "Advanced Sadhana" },
    { days: 324, coins: 0, id: "consistency-324", badge: "Premium Consistency" },
    { days: 1008, coins: 0, id: "dedication-1008", badge: "Long-term Dedication" }
  ];

  function localDateKey(date, timeZone) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
      throw new TypeError("A valid local date is required.");
    }
    if (timeZone) return localTime.localDateKey(date, timeZone);
    return [
      String(date.getFullYear()).padStart(4, "0"),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  function isDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function dayDifference(from, to) {
    if (!isDateKey(from) || !isDateKey(to)) throw new TypeError("Invalid calendar date.");
    const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
    const [toYear, toMonth, toDay] = to.split("-").map(Number);
    return (Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay)) / 86400000;
  }

  function validateDay(day, key) {
    if (!day || day.version !== 1 || day.date !== key || !isDateKey(key)
        || !Array.isArray(day.lineIds) || new Set(day.lineIds).size !== day.lineIds.length
        || day.lineIds.some(id => typeof id !== "string" || !id)
        || typeof day.completed !== "boolean"
        || !Number.isInteger(day.currentStreak) || day.currentStreak < 0
        || !Number.isInteger(day.longestStreak) || day.longestStreak < day.currentStreak
        || !Array.isArray(day.rewards)
        || day.rewards.some(reward => !reward || typeof reward.id !== "string" || !reward.id
          || !Number.isInteger(reward.days) || reward.days < 1
          || !Number.isInteger(reward.coins) || reward.coins < 0 || reward.date !== key)) {
      throw new Error(`Saved streak data for ${key} has an invalid format.`);
    }
    return day;
  }

  function createStore(storage, scope, clock = () => new Date(), timeZone = () => null) {
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function"
        || typeof storage.key !== "function" || !Number.isInteger(storage.length)) {
      throw new TypeError("Browser storage with key enumeration is required for streak tracking.");
    }
    const storageKey = `${STORAGE_PREFIX}.${encodeURIComponent(String(scope || "local"))}`;
    const dayPrefix = `${storageKey}.day.`;
    const dateKey = date => {
      const selectedTimeZone = typeof timeZone === "function" ? timeZone() : timeZone;
      return localDateKey(date, selectedTimeZone || undefined);
    };

    function readDays() {
      const days = new Map();
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (typeof key !== "string" || !key.startsWith(dayPrefix)) continue;
        const date = key.slice(dayPrefix.length);
        let day;
        try {
          day = JSON.parse(storage.getItem(key));
        } catch (error) {
          throw new Error(`Saved streak data for ${date} could not be read.`, { cause: error });
        }
        days.set(date, validateDay(day, date));
      }
      const earnedRewardIds = new Set(
        [...days.values()].flatMap(day => day.rewards.map(reward => reward.id))
      );
      let previousActivity = null;
      let previousCompleted = null;
      let longestStreak = 0;
      [...days.keys()].sort().forEach(date => {
        const day = days.get(date);
        const serializedDay = JSON.stringify(day);
        const completed = day.lineIds.length >= DAILY_TARGET;
        const currentStreak = completed
          ? previousCompleted && dayDifference(previousCompleted.date, date) === 1
            ? previousCompleted.currentStreak + 1
            : 1
          : previousActivity && dayDifference(previousActivity.date, date) === 1
            ? previousActivity.currentStreak
            : 0;
        longestStreak = Math.max(longestStreak, day.longestStreak, completed ? currentStreak : 0);
        const rewards = [...day.rewards];
        const milestone = completed && milestones.find(item => item.days === currentStreak);
        if (milestone && !earnedRewardIds.has(milestone.id)) {
          rewards.push({
            id: milestone.id,
            days: milestone.days,
            coins: milestone.coins,
            badge: milestone.badge || null,
            date
          });
          earnedRewardIds.add(milestone.id);
        }
        const migratedDay = {
          ...day,
          completed,
          currentStreak,
          longestStreak,
          rewards
        };
        days.set(date, migratedDay);
        if (JSON.stringify(migratedDay) !== serializedDay) {
          storage.setItem(`${dayPrefix}${date}`, JSON.stringify(migratedDay));
        }
        if (completed) previousCompleted = migratedDay;
        previousActivity = migratedDay;
      });
      return days;
    }

    let days = readDays();

    function snapshot(date = clock()) {
      const today = dateKey(date);
      const dailyCounts = Object.create(null);
      let totalMantras = 0;
      let totalCoinsEarned = 0;
      let longestStreak = 0;
      const completedDays = [];
      const rewards = [];
      let latestActivity = null;

      days.forEach((day, key) => {
        const count = day.lineIds.length;
        dailyCounts[key] = count;
        totalMantras += count;
        longestStreak = Math.max(longestStreak, day.longestStreak);
        if (day.completed) completedDays.push(key);
        if (!latestActivity || key > latestActivity.date) latestActivity = day;
        day.rewards.forEach(reward => {
          rewards.push(reward);
          totalCoinsEarned += reward.coins;
        });
      });
      completedDays.sort();
      rewards.sort((left, right) => left.date.localeCompare(right.date) || left.days - right.days);
      return {
        today,
        todayCount: dailyCounts[today] || 0,
        totalMantras,
        totalWritingDays: days.size,
        currentStreak: latestActivity ? latestActivity.currentStreak : 0,
        longestStreak,
        completedDays,
        rewards,
        totalCoinsEarned,
        dailyCounts,
        milestoneDates: rewards.map(reward => reward.date)
      };
    }

    function recordLine(lineId, date = clock()) {
      if (typeof lineId !== "string" || !lineId.trim()) throw new TypeError("A mantra line identifier is required.");
      const today = dateKey(date);
      const currentDay = days.get(today);
      if (currentDay && currentDay.lineIds.includes(lineId)) {
        return { changed: false, targetReached: false, rewards: [], snapshot: snapshot(date) };
      }
      const latestDate = [...days.keys()].sort().pop();
      if (latestDate && dayDifference(latestDate, today) < 0) {
        throw new Error("The device date is earlier than the last recorded writing day.");
      }

      const latestActivity = latestDate ? days.get(latestDate) : null;
      const previousCompletedDate = [...days.keys()].filter(key => key < today && days.get(key).completed).sort().pop();
      const previousCompletedDay = previousCompletedDate ? days.get(previousCompletedDate) : null;
      const inheritedCurrentStreak = latestActivity
        ? dayDifference(latestActivity.date, today) > 1 ? 0 : latestActivity.currentStreak
        : 0;
      const nextDay = currentDay
        ? { ...currentDay, lineIds: [...currentDay.lineIds, lineId], rewards: [...currentDay.rewards] }
        : {
          version: 1,
          date: today,
          lineIds: [lineId],
          completed: false,
          currentStreak: inheritedCurrentStreak,
          longestStreak: snapshot(date).longestStreak,
          rewards: []
        };
      const targetReached = nextDay.lineIds.length >= DAILY_TARGET && !nextDay.completed;
      const earnedRewards = [];

      if (targetReached) {
        nextDay.currentStreak = previousCompletedDay
          && dayDifference(previousCompletedDay.date, today) === 1
          ? previousCompletedDay.currentStreak + 1
          : 1;
        nextDay.longestStreak = Math.max(nextDay.longestStreak, nextDay.currentStreak);
        nextDay.completed = true;
        const milestone = milestones.find(item => item.days === nextDay.currentStreak);
        const alreadyEarned = milestone
          && [...days.values()].some(day => day.rewards.some(reward => reward.id === milestone.id));
        if (milestone && !alreadyEarned) {
          const reward = {
            id: milestone.id,
            days: milestone.days,
            coins: milestone.coins,
            badge: milestone.badge || null,
            date: today
          };
          nextDay.rewards.push(reward);
          earnedRewards.push(reward);
        }
      }

      storage.setItem(`${dayPrefix}${today}`, JSON.stringify(nextDay));
      days.set(today, nextDay);
      return { changed: true, targetReached, rewards: earnedRewards, snapshot: snapshot(date) };
    }

    function refresh() {
      days = readDays();
    }

    return { snapshot, recordLine, refresh, storageKey };
  }

  return { DAILY_TARGET, STORAGE_PREFIX, milestones, localDateKey, dayDifference, createStore };
}));
