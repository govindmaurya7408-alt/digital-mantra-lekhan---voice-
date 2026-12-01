"use strict";

const { isPublicSupabaseKey } = require("../auth-config-utils.js");

module.exports = function authConfig(request, response) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");

  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !isPublicSupabaseKey(anonKey)) {
    return response.status(503).json({ error: "Authentication requires a valid Supabase URL and public anon key." });
  }

  return response.status(200).json({ url, anonKey });
};
