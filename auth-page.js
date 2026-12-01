"use strict";

(function () {
  const $ = selector => document.querySelector(selector);
  const tabs = { login: $("#loginTab"), signup: $("#signupTab") };
  const panels = {
    login: $("#loginPanel"),
    signup: $("#signupPanel"),
    forgot: $("#forgotPanel"),
    reset: $("#resetPanel")
  };
  const feedback = $("#authFeedback");
  const rememberKey = "mantraLekhan.rememberSession.v1";
  const languageKey = "mantraLekhan.language.v1";
  const profileTranslations = window.MantraProfileTranslations;
  const authTranslations = window.MantraAuthTranslations;
  const supportedLanguages = new Set(Object.keys(authTranslations));
  let currentLanguage = "hi";
  let dictionary;
  const allowedViews = new Set(["login", "signup", "forgot", "reset"]);
  const query = new URLSearchParams(window.location.search);
  const initialView = query.get("mode") === "signup" ? "signup" : "login";
  const continueWriting = query.get("reason") === "required" || window.MantraAuthClient.hasPendingWrite();

  try {
    const savedLanguage = window.localStorage.getItem(languageKey);
    if (savedLanguage === "other") currentLanguage = "en";
    else if (supportedLanguages.has(savedLanguage)) currentLanguage = savedLanguage;
  } catch (error) {
    console.error("Could not read the saved language preference.", error);
  }

  function text(key) {
    return dictionary[key] || profileTranslations.en[key] || authTranslations.en[key] || key;
  }

  function translateAuthPage() {
    const profileDictionary = profileTranslations[currentLanguage] || profileTranslations.en;
    dictionary = { ...profileDictionary, ...(authTranslations[currentLanguage] || authTranslations.en) };
    document.documentElement.lang = currentLanguage === "other" ? "en" : currentLanguage;
    document.documentElement.dir = ["ur", "sd", "ks"].includes(currentLanguage) ? "rtl" : "ltr";
    document.querySelectorAll("[data-auth-i18n]").forEach(node => {
      node.textContent = text(node.dataset.authI18n);
    });
    document.querySelectorAll("[data-auth-i18n-placeholder]").forEach(node => {
      node.placeholder = text(node.dataset.authI18nPlaceholder);
    });
    document.querySelectorAll("[data-auth-i18n-aria]").forEach(node => {
      node.setAttribute("aria-label", text(node.dataset.authI18nAria));
    });
    document.title = text(initialView === "signup" ? "titleSignup" : "titleLogin");
  }

  translateAuthPage();
  $("#rememberMe").checked = window.localStorage.getItem(rememberKey) !== "false";

  function setView(name) {
    if (!allowedViews.has(name)) return;
    Object.entries(panels).forEach(([key, panel]) => {
      panel.hidden = key !== name;
    });
    tabs.login.classList.toggle("active", name === "login");
    tabs.signup.classList.toggle("active", name === "signup");
    tabs.login.setAttribute("aria-selected", String(name === "login"));
    tabs.signup.setAttribute("aria-selected", String(name === "signup"));
    feedback.textContent = "";
    feedback.className = "auth-feedback";
    document.title = text(name === "signup" ? "titleSignup" : "titleLogin");
  }

  function setFeedback(message, kind = "error") {
    feedback.textContent = message;
    feedback.className = `auth-feedback ${kind}`;
  }

  function clearInvalidFields(form) {
    form.querySelectorAll("[aria-invalid='true']").forEach(field => field.removeAttribute("aria-invalid"));
  }

  function setBusy(form, busy, labelKey) {
    const button = form.querySelector("button[type='submit']");
    button.disabled = busy;
    button.querySelector("[data-submit-label]").textContent = text(busy ? "pleaseWait" : labelKey);
  }

  function rememberPreference() {
    const remember = $("#rememberMe").checked;
    window.localStorage.setItem(rememberKey, String(remember));
    return remember;
  }

  function signupDetails(form) {
    const values = new FormData(form);
    return {
      firstName: values.get("firstName"),
      middleName: values.get("middleName"),
      lastName: values.get("lastName"),
      mobileNumber: values.get("mobileNumber"),
      gender: values.get("gender"),
      dateOfBirth: values.get("dateOfBirth"),
      email: values.get("email"),
      password: values.get("password"),
      confirmPassword: values.get("confirmPassword")
    };
  }

  function focusFirstInvalid(form, errors) {
    const firstField = Object.keys(errors)[0];
    const names = {
      firstName: "firstName",
      middleName: "middleName",
      lastName: "lastName",
      mobileNumber: "mobileNumber",
      gender: "gender",
      dateOfBirth: "dateOfBirth",
      email: "email",
      password: "password",
      confirmPassword: "confirmPassword"
    };
    const input = form.elements.namedItem(names[firstField]);
    if (input) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
    const messages = {
      firstName: text("profileNameRequired"),
      middleName: text("middleNameLong"),
      lastName: text("profileNameRequired"),
      mobileNumber: text("profileMobileInvalid"),
      gender: text("chooseGender"),
      dateOfBirth: text("profileBirthInvalid"),
      email: text("emailInvalid"),
      password: text("profilePasswordTooShort"),
      confirmPassword: text("profilePasswordMismatch")
    };
    setFeedback(messages[firstField] || text("requestFailed"));
  }

  tabs.login.addEventListener("click", () => setView("login"));
  tabs.signup.addEventListener("click", () => setView("signup"));
  document.addEventListener("click", event => {
    const action = event.target.closest("[data-auth-action]");
    if (!action) return;
    if (action.dataset.authAction === "forgot") setView("forgot");
    else setView(action.dataset.authAction);
  });

  document.querySelectorAll("[data-toggle-password]").forEach(button => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.togglePassword);
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.textContent = text(visible ? "profileHidePassword" : "profileShowPassword");
      button.setAttribute("aria-label", button.textContent);
      button.setAttribute("aria-pressed", String(visible));
    });
  });

  const birthDateInput = $("#dateOfBirth");
  const today = new Date();
  birthDateInput.max = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
  birthDateInput.addEventListener("input", () => {
    const age = window.MantraAuthUtils.calculateAge(birthDateInput.value);
    $("#age").value = age === null ? "" : String(age);
  });

  $("#signupForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    clearInvalidFields(form);
    const details = signupDetails(form);
    const validation = window.MantraAuthUtils.validateSignup(details);
    if (Object.keys(validation.errors).length) {
      focusFirstInvalid(form, validation.errors);
      return;
    }

    setBusy(form, true, "createAccount");
    try {
      window.localStorage.setItem(rememberKey, "true");
      const client = await window.MantraAuthClient.getClient(true);
      const { data, error } = await client.auth.signUp({
        email: validation.values.email,
        password: details.password,
        options: {
          data: {
            first_name: validation.values.firstName,
            middle_name: validation.values.middleName || null,
            last_name: validation.values.lastName,
            mobile_number: validation.values.mobileNumber,
            gender: details.gender,
            date_of_birth: details.dateOfBirth
          },
          emailRedirectTo: new URL(continueWriting ? "index.html?continue=write" : "index.html", window.location.href).toString()
        }
      });
      if (error) {
        if (error.code === "user_already_exists" || /already (registered|exists)|user exists/i.test(error.message)) {
          throw new Error(text("duplicateAccount"));
        }
        throw new Error(error.message);
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error(text("duplicateAccount"));
      }
      if (data.session) {
        window.location.assign(continueWriting ? "index.html?continue=write" : "index.html");
        return;
      }
      setFeedback(text("signupSuccess"), "success");
      form.reset();
      $("#age").value = "";
    } catch (error) {
      setFeedback(`${text("requestFailed")}${error.message}`);
    } finally {
      setBusy(form, false, "createAccount");
    }
  });

  $("#loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    clearInvalidFields(form);
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.password.value;
    if (!form.elements.email.checkValidity()) {
      form.elements.email.setAttribute("aria-invalid", "true");
      setFeedback(text("emailInvalid"));
      form.elements.email.focus();
      return;
    }
    if (!password) {
      form.elements.password.setAttribute("aria-invalid", "true");
      setFeedback(text("passwordRequired"));
      form.elements.password.focus();
      return;
    }

    setBusy(form, true, "login");
    try {
      const remember = rememberPreference();
      const client = await window.MantraAuthClient.getClient(remember);
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === "invalid_credentials" || /invalid login credentials/i.test(error.message)) {
          throw new Error(text("loginIncorrect"));
        }
        throw new Error(error.message);
      }
      window.location.assign(continueWriting ? "index.html?continue=write" : "index.html");
    } catch (error) {
      setFeedback(`${text("requestFailed")}${error.message}`);
    } finally {
      setBusy(form, false, "login");
    }
  });

  $("#forgotForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const emailInput = form.elements.email;
    if (!emailInput.checkValidity()) {
      setFeedback(text("emailInvalid"));
      emailInput.focus();
      return;
    }
    setBusy(form, true, "sendReset");
    try {
      window.localStorage.setItem(rememberKey, "true");
      const client = await window.MantraAuthClient.getClient(true);
      const { error } = await client.auth.resetPasswordForEmail(emailInput.value.trim().toLowerCase(), {
        redirectTo: new URL("auth.html?mode=reset", window.location.href).toString()
      });
      if (error) throw error;
      setFeedback(text("forgotSuccess"), "success");
    } catch (error) {
      setFeedback(`${text("requestFailed")}${error.message}`);
    } finally {
      setBusy(form, false, "sendReset");
    }
  });

  $("#resetForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.password.value;
    if (password.length < 8) {
      setFeedback(text("profilePasswordTooShort"));
      form.elements.password.focus();
      return;
    }
    if (password !== form.elements.confirmPassword.value) {
      setFeedback(text("profilePasswordMismatch"));
      form.elements.confirmPassword.focus();
      return;
    }
    setBusy(form, true, "updatePassword");
    try {
      const remembered = window.localStorage.getItem(rememberKey) !== "false";
      const client = await window.MantraAuthClient.getClient(remembered);
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      setFeedback(text("resetSuccess"), "success");
      window.setTimeout(() => window.location.assign(continueWriting ? "index.html?continue=write" : "index.html"), 900);
    } catch (error) {
      setFeedback(`${text("requestFailed")}${error.message}`);
    } finally {
      setBusy(form, false, "updatePassword");
    }
  });

  const resetMode = new URLSearchParams(window.location.search).get("mode") === "reset";
  if (resetMode) {
    window.MantraAuthClient.getClient(window.localStorage.getItem(rememberKey) !== "false")
      .then(async client => {
        client.auth.onAuthStateChange(event => {
          if (event === "PASSWORD_RECOVERY") setView("reset");
        });
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (data.session) setView("reset");
        else setFeedback(text("resetInvalid"));
      })
      .catch(error => setFeedback(`${text("requestFailed")}${error.message}`));
  } else {
    setView(initialView);
    if (query.get("reason") === "required") {
      setFeedback(text("loginRequired"));
    } else if (query.get("reason") === "check") {
      setFeedback(text("sessionCheckError"));
    }
  }
}());
