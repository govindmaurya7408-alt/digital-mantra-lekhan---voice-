"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const profileTranslations = require("../profile-i18n.js");

test("paste-blocked dialog is present and its message is translated for every interface language", () => {
  const script = fs.readFileSync(require.resolve("../script (1).js"), "utf8");
  const messages = [...script.matchAll(/pasteBlocked:\s*"([^"]+)"/g)]
    .map(([, message]) => message);

  assert.equal(messages.length, Object.keys(profileTranslations).length);
  assert.equal(new Set(messages).size, messages.length);
  for (const file of ["index.html", "index (1).html"]) {
    const html = fs.readFileSync(require.resolve(`../${file}`), "utf8");
    assert.match(html, /<dialog id="pasteBlockedDialog"[^>]*role="alertdialog"/);
    assert.match(html, /id="pasteBlockedMessage"/);
  }
});
