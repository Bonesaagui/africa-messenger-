// Configuration Firebase du projet africa-messenger-ba2b0
// Remplacez apiKey, messagingSenderId et appId par les valeurs exactes de votre console Firebase
const firebaseConfig = {
  apiKey: "REMPLACEZ_PAR_VOTRE_API_KEY",
  authDomain: "africa-messenger-ba2b0.firebaseapp.com",
  projectId: "africa-messenger-ba2b0",
  storageBucket: "africa-messenger-ba2b0.appspot.com",
  messagingSenderId: "REMPLACEZ_PAR_SENDER_ID",
  appId: "REMPLACEZ_PAR_APP_ID"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

const DAILY_LINK_LIMIT = 1000;
const SESSION_STORAGE_KEY = "africa_messenger_session_v13";
const THEME_STORAGE_KEY = "africa_messenger_theme_v13";

const COUNTRIES = [
  { code: "BJ", nameFr: "Bénin", nameEn: "Benin", dial: "+229" },
  { code: "TG", nameFr: "Togo", nameEn: "Togo", dial: "+228" },
  { code: "CI", nameFr: "Côte d'Ivoire", nameEn: "Côte d'Ivoire", dial: "+225" },
  { code: "NG", nameFr: "Nigeria", nameEn: "Nigeria", dial: "+234" },
  { code: "GH", nameFr: "Ghana", nameEn: "Ghana", dial: "+233" },
  { code: "SN", nameFr: "Sénégal", nameEn: "Senegal", dial: "+221" },
  { code: "CM", nameFr: "Cameroun", nameEn: "Cameroon", dial: "+237" },
  { code: "BF", nameFr: "Burkina Faso", nameEn: "Burkina Faso", dial: "+226" },
  { code: "ML", nameFr: "Mali", nameEn: "Mali", dial: "+223" },
  { code: "NE", nameFr: "Niger", nameEn: "Niger", dial: "+227" },
  { code: "CD", nameFr: "RD Congo", nameEn: "DR Congo", dial: "+243" },
  { code: "CG", nameFr: "Congo-Brazzaville", nameEn: "Congo-Brazzaville", dial: "+242" },
  { code: "GA", nameFr: "Gabon", nameEn: "Gabon", dial: "+241" },
  { code: "KE", nameFr: "Kenya", nameEn: "Kenya", dial: "+254" },
  { code: "ZA", nameFr: "Afrique du Sud", nameEn: "South Africa", dial: "+27" },
  { code: "MA", nameFr: "Maroc", nameEn: "Morocco", dial: "+212" },
  { code: "TN", nameFr: "Tunisie", nameEn: "Tunisia", dial: "+216" },
  { code: "DZ", nameFr: "Algérie", nameEn: "Algeria", dial: "+213" },
  { code: "EG", nameFr: "Égypte", nameEn: "Egypt", dial: "+20" },
  { code: "FR", nameFr: "France", nameEn: "France", dial: "+33" },
  { code: "DE", nameFr: "Allemagne", nameEn: "Germany", dial: "+49" },
  { code: "GB", nameFr: "Royaume-Uni", nameEn: "United Kingdom", dial: "+44" },
  { code: "US", nameFr: "États-Unis", nameEn: "United States", dial: "+1" }
];

// Écrans
const appShell = document.getElementById("app");
const welcomeScreen = document.getElementById("welcome-screen");
const authScreen = document.getElementById("auth-screen");
const homeScreen = document.getElementById("home-screen");
const settingsScreen = document.getElementById("settings-screen");
const chatScreen = document.getElementById("chat-screen");

// Accueil
const langToggleBtn = document.getElementById("lang-toggle-btn");
const welcomeTitle = document.getElementById("welcome-title");
const welcomeSubtitle = document.getElementById("welcome-subtitle");
const welcomeLegal = document.getElementById("welcome-legal");
const acceptContinueBtn = document.getElementById("accept-continue-btn");
const backWelcomeBtn = document.getElementById("back-welcome-btn");

// Auth
const registerForm = document.getElementById("register-form");
const countrySelect = document.getElementById("country-select");
const detectedCountryBadge = document.getElementById("detected-country-badge");
const dialCodeInput = document.getElementById("dial-code-input");
const phoneInput = document.getElementById("phone-input");
const fullNumberPreview = document.getElementById("full-number-preview");
const pinInput = document.getElementById("pin-input");
const submitAuthBtn = document.getElementById("submit-auth-btn");
const authStatus = document.getElementById("auth-status");

// Écran principal
const myAccountPill = document.getElementById("my-account-pill");
const shareInviteBtn = document.getElementById("share-invite-btn");
const menuMoreBtn = document.getElementById("menu-more-btn");
const moreMenuPopover = document.getElementById("more-menu-popover");
const menuNewGroupBtn = document.getElementById("menu-new-group-btn");
const menuNewChatBtn = document.getElementById("menu-new-chat-btn");
const menuImportPhoneBtn = document.getElementById("menu-import-phone-btn");
const menuInviteBtn = document.getElementById("menu-invite-btn");
const menuContactsTabBtn = document.getElementById("menu-contacts-tab-btn");
const menuSettingsBtn = document.getElementById("menu-settings-btn");
const logoutBtn = document.getElementById("logout-btn");
const searchChatsInput = document.getElementById("search-chats-input");
const threadsList = document.getElementById("threads-list");
const groupsList = document.getElementById("groups-list");
const contactsList = document.getElementById("contacts-list");
const pickerContactsCount = document.getElementById("picker-contacts-count");
const pickerNewGroupBtn = document.getElementById("picker-new-group-btn");
const openCreateGroupBtn = document.getElementById("open-create-group-btn");
const addDirectContactBtn = document.getElementById("add-direct-contact-btn");
const importPhoneContactsBtn = document.getElementById("import-phone-contacts-btn");
const vcfFileInput = document.getElementById("vcf-file-input");
const contactsImportStatus = document.getElementById("contacts-import-status");
const fabNewChatBtn = document.getElementById("fab-new-chat-btn");
const toolsUserDetail = document.getElementById("tools-user-detail");
const unreadBadge = document.getElementById("unread-badge");

// Paramètres (Profil + Thème)
const backFromSettingsBtn = document.getElementById("back-from-settings-btn");
const pickProfilePhotoBtn = document.getElementById("pick-profile-photo-btn");
const profilePhotoInput = document.getElementById("profile-photo-input");
const profilePhotoPreview = document.getElementById("profile-photo-preview");
const profilePhotoInitials = document.getElementById("profile-photo-initials");
const profileNameInput = document.getElementById("profile-name-input");
const profileAboutInput = document.getElementById("profile-about-input");
const profilePhoneReadonly = document.getElementById("profile-phone-readonly");
const settingsStatus = document.getElementById("settings-status");
const saveProfileBtn = document.getElementById("save-profile-btn");
const themeDarkBtn = document.getElementById("theme-dark-btn");
const themeLightBtn = document.getElementById("theme-light-btn");

// Modale contact / numéro direct
const directNumberModal = document.getElementById("direct-number-modal");
const modalContactName = document.getElementById("modal-contact-name");
const modalTargetPhone = document.getElementById("modal-target-phone");
const modalPhoneError = document.getElementById("modal-phone-error");
const cancelModalBtn = document.getElementById("cancel-modal-btn");
const confirmDirectChatBtn = document.getElementById("confirm-direct-chat-btn");

// Modale groupe
const createGroupModal = document.getElementById("create-group-modal");
const groupNameInput = document.getElementById("group-name-input");
const groupExtraPhone = document.getElementById("group-extra-phone");
const groupContactsChecklist = document.getElementById("group-contacts-checklist");
const groupModalError = document.getElementById("group-modal-error");
const cancelGroupBtn = document.getElementById("cancel-group-btn");
const confirmCreateGroupBtn = document.getElementById("confirm-create-group-btn");

// Modale avertissement 1 000 liens
const warningNoticeModal = document.getElementById("warning-notice-modal");
const warningNoticeText = document.getElementById("warning-notice-text");
const closeWarningBtn = document.getElementById("close-warning-btn");

// Écran conversation & médias
const backToHomeBtn = document.getElementById("back-to-home-btn");
const contactAvatar = document.getElementById("contact-avatar");
const activeContactTitle = document.getElementById("active-contact-title");
const contactPresenceSub = document.getElementById("contact-presence-sub");
const videoCallBtn = document.getElementById("video-call-btn");
const voiceCallBtn = document.getElementById("voice-call-btn");
const chatInviteBtn = document.getElementById("chat-invite-btn");
const messagesList = document.getElementById("messages-list");
const messageForm = document.getElementById("message-form");
const attachPlusBtn = document.getElementById("attach-plus-btn");
const attachMenuPopover = document.getElementById("attach-menu-popover");
const attachCameraBtn = document.getElementById("attach-camera-btn");
const attachPhotoBtn = document.getElementById("attach-photo-btn");
const attachFileBtn = document.getElementById("attach-file-btn");
const cameraCaptureInput = document.getElementById("camera-capture-input");
const galleryPhotoInput = document.getElementById("gallery-photo-input");
const anyFileInput = document.getElementById("any-file-input");
const messageInput = document.getElementById("message-input");
const micVoiceBtn = document.getElementById("mic-voice-btn");
const sendMsgBtn = document.getElementById("send-msg-btn");
const recordingIndicator = document.getElementById("recording-indicator");
const recordingTimerText = document.getElementById("recording-timer-text");
const cancelVoiceBtn = document.getElementById("cancel-voice-btn");
const chatStatus = document.getElementById("chat-status");

// Modale appel style WhatsApp
const callModal = document.getElementById("call-modal");
const minimizeCallBtn = document.getElementById("minimize-call-btn");
const callAddPersonBtn = document.getElementById("call-add-person-btn");
const callAvatar = document.getElementById("call-avatar");
const callTargetName = document.getElementById("call-target-name");
const callStateLabel = document.getElementById("call-state-label");
const callModeBadge = document.getElementById("call-mode-badge");
const callLocalVideo = document.getElementById("call-local-video");
const toggleSpeakerBtn = document.getElementById("toggle-speaker-btn");
const toggleCameraBtn = document.getElementById("toggle-camera-btn");
const toggleMuteBtn = document.getElementById("toggle-mute-btn");
const callMoreBtn = document.getElementById("call-more-btn");
const callShareBtn = document.getElementById("call-share-btn");
const hangupCallBtn = document.getElementById("hangup-call-btn");

let currentLang = "fr";
let currentTheme = "dark";
let activeUser = null;
let activeConversation = null;
let cachedContacts = [];
let cachedGroups = [];
let cachedDirectThreads = [];
let cachedGroupLastMsg = new Map();
let registeredUsersMap = new Map();

let unsubscribeMessages = null;
let unsubscribeContacts = null;
let unsubscribeGroups = null;
let unsubscribeAllMessages = null;
let unsubscribeUsers = null;

// Brouillon photo profil en cours d'édition
let draftProfilePhotoDataUrl = "";

// État enregistrement vocal
let mediaRecorder = null;
let recordedChunks = [];
let recordingInterval = null;
let recordingSeconds = 0;
let discardVoiceRecording = false;

// État appel audio / vidéo
let activeCallStream = null;
let isCallMuted = false;
let isVideoEnabled = false;
let isSpeakerBoosted = false;

function applyThemeMode(mode, persist = true) {
  currentTheme = mode === "light" ? "light" : "dark";
  appShell.classList.toggle("light-theme", currentTheme === "light");
  themeDarkBtn.classList.toggle("active", currentTheme === "dark");
  themeLightBtn.classList.toggle("active", currentTheme === "light");

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", currentTheme === "light" ? "#ffffff" : "#0b141a");
  }

  if (persist) {
    localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
  }
}

themeDarkBtn.addEventListener("click", async () => {
  applyThemeMode("dark", true);
  if (activeUser) {
    activeUser.themeMode = "dark";
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(activeUser));
    await db.collection("users").doc(activeUser.id).set({ themeMode: "dark" }, { merge: true }).catch(() => {});
  }
});

themeLightBtn.addEventListener("click", async () => {
  applyThemeMode("light", true);
  if (activeUser) {
    activeUser.themeMode = "light";
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(activeUser));
    await db.collection("users").doc(activeUser.id).set({ themeMode: "light" }, { merge: true }).catch(() => {});
  }
});

function showScreen(screenEl) {
  [welcomeScreen, authScreen, homeScreen, settingsScreen, chatScreen].forEach((s) =>
    s.classList.remove("active")
  );
  screenEl.classList.add("active");
}

function getCountryName(c) {
  return currentLang === "fr" ? c.nameFr : c.nameEn;
}

function applyLanguage() {
  if (currentLang === "fr") {
    langToggleBtn.textContent = "🌐 Français ▾";
    welcomeTitle.textContent = "Bienvenue sur Africa Messenger";
    welcomeSubtitle.textContent =
      "Discussions directes, groupes, vocaux, appels, photos et contacts africains sur Africa Messenger, sans frais SMS.";
    welcomeLegal.innerHTML =
      'Consultez nos <a href="#privacy">Politiques de confidentialité</a>. Appuyez sur &laquo; Accepter et continuer &raquo; pour accepter nos <a href="#terms">Conditions d\'utilisation</a>.';
    acceptContinueBtn.textContent = "Accepter et continuer";
  } else {
    langToggleBtn.textContent = "🌐 English ▾";
    welcomeTitle.textContent = "Welcome to Africa Messenger";
    welcomeSubtitle.textContent =
      "Direct chats, groups, voice notes, calls, photos and African contacts on Africa Messenger, with zero SMS fees.";
    welcomeLegal.innerHTML =
      'Read our <a href="#privacy">Privacy Policy</a>. Tap &ldquo;Accept and continue&rdquo; to accept the <a href="#terms">Terms of Service</a>.';
    acceptContinueBtn.textContent = "Accept and continue";
  }
  populateCountries(countrySelect.value || "BJ");
  updateCountryBadgeAndPreview();
}

function populateCountries(selectedCode = "BJ") {
  countrySelect.innerHTML = "";
  COUNTRIES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.code;
    opt.textContent = `${getCountryName(c)} (${c.dial})`;
    if (c.code === selectedCode) opt.selected = true;
    countrySelect.appendChild(opt);
  });
}

function detectCountryFromDialOrNumber(rawDial, rawPhone) {
  const combined = `${rawDial || ""} ${rawPhone || ""}`.replace(/[^\d+]/g, "");
  const withPlus = combined.startsWith("+") ? combined : `+${combined}`;
  const sorted = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
  return sorted.find((c) => withPlus.startsWith(c.dial)) || null;
}

function normalizePhone(raw) {
  const cleaned = String(raw || "").replace(/[^\d+]/g, "").trim();
  if (!cleaned) return "";
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
}

function buildFullE164() {
  let dial = dialCodeInput.value.trim().replace(/[^\d+]/g, "");
  if (!dial.startsWith("+")) dial = `+${dial}`;
  let local = phoneInput.value.trim().replace(/[^\d]/g, "");
  const dialDigits = dial.replace("+", "");
  if (local.startsWith(dialDigits) && local.length > dialDigits.length + 5) {
    return `+${local}`;
  }
  return `${dial}${local}`;
}

function updateCountryBadgeAndPreview() {
  const match = detectCountryFromDialOrNumber(dialCodeInput.value, phoneInput.value);
  if (match && match.code !== countrySelect.value) {
    countrySelect.value = match.code;
  }
  const activeCountry =
    COUNTRIES.find((c) => c.code === countrySelect.value) || COUNTRIES[0];
  const full = buildFullE164();

  detectedCountryBadge.innerHTML =
    currentLang === "fr"
      ? `Pays identifié : <strong>${activeCountry.nameFr} (${activeCountry.dial})</strong>`
      : `Detected country: <strong>${activeCountry.nameEn} (${activeCountry.dial})</strong>`;

  fullNumberPreview.innerHTML =
    currentLang === "fr"
      ? `Numéro complet : <strong>${full || activeCountry.dial}</strong>`
      : `Full number: <strong>${full || activeCountry.dial}</strong>`;
}

langToggleBtn.addEventListener("click", () => {
  currentLang = currentLang === "fr" ? "en" : "fr";
  applyLanguage();
});

acceptContinueBtn.addEventListener("click", () => {
  showScreen(authScreen);
  updateCountryBadgeAndPreview();
});

backWelcomeBtn.addEventListener("click", () => {
  showScreen(welcomeScreen);
});

countrySelect.addEventListener("change", () => {
  const chosen = COUNTRIES.find((c) => c.code === countrySelect.value);
  if (chosen) dialCodeInput.value = chosen.dial;
  updateCountryBadgeAndPreview();
});

dialCodeInput.addEventListener("input", () => {
  let val = dialCodeInput.value.replace(/[^\d+]/g, "");
  if (val && !val.startsWith("+")) val = `+${val}`;
  dialCodeInput.value = val;
  updateCountryBadgeAndPreview();
});

phoneInput.addEventListener("input", updateCountryBadgeAndPreview);

function getDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function containsLink(text) {
  return /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|app|bj|tg|ci|ng|gh|sn|cm)\b)/i.test(
    String(text || "")
  );
}

function buildDirectThreadId(phoneA, phoneB) {
  return [phoneA, phoneB].sort().join("__");
}

function formatTime(createdAt) {
  if (!createdAt || !createdAt.toDate) return "";
  const dt = createdAt.toDate();
  return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDuration(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function getRemoteUserProfile(phone) {
  return registeredUsersMap.get(normalizePhone(phone)) || null;
}

function getContactLabel(phone) {
  const clean = normalizePhone(phone);
  const found = cachedContacts.find((c) => c.phone === clean);
  if (found && found.name && found.name !== clean) return found.name;
  const remote = getRemoteUserProfile(clean);
  if (remote && remote.displayName) return remote.displayName;
  return found && found.name ? found.name : clean;
}

function getAvatarInitials(labelOrPhone) {
  const clean = String(labelOrPhone || "").trim();
  const digits = clean.replace(/\D/g, "");
  if (/^[a-zA-Z]/.test(clean)) {
    const parts = clean.split(/\s+/);
    return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
  }
  return digits.slice(-2) || "AM";
}

function populateAvatarElement(el, labelText, photoDataUrl) {
  el.innerHTML = "";
  if (photoDataUrl) {
    const img = document.createElement("img");
    img.src = photoDataUrl;
    img.alt = labelText || "Avatar";
    el.appendChild(img);
  } else {
    el.textContent = getAvatarInitials(labelText);
  }
}

function refreshAccountHeaderPill() {
  if (!activeUser) return;
  const displayName = activeUser.displayName ? `${activeUser.displayName} • ` : "";
  myAccountPill.textContent = `${displayName}${activeUser.phoneNumber}${
    activeUser.countryName ? ` • ${activeUser.countryName}` : ""
  }`;
  toolsUserDetail.textContent = `Compte : ${activeUser.displayName || activeUser.phoneNumber} (${activeUser.phoneNumber})`;
}

// Ouverture et sauvegarde des Paramètres (Profil + Photo + Thème)
function openSettingsScreen() {
  moreMenuPopover.classList.add("hidden");
  if (!activeUser) return;

  settingsStatus.textContent = "";
  const currentName = activeUser.displayName || "";
  const currentAbout = activeUser.aboutText || "";
  draftProfilePhotoDataUrl = activeUser.photoDataUrl || "";

  profileNameInput.value = currentName;
  profileAboutInput.value = currentAbout;
  profilePhoneReadonly.textContent = `Numéro associé : ${activeUser.phoneNumber}`;

  if (draftProfilePhotoDataUrl) {
    profilePhotoPreview.src = draftProfilePhotoDataUrl;
    profilePhotoPreview.classList.remove("hidden");
    profilePhotoInitials.classList.add("hidden");
  } else {
    profilePhotoPreview.classList.add("hidden");
    profilePhotoInitials.classList.remove("hidden");
    profilePhotoInitials.textContent = getAvatarInitials(currentName || activeUser.phoneNumber);
  }

  applyThemeMode(currentTheme, true);
  showScreen(settingsScreen);
}

menuSettingsBtn.addEventListener("click", openSettingsScreen);

backFromSettingsBtn.addEventListener("click", () => {
  showScreen(homeScreen);
});

pickProfilePhotoBtn.addEventListener("click", () => {
  profilePhotoInput.click();
});

profilePhotoInput.addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  settingsStatus.textContent = "";

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxSize = 260;
      let { width, height } = img;
      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      draftProfilePhotoDataUrl = canvas.toDataURL("image/jpeg", 0.78);

      profilePhotoPreview.src = draftProfilePhotoDataUrl;
      profilePhotoPreview.classList.remove("hidden");
      profilePhotoInitials.classList.add("hidden");
    };
    img.src = String(reader.result || "");
  };
  reader.readAsDataURL(file);
  profilePhotoInput.value = "";
});

saveProfileBtn.addEventListener("click", async () => {
  if (!activeUser) return;
  settingsStatus.textContent = "";

  const newName = profileNameInput.value.trim();
  const newAbout = profileAboutInput.value.trim();

  try {
    saveProfileBtn.disabled = true;
    await db
      .collection("users")
      .doc(activeUser.id)
      .set(
        {
          displayName: newName,
          aboutText: newAbout,
          photoDataUrl: draftProfilePhotoDataUrl,
          themeMode: currentTheme,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      );

    activeUser.displayName = newName;
    activeUser.aboutText = newAbout;
    activeUser.photoDataUrl = draftProfilePhotoDataUrl;
    activeUser.themeMode = currentTheme;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(activeUser));

    refreshAccountHeaderPill();
    settingsStatus.style.color = "var(--wa-teal)";
    settingsStatus.textContent = "Profil enregistré avec succès.";
  } catch (err) {
    settingsStatus.style.color = "#e53935";
    settingsStatus.textContent = `Erreur : ${err.message || err}`;
  } finally {
    saveProfileBtn.disabled = false;
  }
});

function showLinkLimitWarning(countToday) {
  warningNoticeText.textContent = `Avertissement : vous avez atteint la limite de ${DAILY_LINK_LIMIT.toLocaleString("fr-FR")} envois de liens aujourd'hui (${countToday.toLocaleString("fr-FR")} liens).`;
  warningNoticeModal.classList.remove("hidden");
}

closeWarningBtn.addEventListener("click", () => {
  warningNoticeModal.classList.add("hidden");
});

function getInviteUrl() {
  const base = `${window.location.origin}${window.location.pathname}`;
  if (activeUser && activeUser.phoneNumber) {
    return `${base}?ref=${encodeURIComponent(activeUser.phoneNumber)}`;
  }
  return base;
}

async function shareInviteLink() {
  moreMenuPopover.classList.add("hidden");
  const inviteUrl = getInviteUrl();
  const shareText = `Rejoins-moi sur Africa Messenger : ${inviteUrl}`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: "Africa Messenger",
        text: shareText,
        url: inviteUrl
      });
      return;
    } catch (_) {}
  }

  try {
    await navigator.clipboard.writeText(inviteUrl);
    alert(`Lien d'invitation copié :\n${inviteUrl}`);
  } catch (_) {
    prompt("Copiez ce lien d'invitation :", inviteUrl);
  }
}

shareInviteBtn.addEventListener("click", shareInviteLink);
menuInviteBtn.addEventListener("click", shareInviteLink);
chatInviteBtn.addEventListener("click", shareInviteLink);
callShareBtn.addEventListener("click", shareInviteLink);
callAddPersonBtn.addEventListener("click", shareInviteLink);

async function saveContactForCurrentUser(targetPhone, customName = "", source = "africa_messenger") {
  if (!activeUser) return;
  const cleanPhone = normalizePhone(targetPhone);
  if (!cleanPhone || cleanPhone.replace(/\D/g, "").length < 7) return;

  const contactId = cleanPhone.replace(/[^\d]/g, "");
  const contactRef = db
    .collection("users")
    .doc(activeUser.id)
    .collection("contacts")
    .doc(contactId);

  const snap = await contactRef.get();
  const payload = {
    phone: cleanPhone,
    source,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  if (customName && customName.trim()) {
    payload.name = customName.trim();
  } else if (!snap.exists || !snap.data().name) {
    const remote = getRemoteUserProfile(cleanPhone);
    payload.name = remote && remote.displayName ? remote.displayName : cleanPhone;
  }

  if (!snap.exists) {
    payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
  }

  await contactRef.set(payload, { merge: true });
}

function parseVcfAndImport(vcfText) {
  const blocks = vcfText.split(/END:VCARD/i);
  let importedCount = 0;

  return blocks.reduce(async (chain, block) => {
    await chain;
    if (!/BEGIN:VCARD/i.test(block)) return importedCount;

    const fnMatch = block.match(/FN[^:]*:([^\r\n]+)/i);
    const telMatch = block.match(/TEL[^:]*:([^\r\n]+)/i);
    if (!telMatch) return importedCount;

    let rawTel = telMatch[1].trim();
    if (!rawTel.startsWith("+") && activeUser && activeUser.phoneNumber) {
      const dialMatch = detectCountryFromDialOrNumber(activeUser.phoneNumber, "");
      if (dialMatch) {
        rawTel = `${dialMatch.dial}${rawTel.replace(/^0+/, "")}`;
      }
    }

    const cleanPhone = normalizePhone(rawTel);
    if (cleanPhone.replace(/\D/g, "").length >= 7) {
      const name = fnMatch ? fnMatch[1].trim() : cleanPhone;
      await saveContactForCurrentUser(cleanPhone, name, "telephone");
      importedCount += 1;
    }
    return importedCount;
  }, Promise.resolve(0));
}

async function importFromDeviceContacts() {
  moreMenuPopover.classList.add("hidden");
  contactsImportStatus.textContent = "";

  if (navigator.contacts && typeof navigator.contacts.select === "function") {
    try {
      const selected = await navigator.contacts.select(["name", "tel"], { multiple: true });
      if (!selected || selected.length === 0) {
        contactsImportStatus.textContent = "Aucun contact sélectionné.";
        return;
      }

      let added = 0;
      for (const item of selected) {
        const name = Array.isArray(item.name) && item.name[0] ? item.name[0] : "";
        const tels = Array.isArray(item.tel) ? item.tel : [];
        for (let rawTel of tels) {
          if (!rawTel.startsWith("+") && activeUser && activeUser.phoneNumber) {
            const dialMatch = detectCountryFromDialOrNumber(activeUser.phoneNumber, "");
            if (dialMatch) {
              rawTel = `${dialMatch.dial}${rawTel.replace(/^0+/, "")}`;
            }
          }
          const clean = normalizePhone(rawTel);
          if (clean.replace(/\D/g, "").length >= 7) {
            await saveContactForCurrentUser(clean, name || clean, "telephone");
            added += 1;
          }
        }
      }

      contactsImportStatus.style.color = "var(--wa-teal)";
      contactsImportStatus.textContent = `${added} contact(s) du téléphone ajouté(s) à Africa Messenger.`;
      return;
    } catch (_) {
      // Repli vers sélection fichier .vcf
    }
  }

  contactsImportStatus.style.color = "var(--wa-muted)";
  contactsImportStatus.textContent = "Sélectionnez un fichier de contacts (.vcf) exporté depuis votre téléphone.";
  vcfFileInput.click();
}

importPhoneContactsBtn.addEventListener("click", importFromDeviceContacts);
menuImportPhoneBtn.addEventListener("click", importFromDeviceContacts);

vcfFileInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const count = await parseVcfAndImport(text);
    contactsImportStatus.style.color = "var(--wa-teal)";
    contactsImportStatus.textContent = `${count} contact(s) importé(s) depuis le fichier.`;
  } catch (err) {
    contactsImportStatus.style.color = "#e53935";
    contactsImportStatus.textContent = `Import impossible : ${err.message || err}`;
  } finally {
    vcfFileInput.value = "";
  }
});

function renderContactsList(filterText = "") {
  const query = filterText.trim().toLowerCase();
  const filtered = cachedContacts.filter(
    (c) =>
      !query ||
      (c.name || "").toLowerCase().includes(query) ||
      (c.phone || "").toLowerCase().includes(query)
  );

  pickerContactsCount.textContent = `${cachedContacts.length} contact(s)`;

  contactsList.innerHTML = "";
  if (filtered.length === 0) {
    contactsList.innerHTML = `<div class="empty-threads-hint">Aucun contact dans la liste. Appuyez sur <strong>Nouveau contact</strong> ou <strong>Contacts du téléphone</strong> ci-dessus.</div>`;
    return;
  }

  filtered.forEach((contact) => {
    const remote = getRemoteUserProfile(contact.phone);
    const label = contact.name || (remote && remote.displayName) || contact.phone;
    const photoUrl = remote && remote.photoDataUrl ? remote.photoDataUrl : "";

    const row = document.createElement("div");
    row.className = "thread-row";

    const av = document.createElement("div");
    av.className = "thread-avatar";
    populateAvatarElement(av, label, photoUrl);

    const main = document.createElement("div");
    main.className = "thread-main";

    const title = document.createElement("div");
    title.className = "thread-title";
    title.textContent = label;

    const sub = document.createElement("div");
    sub.className = "thread-preview";
    const onPlatform = remote ? " • Africa Messenger" : "";
    const fromPhone = contact.source === "telephone" ? " • Téléphone" : "";
    sub.textContent = `${contact.phone}${onPlatform}${fromPhone}`;

    main.appendChild(title);
    main.appendChild(sub);

    row.appendChild(av);
    row.appendChild(main);

    row.addEventListener("click", () => {
      openDirectConversation(contact.phone, label);
    });

    contactsList.appendChild(row);
  });
}

function renderGroupsList(filterText = "") {
  const query = filterText.trim().toLowerCase();
  const filtered = cachedGroups.filter(
    (g) => !query || (g.name || "").toLowerCase().includes(query)
  );

  groupsList.innerHTML = "";
  if (filtered.length === 0) {
    groupsList.innerHTML = `<div class="empty-threads-hint">Aucun groupe pour le moment. Appuyez sur <strong>Créer un groupe Africa Messenger</strong> pour ajouter vos contacts.</div>`;
    return;
  }

  filtered.forEach((grp) => {
    const lastInfo = cachedGroupLastMsg.get(grp.id) || {};
    const row = document.createElement("div");
    row.className = "thread-row";

    const av = document.createElement("div");
    av.className = "thread-avatar group-av";
    av.textContent = getAvatarInitials(grp.name || "GR");

    const main = document.createElement("div");
    main.className = "thread-main";

    const top = document.createElement("div");
    top.className = "thread-top";

    const title = document.createElement("div");
    title.className = "thread-title";
    title.textContent = grp.name;

    const time = document.createElement("div");
    time.className = "thread-time";
    time.textContent = lastInfo.timeStr || "";

    top.appendChild(title);
    top.appendChild(time);

    const bottom = document.createElement("div");
    bottom.className = "thread-bottom";

    const preview = document.createElement("div");
    preview.className = "thread-preview";
    const membersCount = Array.isArray(grp.members) ? grp.members.length : 1;
    preview.textContent = lastInfo.text || `${membersCount} membre(s) • Groupe Africa Messenger`;

    bottom.appendChild(preview);
    main.appendChild(top);
    main.appendChild(bottom);

    row.appendChild(av);
    row.appendChild(main);

    row.addEventListener("click", () => {
      openGroupConversation(grp);
    });

    groupsList.appendChild(row);
  });
}

function renderCombinedDiscussions(filterText = "") {
  const query = filterText.trim().toLowerCase();

  const directItems = cachedDirectThreads.map((t) => {
    const remote = getRemoteUserProfile(t.peerPhone);
    return {
      kind: "direct",
      title: getContactLabel(t.peerPhone),
      photoDataUrl: remote && remote.photoDataUrl ? remote.photoDataUrl : "",
      peerPhone: t.peerPhone,
      lastText: t.lastText,
      lastFromMe: t.lastFromMe,
      lastRead: t.lastRead,
      lastMs: t.lastMs,
      lastTimeStr: t.lastTimeStr,
      unreadCount: t.unreadCount || 0
    };
  });

  const groupItems = cachedGroups.map((g) => {
    const last = cachedGroupLastMsg.get(g.id) || {};
    return {
      kind: "group",
      group: g,
      title: g.name,
      photoDataUrl: "",
      lastText: last.text || `${(g.members || []).length} membre(s)`,
      lastFromMe: false,
      lastRead: false,
      lastMs: last.ms || (g.createdAt && g.createdAt.toMillis ? g.createdAt.toMillis() : 0),
      lastTimeStr: last.timeStr || "",
      unreadCount: 0
    };
  });

  const merged = [...directItems, ...groupItems]
    .filter(
      (item) =>
        !query ||
        (item.title || "").toLowerCase().includes(query) ||
        (item.peerPhone || "").toLowerCase().includes(query) ||
        (item.lastText || "").toLowerCase().includes(query)
    )
    .sort((a, b) => b.lastMs - a.lastMs);

  const totalUnread = directItems.reduce((acc, item) => acc + item.unreadCount, 0);
  if (totalUnread > 0) {
    unreadBadge.textContent = String(totalUnread);
    unreadBadge.classList.remove("hidden");
  } else {
    unreadBadge.classList.add("hidden");
  }

  threadsList.innerHTML = "";
  if (merged.length === 0) {
    threadsList.innerHTML = `<div class="empty-threads-hint">Aucune discussion pour le moment. Appuyez sur <strong>+</strong> pour accéder à vos contacts ou démarrer une discussion.</div>`;
    return;
  }

  merged.forEach((item) => {
    const row = document.createElement("div");
    row.className = "thread-row";

    const av = document.createElement("div");
    av.className = `thread-avatar ${item.kind === "group" ? "group-av" : ""}`;
    populateAvatarElement(av, item.title, item.photoDataUrl);

    const main = document.createElement("div");
    main.className = "thread-main";

    const top = document.createElement("div");
    top.className = "thread-top";

    const title = document.createElement("div");
    title.className = "thread-title";
    title.textContent = item.title;

    const time = document.createElement("div");
    time.className = `thread-time ${item.unreadCount > 0 ? "unread" : ""}`;
    time.textContent = item.lastTimeStr || "";

    top.appendChild(title);
    top.appendChild(time);

    const bottom = document.createElement("div");
    bottom.className = "thread-bottom";

    const preview = document.createElement("div");
    preview.className = "thread-preview";

    if (item.kind === "direct" && item.lastFromMe) {
      const tickSpan = document.createElement("span");
      tickSpan.className = item.lastRead ? "tick-read" : "tick-sent";
      tickSpan.textContent = "✓✓";
      preview.appendChild(tickSpan);
    }

    const txtSpan = document.createElement("span");
    txtSpan.textContent = item.lastText || "";
    preview.appendChild(txtSpan);

    bottom.appendChild(preview);

    if (item.unreadCount > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-pill";
      badge.textContent = String(item.unreadCount);
      bottom.appendChild(badge);
    }

    main.appendChild(top);
    main.appendChild(bottom);

    row.appendChild(av);
    row.appendChild(main);

    row.addEventListener("click", () => {
      if (item.kind === "group") {
        openGroupConversation(item.group);
      } else {
        openDirectConversation(item.peerPhone, item.title);
      }
    });

    threadsList.appendChild(row);
  });
}

function listenToRegisteredUsers() {
  if (unsubscribeUsers) unsubscribeUsers();
  unsubscribeUsers = db.collection("users").onSnapshot((snapshot) => {
    const nextMap = new Map();
    snapshot.forEach((doc) => {
      const d = doc.data();
      if (d.phoneNumber) {
        const norm = normalizePhone(d.phoneNumber);
        nextMap.set(norm, {
          phoneNumber: norm,
          displayName: d.displayName || "",
          aboutText: d.aboutText || "",
          photoDataUrl: d.photoDataUrl || ""
        });
        if (activeUser && norm === activeUser.phoneNumber) {
          activeUser.displayName = d.displayName || activeUser.displayName || "";
          activeUser.aboutText = d.aboutText || activeUser.aboutText || "";
          activeUser.photoDataUrl = d.photoDataUrl || activeUser.photoDataUrl || "";
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(activeUser));
          refreshAccountHeaderPill();
        }
      }
    });
    registeredUsersMap = nextMap;
    renderContactsList(searchChatsInput.value || "");
    renderCombinedDiscussions(searchChatsInput.value || "");
  });
}

function listenToContacts() {
  if (!activeUser) return;
  if (unsubscribeContacts) unsubscribeContacts();

  unsubscribeContacts = db
    .collection("users")
    .doc(activeUser.id)
    .collection("contacts")
    .onSnapshot((snapshot) => {
      const list = [];
      snapshot.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
      list.sort((a, b) => (a.name || a.phone || "").localeCompare(b.name || b.phone || ""));
      cachedContacts = list;
      renderContactsList(searchChatsInput.value || "");
      renderCombinedDiscussions(searchChatsInput.value || "");
    });
}

function listenToGroups() {
  if (!activeUser) return;
  if (unsubscribeGroups) unsubscribeGroups();

  unsubscribeGroups = db.collection("groups").onSnapshot((snapshot) => {
    const list = [];
    snapshot.forEach((doc) => {
      const d = doc.data();
      const members = Array.isArray(d.members) ? d.members : [];
      if (members.includes(activeUser.phoneNumber) || d.createdBy === activeUser.phoneNumber) {
        list.push({ id: doc.id, ...d });
      }
    });
    cachedGroups = list;
    renderGroupsList(searchChatsInput.value || "");
    renderCombinedDiscussions(searchChatsInput.value || "");
  });
}

function listenToAllMessages() {
  if (!activeUser) return;
  if (unsubscribeAllMessages) unsubscribeAllMessages();

  unsubscribeAllMessages = db.collection("messages").onSnapshot((snapshot) => {
    const mapByPeer = new Map();
    const mapGroupLast = new Map();

    snapshot.forEach((doc) => {
      const data = doc.data();
      const ms = data.createdAt && data.createdAt.toMillis ? data.createdAt.toMillis() : 0;
      let previewLabel = data.text || "";
      if (data.audioDataUrl) {
        previewLabel = `🎤 Message vocal (${data.audioDuration || "00:05"})`;
      } else if (data.photoDataUrl) {
        previewLabel = "📷 Photo";
      } else if (data.fileName) {
        previewLabel = `📎 ${data.fileName}`;
      }

      if (data.groupId) {
        const prev = mapGroupLast.get(data.groupId);
        if (!prev || ms >= prev.ms) {
          mapGroupLast.set(data.groupId, {
            text: previewLabel,
            ms,
            timeStr: formatTime(data.createdAt)
          });
        }
        return;
      }

      const sender = data.senderPhone || "";
      const recipient = data.recipientPhone || "";
      if (sender !== activeUser.phoneNumber && recipient !== activeUser.phoneNumber) return;

      const peerPhone = sender === activeUser.phoneNumber ? recipient : sender;
      if (!peerPhone) return;

      const isFromMe = sender === activeUser.phoneNumber;
      const activeDirectPeer =
        activeConversation && activeConversation.type === "direct"
          ? activeConversation.peerPhone
          : null;
      const isUnreadIncoming = !isFromMe && data.read !== true && peerPhone !== activeDirectPeer;

      const existing = mapByPeer.get(peerPhone);
      if (!existing || ms >= existing.lastMs) {
        mapByPeer.set(peerPhone, {
          peerPhone,
          lastText: previewLabel,
          lastFromMe: isFromMe,
          lastRead: Boolean(data.read),
          lastMs: ms,
          lastTimeStr: formatTime(data.createdAt),
          unreadCount: (existing ? existing.unreadCount : 0) + (isUnreadIncoming ? 1 : 0)
        });
      } else if (isUnreadIncoming) {
        existing.unreadCount += 1;
      }
    });

    cachedGroupLastMsg = mapGroupLast;
    cachedDirectThreads = Array.from(mapByPeer.values()).sort((a, b) => b.lastMs - a.lastMs);
    renderGroupsList(searchChatsInput.value || "");
    renderCombinedDiscussions(searchChatsInput.value || "");
  });
}

function enterHomeSession(userDocId, phoneNumber, countryName, profileExtras = {}) {
  activeUser = {
    id: userDocId,
    phoneNumber,
    countryName,
    displayName: profileExtras.displayName || "",
    aboutText: profileExtras.aboutText || "",
    photoDataUrl: profileExtras.photoDataUrl || "",
    themeMode: profileExtras.themeMode || currentTheme
  };
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(activeUser));

  if (profileExtras.themeMode) {
    applyThemeMode(profileExtras.themeMode, true);
  }

  refreshAccountHeaderPill();
  showScreen(homeScreen);
  listenToRegisteredUsers();
  listenToContacts();
  listenToGroups();
  listenToAllMessages();
}

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authStatus.textContent = "";

  const fullPhone = buildFullE164();
  const pin = pinInput.value.trim();
  const detected = detectCountryFromDialOrNumber(fullPhone, "");
  const country = detected || COUNTRIES.find((c) => c.code === countrySelect.value) || COUNTRIES[0];

  if (!fullPhone || fullPhone.replace(/\D/g, "").length < 8) {
    authStatus.textContent = "Entrez un numéro de téléphone valide avec l'indicatif pays.";
    return;
  }

  if (!/^\d{4,8}$/.test(pin)) {
    authStatus.textContent = "Entrez un code PIN de 4 à 8 chiffres.";
    return;
  }

  const userDocId = fullPhone.replace(/[^\d]/g, "");
  const userRef = db.collection("users").doc(userDocId);

  try {
    submitAuthBtn.disabled = true;
    authStatus.textContent = "Connexion en cours...";

    let profileExtras = { themeMode: currentTheme };
    const snap = await userRef.get();
    if (snap.exists) {
      const existing = snap.data();
      if (existing.pin && existing.pin !== pin) {
        authStatus.textContent = "Code PIN incorrect pour ce numéro.";
        return;
      }
      profileExtras = {
        displayName: existing.displayName || "",
        aboutText: existing.aboutText || "",
        photoDataUrl: existing.photoDataUrl || "",
        themeMode: existing.themeMode || currentTheme
      };
      await userRef.set(
        {
          phoneNumber: fullPhone,
          countryCode: country.code,
          countryName: country.nameFr,
          dialCode: country.dial,
          pin,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    } else {
      await userRef.set({
        phoneNumber: fullPhone,
        countryCode: country.code,
        countryName: country.nameFr,
        dialCode: country.dial,
        pin,
        displayName: "",
        aboutText: "",
        photoDataUrl: "",
        themeMode: currentTheme,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        linkQuota: {
          dayKey: getDayKey(),
          countToday: 0
        }
      });
    }

    const params = new URLSearchParams(window.location.search);
    const refPhone = normalizePhone(params.get("ref") || "");
    if (refPhone && refPhone !== fullPhone && refPhone.length >= 8) {
      await db
        .collection("users")
        .doc(userDocId)
        .collection("contacts")
        .doc(refPhone.replace(/[^\d]/g, ""))
        .set(
          {
            phone: refPhone,
            name: refPhone,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        );
    }

    authStatus.textContent = "";
    enterHomeSession(userDocId, fullPhone, country.nameFr, profileExtras);
  } catch (err) {
    authStatus.textContent = `Erreur : ${err.message || err}`;
  } finally {
    submitAuthBtn.disabled = false;
  }
});

// Menu & Onglets
menuMoreBtn.addEventListener("click", () => {
  moreMenuPopover.classList.toggle("hidden");
});

document.addEventListener("click", (e) => {
  if (!moreMenuPopover.contains(e.target) && e.target !== menuMoreBtn) {
    moreMenuPopover.classList.add("hidden");
  }
  if (!attachMenuPopover.contains(e.target) && e.target !== attachPlusBtn) {
    attachMenuPopover.classList.add("hidden");
  }
});

function switchTab(tabName) {
  document.querySelectorAll(".nav-tab").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-tab") === tabName);
  });
  document.querySelectorAll(".wa-tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
}

document.querySelectorAll(".nav-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    switchTab(btn.getAttribute("data-tab"));
  });
});

menuContactsTabBtn.addEventListener("click", () => {
  moreMenuPopover.classList.add("hidden");
  switchTab("contacts");
});

searchChatsInput.addEventListener("input", () => {
  const q = searchChatsInput.value;
  renderCombinedDiscussions(q);
  renderGroupsList(q);
  renderContactsList(q);
});

function openContactPickerScreen() {
  moreMenuPopover.classList.add("hidden");
  switchTab("contacts");
}

fabNewChatBtn.addEventListener("click", openContactPickerScreen);

// Modale Contact / Numéro direct
function openDirectModal() {
  moreMenuPopover.classList.add("hidden");
  modalPhoneError.textContent = "";
  modalContactName.value = "";
  modalTargetPhone.value = "";
  directNumberModal.classList.remove("hidden");
  modalContactName.focus();
}

menuNewChatBtn.addEventListener("click", openDirectModal);
addDirectContactBtn.addEventListener("click", openDirectModal);

cancelModalBtn.addEventListener("click", () => {
  directNumberModal.classList.add("hidden");
});

confirmDirectChatBtn.addEventListener("click", () => {
  openDirectConversation(modalTargetPhone.value, modalContactName.value);
});

// Modale Création de Groupe
function openCreateGroupModal() {
  moreMenuPopover.classList.add("hidden");
  groupModalError.textContent = "";
  groupNameInput.value = "";
  groupExtraPhone.value = "";
  groupContactsChecklist.innerHTML = "";

  if (cachedContacts.length === 0) {
    groupContactsChecklist.innerHTML = `<div class="muted-small">Aucun contact enregistré pour le moment. Vous pouvez saisir un numéro ci-dessus.</div>`;
  } else {
    cachedContacts.forEach((c) => {
      const label = document.createElement("label");
      label.className = "check-member-item";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = c.phone;

      const span = document.createElement("span");
      span.textContent = `${c.name || c.phone} (${c.phone})`;

      label.appendChild(checkbox);
      label.appendChild(span);
      groupContactsChecklist.appendChild(label);
    });
  }

  createGroupModal.classList.remove("hidden");
  groupNameInput.focus();
}

openCreateGroupBtn.addEventListener("click", openCreateGroupModal);
pickerNewGroupBtn.addEventListener("click", openCreateGroupModal);
menuNewGroupBtn.addEventListener("click", openCreateGroupModal);

cancelGroupBtn.addEventListener("click", () => {
  createGroupModal.classList.add("hidden");
});

confirmCreateGroupBtn.addEventListener("click", async () => {
  groupModalError.textContent = "";
  const grpName = groupNameInput.value.trim();
  if (!grpName) {
    groupModalError.textContent = "Entrez un nom pour le groupe.";
    return;
  }

  const selected = new Set([activeUser.phoneNumber]);
  groupContactsChecklist.querySelectorAll('input[type="checkbox"]:checked').forEach((cb) => {
    const p = normalizePhone(cb.value);
    if (p) selected.add(p);
  });

  const extra = normalizePhone(groupExtraPhone.value || "");
  if (extra && extra.length >= 8) {
    selected.add(extra);
    await saveContactForCurrentUser(extra);
  }

  if (selected.size < 2) {
    groupModalError.textContent = "Sélectionnez au moins un contact ou ajoutez un numéro.";
    return;
  }

  try {
    confirmCreateGroupBtn.disabled = true;
    const membersArr = Array.from(selected);
    const groupDocRef = db.collection("groups").doc();
    const newGroup = {
      id: groupDocRef.id,
      name: grpName,
      createdBy: activeUser.phoneNumber,
      members: membersArr
    };

    await groupDocRef.set({
      name: grpName,
      createdBy: activeUser.phoneNumber,
      members: membersArr,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    createGroupModal.classList.add("hidden");
    openGroupConversation(newGroup);
  } catch (err) {
    groupModalError.textContent = `Erreur : ${err.message || err}`;
  } finally {
    confirmCreateGroupBtn.disabled = false;
  }
});

async function openDirectConversation(rawTargetPhone, customName = "") {
  const targetPhone = normalizePhone(rawTargetPhone);
  if (!targetPhone || targetPhone.length < 8) {
    modalPhoneError.textContent = "Entrez un numéro valide avec l'indicatif (ex. +229...).";
    return;
  }

  await saveContactForCurrentUser(targetPhone, customName);

  directNumberModal.classList.add("hidden");
  const remote = getRemoteUserProfile(targetPhone);
  const displayLabel = customName && customName.trim() ? customName.trim() : getContactLabel(targetPhone);

  activeConversation = {
    type: "direct",
    id: buildDirectThreadId(activeUser.phoneNumber, targetPhone),
    title: displayLabel,
    peerPhone: targetPhone
  };

  activeContactTitle.textContent = displayLabel;
  populateAvatarElement(contactAvatar, displayLabel, remote && remote.photoDataUrl ? remote.photoDataUrl : "");
  contactPresenceSub.textContent = remote && remote.aboutText ? remote.aboutText : targetPhone;
  chatStatus.textContent = "";

  showScreen(chatScreen);
  subscribeToThreadMessages("threadId", activeConversation.id, false);
}

function openGroupConversation(grp) {
  activeConversation = {
    type: "group",
    id: grp.id,
    title: grp.name,
    members: grp.members || []
  };

  activeContactTitle.textContent = grp.name;
  populateAvatarElement(contactAvatar, grp.name, "");
  const count = (grp.members || []).length;
  contactPresenceSub.textContent = `${count} membre(s) • Groupe`;
  chatStatus.textContent = "";

  showScreen(chatScreen);
  subscribeToThreadMessages("groupId", activeConversation.id, true);
}

function subscribeToThreadMessages(fieldName, fieldValue, isGroup) {
  if (unsubscribeMessages) unsubscribeMessages();

  unsubscribeMessages = db
    .collection("messages")
    .where(fieldName, "==", fieldValue)
    .onSnapshot(
      (snapshot) => {
        const items = [];
        snapshot.forEach((doc) => {
          const d = doc.data();
          items.push({ id: doc.id, ...d });
          if (!isGroup && d.recipientPhone === activeUser.phoneNumber && d.read !== true) {
            db.collection("messages").doc(doc.id).set({ read: true }, { merge: true }).catch(() => {});
          }
        });

        items.sort((a, b) => {
          const msA = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
          const msB = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
          return msA - msB;
        });

        messagesList.innerHTML = "";
        items.forEach((data) => {
          const isMine = data.senderPhone === activeUser.phoneNumber;
          const bubble = document.createElement("div");
          bubble.className = `msg-bubble ${isMine ? "outgoing" : "incoming"}`;

          if (isGroup && !isMine) {
            const senderTag = document.createElement("div");
            senderTag.className = "msg-sender-tag";
            senderTag.textContent = getContactLabel(data.senderPhone || "");
            bubble.appendChild(senderTag);
          }

          if (data.audioDataUrl) {
            const voiceBox = document.createElement("div");
            voiceBox.className = "voice-note-box";

            const badge = document.createElement("div");
            badge.className = "voice-note-badge";
            badge.textContent = `🎤 Message vocal (${data.audioDuration || "00:00"})`;
            voiceBox.appendChild(badge);

            const audioEl = document.createElement("audio");
            audioEl.controls = true;
            audioEl.src = data.audioDataUrl;
            audioEl.className = "voice-audio-player";
            voiceBox.appendChild(audioEl);

            bubble.appendChild(voiceBox);
          } else if (data.photoDataUrl) {
            const imgEl = document.createElement("img");
            imgEl.src = data.photoDataUrl;
            imgEl.alt = data.text || "Photo envoyée";
            imgEl.className = "msg-photo-img";
            bubble.appendChild(imgEl);

            if (data.text) {
              const capEl = document.createElement("div");
              capEl.textContent = data.text;
              bubble.appendChild(capEl);
            }
          } else if (data.fileName) {
            const fileBox = document.createElement("div");
            fileBox.className = "msg-file-chip";
            fileBox.textContent = `📎 ${data.fileName}`;
            bubble.appendChild(fileBox);
          } else {
            const textEl = document.createElement("div");
            textEl.textContent = data.text || "";
            bubble.appendChild(textEl);
          }

          const footer = document.createElement("div");
          footer.className = "msg-footer";

          const timeSpan = document.createElement("span");
          timeSpan.textContent = formatTime(data.createdAt);
          footer.appendChild(timeSpan);

          if (isMine && !isGroup) {
            const tickSpan = document.createElement("span");
            tickSpan.className = data.read ? "tick-read" : "tick-sent";
            tickSpan.textContent = "✓✓";
            footer.appendChild(tickSpan);
          }

          bubble.appendChild(footer);
          messagesList.appendChild(bubble);
        });

        messagesList.scrollTop = messagesList.scrollHeight;
      },
      (err) => {
        chatStatus.textContent = `Lecture impossible : ${err.message || err}`;
      }
    );
}

// Pièces jointes : prendre une photo / choisir une photo / choisir un fichier
attachPlusBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  attachMenuPopover.classList.toggle("hidden");
});

attachCameraBtn.addEventListener("click", () => {
  attachMenuPopover.classList.add("hidden");
  cameraCaptureInput.click();
});

attachPhotoBtn.addEventListener("click", () => {
  attachMenuPopover.classList.add("hidden");
  galleryPhotoInput.click();
});

attachFileBtn.addEventListener("click", () => {
  attachMenuPopover.classList.add("hidden");
  anyFileInput.click();
});

async function sendMediaPayload(extraFields, fallbackText) {
  if (!activeUser || !activeConversation) return;
  const msgRef = db.collection("messages").doc();
  const basePayload = {
    senderPhone: activeUser.phoneNumber,
    text: fallbackText,
    hasLink: false,
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    ...extraFields
  };

  if (activeConversation.type === "group") {
    await msgRef.set({ ...basePayload, groupId: activeConversation.id });
  } else {
    await msgRef.set({
      ...basePayload,
      threadId: activeConversation.id,
      recipientPhone: activeConversation.peerPhone,
      read: false
    });
  }
}

async function handleImageSelection(file) {
  if (!file || !activeUser || !activeConversation) return;
  chatStatus.textContent = "";

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = async () => {
      const maxDim = 680;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.72);

      if (compressedDataUrl.length > 750000) {
        chatStatus.textContent = "Photo trop lourde pour l'envoi direct.";
        return;
      }

      await sendMediaPayload({ photoDataUrl: compressedDataUrl }, "📷 Photo");
    };
    img.src = String(reader.result || "");
  };
  reader.readAsDataURL(file);
}

cameraCaptureInput.addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) handleImageSelection(f);
  cameraCaptureInput.value = "";
});

galleryPhotoInput.addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) handleImageSelection(f);
  galleryPhotoInput.value = "";
});

anyFileInput.addEventListener("change", async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f || !activeUser || !activeConversation) return;
  chatStatus.textContent = "";

  if (f.type && f.type.startsWith("image/")) {
    await handleImageSelection(f);
    anyFileInput.value = "";
    return;
  }

  await sendMediaPayload({ fileName: f.name }, `📎 ${f.name}`);
  anyFileInput.value = "";
});

function syncComposerActionButton() {
  const hasText = messageInput.value.trim().length > 0;
  if (hasText) {
    sendMsgBtn.classList.remove("hidden");
    micVoiceBtn.classList.add("hidden");
  } else {
    sendMsgBtn.classList.add("hidden");
    micVoiceBtn.classList.remove("hidden");
  }
}

messageInput.addEventListener("input", syncComposerActionButton);

function stopRecordingTimers() {
  if (recordingInterval) {
    clearInterval(recordingInterval);
    recordingInterval = null;
  }
  recordingSeconds = 0;
  recordingIndicator.classList.add("hidden");
}

micVoiceBtn.addEventListener("click", async () => {
  chatStatus.textContent = "";

  if (mediaRecorder && mediaRecorder.state === "recording") {
    discardVoiceRecording = false;
    mediaRecorder.stop();
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
    chatStatus.textContent = "L'enregistrement vocal n'est pas pris en charge sur ce navigateur.";
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedChunks = [];
    discardVoiceRecording = false;
    mediaRecorder = new MediaRecorder(stream);

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
    };

    mediaRecorder.onstop = async () => {
      const capturedDuration = formatDuration(Math.max(1, recordingSeconds));
      stream.getTracks().forEach((t) => t.stop());
      stopRecordingTimers();
      micVoiceBtn.textContent = "🎤";

      if (discardVoiceRecording || recordedChunks.length === 0) return;

      const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Audio = String(reader.result || "");
        if (base64Audio.length > 750000) {
          chatStatus.textContent = "Message vocal trop long (gardez une note courte).";
          return;
        }
        await sendMediaPayload(
          { audioDataUrl: base64Audio, audioDuration: capturedDuration },
          `🎤 Message vocal (${capturedDuration})`
        );
      };
      reader.readAsDataURL(blob);
    };

    mediaRecorder.start();
    recordingSeconds = 0;
    recordingTimerText.textContent = "Enregistrement vocal... 00:00 (Appuyez sur 🎤 pour envoyer)";
    recordingIndicator.classList.remove("hidden");
    micVoiceBtn.textContent = "⏹";

    recordingInterval = setInterval(() => {
      recordingSeconds += 1;
      recordingTimerText.textContent = `Enregistrement vocal... ${formatDuration(recordingSeconds)} (Appuyez sur 🎤 pour envoyer)`;
    }, 1000);
  } catch (err) {
    chatStatus.textContent = `Accès micro refusé ou indisponible : ${err.message || err}`;
  }
});

cancelVoiceBtn.addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    discardVoiceRecording = true;
    mediaRecorder.stop();
  }
});

async function applyCallMediaStream(wantVideo) {
  if (activeCallStream) {
    activeCallStream.getTracks().forEach((t) => t.stop());
    activeCallStream = null;
  }

  try {
    activeCallStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: wantVideo
    });

    if (isCallMuted) {
      activeCallStream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    if (wantVideo) {
      callLocalVideo.srcObject = activeCallStream;
      callLocalVideo.classList.remove("hidden");
      callAvatar.classList.add("hidden");
      callModeBadge.textContent = "Appel vidéo";
      toggleCameraBtn.classList.add("active-toggle");
    } else {
      callLocalVideo.srcObject = null;
      callLocalVideo.classList.add("hidden");
      callAvatar.classList.remove("hidden");
      callModeBadge.textContent = "Appel vocal";
      toggleCameraBtn.classList.remove("active-toggle");
    }

    callStateLabel.textContent = "🔒 En communication";
  } catch (err) {
    callStateLabel.textContent = `Caméra/Micro : ${err.message || err}`;
  }
}

async function openCallModal(isVideo) {
  if (!activeConversation) return;
  chatStatus.textContent = "";
  isCallMuted = false;
  isVideoEnabled = isVideo;
  isSpeakerBoosted = false;

  toggleMuteBtn.classList.remove("active-toggle");
  toggleSpeakerBtn.classList.remove("active-toggle");

  callTargetName.textContent = activeConversation.title;
  callAvatar.textContent = getAvatarInitials(activeConversation.title);
  callStateLabel.textContent = "🔒 Appel en cours...";
  callModal.classList.remove("hidden");

  await applyCallMediaStream(isVideoEnabled);
}

voiceCallBtn.addEventListener("click", () => openCallModal(false));
videoCallBtn.addEventListener("click", () => openCallModal(true));

toggleCameraBtn.addEventListener("click", async () => {
  isVideoEnabled = !isVideoEnabled;
  await applyCallMediaStream(isVideoEnabled);
});

toggleMuteBtn.addEventListener("click", () => {
  isCallMuted = !isCallMuted;
  toggleMuteBtn.classList.toggle("active-toggle", isCallMuted);
  if (activeCallStream) {
    activeCallStream.getAudioTracks().forEach((track) => {
      track.enabled = !isCallMuted;
    });
  }
});

toggleSpeakerBtn.addEventListener("click", () => {
  isSpeakerBoosted = !isSpeakerBoosted;
  toggleSpeakerBtn.classList.toggle("active-toggle", isSpeakerBoosted);
  callStateLabel.textContent = isSpeakerBoosted ? "🔒 Haut-parleur activé" : "🔒 En communication";
});

callMoreBtn.addEventListener("click", () => {
  callStateLabel.textContent = `Numéro : ${activeConversation && activeConversation.peerPhone ? activeConversation.peerPhone : activeConversation.title}`;
});

function closeCallModal() {
  if (activeCallStream) {
    activeCallStream.getTracks().forEach((track) => track.stop());
    activeCallStream = null;
  }
  callLocalVideo.srcObject = null;
  isVideoEnabled = false;
  isCallMuted = false;
  callModal.classList.add("hidden");
}

hangupCallBtn.addEventListener("click", closeCallModal);
minimizeCallBtn.addEventListener("click", () => {
  callModal.classList.add("hidden");
});

backToHomeBtn.addEventListener("click", () => {
  if (unsubscribeMessages) unsubscribeMessages();
  if (mediaRecorder && mediaRecorder.state === "recording") {
    discardVoiceRecording = true;
    mediaRecorder.stop();
  }
  closeCallModal();
  activeConversation = null;
  showScreen(homeScreen);
  renderCombinedDiscussions(searchChatsInput.value || "");
  renderGroupsList(searchChatsInput.value || "");
  renderContactsList(searchChatsInput.value || "");
});

logoutBtn.addEventListener("click", () => {
  moreMenuPopover.classList.add("hidden");
  if (unsubscribeMessages) unsubscribeMessages();
  if (unsubscribeContacts) unsubscribeContacts();
  if (unsubscribeGroups) unsubscribeGroups();
  if (unsubscribeAllMessages) unsubscribeAllMessages();
  if (unsubscribeUsers) unsubscribeUsers();
  closeCallModal();
  activeUser = null;
  activeConversation = null;
  cachedContacts = [];
  cachedGroups = [];
  cachedDirectThreads = [];
  localStorage.removeItem(SESSION_STORAGE_KEY);
  pinInput.value = "";
  showScreen(welcomeScreen);
});

messageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  chatStatus.textContent = "";

  if (!activeUser || !activeConversation) {
    chatStatus.textContent = "Sélectionnez une discussion ou un groupe.";
    return;
  }

  const text = messageInput.value.trim();
  if (!text) return;

  const hasLink = containsLink(text);
  const userRef = db.collection("users").doc(activeUser.id);
  let reachedLimitForWarning = null;

  try {
    messageInput.disabled = true;

    await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      const userData = userSnap.exists ? userSnap.data() : {};
      const quota = userData.linkQuota || {};
      const today = getDayKey();

      let countToday = quota.dayKey === today ? Number(quota.countToday || 0) : 0;

      if (hasLink) {
        countToday += 1;
        if (countToday >= DAILY_LINK_LIMIT) {
          reachedLimitForWarning = countToday;
        }
        tx.set(
          userRef,
          {
            linkQuota: {
              dayKey: today,
              countToday
            }
          },
          { merge: true }
        );
      }

      const msgRef = db.collection("messages").doc();
      if (activeConversation.type === "group") {
        tx.set(msgRef, {
          groupId: activeConversation.id,
          senderPhone: activeUser.phoneNumber,
          text,
          hasLink,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } else {
        tx.set(msgRef, {
          threadId: activeConversation.id,
          senderPhone: activeUser.phoneNumber,
          recipientPhone: activeConversation.peerPhone,
          text,
          hasLink,
          read: false,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
    });

    messageInput.value = "";
    syncComposerActionButton();

    if (reachedLimitForWarning !== null) {
      showLinkLimitWarning(reachedLimitForWarning);
    }
  } catch (err) {
    chatStatus.textContent = err.message || String(err);
  } finally {
    messageInput.disabled = false;
    messageInput.focus();
  }
});

populateCountries("BJ");
applyLanguage();
syncComposerActionButton();

const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
if (savedTheme === "light" || savedTheme === "dark") {
  applyThemeMode(savedTheme, false);
}

const savedSessionRaw = localStorage.getItem(SESSION_STORAGE_KEY);
let hasRestoredSession = false;

if (savedSessionRaw) {
  try {
    const saved = JSON.parse(savedSessionRaw);
    if (saved && saved.id && saved.phoneNumber) {
      hasRestoredSession = true;
      if (saved.themeMode === "light" || saved.themeMode === "dark") {
        applyThemeMode(saved.themeMode, true);
      }
      enterHomeSession(saved.id, saved.phoneNumber, saved.countryName || "", saved);
    }
  } catch (_) {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

if (!hasRestoredSession) {
  showScreen(welcomeScreen);
}