(() => {
  "use strict";

  const utils = window.MantraAuthUtils;
  const i18n = window.MantraProfileI18n;
  let currentUser = null;
  let isEditingProfile = false;
  let sessionLoaded = false;
  let lastJourneyStats = null;

  function getActiveLanguage() {
    const select = document.getElementById("languageSelect");
    if (select && select.value) return select.value;
    try {
      return localStorage.getItem("mantraLekhan.language.v1") || "hi";
    } catch (error) {
      return "hi";
    }
  }

  function t(key) {
    return (i18n ? i18n.getDict(getActiveLanguage())[key] : "") || key;
  }

  function applyProfileTranslations() {
    document.querySelectorAll("[data-profile-i18n]").forEach(node => {
      const key = node.dataset.profileI18n;
      if (!key) return;
      if (node.dataset.profilePasswordToggle) {
        const input = document.getElementById(node.dataset.profilePasswordToggle);
        const isShown = input && input.type === "text";
        node.textContent = t(isShown ? "hide" : "show");
      } else {
        node.textContent = t(key);
      }
    });
    if (elements.profileEditToggleBtn) {
      elements.profileEditToggleBtn.textContent = t(isEditingProfile ? "editing" : "editProfile");
    }
    populateProfileFields();
    if (lastJourneyStats) {
      renderJourneyStats(lastJourneyStats);
    }
  }

  const elements = {
    authLink: document.getElementById("authLink"),
    profileNav: document.getElementById("profileNav"),
    profileMenu: document.getElementById("profileMenu"),
    profileSummary: document.getElementById("profileSummary"),
    profileAvatarInitials: document.getElementById("profileAvatarInitials"),
    profilePopoverName: document.getElementById("profilePopoverName"),
    profilePopoverEmail: document.getElementById("profilePopoverEmail"),
    profileCloseButton: document.getElementById("profileCloseButton"),
    signOutButton: document.getElementById("signOutButton"),
    profileHeaderAvatar: document.getElementById("profileHeaderAvatar"),
    profileHeaderName: document.getElementById("profileHeaderName"),
    profileHeaderEmail: document.getElementById("profileHeaderEmail"),
    profileHeaderSince: document.getElementById("profileHeaderSince"),
    profileEditToggleBtn: document.getElementById("profileEditToggleBtn"),
    profileJumpPasswordBtn: document.getElementById("profileJumpPasswordBtn"),
    profileLogoutBtn: document.getElementById("profileLogoutBtn"),
    profileForm: document.getElementById("profileForm"),
    profFirstName: document.getElementById("profFirstName"),
    profMiddleName: document.getElementById("profMiddleName"),
    profLastName: document.getElementById("profLastName"),
    profFullName: document.getElementById("profFullName"),
    profCountryCode: document.getElementById("profCountryCode"),
    profMobileNumber: document.getElementById("profMobileNumber"),
    profEmail: document.getElementById("profEmail"),
    profDateOfBirth: document.getElementById("profDateOfBirth"),
    profAge: document.getElementById("profAge"),
    profileSaveStatus: document.getElementById("profileSaveStatus"),
    profileEditActions: document.getElementById("profileEditActions"),
    profileSaveBtn: document.getElementById("profileSaveBtn"),
    profileCancelBtn: document.getElementById("profileCancelBtn"),
    journeyTotalMantras: document.getElementById("journeyTotalMantras"),
    journeyWritingDays: document.getElementById("journeyWritingDays"),
    journeyCurrentStreak: document.getElementById("journeyCurrentStreak"),
    journeyLongestStreak: document.getElementById("journeyLongestStreak"),
    journeyTotalCoins: document.getElementById("journeyTotalCoins"),
    journeySavedPages: document.getElementById("journeySavedPages"),
    journeyAchievements: document.getElementById("journeyAchievements"),
    journeyRecentActivity: document.getElementById("journeyRecentActivity"),
    profilePasswordForm: document.getElementById("profilePasswordForm"),
    profileCurrentPassword: document.getElementById("profileCurrentPassword"),
    profileNewPassword: document.getElementById("profileNewPassword"),
    profileConfirmPassword: document.getElementById("profileConfirmPassword"),
    profilePasswordStrength: document.getElementById("profilePasswordStrength"),
    profilePasswordStatus: document.getElementById("profilePasswordStatus"),
    profilePasswordSaveBtn: document.getElementById("profilePasswordSaveBtn")
  };

  function setFormStatus(el, message, isError = false) {
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.textContent = "";
      el.classList.remove("is-error", "is-success");
      return;
    }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle("is-error", isError);
    el.classList.toggle("is-success", !isError);
  }

  function stripCountryCode(mobileNumber, countryCode) {
    if (!mobileNumber) return "";
    if (countryCode && countryCode !== "OTHER" && mobileNumber.startsWith(countryCode)) {
      return mobileNumber.slice(countryCode.length);
    }
    return mobileNumber.replace(/^\+/, "");
  }

  function setProfileEditMode(editing) {
    isEditingProfile = Boolean(editing);
    if (!elements.profFirstName) return;
    elements.profFirstName.readOnly = !isEditingProfile;
    elements.profMiddleName.readOnly = !isEditingProfile;
    elements.profLastName.readOnly = !isEditingProfile;
    elements.profMobileNumber.readOnly = !isEditingProfile;
    elements.profDateOfBirth.readOnly = !isEditingProfile;
    elements.profCountryCode.disabled = !isEditingProfile;
    elements.profileEditActions.classList.toggle("hidden", !isEditingProfile);
    if (elements.profileEditToggleBtn) {
      elements.profileEditToggleBtn.textContent = t(isEditingProfile ? "editing" : "editProfile");
      elements.profileEditToggleBtn.disabled = isEditingProfile;
    }
  }

  function updateProfileAgeField() {
    if (!elements.profDateOfBirth || !elements.profAge) return;
    const dob = elements.profDateOfBirth.value;
    if (!dob) {
      elements.profAge.value = "";
      return;
    }
    const res = utils.calculateAge(dob);
    elements.profAge.value = res.valid ? `${res.age} ${t("yearsUnit")}` : res.error;
  }

  function populateProfileFields() {
    if (!currentUser || !elements.profFirstName) return;
    const fullName = utils.formatFullName(currentUser);
    const initials = utils.getUserInitials(currentUser);

    if (elements.profileHeaderAvatar) elements.profileHeaderAvatar.textContent = initials;
    if (elements.profileHeaderName) elements.profileHeaderName.textContent = fullName || t("myProfile");
    if (elements.profileHeaderEmail) elements.profileHeaderEmail.textContent = currentUser.email || "";
    if (elements.profileHeaderSince) {
      const since = currentUser.createdAt
        ? new Date(currentUser.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
        : "";
      elements.profileHeaderSince.textContent = since ? `${t("memberSince")} ${since}` : "";
    }

    elements.profFirstName.value = currentUser.firstName || "";
    elements.profMiddleName.value = currentUser.middleName || "";
    elements.profLastName.value = currentUser.lastName || "";
    elements.profFullName.value = fullName;
    elements.profCountryCode.value = currentUser.countryCode || "+91";
    elements.profMobileNumber.value = stripCountryCode(currentUser.mobileNumber, currentUser.countryCode);
    elements.profEmail.value = currentUser.email || "";
    elements.profDateOfBirth.value = currentUser.dateOfBirth || "";
    elements.profDateOfBirth.max = new Date().toISOString().split("T")[0];
    updateProfileAgeField();
  }

  function renderHeaderAccount() {
    const loggedIn = Boolean(currentUser);
    if (elements.authLink) elements.authLink.hidden = loggedIn;
    if (elements.profileNav) elements.profileNav.hidden = !loggedIn;
    if (elements.profileMenu) elements.profileMenu.hidden = !loggedIn;

    if (loggedIn) {
      const fullName = utils.formatFullName(currentUser);
      const initials = utils.getUserInitials(currentUser);
      if (elements.profileAvatarInitials) elements.profileAvatarInitials.textContent = initials;
      if (elements.profilePopoverName) elements.profilePopoverName.textContent = fullName;
      if (elements.profilePopoverEmail) elements.profilePopoverEmail.textContent = currentUser.email || "";
    }
    populateProfileFields();
  }

  function renderJourneyStats(stats) {
    if (!elements.journeyTotalMantras || !stats) return;
    lastJourneyStats = stats;
    elements.journeyTotalMantras.textContent = String(stats.totalMantras || 0);
    elements.journeyWritingDays.textContent = String(stats.writingDays || 0);
    elements.journeyCurrentStreak.textContent = `${stats.currentStreak || 0} ${t("daysUnit")}`;
    elements.journeyLongestStreak.textContent = `${stats.longestStreak || 0} ${t("daysUnit")}`;
    elements.journeyTotalCoins.textContent = String(stats.coins || 0);
    elements.journeySavedPages.textContent = String(stats.savedPagesCount || 0);

    if (elements.journeyAchievements) {
      const badges = Array.isArray(stats.achievements) ? stats.achievements : [];
      if (!badges.length) {
        elements.journeyAchievements.textContent = t("noAchievementsYet");
      } else {
        elements.journeyAchievements.replaceChildren(...badges.map(badge => {
          const span = document.createElement("span");
          span.className = "journey-badge";
          span.textContent = badge;
          return span;
        }));
      }
    }

    if (elements.journeyRecentActivity) {
      const recent = Array.isArray(stats.recentPages) ? stats.recentPages : [];
      if (!recent.length) {
        const li = document.createElement("li");
        li.textContent = t("noRecentActivity");
        elements.journeyRecentActivity.replaceChildren(li);
      } else {
        elements.journeyRecentActivity.replaceChildren(...recent.map(page => {
          const li = document.createElement("li");
          const linesCount = Array.isArray(page.lines)
            ? page.lines.filter(l => String(l || "").trim()).length
            : 0;
          const dateText = page.updatedAt
            ? new Date(page.updatedAt).toLocaleDateString()
            : "";
          li.textContent = `${page.title || "Untitled"} — ${linesCount} ${t("linesUnit")} (${dateText})`;
          return li;
        }));
      }
    }
  }

  async function loadSession() {
    try {
      const response = await fetch("/api/auth?action=session", { credentials: "same-origin" });
      const data = await response.json();
      currentUser = data && data.authenticated ? data.user : null;
    } catch (error) {
      currentUser = null;
    } finally {
      sessionLoaded = true;
      renderHeaderAccount();
      window.dispatchEvent(new CustomEvent("mantra:auth-changed", { detail: { user: currentUser } }));
    }
    return currentUser;
  }

  async function logout() {
    try {
      await fetch("/api/auth?action=logout", {
        method: "POST",
        credentials: "same-origin"
      });
    } catch (error) {
      // Ignore network errors on logout
    }
    currentUser = null;
    isEditingProfile = false;
    setProfileEditMode(false);
    if (elements.profileMenu) elements.profileMenu.open = false;
    renderHeaderAccount();
    window.dispatchEvent(new CustomEvent("mantra:auth-changed", { detail: { user: null } }));
  }

  // Event listeners for profile popover & page
  if (elements.profileCloseButton && elements.profileMenu) {
    elements.profileCloseButton.addEventListener("click", () => {
      elements.profileMenu.open = false;
      if (elements.profileSummary) elements.profileSummary.focus();
    });
  }

  if (elements.signOutButton) {
    elements.signOutButton.addEventListener("click", logout);
  }
  if (elements.profileLogoutBtn) {
    elements.profileLogoutBtn.addEventListener("click", logout);
  }

  document.addEventListener("click", event => {
    const navBtn = event.target.closest("[data-profile-nav]");
    if (navBtn) {
      if (elements.profileMenu) elements.profileMenu.open = false;
      window.dispatchEvent(new CustomEvent("mantra:open-profile", {
        detail: { section: navBtn.dataset.profileNav }
      }));
      return;
    }

    const toggle = event.target.closest("[data-profile-password-toggle]");
    if (toggle) {
      const input = document.getElementById(toggle.dataset.profilePasswordToggle);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = t(show ? "hide" : "show");
      toggle.setAttribute("aria-pressed", String(show));
    }
  });

  if (elements.profileEditToggleBtn) {
    elements.profileEditToggleBtn.addEventListener("click", () => {
      setFormStatus(elements.profileSaveStatus, "");
      setProfileEditMode(true);
      if (elements.profFirstName) elements.profFirstName.focus();
    });
  }

  if (elements.profileCancelBtn) {
    elements.profileCancelBtn.addEventListener("click", () => {
      populateProfileFields();
      setProfileEditMode(false);
      setFormStatus(elements.profileSaveStatus, "");
    });
  }

  if (elements.profDateOfBirth) {
    elements.profDateOfBirth.addEventListener("input", updateProfileAgeField);
    elements.profDateOfBirth.addEventListener("change", updateProfileAgeField);
  }

  if (elements.profileJumpPasswordBtn) {
    elements.profileJumpPasswordBtn.addEventListener("click", () => {
      const section = document.getElementById("profilePasswordSection");
      if (section) section.scrollIntoView({ behavior: "smooth" });
      if (elements.profileCurrentPassword) elements.profileCurrentPassword.focus();
    });
  }

  if (elements.profileForm) {
    elements.profileForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!isEditingProfile) return;
      setFormStatus(elements.profileSaveStatus, "");

      const payload = {
        firstName: elements.profFirstName.value,
        middleName: elements.profMiddleName.value,
        lastName: elements.profLastName.value,
        countryCode: elements.profCountryCode.value,
        mobileNumber: elements.profMobileNumber.value,
        dateOfBirth: elements.profDateOfBirth.value
      };

      const validation = utils.validateProfileUpdateInput(payload);
      if (!validation.valid) {
        setFormStatus(elements.profileSaveStatus, validation.error, true);
        return;
      }

      elements.profileSaveBtn.disabled = true;
      elements.profileSaveBtn.textContent = "Saving...";
      try {
        const response = await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok) {
          setFormStatus(elements.profileSaveStatus, data.error || "Could not update profile.", true);
          return;
        }
        currentUser = data.profile;
        setProfileEditMode(false);
        renderHeaderAccount();
        setFormStatus(elements.profileSaveStatus, "Profile updated successfully.", false);
      } catch (error) {
        setFormStatus(elements.profileSaveStatus, "Could not reach the server. Please try again.", true);
      } finally {
        elements.profileSaveBtn.disabled = false;
        elements.profileSaveBtn.textContent = "Save Changes";
      }
    });
  }

  if (elements.profileNewPassword) {
    elements.profileNewPassword.addEventListener("input", () => {
      const check = utils.evaluatePasswordStrength(elements.profileNewPassword.value);
      if (!elements.profileNewPassword.value) {
        elements.profilePasswordStrength.textContent = "Minimum 8 characters.";
        return;
      }
      elements.profilePasswordStrength.textContent = check.valid
        ? `Password strength: ${check.label}`
        : check.error;
    });
  }

  if (elements.profilePasswordForm) {
    elements.profilePasswordForm.addEventListener("submit", async event => {
      event.preventDefault();
      setFormStatus(elements.profilePasswordStatus, "");
      const currentPassword = elements.profileCurrentPassword.value;
      const newPassword = elements.profileNewPassword.value;
      const confirmPassword = elements.profileConfirmPassword.value;

      if (!currentPassword) {
        setFormStatus(elements.profilePasswordStatus, "Please enter your current password.", true);
        return;
      }
      const strength = utils.evaluatePasswordStrength(newPassword);
      if (!strength.valid) {
        setFormStatus(elements.profilePasswordStatus, strength.error, true);
        return;
      }
      if (newPassword !== confirmPassword) {
        setFormStatus(elements.profilePasswordStatus, "New password and confirm password do not match.", true);
        return;
      }

      elements.profilePasswordSaveBtn.disabled = true;
      elements.profilePasswordSaveBtn.textContent = "Updating...";
      try {
        const response = await fetch("/api/auth?action=change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
        });
        const data = await response.json();
        if (!response.ok) {
          setFormStatus(elements.profilePasswordStatus, data.error || "Could not update password.", true);
          return;
        }
        elements.profilePasswordForm.reset();
        elements.profilePasswordStrength.textContent = "Minimum 8 characters.";
        setFormStatus(elements.profilePasswordStatus, data.message || "Password updated.", false);
      } catch (error) {
        setFormStatus(elements.profilePasswordStatus, "Could not reach the server. Please try again.", true);
      } finally {
        elements.profilePasswordSaveBtn.disabled = false;
        elements.profilePasswordSaveBtn.textContent = "Update Password";
      }
    });
  }

  window.addEventListener("mantra:languagechange", applyProfileTranslations);
  applyProfileTranslations();

  window.MantraAccount = {
    loadSession,
    getUser: () => currentUser,
    isSessionLoaded: () => sessionLoaded,
    logout,
    renderJourneyStats,
    requireAuth: (nextMode = "write") => {
      if (currentUser) return true;
      window.location.href = `auth.html?next=${encodeURIComponent(nextMode)}`;
      return false;
    }
  };
})();
