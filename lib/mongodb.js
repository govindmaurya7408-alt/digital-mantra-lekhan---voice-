"use strict";

const dns = require("node:dns");
const { MongoClient } = require("mongodb");

const uri = process.env.MONGODB_URI || "";
const dbName = process.env.MONGODB_DB_NAME || "mantra_lekhan";

if (uri.startsWith("mongodb+srv://")) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

let cachedClient = null;
let cachedDb = null;
let indexesInitialized = false;

async function ensureCollectionsAndIndexes(db) {
  if (indexesInitialized) return;

  const existing = new Set((await db.listCollections().toArray()).map(c => c.name));
  const requiredCollections = ["users", "mantra_pages", "custom_mantras", "user_streaks"];
  for (const name of requiredCollections) {
    if (!existing.has(name)) {
      await db.createCollection(name);
    }
  }

  await Promise.all([
    db.collection("users").createIndexes([
      { key: { userId: 1 }, unique: true, name: "uniq_user_id" },
      { key: { email: 1 }, unique: true, sparse: true, name: "uniq_user_email" }
    ]),
    db.collection("mantra_pages").createIndexes([
      { key: { userId: 1, id: 1 }, unique: true, name: "uniq_user_page_id" },
      { key: { userId: 1, updatedAt: -1 }, name: "idx_user_pages_updated" }
    ]),
    db.collection("custom_mantras").createIndexes([
      { key: { userId: 1, mantra: 1 }, unique: true, name: "uniq_user_custom_mantra" },
      { key: { userId: 1, createdAt: 1 }, name: "idx_user_custom_mantras_created" }
    ]),
    db.collection("user_streaks").createIndexes([
      { key: { userId: 1 }, unique: true, name: "uniq_user_streak_id" }
    ])
  ]);

  indexesInitialized = true;
}

async function getDatabase() {
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }
  if (!cachedClient) {
    cachedClient = new MongoClient(uri);
    await cachedClient.connect();
  }
  if (!cachedDb) {
    cachedDb = cachedClient.db(dbName);
  }
  await ensureCollectionsAndIndexes(cachedDb);
  return cachedDb;
}

function isMongoConfigured() {
  return Boolean(uri);
}

module.exports = {
  getDatabase,
  isMongoConfigured,
  ensureCollectionsAndIndexes
};
