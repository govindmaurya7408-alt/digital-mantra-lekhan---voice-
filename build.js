"use strict";

const fs = require("node:fs");
const path = require("node:path");

const outputDirectory = path.join(__dirname, "dist");
const files = [
  { source: "index (1).html", output: "index.html" },
  { source: "script (1).js", output: "script.js" },
  { source: "style.css", output: "style.css" },
  { source: "privacy.html", output: "privacy.html" }
];

fs.rmSync(outputDirectory, { recursive: true, force: true });
fs.mkdirSync(outputDirectory, { recursive: true });

for (const file of files) {
  fs.copyFileSync(path.join(__dirname, file.source), path.join(outputDirectory, file.output));
}

console.log(`Built static site in ${outputDirectory}`);
