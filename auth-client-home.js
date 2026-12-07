"use strict";

(function () {
  const authLink = document.getElementById("authLink");
  const profileMenu = document.getElementById("profileMenu");
  const profileSummary = document.getElementById("profileSummary");
  const profileCloseButton = document.getElementById("profileCloseButton");
  const profileFields = document.getElementById("profileFields");
  const authWelcome = document.getElementById("authWelcome");
  const authStatus = document.getElementById("authStatus");
  const signOutButton = document.getElementById("signOutButton");
  const profileNav = document.getElementById("profileNav");
  const rememberKey = "mantraLekhan.rememberSession.v1";
  const profileState = window.MantraProfileState = { user: null, profile: null, error: null };
  let latestUser = null;
  let latestProfile = null;

  function profileText(key) {
    const language = document.getElementById("languageSelect").value;
    const translations = window.MantraProfileTranslations;
    const dictionary = translations[language] || translations.en;
    return dictionary[key] || translations.en[key] || key;
  }

  function publishProfileState() {
    window.dispatchEvent(new CustomEvent("mantra:profile-session", {
      detail: { user: profileState.user, profile: profileState.profile, error: profileState.error }
    }));
  }

  function showError(message) {
    if (authStatus) authStatus.textContent = message;
  }

  function isMissingTimeZoneColumn(error) {
    if (!error) return false;
    const message = [error.message, error.details, error.hint].filter(Boolean).join(" ");
    return ["42703", "PGRST204"].includes(error.code)
      && message.toLowerCase().includes("preferred_timezone");
  }

  function addProfileField(labelKey, value) {
    if (!value) return;
    const line = document.createElement("p");
    const title = document.createElement("strong");
    title.textContent = `${profileText(labelKey)}: `;
    line.append(title, document.createTextNode(value));
    profileFields.append(line);
  }

  function renderProfileSummary() {
    if (!latestUser) return;
    profileFields.replaceChildren();
    const firstName = latestProfile && latestProfile.first_name
      ? latestProfile.first_name
      : latestUser.user_metadata && latestUser.user_metadata.first_name || "there";
    authWelcome.textContent = profileText("welcomeName").replace("{name}", firstName);
    addProfileField("profileFirstName", latestProfile && latestProfile.first_name);
    addProfileField("profileMiddleName", latestProfile && latestProfile.middle_name);
    addProfileField("profileLastName", latestProfile && latestProfile.last_name);
    addProfileField("profileMobile", latestProfile && latestProfile.mobile_number);
    const genderKeys = {
      Male: "genderMale",
      Female: "genderFemale",
      Other: "genderOther",
      "Prefer not to say": "genderPreferNot"
    };
    addProfileField("profileGender", latestProfile && profileText(genderKeys[latestProfile.gender] || "genderOther"));
    addProfileField("profileBirthDate", latestProfile && latestProfile.date_of_birth);
    addProfileField("profileEmail", latestUser.email);
  }

  async function renderSession(client, session) {
    if (!session || !session.user) {
      latestUser = null;
      latestProfile = null;
      profileState.user = null;
      profileState.profile = null;
      profileState.error = null;
      authLink.hidden = false;
      profileMenu.hidden = true;
      profileNav.hidden = true;
      authWelcome.hidden = true;
      publishProfileState();
      return;
    }

    latestUser = session.user;
    latestProfile = null;
    profileState.user = latestUser;
    profileState.profile = null;
    profileState.error = null;
    authLink.hidden = true;
    profileMenu.hidden = false;
    profileNav.hidden = false;
    authWelcome.hidden = false;
    authStatus.textContent = "";
    publishProfileState();

    const { user } = session;
    let result = await client
      .from("profiles")
      .select("first_name,middle_name,last_name,mobile_number,gender,date_of_birth,preferred_timezone")
      .eq("id", user.id)
      .maybeSingle();

    if (isMissingTimeZoneColumn(result.error)) {
      result = await client
        .from("profiles")
        .select("first_name,middle_name,last_name,mobile_number,gender,date_of_birth")
        .eq("id", user.id)
        .maybeSingle();
    }

    if (result.error) {
      latestProfile = null;
      profileState.error = "load";
      showError(profileText("profileLoadError"));
    } else {
      latestProfile = result.data;
      profileState.error = latestProfile ? null : "load";
      if (!latestProfile) showError(profileText("profileLoadError"));
      else authStatus.textContent = "";
    }

    profileState.profile = latestProfile;
    renderProfileSummary();
    publishProfileState();
  }

  async function initialize() {
    try {
      const storedPreference = window.localStorage.getItem(rememberKey);
      const client = await window.MantraAuthClient.getClient(storedPreference !== "false");
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      await renderSession(client, data.session);
      client.auth.onAuthStateChange((_event, session) => {
        renderSession(client, session).catch(error => {
          showError(`Your profile could not be updated: ${error.message}`);
        });
      });
    } catch (error) {
      showError(`Sign-in is unavailable: ${error.message}`);
    }
  }

  signOutButton.addEventListener("click", async () => {
    signOutButton.disabled = true;
    try {
      const remembered = window.localStorage.getItem(rememberKey) !== "false";
      const client = await window.MantraAuthClient.getClient(remembered);
      const { error } = await client.auth.signOut();
      if (error) throw error;
      profileMenu.open = false;
      authStatus.textContent = "You have been securely signed out.";
    } catch (error) {
      showError(`Could not sign out: ${error.message}`);
    } finally {
      signOutButton.disabled = false;
    }
  });

  profileCloseButton.addEventListener("click", () => {
    profileMenu.open = false;
    profileSummary.focus();
  });

  window.addEventListener("mantra:languagechange", renderProfileSummary);
  window.addEventListener("mantra:profile-updated", event => {
    latestUser = event.detail.user;
    latestProfile = event.detail.profile;
    renderProfileSummary();
  });
  initialize();
}());
