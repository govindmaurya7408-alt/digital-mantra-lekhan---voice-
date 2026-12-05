"use strict";

const fs = require("node:fs");
const path = require("node:path");

const outputDirectory = path.join(__dirname, "dist");
const files = [
  { source: "index (1).html", output: "index.html" },
  { source: "auth.html", output: "auth.html" },
  { source: "auth-utils.js", output: "auth-utils.js" },
  { source: "profile-i18n.js", output: "profile-i18n.js" },
  { source: "auth-i18n.js", output: "auth-i18n.js" },
  { source: "auth-client.js", output: "auth-client.js" },
  { source: "auth-client-home.js", output: "auth-client-home.js" },
  { source: "profile-client.js", output: "profile-client.js" },
  { source: "local-time.js", output: "local-time.js" },
  { source: "daily-thoughts.js", output: "daily-thoughts.js" },
  { source: "streak-system.js", output: "streak-system.js" },
  { source: "leaderboard-i18n.js", output: "leaderboard-i18n.js" },
  { source: "auth-page.js", output: "auth-page.js" },
  { source: "script (1).js", output: "script.js" },
  { source: "style.css", output: "style.css" },
  { source: "mantra-lekhan-logo.png", output: "mantra-lekhan-logo.png" },
  { source: "privacy.html", output: "privacy.html" }
];

fs.rmSync(outputDirectory, { recursive: true, force: true });
fs.mkdirSync(outputDirectory, { recursive: true });

for (const file of files) {
  fs.copyFileSync(path.join(__dirname, file.source), path.join(outputDirectory, file.output));
}

console.log(`Built static site in ${outputDirectory}`);
