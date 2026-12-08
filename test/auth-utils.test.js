"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { calculateAge, normalizeMobile, validateSignup } = require("../auth-utils.js");
const { isPublicSupabaseKey } = require("../auth-config-utils.js");
const profileTranslations = require("../profile-i18n.js");
const authTranslations = require("../auth-i18n.js");
const leaderboardTranslations = require("../leaderboard-i18n.js");

test("calculateAge respects birthdays and rejects invalid or future dates", () => {
  const today = new Date(2026, 11, 1);
  assert.equal(calculateAge("2008-12-01", today), 18);
  assert.equal(calculateAge("2008-12-02", today), 17);
  assert.equal(calculateAge("2027-01-01", today), null);
  assert.equal(calculateAge("2026-02-30", today), null);
});

test("signup validation normalizes profile input and rejects mismatched credentials", () => {
  const result = validateSignup({
    firstName: "  Mira ",
    middleName: "",
    lastName: "Sharma",
    mobileNumber: "+91 (98765) 43210",
    gender: "Female",
    dateOfBirth: "1998-05-04",
    email: "MIRA@example.com",
    password: "securepass1",
    confirmPassword: "different1"
  }, new Date(2026, 11, 1));

  assert.equal(result.values.firstName, "Mira");
  assert.equal(result.values.mobileNumber, "+919876543210");
  assert.equal(result.values.email, "mira@example.com");
  assert.equal(result.errors.confirmPassword, "Passwords do not match.");
  assert.equal(normalizeMobile(" 98765-43210 "), "9876543210");
});

test("Supabase config accepts only public anon or publishable keys", () => {
  const anonPayload = Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url");
  const servicePayload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  assert.equal(isPublicSupabaseKey(`header.${anonPayload}.signature`), true);
  assert.equal(isPublicSupabaseKey("sb_publishable_example123"), true);
  assert.equal(isPublicSupabaseKey(`header.${servicePayload}.signature`), false);
  assert.equal(isPublicSupabaseKey("sb_secret_example123"), false);
});

test("profile translations cover every named site language", () => {
  const supportedLanguages = [
    "en", "hi", "sa", "bn", "as", "gu", "mr", "pa", "or", "ta", "te", "kn",
    "ml", "ur", "ks", "kok", "sd", "doi", "mai", "mni", "brx", "sat", "ne"
  ];
  const expectedKeys = Object.keys(profileTranslations.en).sort();

  assert.deepEqual(Object.keys(profileTranslations).sort(), supportedLanguages.sort());
  for (const language of supportedLanguages) {
    assert.deepEqual(Object.keys(profileTranslations[language]).sort(), expectedKeys);
  }
});

test("profile menu label is connected to profile translations", () => {
  for (const file of ["index.html", "index (1).html"]) {
    const html = fs.readFileSync(require.resolve(`../${file}`), "utf8");
    assert.match(html, /<summary id="profileSummary" data-profile-i18n="profileTab">/);
  }
});

test("profile popover has an accessible close button that returns focus to its trigger", () => {
  for (const file of ["index.html", "index (1).html"]) {
    const html = fs.readFileSync(require.resolve(`../${file}`), "utf8");
    assert.match(
      html,
      /<button id="profileCloseButton" class="profile-close-button" type="button" aria-label="Close profile" title="Close profile">×<\/button>/
    );
  }

  const controller = fs.readFileSync(require.resolve("../auth-client-home.js"), "utf8");
  assert.match(
    controller,
    /profileCloseButton\.addEventListener\("click", \(\) => \{\s*profileMenu\.open = false;\s*profileSummary\.focus\(\);\s*\}\);/
  );
});

test("home page keeps only the header language selector", () => {
  for (const file of ["index.html", "index (1).html"]) {
    const html = fs.readFileSync(require.resolve(`../${file}`), "utf8");
    assert.match(html, /id="languageSelect"/);
    assert.doesNotMatch(html, /homeLanguageSelect/);
  }
});

test("privacy notice defaults to Hindi and follows the saved language", () => {
  const html = fs.readFileSync(require.resolve("../privacy.html"), "utf8");
  assert.match(html, /<html lang="hi">/);
  assert.match(html, /Saved mantra pages and custom mantras are stored in your Supabase account/i);
  assert.match(html, /कस्टम मंत्र आपके Supabase खाते में सुरक्षित रहते हैं/);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

  function renderPrivacy(savedLanguage, search = "") {
    const sections = [{ dataset: { language: "en" } }, { dataset: { language: "hi" } }];
    const document = {
      documentElement: {},
      querySelectorAll: () => sections
    };
    vm.runInNewContext(script, {
      URLSearchParams,
      window: {
        location: { search },
        localStorage: { getItem: key => key === "mantraLekhan.language.v1" ? savedLanguage : null }
      },
      document,
      console
    });
    return {
      language: document.documentElement.lang,
      title: document.title,
      visibleLanguage: sections.find(section => !section.hidden).dataset.language
    };
  }

  assert.deepEqual(renderPrivacy(null), {
    language: "hi",
    title: "गोपनीयता सूचना | डिजिटल मंत्र लेखन",
    visibleLanguage: "hi"
  });
  assert.equal(renderPrivacy("en").visibleLanguage, "en");
  assert.equal(renderPrivacy("other").visibleLanguage, "en");
  assert.equal(renderPrivacy("en", "?lang=hi").visibleLanguage, "hi");
});

test("authentication translations cover every named site language", () => {
  const expectedLanguages = Object.keys(profileTranslations).sort();
  const expectedKeys = Object.keys(authTranslations.en).sort();

  assert.deepEqual(Object.keys(authTranslations).sort(), expectedLanguages);
  for (const language of expectedLanguages) {
    assert.deepEqual(Object.keys(authTranslations[language]).sort(), expectedKeys);
  }
});

test("authentication page only references available localized strings", () => {
  const html = fs.readFileSync(require.resolve("../auth.html"), "utf8");
  const keys = [...html.matchAll(/data-auth-i18n(?:-placeholder|-aria)?="([^"]+)"/g)]
    .map(match => match[1]);

  for (const language of Object.keys(authTranslations)) {
    const availableKeys = new Set([
      ...Object.keys(authTranslations[language]),
      ...Object.keys(profileTranslations[language])
    ]);
    for (const key of keys) {
      assert.ok(availableKeys.has(key), `${language} is missing the ${key} translation`);
    }
  }
});

test("account forms do not render redundant Enter submit buttons", () => {
  const formCases = [
    { file: "auth.html", ids: ["loginForm", "signupForm", "forgotForm", "resetForm"] },
    { file: "index (1).html", ids: ["profileForm", "profilePasswordForm"] }
  ];

  for (const { file, ids } of formCases) {
    const html = fs.readFileSync(require.resolve(`../${file}`), "utf8");
    for (const id of ids) {
      const form = html.match(new RegExp(`<form id="${id}"[\\s\\S]*?<\\/form>`));
      assert.ok(form, `${id} exists`);
      assert.doesNotMatch(form[0], /class="quiet-button enter-submit" type="submit">[\s\S]*?Enter<\/button>/);
      assert.match(form[0], /class="primary-button[^"]*" type="submit"/);
    }
  }
});

test("saved mantra records are validated and isolated with row-level security", () => {
  const schema = fs.readFileSync(require.resolve("../supabase/schema.sql"), "utf8");

  assert.match(schema, /create table if not exists public\.mantra_pages/i);
  assert.match(schema, /jsonb_array_length\(lines\) = 30/i);
  assert.match(schema, /alter table public\.mantra_pages enable row level security/i);
  for (const operation of ["select", "insert", "update", "delete"]) {
    assert.match(schema, new RegExp(`on public\\.mantra_pages for ${operation}`, "i"));
  }
  assert.match(schema, /auth\.uid\(\)\) = user_id/i);
});

test("only four built-in mantras are public and custom mantras are account-scoped", () => {
  const html = fs.readFileSync(require.resolve("../index (1).html"), "utf8");
  const script = fs.readFileSync(require.resolve("../script (1).js"), "utf8");
  const schema = fs.readFileSync(require.resolve("../supabase/schema.sql"), "utf8");
  const picker = html.match(/<select id="mantraSelect">([\s\S]*?)<\/select>/);
  assert.ok(picker, "mantra picker exists");
  const options = [...picker[1].matchAll(/<option value="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(
    options.filter(value => value !== "custom"),
    ["gayatri", "mahamrityunjaya", "shiva", "harekrishna"]
  );
  assert.equal(options.filter(value => value === "custom").length, 1);

  assert.match(script, /\.from\("custom_mantras"\)\s*\.select\("mantra"\)\s*\.eq\("user_id", user\.id\)/);
  assert.match(script, /\.from\("custom_mantras"\)\s*\.insert\(\{\s*user_id: user\.id,\s*mantra\s*\}\)/);
  assert.doesNotMatch(script, /CUSTOM_MANTRAS_STORAGE_PREFIX|storageKeys\.customMantras/);

  assert.match(schema, /create table if not exists public\.custom_mantras/i);
  assert.match(schema, /primary key\s*\(user_id,\s*mantra\)/i);
  assert.match(schema, /alter table public\.custom_mantras enable row level security/i);
  assert.match(schema, /on public\.custom_mantras for select[\s\S]*?auth\.uid\(\)\) = user_id/i);
  assert.match(schema, /on public\.custom_mantras for insert[\s\S]*?auth\.uid\(\)\) = user_id/i);
});

test("public leaderboard exposes only enabled ranking data from private server ledgers", () => {
  const schema = fs.readFileSync(require.resolve("../supabase/schema.sql"), "utf8");
  const snapshotStart = schema.indexOf("create or replace function public.get_leaderboard_snapshot");
  const snapshotEnd = schema.indexOf("create or replace function public.create_profile_for_new_user");
  const snapshot = schema.slice(snapshotStart, snapshotEnd);

  assert.match(schema, /leaderboard_opt_in boolean not null default false/i);
  assert.match(schema, /insert into public\.leaderboard_seeded_totals[\s\S]*?on conflict \(user_id\) do nothing/i);
  assert.match(schema, /after insert or update of lines on public\.mantra_pages/i);
  assert.match(schema, /primary key \(user_id, event_date, page_id, line_index\)/i);
  assert.match(schema, /primary key \(user_id, reward_id\)/i);
  assert.match(schema, /length\(btrim\(v_new_line\)\) > 0 and v_new_line is distinct from v_old_line/i);
  assert.match(schema, /if v_inserted = 0 then\s+return/i);
  assert.match(schema, /if v_line_count < 5 or v_completed then\s+return/i);
  assert.match(schema, /set completed = progress\.line_count >= 5/i);
  assert.match(schema, /on conflict \(user_id, reward_id\) do nothing/i);
  for (const table of [
    "leaderboard_seeded_totals",
    "leaderboard_line_events",
    "leaderboard_daily_progress",
    "leaderboard_coin_rewards"
  ]) {
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
    assert.match(schema, new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated`, "i"));
  }

  assert.match(snapshot, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(snapshot, /where profile\.leaderboard_opt_in/i);
  assert.match(snapshot, /row_number\(\) over\s*\(\s*order by total_coins desc,\s*total_mantras desc,\s*display_name collate "C",\s*user_id\s*\)/i);
  assert.ok(snapshot.indexOf("ranked as") < snapshot.indexOf("search_matches as"));
  assert.match(snapshot, /'you_matches_search'/i);
  assert.match(snapshot, /'total_coins'/i);
  assert.match(snapshot, /grant execute on function public\.get_leaderboard_snapshot\(text, integer, integer\) to anon, authenticated/i);
  assert.doesNotMatch(snapshot, /jsonb_build_object\(\s*'user_id'|email|mobile_number|date_of_birth|gender|custom_mantra/i);
});

test("leaderboard page automatically shows signed-in users without sign-in or opt-in prompts", () => {
  const html = fs.readFileSync(require.resolve("../index (1).html"), "utf8");
  const script = fs.readFileSync(require.resolve("../script (1).js"), "utf8");
  const privacy = fs.readFileSync(require.resolve("../privacy.html"), "utf8");
  const titleValues = Array.from(script.matchAll(/leaderboardTitle:\s*"([^"]+)"/g), match => match[1]);

  assert.deepEqual(titleValues, ["Leaderboard", "लीडरबोर्ड"]);
  assert.doesNotMatch(`${html}\n${script}`, /global|वैश्विक/i);
  assert.match(html, /data-view="leaderboard"[^>]*data-i18n="leaderboardNav"/);
  assert.match(html, /id="leaderboardView"/);
  assert.match(html, /id="leaderboardPersonalCard"/);
  assert.match(html, /id="leaderboardSearch"[^>]*type="search"/);
  assert.match(html, /id="leaderboardFindButton"[^>]*data-action="leaderboard-find"/);
  assert.doesNotMatch(html, /leaderboardOptButton|leaderboardSignIn|leaderboard-opt-in/);
  assert.match(html, /id="leaderboardLoadMore"[^>]*data-action="leaderboard-load-more"/);
  for (const id of ["leaderboardSearchMismatch", "leaderboardEmpty"]) {
    const element = html.match(new RegExp(`<[^>]+id="${id}"[^>]*>`));
    assert.ok(element, `Expected leaderboard state element #${id}`);
    assert.match(element[0], /\shidden(?:\s|>)/);
    assert.doesNotMatch(element[0], /class="[^"]*\bhidden\b/);
  }
  assert.match(script, /\.rpc\("get_leaderboard_snapshot"/);
  assert.match(script, /\.update\(\{ leaderboard_opt_in: true \}\)\s*\.eq\("id", viewer\.id\)/);
  assert.match(script, /leaderboardPersonalCard\.classList\.toggle\("hidden", !user\)/);
  assert.match(privacy, /When you open the Leaderboard while signed in,[\s\S]*?automatically appear on the public leaderboard/i);
  assert.match(privacy, /लीडरबोर्ड खोलने पर आपका पहला और अंतिम नाम,[\s\S]*?अपने-आप दिखेंगे/);
});

test("leaderboard UI copy is complete for every language in the selector", () => {
  const html = fs.readFileSync(require.resolve("../index (1).html"), "utf8");
  const script = fs.readFileSync(require.resolve("../script (1).js"), "utf8");
  const languageSelect = html.match(/<select id="languageSelect"[\s\S]*?<\/select>/);
  assert.ok(languageSelect, "Expected the language selector");
  const selectorCodes = Array.from(languageSelect[0].matchAll(/<option value="([a-z]+)"/g), match => match[1]);
  const localizedCodes = selectorCodes.filter(code => !["en", "hi", "other"].includes(code));
  const requiredKeys = [
    "leaderboardNav", "leaderboardEyebrow", "leaderboardTitle", "leaderboardSubtitle",
    "leaderboardRefresh", "leaderboardTopHeading", "leaderboardTopEmpty",
    "leaderboardPersonalEyebrow", "leaderboardPersonalTitle", "leaderboardPersonalPrompt",
    "leaderboardPersonalSignIn", "leaderboardPersonalHidden", "leaderboardPersonalMissing",
    "leaderboardOptIn", "leaderboardOptOut", "leaderboardOptedIn", "leaderboardOptedOut",
    "leaderboardOptError", "leaderboardSignIn", "leaderboardFindMe", "leaderboardSearchMismatch",
    "leaderboardSearchLabel", "leaderboardSearchPlaceholder", "leaderboardClearSearch",
    "leaderboardLoading", "leaderboardError", "leaderboardTableAria", "leaderboardRank",
    "leaderboardName", "leaderboardMantras", "leaderboardCoins", "leaderboardBadge",
    "leaderboardNoResults", "leaderboardNoResultsDescription", "leaderboardNoParticipants",
    "leaderboardLoadMore", "leaderboardSavedDataNote", "leaderboardYouLabel", "leaderboardGold",
    "leaderboardSilver", "leaderboardBronze", "leaderboardParticipant", "leaderboardRankLabel",
    "leaderboardNameLabel", "leaderboardMantraLabel", "leaderboardCoinLabel",
    "leaderboardResultCount"
  ];

  assert.deepEqual(selectorCodes, ["hi", "en", "sa"]);
  assert.ok(localizedCodes.every(code => Object.prototype.hasOwnProperty.call(leaderboardTranslations, code)));
  for (const language of localizedCodes) {
    for (const key of requiredKeys) {
      assert.equal(typeof leaderboardTranslations[language][key], "string", `${language}.${key}`);
      assert.ok(leaderboardTranslations[language][key].trim(), `${language}.${key} is empty`);
    }
  }
  for (const language of ["en", "hi"]) {
    const block = script.match(new RegExp(`Object\\.assign\\(translations\\.${language},\\s*\\{([\\s\\S]*?)\\n\\}\\);`));
    assert.ok(block, `Expected base ${language} leaderboard translations`);
    const keys = new Set(Array.from(block[1].matchAll(/^\s*(leaderboard\w+):/gm), match => match[1]));
    for (const key of requiredKeys) assert.ok(keys.has(key), `${language}.${key}`);
  }
  assert.match(script, /const dictionary = translations\[currentLanguage\] \|\| translations\.en/);
  for (const language of localizedCodes) {
    assert.match(leaderboardTranslations[language].leaderboardRankLabel, /\{rank\}/);
    assert.match(leaderboardTranslations[language].leaderboardResultCount, /\{count\}/);
  }
});

test("auth client requests the Vercel config route and explains an HTML 404", async () => {
  let request;
  const response = {
    status: 404,
    ok: false,
    headers: { get: () => "text/html; charset=utf-8" },
    json: () => { throw new SyntaxError("Unexpected token '<'"); }
  };
  const context = {
    window: { supabase: { createClient: () => ({}) } },
    fetch: async (url, options) => {
      request = { url, options };
      return response;
    }
  };

  vm.runInNewContext(fs.readFileSync(require.resolve("../auth-client.js"), "utf8"), context);
  await assert.rejects(context.window.MantraAuthClient.getClient(true), /\/api\/auth-config endpoint returned HTTP 404/);
  assert.equal(request.url, "/api/auth-config");
  assert.equal(request.options.cache, "no-store");
});

test("Vercel auth-config route returns JSON 503 when Supabase environment is absent", () => {
  const handler = require("../api/auth-config.js");
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_ANON_KEY;
  const result = { headers: {}, statusCode: null, body: null };
  const response = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.statusCode = code; return this; },
    json(body) { result.body = body; return this; }
  };

  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  try {
    handler({ method: "GET" }, response);
    assert.equal(result.statusCode, 503);
    assert.equal(result.headers["Cache-Control"], "no-store");
    assert.match(result.body.error, /valid Supabase URL and public anon key/);
  } finally {
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = previousKey;
  }
});
