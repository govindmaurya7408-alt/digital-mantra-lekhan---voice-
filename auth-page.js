(() => {
  "use strict";

  const utils = window.MantraAuthUtils;
  const params = new URLSearchParams(window.location.search);
  const nextTarget = params.get("next") === "write" ? "./?continue=write" : "./";

  try {
    if (localStorage.getItem("mantraLekhan.theme.v1") === "dark") {
      document.documentElement.dataset.theme = "dark";
    }
  } catch (error) {
    // Ignore storage errors
  }

  const elements = {
    status: document.getElementById("authGlobalStatus"),
    tabLogin: document.getElementById("tabLogin"),
    tabRegister: document.getElementById("tabRegister"),
    loginForm: document.getElementById("loginForm"),
    registerForm: document.getElementById("registerForm"),
    forgotForm: document.getElementById("forgotForm"),
    resetForm: document.getElementById("resetForm"),
    loginEmail: document.getElementById("loginEmail"),
    loginPassword: document.getElementById("loginPassword"),
    loginRemember: document.getElementById("loginRemember"),
    loginSubmit: document.getElementById("loginSubmit"),
    regFirstName: document.getElementById("regFirstName"),
    regMiddleName: document.getElementById("regMiddleName"),
    regLastName: document.getElementById("regLastName"),
    regCountryCode: document.getElementById("regCountryCode"),
    regMobileNumber: document.getElementById("regMobileNumber"),
    regEmail: document.getElementById("regEmail"),
    regDateOfBirth: document.getElementById("regDateOfBirth"),
    regAge: document.getElementById("regAge"),
    regPassword: document.getElementById("regPassword"),
    regConfirmPassword: document.getElementById("regConfirmPassword"),
    regPasswordStrength: document.getElementById("regPasswordStrength"),
    regAcceptTerms: document.getElementById("regAcceptTerms"),
    registerSubmit: document.getElementById("registerSubmit"),
    forgotEmail: document.getElementById("forgotEmail"),
    forgotSubmit: document.getElementById("forgotSubmit"),
    forgotResetLinkWrap: document.getElementById("forgotResetLinkWrap"),
    resetPassword: document.getElementById("resetPassword"),
    resetConfirmPassword: document.getElementById("resetConfirmPassword"),
    resetSubmit: document.getElementById("resetSubmit")
  };

  // Prevent future dates in date picker
  const todayIso = new Date().toISOString().split("T")[0];
  elements.regDateOfBirth.max = todayIso;

  function setStatus(message, isError = false) {
    if (!message) {
      elements.status.hidden = true;
      elements.status.textContent = "";
      elements.status.classList.remove("is-error", "is-success");
      return;
    }
    elements.status.hidden = false;
    elements.status.textContent = message;
    elements.status.classList.toggle("is-error", isError);
    elements.status.classList.toggle("is-success", !isError);
  }

  function showMode(mode) {
    setStatus("");
    elements.loginForm.classList.toggle("hidden", mode !== "login");
    elements.registerForm.classList.toggle("hidden", mode !== "register");
    elements.forgotForm.classList.toggle("hidden", mode !== "forgot");
    elements.resetForm.classList.toggle("hidden", mode !== "reset");

    elements.tabLogin.classList.toggle("active", mode === "login");
    elements.tabRegister.classList.toggle("active", mode === "register");
    elements.tabLogin.setAttribute("aria-selected", String(mode === "login"));
    elements.tabRegister.setAttribute("aria-selected", String(mode === "register"));
  }

  // Real-time age calculation
  function updateCalculatedAge() {
    const val = elements.regDateOfBirth.value;
    if (!val) {
      elements.regAge.value = "";
      return;
    }
    const result = utils.calculateAge(val);
    if (!result.valid) {
      elements.regAge.value = result.error;
      elements.regDateOfBirth.setCustomValidity(result.error);
    } else {
      elements.regAge.value = `${result.age} years`;
      elements.regDateOfBirth.setCustomValidity("");
    }
  }

  elements.regDateOfBirth.addEventListener("input", updateCalculatedAge);
  elements.regDateOfBirth.addEventListener("change", updateCalculatedAge);

  // Password strength feedback
  elements.regPassword.addEventListener("input", () => {
    const check = utils.evaluatePasswordStrength(elements.regPassword.value);
    if (!elements.regPassword.value) {
      elements.regPasswordStrength.textContent = "Use at least 8 characters with letters and numbers.";
      return;
    }
    elements.regPasswordStrength.textContent = check.valid
      ? `Password strength: ${check.label}`
      : check.error;
  });

  // Show/Hide password toggles
  document.addEventListener("click", event => {
    const toggle = event.target.closest("[data-toggle-password]");
    if (toggle) {
      const input = document.getElementById(toggle.dataset.togglePassword);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = show ? "Hide" : "Show";
      toggle.setAttribute("aria-pressed", String(show));
      return;
    }

    const tabBtn = event.target.closest("[data-auth-tab]");
    if (tabBtn) {
      showMode(tabBtn.dataset.authTab);
    }
  });

  document.getElementById("forgotPasswordLink").addEventListener("click", () => {
    elements.forgotEmail.value = elements.loginEmail.value;
    elements.forgotResetLinkWrap.hidden = true;
    showMode("forgot");
  });

  // Check if already logged in
  fetch("/api/auth?action=session", { credentials: "same-origin" })
    .then(res => res.json())
    .then(data => {
      if (data && data.authenticated && params.get("mode") !== "reset") {
        window.location.href = nextTarget;
      }
    })
    .catch(() => {});

  if (params.get("mode") === "register") {
    showMode("register");
  } else if (params.get("mode") === "reset" && params.get("token")) {
    showMode("reset");
  } else {
    showMode("login");
  }

  // Login submit
  elements.loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    setStatus("");
    const email = utils.normalizeEmail(elements.loginEmail.value);
    const password = elements.loginPassword.value;
    if (!utils.isValidEmail(email) || !password) {
      setStatus("Please enter a valid Gmail address and password.", true);
      return;
    }

    elements.loginSubmit.disabled = true;
    elements.loginSubmit.textContent = "Signing in...";
    try {
      const response = await fetch("/api/auth?action=login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email,
          password,
          rememberMe: elements.loginRemember.checked
        })
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus(data.error || "Login failed. Please try again.", true);
        return;
      }
      setStatus("Signed in successfully! Redirecting...", false);
      window.location.href = nextTarget;
    } catch (error) {
      setStatus("Could not reach the server. Please try again.", true);
    } finally {
      elements.loginSubmit.disabled = false;
      elements.loginSubmit.textContent = "Login";
    }
  });

  // Register submit
  elements.registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    setStatus("");
    const payload = {
      firstName: elements.regFirstName.value,
      middleName: elements.regMiddleName.value,
      lastName: elements.regLastName.value,
      countryCode: elements.regCountryCode.value,
      mobileNumber: elements.regMobileNumber.value,
      email: elements.regEmail.value,
      dateOfBirth: elements.regDateOfBirth.value,
      password: elements.regPassword.value,
      confirmPassword: elements.regConfirmPassword.value,
      acceptTerms: elements.regAcceptTerms.checked
    };

    const validation = utils.validateRegistrationInput(payload);
    if (!validation.valid) {
      setStatus(validation.error, true);
      return;
    }

    elements.registerSubmit.disabled = true;
    elements.registerSubmit.textContent = "Creating account...";
    try {
      const response = await fetch("/api/auth?action=register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus(data.error || "Registration failed. Please try again.", true);
        return;
      }
      setStatus("Account created! Redirecting to your notebook...", false);
      window.location.href = nextTarget;
    } catch (error) {
      setStatus("Could not reach the server. Please try again.", true);
    } finally {
      elements.registerSubmit.disabled = false;
      elements.registerSubmit.textContent = "Create Account";
    }
  });

  // Forgot Password submit
  elements.forgotForm.addEventListener("submit", async event => {
    event.preventDefault();
    setStatus("");
    const email = utils.normalizeEmail(elements.forgotEmail.value);
    if (!utils.isValidEmail(email)) {
      setStatus("Please enter a valid Gmail address.", true);
      return;
    }

    elements.forgotSubmit.disabled = true;
    elements.forgotSubmit.textContent = "Generating link...";
    try {
      const response = await fetch("/api/auth?action=forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus(data.error || "Could not process request.", true);
        return;
      }
      setStatus(data.message, false);
      if (data.resetLink) {
        elements.forgotResetLinkWrap.hidden = false;
        const link = document.createElement("a");
        link.href = data.resetLink;
        link.className = "primary-button";
        link.textContent = "Open Password Reset Page";
        elements.forgotResetLinkWrap.replaceChildren(link);
      }
    } catch (error) {
      setStatus("Could not reach the server. Please try again.", true);
    } finally {
      elements.forgotSubmit.disabled = false;
      elements.forgotSubmit.textContent = "Send Reset Link";
    }
  });

  // Reset Password submit
  elements.resetForm.addEventListener("submit", async event => {
    event.preventDefault();
    setStatus("");
    const token = params.get("token") || "";
    const newPassword = elements.resetPassword.value;
    const confirmPassword = elements.resetConfirmPassword.value;

    const strength = utils.evaluatePasswordStrength(newPassword);
    if (!strength.valid) {
      setStatus(strength.error, true);
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus("New password and confirm password do not match.", true);
      return;
    }

    elements.resetSubmit.disabled = true;
    elements.resetSubmit.textContent = "Resetting...";
    try {
      const response = await fetch("/api/auth?action=reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword, confirmPassword })
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus(data.error || "Could not reset password.", true);
        return;
      }
      setStatus(data.message, false);
      window.setTimeout(() => showMode("login"), 1200);
    } catch (error) {
      setStatus("Could not reach the server. Please try again.", true);
    } finally {
      elements.resetSubmit.disabled = false;
      elements.resetSubmit.textContent = "Reset Password";
    }
  });
})();
