"use strict";

(function () {
  const profileNav = document.getElementById("profileNav");
  const profileView = document.getElementById("profileView");
  const profileForm = document.getElementById("profileForm");
  const passwordForm = document.getElementById("profilePasswordForm");
  const profileStatus = document.getElementById("profileSaveStatus");
  const passwordStatus = document.getElementById("profilePasswordStatus");
  const birthDate = document.getElementById("profileBirthDate");
  const rememberKey = "mantraLekhan.rememberSession.v1";
  const genders = new Set(["Male", "Female", "Other", "Prefer not to say"]);
  const profileState = window.MantraProfileState;

  function language() {
    return document.getElementById("languageSelect").value || "en";
  }

  function text(key) {
    const translations = window.MantraProfileTranslations;
    const dictionary = translations[language()] || translations.en;
    return dictionary[key] || translations.en[key] || key;
  }

  function translateProfile() {
    document.querySelectorAll("[data-profile-i18n]").forEach(node => {
      const key = node.dataset.profileI18n;
      node.textContent = text(key);
    });
    document.querySelectorAll("[data-profile-password-toggle]").forEach(button => {
      const visible = button.getAttribute("aria-pressed") === "true";
      const key = visible ? "profileHidePassword" : "profileShowPassword";
      button.textContent = text(key);
      button.setAttribute("aria-label", text(key));
    });
  }

  function calculateAge() {
    const age = window.MantraAuthUtils.calculateAge(birthDate.value);
    document.getElementById("profileAge").value = age === null ? "" : String(age);
  }

  function setStatus(node, message, success = false) {
    node.textContent = message;
    node.classList.toggle("success", success);
  }

  function updateFormFromSession() {
    const { user, profile, error } = profileState;
    profileNav.hidden = !user;

    if (!user) {
      profileForm.reset();
      passwordForm.reset();
      document.getElementById("profileEmail").value = "";
      document.getElementById("profileAge").value = "";
      setStatus(profileStatus, "");
      setStatus(passwordStatus, "");
      if (!profileView.classList.contains("hidden")) {
        document.querySelector('[data-view="home"]').click();
      }
      return;
    }

    if (!profile) {
      profileForm.reset();
      document.getElementById("profileEmail").value = user.email || "";
      setStatus(profileStatus, error ? text("profileLoadError") : "");
      document.getElementById("profileAge").value = "";
      return;
    }

    document.getElementById("profileEmail").value = user.email || "";
    profileForm.elements.firstName.value = profile.first_name || "";
    profileForm.elements.middleName.value = profile.middle_name || "";
    profileForm.elements.lastName.value = profile.last_name || "";
    profileForm.elements.mobileNumber.value = profile.mobile_number || "";
    profileForm.elements.gender.value = profile.gender || "";
    birthDate.value = profile.date_of_birth || "";
    calculateAge();
    setStatus(profileStatus, error ? text("profileLoadError") : "");
  }

  function rememberSession() {
    return window.localStorage.getItem(rememberKey) !== "false";
  }

  function profileValues() {
    return {
      first_name: profileForm.elements.firstName.value.trim(),
      middle_name: profileForm.elements.middleName.value.trim() || null,
      last_name: profileForm.elements.lastName.value.trim(),
      mobile_number: window.MantraAuthUtils.normalizeMobile(profileForm.elements.mobileNumber.value),
      gender: profileForm.elements.gender.value,
      date_of_birth: birthDate.value
    };
  }

  function validateProfile(values) {
    if (!values.first_name || !values.last_name) return text("profileNameRequired");
    if (values.first_name.length > 80 || values.last_name.length > 80 || (values.middle_name && values.middle_name.length > 80)) {
      return text("profileNameRequired");
    }
    if (!/^\+?[0-9]{7,15}$/.test(values.mobile_number)) return text("profileMobileInvalid");
    if (!genders.has(values.gender)) return text("profileSaveError");
    if (window.MantraAuthUtils.calculateAge(values.date_of_birth) === null) return text("profileBirthInvalid");
    return "";
  }

  profileForm.addEventListener("submit", async event => {
    event.preventDefault();
    const user = profileState.user;
    if (!user || !profileState.profile) {
      setStatus(profileStatus, text("profileLoadError"));
      return;
    }

    const values = profileValues();
    const validationMessage = validateProfile(values);
    if (validationMessage) {
      setStatus(profileStatus, validationMessage);
      return;
    }

    const buttons = profileForm.querySelectorAll('button[type="submit"]');
    buttons.forEach(button => {
      button.disabled = true;
    });
    try {
      const client = await window.MantraAuthClient.getClient(rememberSession());
      const { data, error } = await client
        .from("profiles")
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq("id", user.id)
        .select("first_name,middle_name,last_name,mobile_number,gender,date_of_birth")
        .single();
      if (error) throw error;
      const updatedProfile = { ...(profileState.profile || {}), ...data };
      profileState.profile = updatedProfile;
      profileState.error = null;
      window.dispatchEvent(new CustomEvent("mantra:profile-updated", {
        detail: { user: profileState.user, profile: updatedProfile, error: null }
      }));
      setStatus(profileStatus, text("profileSaved"), true);
    } catch (error) {
      console.error("Could not save the user's profile.", error);
      setStatus(profileStatus, text("profileSaveError"));
    } finally {
      buttons.forEach(button => {
        button.disabled = false;
      });
    }
  });

  passwordForm.addEventListener("submit", async event => {
    event.preventDefault();
    const user = profileState.user;
    const currentPassword = passwordForm.elements.currentPassword.value;
    const newPassword = passwordForm.elements.newPassword.value;
    const confirmPassword = passwordForm.elements.confirmPassword.value;
    if (!user || !currentPassword) {
      setStatus(passwordStatus, text("profileCurrentPasswordWrong"));
      return;
    }
    if (newPassword.length < 8) {
      setStatus(passwordStatus, text("profilePasswordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus(passwordStatus, text("profilePasswordMismatch"));
      return;
    }

    const buttons = passwordForm.querySelectorAll('button[type="submit"]');
    buttons.forEach(button => {
      button.disabled = true;
    });
    try {
      const client = await window.MantraAuthClient.getClient(rememberSession());
      const { error: verificationError } = await client.auth.signInWithPassword({
        email: user.email,
        password: currentPassword
      });
      if (verificationError) {
        setStatus(passwordStatus, text("profileCurrentPasswordWrong"));
        return;
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw error;
      passwordForm.reset();
      setStatus(passwordStatus, text("profilePasswordUpdated"), true);
    } catch (error) {
      console.error("Could not change the user's password.", error);
      setStatus(passwordStatus, text("profilePasswordError"));
    } finally {
      buttons.forEach(button => {
        button.disabled = false;
      });
    }
  });

  birthDate.addEventListener("input", calculateAge);
  const today = new Date();
  birthDate.max = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");

  document.querySelectorAll("[data-profile-password-toggle]").forEach(button => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.profilePasswordToggle);
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-pressed", String(visible));
      const key = visible ? "profileHidePassword" : "profileShowPassword";
      button.textContent = text(key);
      button.setAttribute("aria-label", text(key));
    });
  });

  window.addEventListener("mantra:profile-session", updateFormFromSession);
  window.addEventListener("mantra:languagechange", translateProfile);
  updateFormFromSession();
  translateProfile();
}());
