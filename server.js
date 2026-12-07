"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { isPublicSupabaseKey } = require("./auth-config-utils.js");

const port = Number(process.env.PORT || 3000);
const files = {
  "/": { name: "index (1).html", type: "text/html; charset=utf-8" },
  "/index.html": { name: "index (1).html", type: "text/html; charset=utf-8" },
  "/auth.html": { name: "auth.html", type: "text/html; charset=utf-8" },
  "/auth-utils.js": { name: "auth-utils.js", type: "text/javascript; charset=utf-8" },
  "/auth-i18n.js": { name: "auth-i18n.js", type: "text/javascript; charset=utf-8" },
  "/profile-i18n.js": { name: "profile-i18n.js", type: "text/javascript; charset=utf-8" },
  "/auth-client.js": { name: "auth-client.js", type: "text/javascript; charset=utf-8" },
  "/auth-client-home.js": { name: "auth-client-home.js", type: "text/javascript; charset=utf-8" },
  "/profile-client.js": { name: "profile-client.js", type: "text/javascript; charset=utf-8" },
  "/local-time.js": { name: "local-time.js", type: "text/javascript; charset=utf-8" },
  "/daily-thought-translations.js": {
    name: path.join("dist", "daily-thought-translations.js"),
    type: "text/javascript; charset=utf-8"
  },
  "/daily-thoughts.js": { name: "daily-thoughts.js", type: "text/javascript; charset=utf-8" },
  "/streak-system.js": { name: "streak-system.js", type: "text/javascript; charset=utf-8" },
  "/leaderboard-i18n.js": { name: "leaderboard-i18n.js", type: "text/javascript; charset=utf-8" },
  "/auth-page.js": { name: "auth-page.js", type: "text/javascript; charset=utf-8" },
  "/privacy.html": { name: "privacy.html", type: "text/html; charset=utf-8" },
  "/script.js": { name: "script (1).js", type: "text/javascript; charset=utf-8" },
  "/style.css": { name: "style.css", type: "text/css; charset=utf-8" },
  "/mantra-lekhan-logo.png": { name: "mantra-lekhan-logo.png", type: "image/png" }
};

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const server = http.createServer((request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, "http://localhost").pathname;
  } catch (error) {
    response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Bad request");
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end();
    return;
  }

  if (pathname === "/api/auth-config") {
    const config = {
      url: process.env.SUPABASE_URL,
      anonKey: process.env.SUPABASE_ANON_KEY
    };
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end();
      return;
    }
    const validConfig = config.url && isPublicSupabaseKey(config.anonKey);
    response.writeHead(validConfig ? 200 : 503, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(JSON.stringify(
      validConfig ? config : { error: "Authentication requires a valid Supabase URL and public anon key." }
    ));
    return;
  }

  const file = files[pathname];
  if (!file) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  fs.readFile(path.join(__dirname, file.name), (error, content) => {
    if (error) {
      console.error(`Could not read ${file.name}.`, error);
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Could not load page");
      return;
    }

    response.writeHead(200, {
      "Content-Type": file.type,
      "X-Content-Type-Options": "nosniff"
    });
    response.end(request.method === "HEAD" ? undefined : content);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Mantra Lekhan Notebook is running at http://localhost:${port}`);
});
