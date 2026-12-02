"use strict";

(function () {
  const clients = new Map();
  let configPromise;
  const rememberKey = "mantraLekhan.rememberSession.v1";
  const pendingWriteKey = "mantraLekhan.pendingWrite.v1";

  async function getConfig() {
    if (!configPromise) {
      configPromise = fetch("/api/auth-config", { cache: "no-store" }).then(async response => {
        const contentType = response.headers.get("content-type") || "";
        if (response.status === 404) {
          throw new Error(
            "The /api/auth-config endpoint returned HTTP 404. Deploy api/auth-config.js as a Vercel Function and check that the Vercel project root is the repository root."
          );
        }
        if (!contentType.toLowerCase().includes("application/json")) {
          throw new Error(
            `The /api/auth-config endpoint returned HTTP ${response.status} with a non-JSON response. Check the Vercel Function route.`
          );
        }
        let config;
        try {
          config = await response.json();
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
          throw new Error(`The /api/auth-config endpoint returned invalid JSON (HTTP ${response.status}).`);
        }
        if (!response.ok) {
          throw new Error(config && config.error || "Authentication configuration could not be loaded.");
        }
        if (!config || !config.url || !config.anonKey) {
          throw new Error("Supabase URL and anon key are required.");
        }
        return config;
      }).catch(error => {
        configPromise = null;
        throw error;
      });
    }
    return configPromise;
  }

  async function getClient(rememberSession) {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("The Supabase client could not be loaded. Check your internet connection and try again.");
    }
    const remember = Boolean(rememberSession);
    if (!clients.has(remember)) {
      const { url, anonKey } = await getConfig();
      clients.set(remember, window.supabase.createClient(url, anonKey, {
        auth: {
          storage: remember ? window.localStorage : window.sessionStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }));
    }
    return clients.get(remember);
  }

  function savePendingWrite(action) {
    try {
      window.sessionStorage.setItem(pendingWriteKey, JSON.stringify(action));
    } catch (error) {
      console.error("Could not preserve the requested notebook action.", error);
    }
  }

  function hasPendingWrite() {
    return window.sessionStorage.getItem(pendingWriteKey) !== null;
  }

  function consumePendingWrite() {
    const storedAction = window.sessionStorage.getItem(pendingWriteKey);
    if (!storedAction) return null;
    window.sessionStorage.removeItem(pendingWriteKey);
    try {
      const action = JSON.parse(storedAction);
      if (action.type === "start" || action.type === "resume") return action;
      if (action.type === "open" && typeof action.pageId === "string") return action;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      console.error("The requested notebook action could not be restored.", error);
    }
    return null;
  }

  async function withSignedInUser(callback, pendingAction = { type: "start" }) {
    let session;
    try {
      const remembered = window.localStorage.getItem(rememberKey) !== "false";
      const client = await getClient(remembered);
      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      session = result.data.session;
    } catch (error) {
      console.error("Could not verify the sign-in session before opening the notebook.", error);
      savePendingWrite(pendingAction);
      window.location.assign("auth.html?reason=check");
      return false;
    }

    if (!session) {
      savePendingWrite(pendingAction);
      window.location.assign("auth.html?reason=required");
      return false;
    }
    return callback();
  }

  window.MantraAuthClient = { getClient, withSignedInUser, hasPendingWrite, consumePendingWrite };
}());
