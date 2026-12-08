(function initAfricaMessengerPro() {
  "use strict";

  const INVITE_APP_URL =
    window.location && window.location.origin && window.location.origin.startsWith("http")
      ? window.location.origin + "/"
      : "https://africa-messenger21.vercel.app/";

  const INVITE_MOTIVATION_TEXT =
    "Rejoignez Africa Messenger ! Discutez facilement avec vos proches, vos amis et vos contacts sur une messagerie simple, rapide et pensée pour nous. Inscrivez-vous en quelques secondes avec votre nom et votre numéro pour échanger des messages, des vocaux et rester connecté : ";

  const KEYS = {
    accepted: "amAcceptedV2",
    lang: "amLangV2",
    session: "amSessionV2",
    contacts: "amContactsV2",
    groups: "amGroupsV2",
    chats: "amChatsV2",
    statuses: "amStatusesV2",
    biz: "amBizV2",
    calls: "amCallsV2"
  };

  const COUNTRIES = [
    { name: "Bénin", code: "+229" },
    { name: "Togo", code: "+228" },
    { name: "Côte d'Ivoire", code: "+225" },
    { name: "Sénégal", code: "+221" },
    { name: "Burkina Faso", code: "+226" },
    { name: "Mali", code: "+223" },
    { name: "Niger", code: "+227" },
    { name: "Cameroun", code: "+237" },
    { name: "Gabon", code: "+241" },
    { name: "RD Congo", code: "+243" },
    { name: "Congo-Brazzaville", code: "+242" },
    { name: "Nigeria", code: "+234" },
    { name: "Ghana", code: "+233" },
    { name: "France", code: "+33" },
    { name: "Allemagne", code: "+49" },
    { name: "Belgique", code: "+32" },
    { name: "Suisse", code: "+41" },
    { name: "Canada", code: "+1" },
    { name: "États-Unis", code: "+1" }
  ];

  const RTC_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" }
    ]
  };

  const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;

  const state = {
    activeTab: "chats",
    activePeerId: "",
    activeGroupId: "",
    replyTo: null,
    editingBubble: null,
    editingMsgId: "",
    mediaRecorder: null,
    audioChunks: [],
    recordStartTime: 0,
    isRecording: false,
    typingTimer: null,
    longPressTimer: null,
    ringTimer: null,
    audioCtx: null,
    activeCallStream: null,
    activityUnsub: null,
    messagesUnsub: null,
    usersUnsub: null,
    callsUnsub: null,
    filterType: "all",
    searchText: "",
    quickReplies: [
      "Bonjour ! Merci pour votre message, je vous réponds tout de suite.",
      "Rejoignez-moi sur Africa Messenger : " + INVITE_APP_URL,
      "Merci de me confirmer votre disponibilité."
    ]
  };

  const rtcState = {
    pc: null,
    callDocId: "",
    callUnsub: null,
    candUnsub: null,
    incomingUnsub: null,
    remoteStream: null,
    isExpanded: false,
    answered: false,
    callType: "audio",
    peerId: "",
    peerName: "Contact",
    direction: "outgoing"
  };

  function readStore(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStore(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function getSession() {
    return readStore(KEYS.session, null);
  }

  function getMyId() {
    const s = getSession();
    return (s && s.phone) || window.currentUserId || localStorage.getItem("africaMessengerUserId") || "";
  }

  function getMyName() {
    const s = getSession();
    return (s && (s.username || s.name)) || window.currentUserName || "Utilisateur";
  }

  function getPersonalInviteLink() {
    const base = INVITE_APP_URL.split("?")[0];
    const myPhone = getMyId();
    if (!myPhone) return base;
    return base + "?ref=" + encodeURIComponent(myPhone);
  }

  function buildFullInviteMessage() {
    return INVITE_MOTIVATION_TEXT + getPersonalInviteLink();
  }

  function copyInviteLink(btnEl) {
    const textToCopy = buildFullInviteMessage();
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(textToCopy).catch(function () {});
    } else {
      const tmp = document.createElement("textarea");
      tmp.value = textToCopy;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      try {
        document.execCommand("copy");
      } catch (e) {}
      tmp.remove();
    }
    if (btnEl) {
      const prev = btnEl.textContent;
      btnEl.textContent = "Copié ✓";
      setTimeout(function () {
        btnEl.textContent = prev || "Copier le lien";
      }, 1400);
    }
  }

  function formatTime(d) {
    const dt = d ? new Date(d) : new Date();
    if (isNaN(dt.getTime())) return "00:00";
    return String(dt.getHours()).padStart(2, "0") + ":" + String(dt.getMinutes()).padStart(2, "0");
  }

  function formatDuration(sec) {
    const total = Math.max(1, Math.round(sec || 1));
    return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }

  function formatLastSeen(ts) {
    if (!ts) return "Hors ligne";
    const dt = typeof ts === "number" ? new Date(ts) : ts.toDate ? ts.toDate() : new Date(ts);
    if (isNaN(dt.getTime())) return "Hors ligne";
    const now = new Date();
    const sameDay =
      dt.getDate() === now.getDate() &&
      dt.getMonth() === now.getMonth() &&
      dt.getFullYear() === now.getFullYear();
    const hm = formatTime(dt);
    return sameDay ? "Vu aujourd'hui à " + hm : "Vu le " + dt.toLocaleDateString("fr-FR") + " à " + hm;
  }

  function cleanPhone(raw, defaultCode) {
    let p = String(raw || "").replace(/[^\d+]/g, "").trim();
    if (!p) return "";
    if (p.startsWith("00")) p = "+" + p.slice(2);
    if (!p.startsWith("+")) {
      const code = (defaultCode || "+229").replace(/[^\d+]/g, "");
      p = (code.startsWith("+") ? code : "+" + code) + p.replace(/^0+/, "");
    }
    return p;
  }

  function hasDb() {
    return typeof db !== "undefined" && db && typeof db.collection === "function";
  }

  function getEls() {
    return {
      app: document.getElementById("app"),
      chatMain: document.getElementById("chatMain"),
      messagesList: document.getElementById("messagesList"),
      messageInput: document.getElementById("messageInput"),
      sendBtn: document.getElementById("sendMessageBtn"),
      voiceBtn: document.getElementById("voiceRecordBtn"),
      attachBtn: document.getElementById("attachBtn"),
      replyBar: document.getElementById("replyPreviewBar"),
      replyTitle: document.getElementById("replyPreviewTitle"),
      replyText: document.getElementById("replyPreviewText"),
      cancelReplyBtn: document.getElementById("cancelReplyBtn"),
      peerName: document.getElementById("peerName"),
      peerStatus: document.getElementById("peerStatus"),
      headerActions: document.getElementById("chatHeaderActions"),
      modal: document.getElementById("appModal"),
      modalTitle: document.getElementById("appModalTitle"),
      modalBody: document.getElementById("appModalBody"),
      modalActions: document.getElementById("appModalActions")
    };
  }

  function scrollToBottom() {
    const { chatMain } = getEls();
    if (chatMain) chatMain.scrollTop = chatMain.scrollHeight;
  }

  function syncComposerButtons() {
    const { messageInput, sendBtn, voiceBtn } = getEls();
    if (!messageInput || !sendBtn || !voiceBtn) return;
    const hasText = messageInput.value.trim().length > 0;
    sendBtn.style.display = hasText ? "inline-flex" : "none";
    voiceBtn.style.display = hasText ? "none" : "inline-flex";
  }

  function upsertContactRecord(name, phone, country, sourceLabel) {
    const cleanP = cleanPhone(phone, (getSession() && getSession().countryCode) || "+229");
    if (!cleanP) return null;
    const cleanN = String(name || cleanP).trim();
    const contacts = readStore(KEYS.contacts, []);
    const existingIdx = contacts.findIndex(function (c) {
      return c.phone === cleanP;
    });

    const record = {
      id: cleanP,
      name: cleanN,
      phone: cleanP,
      country: country || (existingIdx !== -1 ? contacts[existingIdx].country : "") || "",
      source: sourceLabel || (existingIdx !== -1 ? contacts[existingIdx].source : "Africa Messenger")
    };

    if (existingIdx !== -1) {
      contacts[existingIdx] = Object.assign({}, contacts[existingIdx], record);
    } else {
      contacts.unshift(record);
    }
    writeStore(KEYS.contacts, contacts.slice(0, 300));
    return record;
  }

  function syncUserDoc(sess) {
    if (!hasDb() || !sess || !sess.phone) return;
    db.collection("users")
      .doc(String(sess.phone))
      .set(
        {
          name: sess.name || sess.phone,
          username: sess.username || "",
          country: sess.country || "Bénin",
          countryCode: sess.countryCode || "+229",
          phone: sess.phone,
          pinSet: Boolean(sess.pin),
          online: true,
          lastSeen: Date.now(),
          updatedAt: Date.now()
        },
        { merge: true }
      )
      .catch(function () {});
  }

  function saveSession(sess) {
    writeStore(KEYS.session, sess);
    if (sess && sess.phone) {
      window.currentUserId = sess.phone;
      window.currentUserName = sess.username || sess.name || sess.phone;
      localStorage.setItem("africaMessengerUserId", sess.phone);
      syncUserDoc(sess);
    }
  }

  function listenRegisteredUsersAsContacts() {
    if (!hasDb() || state.usersUnsub) return;
    const myPhone = getMyId();
    state.usersUnsub = db.collection("users").limit(100).onSnapshot(function (snap) {
      let updated = false;
      snap.forEach(function (doc) {
        const u = doc.data() || {};
        const p = cleanPhone(u.phone || doc.id, u.countryCode || "+229");
        if (!p || p === myPhone) return;
        const n = (u.name || u.username || "").trim();
        if (n) {
          upsertContactRecord(n, p, u.country || "", "Inscrit Africa Messenger");
          updated = true;
        }
      });
      if (updated && state.activeTab === "contacts") {
        renderTabView("contacts");
      }
    }, function () {});
  }

  function syncActivity(activityKind) {
    if (!hasDb()) return;
    const myId = getMyId();
    if (!myId) return;
    db.collection("users")
      .doc(String(myId))
      .set(
        {
          activity: activityKind || "",
          isTyping: activityKind === "typing",
          isRecordingVoice: activityKind === "recording_audio",
          online: true,
          lastSeen: Date.now()
        },
        { merge: true }
      )
      .catch(function () {});
  }

  function watchPeerPresence(peerId) {
    const { peerStatus } = getEls();
    state.activePeerId = peerId || "";
    if (!peerId || !hasDb()) {
      if (peerStatus && !state.activeGroupId) peerStatus.textContent = "En ligne";
      return;
    }
    if (state.activityUnsub) {
      state.activityUnsub();
      state.activityUnsub = null;
    }
    state.activityUnsub = db
      .collection("users")
      .doc(String(peerId))
      .onSnapshot(function (doc) {
        if (!doc || !doc.exists || !peerStatus || state.activeGroupId) return;
        const d = doc.data() || {};
        if (d.name || d.username) {
          upsertContactRecord(d.name || d.username, peerId, d.country || "", "Inscrit Africa Messenger");
        }
        if (d.activity === "recording_audio" || d.isRecordingVoice) {
          peerStatus.textContent = "Enregistre un message vocal...";
        } else if (d.activity === "typing" || d.isTyping) {
          peerStatus.textContent = "En train d'écrire...";
        } else if (d.online) {
          peerStatus.textContent = "En ligne";
        } else {
          peerStatus.textContent = formatLastSeen(d.lastSeen);
        }
      }, function () {});
  }

  function openModal(titleText, buildFn) {
    const { modal, modalTitle, modalBody, modalActions } = getEls();
    if (!modal || !modalTitle || !modalBody || !modalActions) return;
    modalTitle.textContent = titleText;
    modalBody.innerHTML = "";
    modalActions.innerHTML = "";
    modal.style.display = "flex";

    const close = function () {
      modal.style.display = "none";
    };

    if (typeof buildFn === "function") {
      buildFn(modalBody, modalActions, close);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Fermer";
    closeBtn.style.cssText =
      "padding:8px 14px;border:none;border-radius:16px;background:#e9edef;color:#111b21;font-weight:700;cursor:pointer;";
    closeBtn.addEventListener("click", close);
    modalActions.appendChild(closeBtn);
  }

  function updateHeaderIdentityBanner() {
    const sess = getSession();
    const { peerName, peerStatus } = getEls();
    if (!sess) return;
    if (!state.activePeerId && !state.activeGroupId) {
      if (peerName) peerName.textContent = "Africa Messenger";
      if (peerStatus) {
        const label = sess.username ? sess.name + " (" + sess.username + ")" : sess.name || "";
        peerStatus.textContent =
          label + " • " + (sess.phone || "") + (sess.country ? " • " + sess.country : "");
      }
    }
  }

  function mountOnboardingIfNeeded() {
    const existing = document.getElementById("amOnboardingLayer");
    if (existing) existing.remove();

    const accepted = localStorage.getItem(KEYS.accepted) === "1";
    const sess = getSession();

    if (accepted && sess && sess.phone && sess.name && sess.country && sess.pin) {
      window.currentUserId = sess.phone;
      window.currentUserName = sess.username || sess.name;
      syncUserDoc(sess);
      updateHeaderIdentityBanner();
      return;
    }

    const layer = document.createElement("div");
    layer.id = "amOnboardingLayer";
    layer.style.cssText =
      "position:fixed;inset:0;z-index:10060;background:#0b141a;color:#ffffff;display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;";

    const card = document.createElement("div");
    card.style.cssText =
      "width:100%;max-width:410px;background:#111b21;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:22px;box-shadow:0 12px 30px rgba(0,0,0,0.45);";

    function renderWelcome() {
      const savedLang = localStorage.getItem(KEYS.lang) || "fr";
      card.innerHTML = `
        <div style="text-align:center;margin-bottom:18px;">
          <div style="display:flex;justify-content:center;margin-bottom:12px;">
            <svg viewBox="0 0 120 120" width="76" height="76" xmlns="http://www.w3.org/2000/svg">
              <circle cx="60" cy="60" r="58" fill="#128c7e" />
              <path d="M44 22 L66 20 L78 30 L88 46 L82 64 L70 82 L58 100 L50 96 L52 76 L38 62 L32 44 Z" fill="#25d366" stroke="#ffffff" stroke-width="2.5" />
              <text x="60" y="67" text-anchor="middle" fill="#075e54" font-family="Arial, sans-serif" font-size="28" font-weight="900">AM</text>
            </svg>
          </div>
          <h2 style="margin:0 0 8px;font-size:22px;color:#ffffff;">Bienvenue sur Africa Messenger</h2>
          <p style="margin:0 0 14px;font-size:13px;color:#aebac1;line-height:1.45;">
            Consultez nos <span style="color:#25d366;font-weight:600;">Politiques de confidentialité</span>. Appuyez sur « Accepter et continuer » pour accepter nos <span style="color:#25d366;font-weight:600;">Conditions d'utilisation</span>.
          </p>
          <select id="amLangSelect" style="padding:8px 14px;border-radius:999px;background:#202c33;color:#ffffff;border:1px solid rgba(255,255,255,0.16);font-size:13px;font-weight:600;">
            <option value="fr" ${savedLang === "fr" ? "selected" : ""}>🌐 Français</option>
            <option value="en" ${savedLang === "en" ? "selected" : ""}>🌐 English</option>
            <option value="de" ${savedLang === "de" ? "selected" : ""}>🌐 Deutsch</option>
          </select>
        </div>
        <button type="button" id="amAcceptStartBtn" style="width:100%;padding:13px 16px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-size:15px;font-weight:700;cursor:pointer;">
          Accepter et continuer
        </button>
      `;

      const langSel = card.querySelector("#amLangSelect");
      if (langSel) {
        langSel.addEventListener("change", function () {
          localStorage.setItem(KEYS.lang, langSel.value);
        });
      }

      const startBtn = card.querySelector("#amAcceptStartBtn");
      if (startBtn) {
        startBtn.addEventListener("click", function () {
          localStorage.setItem(KEYS.accepted, "1");
          renderRegistration();
        });
      }
    }

    function renderRegistration() {
      const prev = sess || {};
      const countryOptions = COUNTRIES.map(function (c) {
        const selected = (prev.country || "Bénin") === c.name ? "selected" : "";
        return `<option value="${c.name}" data-code="${c.code}" ${selected}>${c.name} (${c.code})</option>`;
      }).join("");

      card.innerHTML = `
        <h2 style="margin:0 0 4px;font-size:19px;color:#ffffff;">Inscription & Sécurité PIN</h2>
        <p style="margin:0 0 14px;font-size:12px;color:#aebac1;">
          Pays, identité/numéro et code PIN sont obligatoires. Le nom d'utilisateur est facultatif.
        </p>

        <label style="display:block;font-size:12px;font-weight:600;color:#e9edef;margin-bottom:4px;">Identité / Nom (obligatoire)</label>
        <input id="amRegName" type="text" placeholder="Ex. SAAGUI Alphonse" value="${prev.name || ""}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;" />

        <label style="display:block;font-size:12px;font-weight:600;color:#e9edef;margin-bottom:4px;">Nom d'utilisateur (facultatif)</label>
        <input id="amRegUsername" type="text" placeholder="Ex. @alphonse (optionnel)" value="${prev.username || ""}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;" />

        <label style="display:block;font-size:12px;font-weight:600;color:#e9edef;margin-bottom:4px;">Pays d'où vous venez & Indicatif (obligatoire)</label>
        <select id="amRegCountry"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;">
          ${countryOptions}
        </select>

        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <div style="width:88px;flex-shrink:0;">
            <label style="display:block;font-size:12px;font-weight:600;color:#e9edef;margin-bottom:4px;">Indicatif</label>
            <input id="amRegCode" type="text" value="${prev.countryCode || "+229"}"
              style="width:100%;padding:10px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;" />
          </div>
          <div style="flex:1;">
            <label style="display:block;font-size:12px;font-weight:600;color:#e9edef;margin-bottom:4px;">Numéro de téléphone (obligatoire)</label>
            <input id="amRegPhone" type="tel" placeholder="Ex. 0191457371" value="${prev.localPhone || ""}"
              style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;" />
          </div>
        </div>

        <label style="display:block;font-size:12px;font-weight:600;color:#e9edef;margin-bottom:4px;">Code PIN (obligatoire, 4 à 8 chiffres)</label>
        <input id="amRegPin" type="password" inputmode="numeric" maxlength="8" placeholder="Ex. 1234" value="${prev.pin || ""}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;" />

        <div id="amRegErr" style="color:#ff6b6b;font-size:12px;min-height:16px;margin-bottom:8px;"></div>

        <button type="button" id="amRegConfirmBtn" style="width:100%;padding:12px 16px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-size:15px;font-weight:700;cursor:pointer;">
          Confirmer et ouvrir Africa Messenger
        </button>
      `;

      const countrySel = card.querySelector("#amRegCountry");
      const codeInp = card.querySelector("#amRegCode");
      if (countrySel && codeInp) {
        countrySel.addEventListener("change", function () {
          const opt = countrySel.options[countrySel.selectedIndex];
          if (opt && opt.dataset.code) codeInp.value = opt.dataset.code;
        });
      }

      const confirmBtn = card.querySelector("#amRegConfirmBtn");
      const errEl = card.querySelector("#amRegErr");
      if (confirmBtn) {
        confirmBtn.addEventListener("click", function () {
          const nameVal = (card.querySelector("#amRegName").value || "").trim();
          const usernameVal = (card.querySelector("#amRegUsername").value || "").trim();
          const countryVal = (card.querySelector("#amRegCountry").value || "").trim();
          const codeVal = (card.querySelector("#amRegCode").value || "").trim();
          const localVal = (card.querySelector("#amRegPhone").value || "").replace(/\s+/g, "").trim();
          const pinVal = (card.querySelector("#amRegPin").value || "").trim();

          if (!countryVal || !codeVal) {
            errEl.textContent = "Le pays et l'indicatif sont obligatoires.";
            return;
          }
          if (nameVal.length < 2) {
            errEl.textContent = "L'identité ou le nom est obligatoire.";
            return;
          }
          if (localVal.length < 6) {
            errEl.textContent = "Le numéro de téléphone est obligatoire.";
            return;
          }
          if (!/^\d{4,8}$/.test(pinVal)) {
            errEl.textContent = "Le code PIN est obligatoire (4 à 8 chiffres).";
            return;
          }

          const fullPhone = cleanPhone(localVal, codeVal);
          const sessionObj = {
            name: nameVal,
            username: usernameVal,
            country: countryVal,
            countryCode: codeVal.startsWith("+") ? codeVal : "+" + codeVal,
            localPhone: localVal,
            phone: fullPhone,
            pin: pinVal,
            createdAt: Date.now()
          };
          saveSession(sessionObj);
          layer.remove();
          updateHeaderIdentityBanner();
          renderTabView(state.activeTab);
        });
      }
    }

    if (accepted) {
      renderRegistration();
    } else {
      renderWelcome();
    }

    layer.appendChild(card);
    document.body.appendChild(layer);
  }

  function logoutSession() {
    if (!window.confirm("Voulez-vous vous déconnecter de votre session Africa Messenger ?")) return;
    localStorage.removeItem(KEYS.session);
    localStorage.removeItem("africaMessengerUserId");
    window.currentUserId = "";
    window.currentUserName = "";
    mountOnboardingIfNeeded();
  }

  function linkifyElement(el, rawText) {
    el.innerHTML = "";
    const txt = String(rawText || "");
    let last = 0;
    URL_REGEX.lastIndex = 0;
    let m;
    while ((m = URL_REGEX.exec(txt)) !== null) {
      if (m.index > last) {
        el.appendChild(document.createTextNode(txt.slice(last, m.index)));
      }
      const rawUrl = m[0];
      const href = rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl;
      const a = document.createElement("a");
      a.href = href;
      a.textContent = rawUrl;
      a.className = "msg-link";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      el.appendChild(a);
      last = m.index + rawUrl.length;
    }
    if (last < txt.length) {
      el.appendChild(document.createTextNode(txt.slice(last)));
    }
    el.dataset.linkified = "1";
  }

  function buildMessageActions(isOutgoing, isVoice) {
    const bar = document.createElement("div");
    bar.className = "msg-actions";

    const replyBtn = document.createElement("button");
    replyBtn.type = "button";
    replyBtn.className = "msg-action-btn reply-btn";
    replyBtn.dataset.action = "reply";
    replyBtn.textContent = "Répondre";
    bar.appendChild(replyBtn);

    if (isOutgoing && !isVoice) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "msg-action-btn edit-btn";
      editBtn.dataset.action = "edit";
      editBtn.textContent = "Modifier";
      bar.appendChild(editBtn);
    }

    if (isOutgoing) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "msg-action-btn delete-btn";
      delBtn.dataset.action = "delete";
      delBtn.textContent = "Supprimer";
      bar.appendChild(delBtn);
    }

    const reactBtn = document.createElement("button");
    reactBtn.type = "button";
    reactBtn.className = "msg-action-btn";
    reactBtn.textContent = "👍";
    reactBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      const existing = bar.querySelector(".am-react-badge");
      if (existing) {
        existing.remove();
      } else {
        const badge = document.createElement("span");
        badge.className = "am-react-badge";
        badge.textContent = "👍";
        badge.style.cssText = "padding:1px 6px;border-radius:10px;background:rgba(18,140,126,0.14);font-size:12px;";
        bar.appendChild(badge);
      }
    });
    bar.appendChild(reactBtn);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "msg-action-btn";
    copyBtn.textContent = "Copier";
    copyBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      const bubble = bar.closest(".msg-bubble, .message-item, .chat-message");
      const tEl = bubble && bubble.querySelector(".msg-text, .message-text");
      const val = tEl ? tEl.textContent.trim() : "";
      if (val && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).catch(function () {});
      }
      copyBtn.textContent = "Copié ✓";
      setTimeout(function () {
        copyBtn.textContent = "Copier";
      }, 1200);
    });
    bar.appendChild(copyBtn);

    return bar;
  }

  function createMessageBubble(data) {
    const opts = data || {};
    const isOutgoing = opts.outgoing !== false;
    const isVoice = Boolean(opts.audioUrl);

    const bubble = document.createElement("article");
    bubble.className = "msg-bubble " + (isOutgoing ? "outgoing" : "incoming");
    if (opts.id) bubble.dataset.msgId = String(opts.id);
    if (opts.senderName) bubble.dataset.senderName = opts.senderName;
    if (opts.audioUrl) bubble.dataset.audioUrl = opts.audioUrl;

    if (opts.replyTo && opts.replyTo.text) {
      const q = document.createElement("div");
      q.style.cssText =
        "border-left:3px solid #128c7e;padding:4px 8px;margin-bottom:6px;background:rgba(0,0,0,0.05);border-radius:6px;font-size:12px;";
      q.textContent = "↩ " + (opts.replyTo.author || "Message") + " : " + opts.replyTo.text;
      bubble.appendChild(q);
    }

    if (isVoice) {
      const label = document.createElement("div");
      label.className = "msg-text";
      label.textContent = "🎤 Message vocal (" + formatDuration(opts.durationSec) + ")";
      bubble.appendChild(label);

      const audio = document.createElement("audio");
      audio.className = "voice-player";
      audio.controls = true;
      audio.preload = "metadata";
      audio.setAttribute("playsinline", "");
      audio.src = opts.audioUrl;
      bubble.appendChild(audio);
    } else {
      const txt = document.createElement("span");
      txt.className = "msg-text";
      linkifyElement(txt, opts.text || "");
      bubble.appendChild(txt);
    }

    const meta = document.createElement("span");
    meta.className = "msg-meta";
    meta.textContent = (opts.time || formatTime()) + (isOutgoing ? " ✓✓" : "");
    bubble.appendChild(meta);
    bubble.appendChild(buildMessageActions(isOutgoing, isVoice));
    return bubble;
  }

  function normalizeBubbles(root) {
    const scope = root || document;
    scope.querySelectorAll(".msg-bubble, .message-item, .chat-message").forEach(function (bubble) {
      const textEl = bubble.querySelector(".msg-text, .message-text");
      const raw = textEl ? textEl.textContent : "";
      if (textEl && !textEl.dataset.linkified && URL_REGEX.test(raw)) {
        linkifyElement(textEl, raw);
      }
      const audioUrl =
        bubble.dataset.audioUrl ||
        bubble.dataset.audio ||
        bubble.dataset.voiceUrl ||
        bubble.getAttribute("data-audio") ||
        "";
      let audioEl = bubble.querySelector("audio");
      if (!audioEl && audioUrl) {
        audioEl = document.createElement("audio");
        audioEl.className = "voice-player";
        audioEl.controls = true;
        audioEl.preload = "metadata";
        audioEl.setAttribute("playsinline", "");
        audioEl.src = audioUrl;
        const actions = bubble.querySelector(".msg-actions, .message-actions");
        if (actions) bubble.insertBefore(audioEl, actions);
        else bubble.appendChild(audioEl);
      } else if (audioEl) {
        audioEl.controls = true;
        audioEl.preload = "metadata";
        audioEl.setAttribute("playsinline", "");
      }
      if (!bubble.querySelector(".msg-actions, .message-actions")) {
        const out =
          bubble.classList.contains("outgoing") ||
          bubble.classList.contains("sent") ||
          bubble.classList.contains("me");
        bubble.appendChild(buildMessageActions(out, Boolean(audioEl || audioUrl)));
      }
    });
  }

  function recordChatInStore(id, name, phone, preview, isGroup) {
    const cleanId = String(id || name).trim();
    if (!cleanId) return;
    const chats = readStore(KEYS.chats, []).filter(function (c) {
      return c.id !== cleanId;
    });
    chats.unshift({
      id: cleanId,
      name: name || cleanId,
      phone: phone || cleanId,
      lastMessage: preview || "Nouvelle discussion",
      time: formatTime(),
      isGroup: Boolean(isGroup),
      updatedAt: Date.now()
    });
    writeStore(KEYS.chats, chats.slice(0, 80));
    renderLiveChatsStrip();
  }

  function persistMessageDoc(payload) {
    if (!hasDb()) return Promise.resolve(null);
    return db.collection("messages").add(payload).catch(function () {
      return null;
    });
  }

  function clearReplyOrEdit() {
    const { replyBar, messageInput } = getEls();
    state.replyTo = null;
    state.editingBubble = null;
    state.editingMsgId = "";
    if (replyBar) replyBar.style.display = "none";
    if (messageInput) {
      messageInput.value = "";
      syncComposerButtons();
    }
  }

  function handleSendText() {
    const { messagesList, messageInput, peerName } = getEls();
    if (!messageInput) return;
    const text = messageInput.value.trim();
    if (!text) return;

    if (state.editingBubble) {
      const txtEl = state.editingBubble.querySelector(".msg-text, .message-text");
      if (txtEl) linkifyElement(txtEl, text);
      const metaEl = state.editingBubble.querySelector(".msg-meta, .msg-time");
      if (metaEl && metaEl.textContent.indexOf("Modifié") === -1) {
        metaEl.textContent = "Modifié " + metaEl.textContent;
      }
      if (state.editingMsgId && hasDb()) {
        db.collection("messages")
          .doc(String(state.editingMsgId))
          .set({ text: text, edited: true, updatedAt: Date.now() }, { merge: true })
          .catch(function () {});
      }
      state.editingBubble.classList.remove("am-menu-open");
      clearReplyOrEdit();
      return;
    }

    const targetId = state.activeGroupId || state.activePeerId || "general";
    const targetName = (peerName && peerName.textContent.trim()) || "Africa Messenger";

    const msgObj = {
      chatId: targetId,
      text: text,
      senderId: getMyId(),
      senderName: getMyName(),
      outgoing: true,
      time: formatTime(),
      replyTo: state.replyTo,
      createdAt: Date.now()
    };

    if (messagesList) {
      const bubble = createMessageBubble(msgObj);
      messagesList.appendChild(bubble);
      scrollToBottom();
      persistMessageDoc(msgObj).then(function (docRef) {
        if (docRef && docRef.id) bubble.dataset.msgId = docRef.id;
      });
    }

    if (state.activePeerId || state.activeGroupId) {
      recordChatInStore(
        targetId,
        targetName,
        state.activePeerId || "",
        text,
        Boolean(state.activeGroupId)
      );
    }

    syncActivity("");
    clearReplyOrEdit();
  }

  function requestNotificationPermissionOnce() {
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(function () {});
    }
  }

  function playMessagePing() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
      setTimeout(function () {
        ctx.close().catch(function () {});
      }, 320);
    } catch (e) {}
  }

  function showIncomingMessageAlert(msg) {
    const sender = msg.senderName || msg.senderId || "Nouveau message";
    const preview = msg.audioUrl
      ? "🎤 Message vocal"
      : String(msg.text || "Nouveau message reçu");

    playMessagePing();

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const n = new Notification("Africa Messenger — " + sender, {
          body: preview,
          tag: "am-msg-" + (msg.id || Date.now())
        });
        n.onclick = function () {
          window.focus();
          if (msg.senderId) {
            openContactAndChat(sender, msg.senderId, "");
          }
        };
      } catch (e) {}
    }

    let toast = document.getElementById("amIncomingToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "amIncomingToast";
      toast.style.cssText =
        "position:fixed;top:64px;left:12px;right:12px;z-index:10045;background:#111b21;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;cursor:pointer;";
      document.body.appendChild(toast);
    }

    toast.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div style="font-weight:700;color:#25d366;">${sender}</div>
        <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e9edef;">${preview}</div>
      </div>
      <span style="font-size:11px;font-weight:700;background:#128c7e;padding:4px 8px;border-radius:10px;">Ouvrir</span>
    `;

    toast.onclick = function () {
      toast.remove();
      if (msg.senderId) {
        openContactAndChat(sender, msg.senderId, "");
      }
    };

    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(function () {
      if (toast && toast.parentNode) toast.remove();
    }, 4500);
  }

  function recordCallEntry(entry) {
    const list = readStore(KEYS.calls, []);
    const item = {
      id: entry.id || "call_" + Date.now(),
      peerId: entry.peerId || "",
      peerName: entry.peerName || "Contact",
      callType: entry.callType === "video" ? "video" : "audio",
      status: entry.status || "missed",
      direction: entry.direction || "incoming",
      seen: Boolean(entry.seen),
      createdAt: entry.createdAt || Date.now()
    };
    list.unshift(item);
    writeStore(KEYS.calls, list.slice(0, 100));

    if (hasDb()) {
      db.collection("calls").doc(item.id).set(item, { merge: true }).catch(function () {});
    }
    updateMissedCallsBadge();
  }

  function getMissedCalls(filterKind) {
    return readStore(KEYS.calls, []).filter(function (c) {
      if (c.status !== "missed") return false;
      if (filterKind === "video") return c.callType === "video";
      if (filterKind === "audio") return c.callType === "audio";
      return true;
    });
  }

  function updateMissedCallsBadge() {
    const unseenCount = getMissedCalls("all").filter(function (c) {
      return !c.seen;
    }).length;

    let badge = document.getElementById("amMissedBadge");
    if (unseenCount > 0) {
      if (!badge) {
        badge = document.createElement("button");
        badge.id = "amMissedBadge";
        badge.type = "button";
        badge.style.cssText =
          "position:fixed;bottom:76px;left:14px;z-index:10025;background:#d93025;color:#fff;border:none;border-radius:999px;padding:7px 12px;font-size:12px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.25);cursor:pointer;";
        badge.addEventListener("click", function () {
          openMissedCallsModal("all");
        });
        document.body.appendChild(badge);
      }
      badge.textContent = "📵 " + unseenCount + " appel(s) manqué(s)";
    } else if (badge) {
      badge.remove();
    }
  }

  function sendQuickSignToPeer(callItem) {
    const targetId = callItem.peerId || callItem.peerName;
    const targetName = callItem.peerName || targetId;
    if (!targetId) return;

    openContactAndChat(targetName, callItem.peerId || "", "");
    const { messageInput } = getEls();
    if (messageInput) {
      messageInput.value = "👋 Coucou " + targetName + ", je viens de voir ton appel manqué !";
      syncComposerButtons();
      handleSendText();
    }
  }

  function openMissedCallsModal(initialFilter) {
    const allCalls = readStore(KEYS.calls, []).map(function (c) {
      return Object.assign({}, c, { seen: true });
    });
    writeStore(KEYS.calls, allCalls);
    updateMissedCallsBadge();

    openModal("Appels manqués", function (body) {
      let currentFilter = initialFilter || "all";

      function renderList() {
        const items = getMissedCalls(currentFilter);
        body.innerHTML = `
          <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;">
            <button type="button" data-cf="all" style="padding:5px 10px;border:none;border-radius:12px;font-size:12px;font-weight:700;cursor:pointer;background:${currentFilter === "all" ? "#128c7e" : "#f0f2f5"};color:${currentFilter === "all" ? "#fff" : "#111b21"};">Tous</button>
            <button type="button" data-cf="audio" style="padding:5px 10px;border:none;border-radius:12px;font-size:12px;font-weight:700;cursor:pointer;background:${currentFilter === "audio" ? "#128c7e" : "#f0f2f5"};color:${currentFilter === "audio" ? "#fff" : "#111b21"};">Appel audio manqué</button>
            <button type="button" data-cf="video" style="padding:5px 10px;border:none;border-radius:12px;font-size:12px;font-weight:700;cursor:pointer;background:${currentFilter === "video" ? "#128c7e" : "#f0f2f5"};color:${currentFilter === "video" ? "#fff" : "#111b21"};">Appel vidéo manqué</button>
          </div>
          <div id="amMissedListBox"></div>
        `;

        body.querySelectorAll("[data-cf]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            currentFilter = btn.dataset.cf;
            renderList();
          });
        });

        const listBox = body.querySelector("#amMissedListBox");
        if (!items.length) {
          listBox.innerHTML = `<div style="font-size:13px;color:#667781;padding:10px 0;">Aucun appel manqué dans cette catégorie.</div>`;
          return;
        }

        listBox.innerHTML = items
          .map(function (c, idx) {
            const labelType =
              c.callType === "video" ? "📹 Appel vidéo manqué" : "📞 Appel audio manqué";
            return `
            <div style="padding:10px 4px;border-bottom:1px solid #f0f2f5;">
              <div style="font-size:14px;font-weight:700;color:#111b21;">${c.peerName}</div>
              <div style="font-size:12px;color:#d93025;font-weight:600;">${labelType} • ${formatTime(c.createdAt)}</div>
              <div style="display:flex;gap:8px;margin-top:8px;">
                <button type="button" data-recall="${idx}" style="padding:6px 11px;border:none;border-radius:10px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;">Rappeler</button>
                <button type="button" data-sign="${idx}" style="padding:6px 11px;border:none;border-radius:10px;background:#e7f8ee;color:#075e54;font-size:12px;font-weight:700;cursor:pointer;">Faire signe 👋</button>
              </div>
            </div>
          `;
          })
          .join("");

        listBox.querySelectorAll("[data-recall]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const target = items[Number(btn.dataset.recall)];
            if (!target) return;
            openContactAndChat(target.peerName, target.peerId || "", "");
            startWebRtcCall(target.callType === "video");
          });
        });

        listBox.querySelectorAll("[data-sign]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const target = items[Number(btn.dataset.sign)];
            if (target) sendQuickSignToPeer(target);
          });
        });
      }

      renderList();
    });
  }

  function listenRemoteMessages() {
    if (!hasDb() || state.messagesUnsub) return;
    const myId = getMyId();
    const startupTime = Date.now();

    state.messagesUnsub = db.collection("messages").onSnapshot(function (snap) {
      snap.docChanges().forEach(function (chg) {
        const id = chg.doc.id;
        const d = chg.doc.data() || {};
        const bubble = document.querySelector('[data-msg-id="' + id + '"], [data-id="' + id + '"]');

        if (chg.type === "added") {
          const created = Number(d.createdAt || 0);
          if (created >= startupTime - 2000 && (!myId || d.senderId !== myId)) {
            showIncomingMessageAlert(Object.assign({ id: id }, d));
          }
        } else if (chg.type === "removed") {
          if (bubble) bubble.remove();
        } else if (chg.type === "modified") {
          if (d.deleted) {
            if (bubble) bubble.remove();
            return;
          }
          const tEl = bubble && bubble.querySelector(".msg-text, .message-text");
          if (tEl && typeof d.text === "string") linkifyElement(tEl, d.text);
        }
      });
    }, function () {});
  }

  async function toggleVoice() {
    const { voiceBtn, messagesList, peerName } = getEls();
    if (!voiceBtn) return;

    if (state.isRecording && state.mediaRecorder) {
      state.isRecording = false;
      voiceBtn.classList.remove("recording");
      voiceBtn.textContent = "🎤";
      syncActivity("");
      try {
        state.mediaRecorder.stop();
      } catch (e) {}
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("L'enregistrement vocal n'est pas disponible sur ce navigateur.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "";
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);

      state.audioChunks = [];
      state.mediaRecorder = recorder;
      state.recordStartTime = Date.now();
      state.isRecording = true;

      voiceBtn.classList.add("recording");
      voiceBtn.textContent = "⏹";
      syncActivity("recording_audio");

      recorder.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) state.audioChunks.push(ev.data);
      };

      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) {
          t.stop();
        });
        const dur = (Date.now() - state.recordStartTime) / 1000;
        const blob = new Blob(state.audioChunks, { type: recorder.mimeType || "audio/mp4" });
        const reader = new FileReader();
        reader.onloadend = function () {
          const targetId = state.activeGroupId || state.activePeerId || "general";
          const targetName = (peerName && peerName.textContent.trim()) || "Africa Messenger";
          const voiceObj = {
            chatId: targetId,
            audioUrl: reader.result,
            durationSec: dur,
            senderId: getMyId(),
            senderName: getMyName(),
            outgoing: true,
            time: formatTime(),
            replyTo: state.replyTo,
            createdAt: Date.now()
          };
          if (messagesList) {
            const bubble = createMessageBubble(voiceObj);
            messagesList.appendChild(bubble);
            scrollToBottom();
            persistMessageDoc(voiceObj).then(function (docRef) {
              if (docRef && docRef.id) bubble.dataset.msgId = docRef.id;
            });
          }
          if (state.activePeerId || state.activeGroupId) {
            recordChatInStore(
              targetId,
              targetName,
              state.activePeerId || "",
              "🎤 Message vocal (" + formatDuration(dur) + ")",
              Boolean(state.activeGroupId)
            );
          }
          clearReplyOrEdit();
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
    } catch (err) {
      state.isRecording = false;
      voiceBtn.classList.remove("recording");
      voiceBtn.textContent = "🎤";
      syncActivity("");
      alert("Autorisez l'accès au micro dans votre navigateur.");
    }
  }

  function pickMediaFile() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*,video/*";
    inp.style.display = "none";
    inp.addEventListener("change", function () {
      const file = inp.files && inp.files[0];
      if (!file) return;
      if (file.type.startsWith("video/") && file.size > 12 * 1024 * 1024) {
        alert("Choisissez une vidéo de moins de 12 Mo.");
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        const { messagesList } = getEls();
        if (!messagesList || !reader.result) return;
        const bubble = document.createElement("article");
        bubble.className = "msg-bubble outgoing";
        if (file.type.startsWith("video/")) {
          const v = document.createElement("video");
          v.controls = true;
          v.playsInline = true;
          v.preload = "metadata";
          v.src = reader.result;
          v.style.cssText = "display:block;width:100%;max-width:270px;border-radius:8px;margin-bottom:4px;";
          bubble.appendChild(v);
        } else {
          const img = document.createElement("img");
          img.src = reader.result;
          img.alt = file.name || "Photo";
          img.style.cssText = "display:block;width:100%;max-width:270px;border-radius:8px;margin-bottom:4px;";
          bubble.appendChild(img);
        }
        const meta = document.createElement("span");
        meta.className = "msg-meta";
        meta.textContent = formatTime() + " ✓✓";
        bubble.appendChild(meta);
        bubble.appendChild(buildMessageActions(true, true));
        messagesList.appendChild(bubble);
        scrollToBottom();
      };
      reader.readAsDataURL(file);
    });
    document.body.appendChild(inp);
    inp.click();
    setTimeout(function () {
      inp.remove();
    }, 3000);
  }

  function stopRing() {
    if (state.ringTimer) {
      clearInterval(state.ringTimer);
      state.ringTimer = null;
    }
    if (state.audioCtx) {
      try {
        state.audioCtx.close();
      } catch (e) {}
      state.audioCtx = null;
    }
  }

  function startRing() {
    stopRing();
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      state.audioCtx = ctx;
      function pulse() {
        if (!state.audioCtx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.46);
      }
      pulse();
      state.ringTimer = setInterval(pulse, 1600);
    } catch (e) {}
  }

  function endFullscreenCall() {
    stopRing();
    if (state.activeCallStream) {
      state.activeCallStream.getTracks().forEach(function (t) {
        t.stop();
      });
      state.activeCallStream = null;
    }
    const ov = document.getElementById("amFullscreenCallOverlay");
    if (ov) ov.remove();
  }

  function cleanupWebRtcOnly() {
    if (rtcState.callUnsub) {
      rtcState.callUnsub();
      rtcState.callUnsub = null;
    }
    if (rtcState.candUnsub) {
      rtcState.candUnsub();
      rtcState.candUnsub = null;
    }
    if (rtcState.pc) {
      try {
        rtcState.pc.close();
      } catch (e) {}
      rtcState.pc = null;
    }
    rtcState.remoteStream = null;
  }

  function hangupWebRtcCall(markMissedIfUnanswered) {
    const shouldMarkMissed =
      Boolean(markMissedIfUnanswered) && !rtcState.answered && rtcState.peerId;

    if (shouldMarkMissed) {
      recordCallEntry({
        id: rtcState.callDocId || "call_" + Date.now(),
        peerId: rtcState.peerId,
        peerName: rtcState.peerName || rtcState.peerId,
        callType: rtcState.callType,
        status: "missed",
        direction: rtcState.direction,
        seen: rtcState.direction === "outgoing",
        createdAt: Date.now()
      });
    }

    if (hasDb() && rtcState.callDocId) {
      db.collection("callSignals")
        .doc(String(rtcState.callDocId))
        .set(
          {
            status: rtcState.answered ? "ended" : "missed",
            endedAt: Date.now()
          },
          { merge: true }
        )
        .catch(function () {});
    }

    cleanupWebRtcOnly();
    endFullscreenCall();
    rtcState.callDocId = "";
    rtcState.answered = false;
  }

  function applyCallVideoFramesLayout() {
    const mainVid = document.getElementById("amMainCallVideo");
    const pipVid = document.getElementById("amPipCallVideo");
    const pipBox = document.getElementById("amPipCallBox");
    const expandBtn = document.getElementById("amExpandPipBtn");
    if (!mainVid || !pipBox || !expandBtn) return;

    if (!rtcState.isExpanded) {
      pipBox.style.cssText =
        "position:fixed;top:76px;right:14px;width:124px;height:170px;border-radius:14px;overflow:hidden;border:2px solid #25d366;background:#111b21;box-shadow:0 8px 22px rgba(0,0,0,0.45);z-index:4;transition:all 0.22s ease;";
      expandBtn.textContent = "Agrandir";
      if (rtcState.remoteStream && pipVid) {
        mainVid.srcObject = state.activeCallStream || null;
        mainVid.muted = true;
        pipVid.srcObject = rtcState.remoteStream;
        pipVid.muted = false;
      }
    } else {
      pipBox.style.cssText =
        "position:fixed;top:64px;left:12px;right:12px;bottom:86px;width:auto;height:auto;border-radius:16px;overflow:hidden;border:2px solid #25d366;background:#111b21;box-shadow:0 10px 28px rgba(0,0,0,0.65);z-index:4;transition:all 0.22s ease;";
      expandBtn.textContent = "Réduire";
      if (rtcState.remoteStream && pipVid) {
        mainVid.srcObject = rtcState.remoteStream;
        mainVid.muted = false;
        pipVid.srcObject = state.activeCallStream || null;
        pipVid.muted = true;
      }
    }
  }

  function mountCallStage(targetTitle, withVideo, localStream) {
    endFullscreenCall();
    state.activeCallStream = localStream;
    rtcState.isExpanded = false;

    const ov = document.createElement("div");
    ov.id = "amFullscreenCallOverlay";
    ov.style.cssText =
      "position:fixed;inset:0;z-index:10065;background:#0b141a;color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:16px;overflow:hidden;";

    if (withVideo) {
      const mainVideo = document.createElement("video");
      mainVideo.id = "amMainCallVideo";
      mainVideo.autoplay = true;
      mainVideo.playsInline = true;
      mainVideo.muted = true;
      mainVideo.srcObject = localStream;
      mainVideo.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;";

      const pipBox = document.createElement("div");
      pipBox.id = "amPipCallBox";
      pipBox.style.cssText =
        "position:fixed;top:76px;right:14px;width:124px;height:170px;border-radius:14px;overflow:hidden;border:2px solid #25d366;background:#111b21;box-shadow:0 8px 22px rgba(0,0,0,0.45);z-index:4;transition:all 0.22s ease;";

      const pipVideo = document.createElement("video");
      pipVideo.id = "amPipCallVideo";
      pipVideo.autoplay = true;
      pipVideo.playsInline = true;
      pipVideo.muted = false;
      pipVideo.style.cssText = "width:100%;height:100%;object-fit:cover;";

      const pipLabel = document.createElement("div");
      pipLabel.textContent = targetTitle;
      pipLabel.style.cssText =
        "position:absolute;bottom:28px;left:6px;right:6px;font-size:11px;font-weight:700;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,0.85);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;";

      const expandBtn = document.createElement("button");
      expandBtn.id = "amExpandPipBtn";
      expandBtn.type = "button";
      expandBtn.textContent = "Agrandir";
      expandBtn.style.cssText =
        "position:absolute;bottom:4px;right:4px;padding:3px 7px;border:none;border-radius:8px;background:rgba(11,20,26,0.84);color:#25d366;font-size:10px;font-weight:700;cursor:pointer;z-index:5;";

      function toggleExpand(ev) {
        if (ev) ev.stopPropagation();
        rtcState.isExpanded = !rtcState.isExpanded;
        applyCallVideoFramesLayout();
      }

      expandBtn.addEventListener("click", toggleExpand);
      pipBox.addEventListener("click", function () {
        toggleExpand();
      });

      pipBox.appendChild(pipVideo);
      pipBox.appendChild(pipLabel);
      pipBox.appendChild(expandBtn);
      ov.appendChild(mainVideo);
      ov.appendChild(pipBox);
    } else {
      const remoteAudio = document.createElement("audio");
      remoteAudio.id = "amRemoteAudioEl";
      remoteAudio.autoplay = true;
      remoteAudio.playsInline = true;
      ov.appendChild(remoteAudio);
    }

    const top = document.createElement("div");
    top.className = "am-call-top";
    top.id = "amCallStatusBanner";
    top.style.cssText =
      "position:relative;z-index:3;text-align:center;padding-top:12px;text-shadow:0 1px 6px rgba(0,0,0,0.8);";
    top.innerHTML = `
      <div style="font-size:21px;font-weight:700;">${targetTitle}</div>
      <div id="amCallSubStatus" style="font-size:13px;opacity:0.92;margin-top:4px;">Appel ${withVideo ? "vidéo" : "audio"}... Sonnerie active</div>
    `;

    const bottom = document.createElement("div");
    bottom.className = "am-call-bottom";
    bottom.style.cssText =
      "position:relative;z-index:5;display:flex;justify-content:center;gap:18px;padding-bottom:14px;";

    const hang = document.createElement("button");
    hang.type = "button";
    hang.textContent = "Raccrocher";
    hang.style.cssText =
      "background:#d93025;color:#fff;border:none;padding:14px 26px;border-radius:999px;font-size:15px;font-weight:700;cursor:pointer;";
    hang.addEventListener("click", function () {
      hangupWebRtcCall(true);
    });

    bottom.appendChild(hang);
    ov.appendChild(top);
    ov.appendChild(bottom);
    document.body.appendChild(ov);
    startRing();
  }

  function attachRemoteStreamToStage(remoteStream, withVideo) {
    rtcState.remoteStream = remoteStream;
    const sub = document.getElementById("amCallSubStatus");
    if (sub) sub.textContent = "En ligne • Appel " + (withVideo ? "vidéo" : "audio") + " connecté";
    stopRing();

    if (withVideo) {
      const pipVid = document.getElementById("amPipCallVideo");
      const mainVid = document.getElementById("amMainCallVideo");
      if (pipVid) {
        pipVid.srcObject = remoteStream;
      } else if (mainVid) {
        mainVid.srcObject = remoteStream;
        mainVid.muted = false;
      }
      applyCallVideoFramesLayout();
    } else {
      const aud = document.getElementById("amRemoteAudioEl");
      if (aud) aud.srcObject = remoteStream;
    }
  }

  function createPeerConnectionForCall(callDocRef, isCaller, localStream, withVideo) {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    rtcState.pc = pc;

    localStream.getTracks().forEach(function (track) {
      pc.addTrack(track, localStream);
    });

    const remoteStream = new MediaStream();
    pc.ontrack = function (ev) {
      const streams = ev.streams && ev.streams.length ? ev.streams : [remoteStream];
      const targetStream = streams[0] || remoteStream;
      if (!ev.streams || !ev.streams.length) {
        targetStream.addTrack(ev.track);
      }
      attachRemoteStreamToStage(targetStream, withVideo);
    };

    const candCol = callDocRef.collection(isCaller ? "callerCandidates" : "calleeCandidates");
    const remoteCandCol = callDocRef.collection(isCaller ? "calleeCandidates" : "callerCandidates");

    pc.onicecandidate = function (ev) {
      if (ev.candidate) {
        candCol.add(ev.candidate.toJSON()).catch(function () {});
      }
    };

    rtcState.candUnsub = remoteCandCol.onSnapshot(function (snap) {
      snap.docChanges().forEach(function (chg) {
        if (chg.type === "added") {
          const c = new RTCIceCandidate(chg.doc.data());
          pc.addIceCandidate(c).catch(function () {});
        }
      });
    }, function () {});

    return pc;
  }

  async function startWebRtcCall(withVideo) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Les appels ne sont pas pris en charge sur cet appareil.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: Boolean(withVideo)
      });

      const { peerName } = getEls();
      const targetTitle = (peerName && peerName.textContent.trim()) || "Contact";
      const peerId = state.activePeerId || targetTitle;
      const myId = getMyId() || "utilisateur";
      const myName = getMyName();

      rtcState.callType = withVideo ? "video" : "audio";
      rtcState.peerId = peerId;
      rtcState.peerName = targetTitle;
      rtcState.direction = "outgoing";
      rtcState.answered = false;

      mountCallStage(targetTitle, Boolean(withVideo), stream);

      if (!hasDb()) return;

      const callDocRef = db.collection("callSignals").doc();
      rtcState.callDocId = callDocRef.id;
      const pc = createPeerConnectionForCall(callDocRef, true, stream, Boolean(withVideo));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await callDocRef.set({
        fromId: myId,
        fromName: myName,
        toId: peerId,
        toName: targetTitle,
        callType: withVideo ? "video" : "audio",
        status: "ringing",
        offer: { type: offer.type, sdp: offer.sdp },
        createdAt: Date.now()
      });

      rtcState.callUnsub = callDocRef.onSnapshot(async function (snap) {
        if (!snap || !snap.exists) return;
        const d = snap.data() || {};
        if (d.status === "answered" && d.answer && !pc.currentRemoteDescription) {
          rtcState.answered = true;
          await pc.setRemoteDescription(new RTCSessionDescription(d.answer)).catch(function () {});
        } else if (d.status === "declined" || d.status === "missed" || d.status === "ended") {
          hangupWebRtcCall(d.status === "missed");
        }
      }, function () {});
    } catch (e) {
      alert("Autorisez l'accès au micro et à la caméra pour démarrer l'appel.");
    }
  }

  async function acceptIncomingCall(callDocId, data) {
    const oldPrompt = document.getElementById("amIncomingCallModal");
    if (oldPrompt) oldPrompt.remove();

    const withVideo = data.callType === "video";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: withVideo
      });

      rtcState.callDocId = callDocId;
      rtcState.callType = withVideo ? "video" : "audio";
      rtcState.peerId = data.fromId || "";
      rtcState.peerName = data.fromName || data.fromId || "Contact";
      rtcState.direction = "incoming";
      rtcState.answered = true;

      mountCallStage(rtcState.peerName, withVideo, stream);

      if (!hasDb()) return;
      const callDocRef = db.collection("callSignals").doc(String(callDocId));
      const pc = createPeerConnectionForCall(callDocRef, false, stream, withVideo);

      if (data.offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await callDocRef.set(
          {
            status: "answered",
            answer: { type: answer.type, sdp: answer.sdp },
            answeredAt: Date.now()
          },
          { merge: true }
        );
      }

      rtcState.callUnsub = callDocRef.onSnapshot(function (snap) {
        if (!snap || !snap.exists) return;
        const d = snap.data() || {};
        if (d.status === "ended" || d.status === "missed") {
          hangupWebRtcCall(false);
        }
      }, function () {});
    } catch (e) {
      alert("Impossible d'accéder au micro ou à la caméra pour répondre.");
    }
  }

  function declineIncomingCall(callDocId, data) {
    const oldPrompt = document.getElementById("amIncomingCallModal");
    if (oldPrompt) oldPrompt.remove();

    if (hasDb() && callDocId) {
      db.collection("callSignals")
        .doc(String(callDocId))
        .set({ status: "missed", missedAt: Date.now() }, { merge: true })
        .catch(function () {});
    }

    recordCallEntry({
      id: callDocId || "call_" + Date.now(),
      peerId: data.fromId || "",
      peerName: data.fromName || data.fromId || "Contact",
      callType: data.callType === "video" ? "video" : "audio",
      status: "missed",
      direction: "incoming",
      seen: false,
      createdAt: Date.now()
    });
  }

  function showIncomingCallPrompt(callDocId, data) {
    if (document.getElementById("amIncomingCallModal")) return;

    const modal = document.createElement("div");
    modal.id = "amIncomingCallModal";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:10070;background:rgba(11,20,26,0.88);color:#fff;display:flex;align-items:center;justify-content:center;padding:18px;";

    const kindLabel = data.callType === "video" ? "📹 Appel vidéo entrant" : "📞 Appel audio entrant";
    modal.innerHTML = `
      <div style="width:100%;max-width:340px;background:#111b21;border-radius:20px;padding:22px;text-align:center;box-shadow:0 12px 28px rgba(0,0,0,0.5);">
        <div style="font-size:13px;color:#25d366;font-weight:700;margin-bottom:6px;">${kindLabel}</div>
        <div style="font-size:21px;font-weight:700;margin-bottom:4px;">${data.fromName || data.fromId || "Contact"}</div>
        <div style="font-size:12px;color:#aebac1;margin-bottom:18px;">${data.fromId || ""}</div>
        <div style="display:flex;gap:14px;justify-content:center;">
          <button type="button" id="amDeclineCallBtn" style="padding:12px 20px;border:none;border-radius:999px;background:#d93025;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Refuser</button>
          <button type="button" id="amAcceptCallBtn" style="padding:12px 20px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-size:14px;font-weight:700;cursor:pointer;">Décrocher</button>
        </div>
      </div>
    `;

    modal.querySelector("#amDeclineCallBtn").addEventListener("click", function () {
      declineIncomingCall(callDocId, data);
    });
    modal.querySelector("#amAcceptCallBtn").addEventListener("click", function () {
      acceptIncomingCall(callDocId, data);
    });

    document.body.appendChild(modal);
  }

  function initWebRtcCallSignaling() {
    window.startCall = startWebRtcCall;
    if (!hasDb() || rtcState.incomingUnsub) return;

    const startup = Date.now();
    rtcState.incomingUnsub = db.collection("callSignals").onSnapshot(function (snap) {
      const myId = getMyId();
      snap.docChanges().forEach(function (chg) {
        if (chg.type !== "added" && chg.type !== "modified") return;
        const d = chg.doc.data() || {};
        if (!myId || d.toId !== myId) return;
        if (Number(d.createdAt || 0) < startup - 4000) return;

        if (d.status === "ringing") {
          showIncomingCallPrompt(chg.doc.id, d);
        } else if (d.status === "missed" || d.status === "ended") {
          const prompt = document.getElementById("amIncomingCallModal");
          if (prompt) prompt.remove();
          if (d.status === "missed") {
            recordCallEntry({
              id: chg.doc.id,
              peerId: d.fromId || "",
              peerName: d.fromName || d.fromId || "Contact",
              callType: d.callType === "video" ? "video" : "audio",
              status: "missed",
              direction: "incoming",
              seen: false,
              createdAt: Number(d.createdAt || Date.now())
            });
          }
        }
      });
    }, function () {});
  }

  function renderInviteBox() {
    const composer = document.getElementById("chatComposer");
    if (!composer || !composer.parentNode) return;

    let box = document.getElementById("amInviteBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "amInviteBox";
      box.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:#f0f2f5;border-top:1px solid #d1d7db;font-size:12px;color:#111b21;";
      composer.parentNode.insertBefore(box, composer);
    }

    const inviteUrl = getPersonalInviteLink();
    box.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div style="font-weight:700;color:#075e54;">Invitation Africa Messenger</div>
        <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#3b4a54;">
          Rejoignez Africa Messenger — discutez simplement avec vos proches : ${inviteUrl}
        </div>
      </div>
      <button type="button" id="amCopyInviteBtn"
        style="padding:6px 11px;border:none;border-radius:12px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;">
        Copier le lien
      </button>
    `;

    const copyBtn = box.querySelector("#amCopyInviteBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyInviteLink(copyBtn);
      });
    }
  }

  function openContactAndChat(name, phone, country) {
    const cleanP = cleanPhone(phone, (getSession() && getSession().countryCode) || "+229");
    if (!cleanP) return;
    const cleanN = String(name || cleanP).trim();
    upsertContactRecord(cleanN, cleanP, country || "", "Africa Messenger");

    if (hasDb()) {
      db.collection("contacts")
        .doc(cleanP)
        .set({ name: cleanN, phone: cleanP, country: country || "", updatedAt: Date.now() }, { merge: true })
        .catch(function () {});
    }

    state.activePeerId = cleanP;
    state.activeGroupId = "";
    const { peerName, peerStatus } = getEls();
    if (peerName) peerName.textContent = cleanN;
    if (peerStatus) peerStatus.textContent = cleanP + (country ? " • " + country : "");

    recordChatInStore(cleanP, cleanN, cleanP, "Nouvelle discussion", false);
    renderInviteBox();
    watchPeerPresence(cleanP);
    switchTab("chats");
  }

  function openNewContactModal() {
    const sess = getSession() || {};
    const countryOpts = COUNTRIES.map(function (c) {
      const sel = (sess.country || "Bénin") === c.name ? "selected" : "";
      return `<option value="${c.name}" data-code="${c.code}" ${sel}>${c.name} (${c.code})</option>`;
    }).join("");

    openModal("Nouveau contact", function (body, actions, close) {
      body.innerHTML = `
        <p style="margin:0 0 10px;font-size:13px;color:#667781;">
          Identifiez le pays et le numéro, puis cliquez sur Discuter pour enregistrer le contact et ouvrir la discussion.
        </p>
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Nom du contact</label>
        <input id="amNcName" type="text" placeholder="Ex. Kofi Mensah"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />

        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Pays</label>
        <select id="amNcCountry"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;">
          ${countryOpts}
        </select>

        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <div style="width:86px;flex-shrink:0;">
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Indicatif</label>
            <input id="amNcCode" type="text" value="${sess.countryCode || "+229"}"
              style="width:100%;padding:10px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
          </div>
          <div style="flex:1;">
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Numéro de téléphone</label>
            <input id="amNcPhone" type="tel" placeholder="Ex. 01 90 00 00 00"
              style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
          </div>
        </div>
      `;

      const cSel = body.querySelector("#amNcCountry");
      const cCode = body.querySelector("#amNcCode");
      if (cSel && cCode) {
        cSel.addEventListener("change", function () {
          const opt = cSel.options[cSel.selectedIndex];
          if (opt && opt.dataset.code) cCode.value = opt.dataset.code;
        });
      }

      const goBtn = document.createElement("button");
      goBtn.type = "button";
      goBtn.textContent = "Discuter";
      goBtn.style.cssText =
        "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
      goBtn.addEventListener("click", function () {
        const nVal = (body.querySelector("#amNcName").value || "").trim();
        const cName = (body.querySelector("#amNcCountry").value || "").trim();
        const codeVal = (body.querySelector("#amNcCode").value || "+229").trim();
        const rawP = (body.querySelector("#amNcPhone").value || "").trim();
        const fullP = cleanPhone(rawP, codeVal);
        if (!fullP) return;
        close();
        openContactAndChat(nVal || fullP, fullP, cName);
      });
      actions.appendChild(goBtn);
    });
  }

  function importContactsFromDeviceOrVcf() {
    if (navigator.contacts && typeof navigator.contacts.select === "function") {
      navigator.contacts
        .select(["name", "tel"], { multiple: true })
        .then(function (picked) {
          if (!picked || !picked.length) return;
          picked.forEach(function (item) {
            const cName = (item.name && item.name[0]) || "Contact";
            const cPhone = (item.tel && item.tel[0]) || "";
            upsertContactRecord(cName, cPhone, "", "Répertoire téléphone");
          });
          renderTabView("contacts");
        })
        .catch(function () {
          pickVcfContactsFile();
        });
      return;
    }
    pickVcfContactsFile();
  }

  function pickVcfContactsFile() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".vcf,text/vcard";
    inp.style.display = "none";
    inp.addEventListener("change", function () {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = function () {
        const raw = String(reader.result || "");
        const lines = raw.split(/\r?\n/);
        let curName = "";
        let curTel = "";

        function pushCard() {
          if (curTel) {
            upsertContactRecord(curName || curTel, curTel, "", "Carnet / SIM (.vcf)");
          }
          curName = "";
          curTel = "";
        }

        lines.forEach(function (line) {
          if (/^BEGIN:VCARD/i.test(line)) {
            curName = "";
            curTel = "";
          } else if (/^FN[:;]/i.test(line)) {
            curName = line.replace(/^FN[^:]*:/i, "").trim();
          } else if (/^TEL[:;]/i.test(line)) {
            curTel = line.replace(/^TEL[^:]*:/i, "").trim();
          } else if (/^END:VCARD/i.test(line)) {
            pushCard();
          }
        });

        renderTabView("contacts");
      };
      reader.readAsText(f);
    });
    document.body.appendChild(inp);
    inp.click();
    setTimeout(function () {
      inp.remove();
    }, 3000);
  }

  function openNewGroupModal() {
    const contacts = readStore(KEYS.contacts, []);
    const checks = contacts.length
      ? contacts
          .map(function (c, idx) {
            return `
            <label style="display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid #f0f2f5;font-size:13px;">
              <input type="checkbox" class="am-grp-chk" value="${c.phone}" id="amGrpChk_${idx}" />
              <span>${c.name || c.phone} (${c.phone})</span>
            </label>
          `;
          })
          .join("")
      : `<div style="font-size:12px;color:#667781;padding:6px 0;">Ajoutez un numéro supplémentaire ou importez des contacts.</div>`;

    openModal("Nouveau groupe", function (body, actions, close) {
      body.innerHTML = `
        <p style="margin:0 0 10px;font-size:13px;color:#667781;">
          Donnez un nom au groupe et sélectionnez les contacts à ajouter.
        </p>
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Nom du groupe</label>
        <input id="amGrpName" type="text" placeholder="Ex. Famille, Commerce, Équipe..."
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Ajouter un numéro supplémentaire (facultatif)</label>
        <input id="amGrpExtra" type="tel" placeholder="+229 01 90 00 00 00"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Sélectionner vos contacts :</label>
        <div style="max-height:140px;overflow-y:auto;border:1px solid #e9edef;border-radius:10px;padding:4px 8px;">${checks}</div>
      `;

      const createBtn = document.createElement("button");
      createBtn.type = "button";
      createBtn.textContent = "Créer le groupe";
      createBtn.style.cssText =
        "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
      createBtn.addEventListener("click", function () {
        const gName = (body.querySelector("#amGrpName").value || "").trim();
        if (!gName) return;
        const members = [];
        body.querySelectorAll(".am-grp-chk:checked").forEach(function (chk) {
          if (chk.value && members.indexOf(chk.value) === -1) members.push(chk.value);
        });
        const extraRaw = (body.querySelector("#amGrpExtra").value || "").trim();
        if (extraRaw) {
          extraRaw.split(",").forEach(function (part) {
            const p = cleanPhone(part, (getSession() && getSession().countryCode) || "+229");
            if (p && members.indexOf(p) === -1) members.push(p);
          });
        }
        const groupId = "grp_" + Date.now();
        const groups = readStore(KEYS.groups, []);
        const newGrp = { id: groupId, name: gName, members: members, createdAt: Date.now() };
        groups.unshift(newGrp);
        writeStore(KEYS.groups, groups);

        if (hasDb()) {
          db.collection("groups").doc(groupId).set(newGrp, { merge: true }).catch(function () {});
        }

        state.activeGroupId = groupId;
        state.activePeerId = "";
        const { peerName, peerStatus } = getEls();
        if (peerName) peerName.textContent = gName;
        if (peerStatus) peerStatus.textContent = (members.length || 1) + " membre(s)";

        recordChatInStore(groupId, gName, "", (members.length || 1) + " membre(s)", true);
        close();
        switchTab("chats");
      });
      actions.appendChild(createBtn);
    });
  }

  function openAddMembersModal(groupObj) {
    const contacts = readStore(KEYS.contacts, []);
    const members = Array.isArray(groupObj.members) ? groupObj.members.slice() : [];
    const candidates = contacts.filter(function (c) {
      return members.indexOf(c.phone) === -1;
    });

    const checksHtml = candidates.length
      ? candidates
          .map(function (c) {
            return `
            <label style="display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid #f0f2f5;font-size:13px;">
              <input type="checkbox" class="am-add-mem-chk" value="${c.phone}" />
              <span>${c.name || c.phone} (${c.phone})</span>
            </label>
          `;
          })
          .join("")
      : `<div style="font-size:12px;color:#667781;padding:6px 0;">Tous vos contacts enregistrés sont déjà présents.</div>`;

    openModal("Ajouter des membres — " + groupObj.name, function (body, actions, close) {
      body.innerHTML = `
        <div style="font-size:12px;color:#667781;margin-bottom:8px;">Membres actuels : ${members.length}</div>
        <div style="max-height:140px;overflow-y:auto;border:1px solid #e9edef;border-radius:10px;padding:4px 8px;margin-bottom:10px;">${checksHtml}</div>
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Ajouter un numéro (avec indicatif)</label>
        <input id="amAddMemPhone" type="tel" placeholder="+229 01 90 00 00 00"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
      `;

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.textContent = "Ajouter";
      saveBtn.style.cssText =
        "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
      saveBtn.addEventListener("click", function () {
        body.querySelectorAll(".am-add-mem-chk:checked").forEach(function (chk) {
          if (chk.value && members.indexOf(chk.value) === -1) members.push(chk.value);
        });
        const extra = cleanPhone(body.querySelector("#amAddMemPhone").value, (getSession() && getSession().countryCode) || "+229");
        if (extra && members.indexOf(extra) === -1) members.push(extra);

        const updatedGroups = readStore(KEYS.groups, []).map(function (g) {
          if (g.id === groupObj.id) {
            return Object.assign({}, g, { members: members, updatedAt: Date.now() });
          }
          return g;
        });
        writeStore(KEYS.groups, updatedGroups);

        if (hasDb()) {
          db.collection("groups")
            .doc(String(groupObj.id))
            .set({ members: members, updatedAt: Date.now() }, { merge: true })
            .catch(function () {});
        }

        close();
        renderTabView("groups");
      });
      actions.appendChild(saveBtn);
    });
  }

  function openStatusModal() {
    openModal("Publier un statut", function (body, actions, close) {
      body.innerHTML = `
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Votre statut</label>
        <textarea id="amStText" rows="3" placeholder="Partagez une actu, une annonce ou un lien..."
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;"></textarea>
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Photo (optionnel)</label>
        <input id="amStPhoto" type="file" accept="image/*" style="font-size:12px;" />
        <img id="amStPreview" src="" alt="" style="display:none;width:100%;max-height:150px;object-fit:cover;border-radius:10px;margin-top:8px;" />
      `;

      const pInp = body.querySelector("#amStPhoto");
      const prev = body.querySelector("#amStPreview");
      if (pInp && prev) {
        pInp.addEventListener("change", function () {
          const f = pInp.files && pInp.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = function () {
            prev.src = reader.result;
            prev.dataset.photo = reader.result;
            prev.style.display = "block";
          };
          reader.readAsDataURL(f);
        });
      }

      const pubBtn = document.createElement("button");
      pubBtn.type = "button";
      pubBtn.textContent = "Publier";
      pubBtn.style.cssText =
        "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
      pubBtn.addEventListener("click", function () {
        const txt = (body.querySelector("#amStText").value || "").trim();
        const photo = (prev && prev.dataset.photo) || "";
        if (!txt && !photo) return;
        const item = {
          id: "st_" + Date.now(),
          author: getMyName(),
          text: txt,
          photoUrl: photo,
          createdAt: Date.now()
        };
        const list = readStore(KEYS.statuses, []);
        list.unshift(item);
        writeStore(KEYS.statuses, list.slice(0, 40));

        if (hasDb()) {
          db.collection("statuses").doc(item.id).set(item, { merge: true }).catch(function () {});
        }
        close();
        renderTabView("groups");
      });
      actions.appendChild(pubBtn);
    });
  }

  function viewStatusFull(item) {
    if (!item) return;
    const old = document.getElementById("amStatusReader");
    if (old) old.remove();

    const wrap = document.createElement("div");
    wrap.id = "amStatusReader";
    wrap.style.cssText =
      "position:fixed;inset:0;z-index:10055;background:#0b141a;color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:18px;";

    wrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div>
          <div style="font-size:16px;font-weight:700;">${item.author || "Contact"}</div>
          <div style="font-size:12px;opacity:0.75;">Statut • ${formatTime(item.createdAt)}</div>
        </div>
        <button type="button" id="amCloseStatusBtn" style="border:none;background:rgba(255,255,255,0.2);color:#fff;width:36px;height:36px;border-radius:50%;font-size:18px;cursor:pointer;">✕</button>
      </div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;">
        ${item.photoUrl ? `<img src="${item.photoUrl}" alt="" style="max-width:100%;max-height:55dvh;border-radius:12px;" />` : ""}
        ${item.text ? `<div style="font-size:20px;font-weight:600;max-width:360px;">${item.text}</div>` : ""}
      </div>
      <div style="text-align:center;font-size:12px;opacity:0.7;">Africa Messenger</div>
    `;
    wrap.querySelector("#amCloseStatusBtn").addEventListener("click", function () {
      wrap.remove();
    });
    document.body.appendChild(wrap);
  }

  function ensureTabContainer() {
    const { chatMain } = getEls();
    if (!chatMain) return null;
    let box = document.getElementById("amTabView");
    if (!box) {
      box = document.createElement("div");
      box.id = "amTabView";
      box.style.cssText = "display:none;";
      chatMain.appendChild(box);
    }
    return box;
  }

  function renderLiveChatsStrip() {
    const strip = document.getElementById("amLiveContactsStrip");
    if (!strip) return;
    const chats = readStore(KEYS.chats, []);
    if (!chats.length) {
      strip.innerHTML = `<span style="font-size:12px;color:#667781;">Appuyez sur + pour ajouter un contact ou créer un groupe.</span>`;
      return;
    }

    strip.innerHTML = chats
      .slice(0, 15)
      .map(function (c, i) {
        return `
        <button type="button" data-strip-i="${i}"
          style="display:flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #d1d7db;border-radius:999px;background:#f0f2f5;color:#111b21;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;flex-shrink:0;">
          <span>${c.isGroup ? "👥" : "💬"}</span>
          <span>${c.name}</span>
        </button>
      `;
      })
      .join("");

    strip.querySelectorAll("[data-strip-i]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const ch = chats[Number(btn.dataset.stripI)];
        if (!ch) return;
        if (ch.isGroup) {
          state.activeGroupId = ch.id;
          state.activePeerId = "";
          const { peerName, peerStatus } = getEls();
          if (peerName) peerName.textContent = ch.name;
          if (peerStatus) peerStatus.textContent = ch.lastMessage || "Groupe";
          switchTab("chats");
        } else {
          openContactAndChat(ch.name, ch.phone || ch.id, "");
        }
      });
    });
  }

  function renderTabView(tabName) {
    const box = ensureTabContainer();
    if (!box) return;

    if (tabName === "chats") {
      box.style.display = "none";
      renderLiveChatsStrip();
      return;
    }

    box.style.display = "block";
    const contacts = readStore(KEYS.contacts, []);
    const groups = readStore(KEYS.groups, []);
    const statuses = readStore(KEYS.statuses, []);
    const sess = getSession() || {};

    if (tabName === "contacts") {
      const contactRows = contacts.length
        ? contacts
            .map(function (c, idx) {
              const badge = (c.phone || "AM").replace(/\D/g, "").slice(-2) || "AM";
              return `
              <div data-ct-open="${idx}" style="display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid #f0f2f5;cursor:pointer;">
                <span style="width:40px;height:40px;border-radius:50%;background:#f0f2f5;color:#111b21;font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${badge}</span>
                <div style="min-width:0;flex:1;">
                  <div style="font-size:14px;font-weight:700;color:#111b21;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.name || c.phone}</div>
                  <div style="font-size:12px;color:#667781;">${c.phone} • ${c.source || "Africa Messenger"}</div>
                </div>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;padding:8px 0;">Aucun contact encore. Cliquez sur « Nouveau contact (Nom & Numéro) » ou importez depuis votre téléphone / .vcf.</div>`;

      box.innerHTML = `
        <div class="am-tab-panel">
          <div style="font-size:16px;font-weight:700;color:#111b21;">Sélectionner un contact</div>
          <div style="font-size:12px;color:#667781;margin-bottom:10px;">${contacts.length} contact(s)</div>

          <button type="button" id="amActNewGroup" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:9px 4px;border:none;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">
            <span style="width:38px;height:38px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:16px;">👥+</span>
            <span>Nouveau groupe</span>
          </button>

          <button type="button" id="amActNewContact" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:9px 4px;border:none;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">
            <span style="width:38px;height:38px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:16px;">👤+</span>
            <span>Nouveau contact (Nom & Numéro)</span>
          </button>

          <button type="button" id="amActPhoneImport" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:9px 4px;border:none;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">
            <span style="width:38px;height:38px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:16px;">📇</span>
            <span>Contacts du téléphone (.vcf / Carnet)</span>
          </button>
        </div>

        <div class="am-tab-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;padding:8px;background:#f0f2f5;border-radius:10px;">
            <span style="font-size:12px;color:#111b21;">Inviter un proche à s'inscrire</span>
            <button type="button" id="amCopyInviteContactsBtn" style="padding:6px 10px;border:none;border-radius:10px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;">Copier le lien</button>
          </div>
          <div style="font-size:13px;font-weight:700;color:#667781;margin-bottom:6px;">Contacts sur Africa Messenger & Téléphone</div>
          ${contactRows}
        </div>
      `;

      box.querySelector("#amActNewGroup").addEventListener("click", openNewGroupModal);
      box.querySelector("#amActNewContact").addEventListener("click", openNewContactModal);
      box.querySelector("#amActPhoneImport").addEventListener("click", importContactsFromDeviceOrVcf);
      const copyInCt = box.querySelector("#amCopyInviteContactsBtn");
      if (copyInCt) {
        copyInCt.addEventListener("click", function () {
          copyInviteLink(copyInCt);
        });
      }
      box.querySelectorAll("[data-ct-open]").forEach(function (el) {
        el.addEventListener("click", function () {
          const c = contacts[Number(el.dataset.ctOpen)];
          if (c) openContactAndChat(c.name, c.phone, c.country || "");
        });
      });
    } else if (tabName === "groups") {
      const grpHtml = groups.length
        ? groups
            .map(function (g, idx) {
              const count = (g.members && g.members.length) || 1;
              return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 4px;border-bottom:1px solid #f0f2f5;">
                <div data-grp-open="${idx}" style="cursor:pointer;flex:1;">
                  <div style="font-size:15px;font-weight:700;">${g.name}</div>
                  <div style="font-size:12px;color:#667781;">${count} membre(s)</div>
                </div>
                <button type="button" data-grp-add-mem="${idx}" style="padding:6px 10px;border:none;border-radius:12px;background:#128c7e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">+ Membres</button>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;">Aucun groupe créé.</div>`;

      const stHtml = statuses.length
        ? statuses
            .map(function (st, idx) {
              return `
              <button type="button" data-st-read="${idx}" style="display:flex;align-items:center;justify-content:space-between;width:100%;text-align:left;padding:9px 4px;border:none;border-bottom:1px solid #f0f2f5;background:#fff;cursor:pointer;">
                <div>
                  <div style="font-size:14px;font-weight:700;">${st.author || "Membre"}</div>
                  <div style="font-size:12px;color:#667781;">${st.text || "📷 Photo"} • ${formatTime(st.createdAt)}</div>
                </div>
                <span style="font-size:12px;font-weight:700;color:#128c7e;">Lire</span>
              </button>
            `;
            })
            .join("")
        : `<div style="font-size:12px;color:#667781;">Aucun statut récent.</div>`;

      box.innerHTML = `
        <div class="am-tab-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <div style="font-size:15px;font-weight:700;">Groupes</div>
            <button type="button" id="amBtnCreateGrpTab" style="padding:7px 12px;border:none;border-radius:16px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;">+ Nouveau groupe</button>
          </div>
          ${grpHtml}
        </div>

        <div class="am-tab-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <div style="font-size:15px;font-weight:700;">Statuts</div>
            <button type="button" id="amBtnPubStatusTab" style="padding:7px 12px;border:none;border-radius:16px;background:#128c7e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">+ Statut</button>
          </div>
          ${stHtml}
        </div>
      `;

      box.querySelector("#amBtnCreateGrpTab").addEventListener("click", openNewGroupModal);
      box.querySelector("#amBtnPubStatusTab").addEventListener("click", openStatusModal);

      box.querySelectorAll("[data-grp-open]").forEach(function (el) {
        el.addEventListener("click", function () {
          const g = groups[Number(el.dataset.grpOpen)];
          if (!g) return;
          state.activeGroupId = g.id;
          state.activePeerId = "";
          const { peerName, peerStatus } = getEls();
          if (peerName) peerName.textContent = g.name;
          if (peerStatus) peerStatus.textContent = ((g.members && g.members.length) || 1) + " membre(s)";
          recordChatInStore(g.id, g.name, "", ((g.members && g.members.length) || 1) + " membre(s)", true);
          switchTab("chats");
        });
      });

      box.querySelectorAll("[data-grp-add-mem]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const g = groups[Number(btn.dataset.grpAddMem)];
          if (g) openAddMembersModal(g);
        });
      });

      box.querySelector("#amToolAddCt").addEventListener("click", openNewContactModal);
      box.querySelector("#amToolAddGrp").addEventListener("click", openNewGroupModal);
      box.querySelector("#amToolLogout").addEventListener("click", logoutSession);
      box.querySelector("#amToolQuickReplies").addEventListener("click", function () {
        openModal("Réponses rapides", function (b, _a, close) {
          state.quickReplies.forEach(function (q) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = q;
            btn.style.cssText =
              "display:block;width:100%;text-align:left;padding:9px 10px;margin-bottom:6px;background:#f0f2f5;border:1px solid #d1d7db;border-radius:8px;font-size:13px;cursor:pointer;";
            btn.addEventListener("click", function () {
              const { messageInput } = getEls();
              if (messageInput) {
                messageInput.value = q;
                syncComposerButtons();
              }
              close();
              switchTab("chats");
            });
            b.appendChild(btn);
          });
        });
      });
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    const { messagesList } = getEls();
    const composer = document.getElementById("chatComposer");
    const filterBar = document.getElementById("amFilterBar");
    const strip = document.getElementById("amLiveContactsStrip");
    const inviteBox = document.getElementById("amInviteBox");

    document.querySelectorAll("#amBottomNav .am-nav-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });

    if (tabName === "chats") {
      if (messagesList) messagesList.style.display = "";
      if (composer) composer.style.display = "";
      if (filterBar) filterBar.style.display = "";
      if (strip) strip.style.display = "";
      if (inviteBox && state.activePeerId) inviteBox.style.display = "flex";
    } else {
      if (messagesList) messagesList.style.display = "none";
      if (composer) composer.style.display = "none";
      if (filterBar) filterBar.style.display = "none";
      if (strip) strip.style.display = "none";
      if (inviteBox) inviteBox.style.display = "none";
    }

    renderTabView(tabName);
  }

  function openMainOverflow() {
    openModal("Options", function (body, _actions, close) {
      const items = [
        { label: "📵 Appels manqués (Audio / Vidéo)", fn: function () { openMissedCallsModal("all"); } },
        { label: "👤 Nouveau contact (Nom & Numéro)", fn: openNewContactModal },
        { label: "👥 Nouveau groupe", fn: openNewGroupModal },
        { label: "📇 Contacts du téléphone (.vcf / Carnet)", fn: importContactsFromDeviceOrVcf },
        { label: "🟢 Publier un statut", fn: openStatusModal },
        { label: "🏪 Outils Business", fn: function () { switchTab("tools"); } },
        { label: "🚪 Se déconnecter", fn: logoutSession, danger: true }
      ];
      items.forEach(function (it) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = it.label;
        b.style.cssText =
          "display:block;width:100%;text-align:left;padding:10px 12px;margin-bottom:6px;border-radius:10px;border:1px solid #e9edef;background:" +
          (it.danger ? "#fdecea" : "#f8f9fa") +
          ";color:" +
          (it.danger ? "#d93025" : "#111b21") +
          ";font-size:14px;font-weight:700;cursor:pointer;";
        b.addEventListener("click", function () {
          close();
          it.fn();
        });
        body.appendChild(b);
      });
    });
  }

  function openChatOverflow() {
    const { peerName } = getEls();
    const curName = (peerName && peerName.textContent.trim()) || "Contact";

    openModal(curName, function (body, _actions, close) {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" id="amChatMenuCopyLink" style="text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #c8ebd6;background:#e7f8ee;color:#075e54;font-size:13px;font-weight:700;cursor:pointer;">
            🔗 Copier le lien d'invitation Africa Messenger
          </button>
          <button type="button" id="amChatMenuMissed" style="text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #e9edef;background:#f8f9fa;font-size:13px;font-weight:600;cursor:pointer;">
            📵 Appels manqués
          </button>
          <button type="button" id="amChatMenuNewGrp" style="text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #e9edef;background:#f8f9fa;font-size:13px;font-weight:600;cursor:pointer;">
            👥 Nouveau groupe
          </button>
          <button type="button" id="amChatMenuNewCt" style="text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #e9edef;background:#f8f9fa;font-size:13px;font-weight:600;cursor:pointer;">
            👤 Nouveau contact
          </button>
          <button type="button" id="amChatMenuLogout" style="text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #fdecea;background:#fdecea;color:#d93025;font-size:13px;font-weight:700;cursor:pointer;">
            🚪 Se déconnecter
          </button>
        </div>
      `;
      body.querySelector("#amChatMenuCopyLink").addEventListener("click", function (ev) {
        copyInviteLink(ev.currentTarget);
      });
      body.querySelector("#amChatMenuMissed").addEventListener("click", function () {
        close();
        openMissedCallsModal("all");
      });
      body.querySelector("#amChatMenuNewGrp").addEventListener("click", function () {
        close();
        openNewGroupModal();
      });
      body.querySelector("#amChatMenuNewCt").addEventListener("click", function () {
        close();
        openNewContactModal();
      });
      body.querySelector("#amChatMenuLogout").addEventListener("click", function () {
        close();
        logoutSession();
      });
    });
  }

  function mountShellBars() {
    const { headerActions, chatMain, app } = getEls();

    if (headerActions && !headerActions.dataset.amReady) {
      headerActions.dataset.amReady = "1";
      [
        { label: "📞", title: "Appel audio", fn: function () { startWebRtcCall(false); } },
        { label: "📹", title: "Appel vidéo", fn: function () { startWebRtcCall(true); } },
        { label: "⋮", title: "Options de discussion", fn: openChatOverflow }
      ].forEach(function (cfg) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "icon-btn";
        b.title = cfg.title;
        b.setAttribute("aria-label", cfg.title);
        b.textContent = cfg.label;
        b.addEventListener("click", cfg.fn);
        headerActions.appendChild(b);
      });
    }

    if (chatMain && !document.getElementById("amFilterBar")) {
      const fBar = document.createElement("div");
      fBar.id = "amFilterBar";
      fBar.style.cssText =
        "display:flex;align-items:center;gap:6px;padding:6px 10px;background:#f0f2f5;border-bottom:1px solid #e9edef;";
      fBar.innerHTML = `
        <input id="amSearchInput" type="search" placeholder="Rechercher..."
          style="flex:1;min-width:110px;padding:6px 10px;border:1px solid #d1d7db;border-radius:16px;font-size:12px;background:#fff;" />
        <button type="button" data-f="all" style="padding:5px 9px;border:none;border-radius:14px;font-size:11px;font-weight:700;background:#128c7e;color:#fff;cursor:pointer;">Tous</button>
        <button type="button" data-f="media" style="padding:5px 9px;border:none;border-radius:14px;font-size:11px;font-weight:600;background:#fff;color:#111b21;cursor:pointer;">Médias</button>
        <button type="button" id="amMainMenuBtn" title="Menu principal" style="padding:5px 8px;border:none;border-radius:14px;font-size:14px;font-weight:700;background:#fff;color:#111b21;cursor:pointer;">⋮</button>
      `;
      chatMain.parentNode.insertBefore(fBar, chatMain);

      const sInp = fBar.querySelector("#amSearchInput");
      const fBtns = fBar.querySelectorAll("[data-f]");
      const mBtn = fBar.querySelector("#amMainMenuBtn");

      function applyFilter() {
        const q = (state.searchText || "").toLowerCase();
        document.querySelectorAll("#messagesList .msg-bubble, #messagesList .message-item, #messagesList .chat-message").forEach(function (el) {
          const okTxt = !q || (el.textContent || "").toLowerCase().indexOf(q) !== -1;
          const okMed = state.filterType === "all" || Boolean(el.querySelector("audio, video, img"));
          el.style.display = okTxt && okMed ? "" : "none";
        });
      }

      if (sInp) {
        sInp.addEventListener("input", function () {
          state.searchText = sInp.value.trim();
          applyFilter();
        });
      }
      fBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.filterType = btn.dataset.f;
          fBtns.forEach(function (b) {
            const act = b === btn;
            b.style.background = act ? "#128c7e" : "#fff";
            b.style.color = act ? "#fff" : "#111b21";
          });
          applyFilter();
        });
      });
      if (mBtn) mBtn.addEventListener("click", openMainOverflow);
    }

    if (chatMain && !document.getElementById("amLiveContactsStrip")) {
      const strip = document.createElement("div");
      strip.id = "amLiveContactsStrip";
      strip.style.cssText =
        "display:flex;gap:8px;overflow-x:auto;padding:7px 10px;background:#ffffff;border-bottom:1px solid #e9edef;";
      chatMain.parentNode.insertBefore(strip, chatMain);
      renderLiveChatsStrip();
    }

    const host = app || document.body;
    if (!document.getElementById("amBottomNav")) {
      const nav = document.createElement("nav");
      nav.id = "amBottomNav";
      nav.setAttribute("aria-label", "Navigation principale");
      nav.innerHTML = `
        <button type="button" class="am-nav-btn active" data-tab="chats"><span>💬</span><span>Discussions</span></button>
        <button type="button" class="am-nav-btn" data-tab="groups"><span>◎</span><span>Groupes</span></button>
        <button type="button" class="am-nav-btn" data-tab="contacts"><span>👥</span><span>Contacts</span></button>
        <button type="button" class="am-nav-btn" data-tab="tools"><span>🏪</span><span>Outils</span></button>
      `;
      host.appendChild(nav);

      nav.querySelectorAll(".am-nav-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          switchTab(btn.dataset.tab);
        });
      });
    }

    if (!document.getElementById("amFabNew")) {
      const fab = document.createElement("button");
      fab.id = "amFabNew";
      fab.type = "button";
      fab.title = "Nouveau contact ou groupe";
      fab.setAttribute("aria-label", "Nouveau contact ou groupe");
      fab.textContent = "+";
      fab.addEventListener("click", function () {
        openModal("Nouvelle action", function (body, _actions, close) {
          const opts = [
            { label: "👤 Nouveau contact (Nom & Numéro)", fn: openNewContactModal },
            { label: "👥 Nouveau groupe", fn: openNewGroupModal },
            { label: "📇 Contacts du téléphone (.vcf / Carnet)", fn: importContactsFromDeviceOrVcf }
          ];
          opts.forEach(function (o) {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = o.label;
            b.style.cssText =
              "display:block;width:100%;text-align:left;padding:11px 12px;margin-bottom:8px;border-radius:10px;border:1px solid #d1d7db;background:#f0f2f5;font-size:14px;font-weight:700;cursor:pointer;";
            b.addEventListener("click", function () {
              close();
              o.fn();
            });
            body.appendChild(b);
          });
        });
      });
      document.body.appendChild(fab);
    }
  }

  function bindEvents() {
    const { messageInput, sendBtn, voiceBtn, attachBtn, cancelReplyBtn } = getEls();

    if (messageInput) {
      messageInput.addEventListener("input", function () {
        syncComposerButtons();
        syncActivity(messageInput.value.trim().length > 0 ? "typing" : "");
        clearTimeout(state.typingTimer);
        state.typingTimer = setTimeout(function () {
          syncActivity("");
        }, 1800);
      });
      messageInput.addEventListener("blur", function () {
        syncActivity("");
      });
      messageInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          handleSendText();
        }
      });
    }

    if (sendBtn) sendBtn.addEventListener("click", handleSendText);
    if (voiceBtn) voiceBtn.addEventListener("click", toggleVoice);
    if (attachBtn) attachBtn.addEventListener("click", pickMediaFile);
    if (cancelReplyBtn) cancelReplyBtn.addEventListener("click", clearReplyOrEdit);

    document.addEventListener("touchstart", function (ev) {
      const bubble = ev.target && ev.target.closest(".msg-bubble, .message-item, .chat-message");
      if (!bubble) return;
      clearTimeout(state.longPressTimer);
      state.longPressTimer = setTimeout(function () {
        document.querySelectorAll(".msg-bubble.am-menu-open, .message-item.am-menu-open").forEach(function (el) {
          if (el !== bubble) el.classList.remove("am-menu-open");
        });
        bubble.classList.add("am-menu-open");
      }, 480);
    }, { passive: true });

    document.addEventListener("touchend", function () {
      clearTimeout(state.longPressTimer);
    }, { passive: true });

    document.addEventListener("touchmove", function () {
      clearTimeout(state.longPressTimer);
    }, { passive: true });

    document.addEventListener("contextmenu", function (ev) {
      const bubble = ev.target && ev.target.closest(".msg-bubble, .message-item, .chat-message");
      if (!bubble) return;
      ev.preventDefault();
      document.querySelectorAll(".msg-bubble.am-menu-open, .message-item.am-menu-open").forEach(function (el) {
        if (el !== bubble) el.classList.remove("am-menu-open");
      });
      bubble.classList.add("am-menu-open");
    });

    document.addEventListener("click", function (ev) {
      const btn = ev.target && ev.target.closest(".msg-action-btn, .reply-btn, .edit-btn, .delete-btn, [data-action]");
      if (btn) {
        const action = (btn.dataset.action || btn.textContent || "").trim().toLowerCase();
        const bubble = btn.closest(".msg-bubble, .message-item, .chat-message");
        if (!bubble) return;

        const msgId = bubble.dataset.msgId || bubble.dataset.id || "";
        const txtEl = bubble.querySelector(".msg-text, .message-text");
        const curText = txtEl ? txtEl.textContent.trim() : "";

        if (action === "reply" || action === "répondre") {
          state.replyTo = { id: msgId, author: bubble.dataset.senderName || "Message", text: curText };
          state.editingBubble = null;
          state.editingMsgId = "";
          const { replyBar, replyTitle, replyText } = getEls();
          if (replyBar && replyTitle && replyText) {
            replyTitle.textContent = "Répondre à " + state.replyTo.author;
            replyText.textContent = curText || "Message";
            replyBar.style.display = "flex";
          }
          if (messageInput) messageInput.focus();
          bubble.classList.remove("am-menu-open");
        } else if (action === "edit" || action === "modifier") {
          if (!bubble.querySelector("audio")) {
            state.editingBubble = bubble;
            state.editingMsgId = msgId;
            state.replyTo = null;
            const { replyBar, replyTitle, replyText } = getEls();
            if (replyBar && replyTitle && replyText) {
              replyTitle.textContent = "Modifier le message";
              replyText.textContent = curText;
              replyBar.style.display = "flex";
            }
            if (messageInput) {
              messageInput.value = curText;
              syncComposerButtons();
              messageInput.focus();
            }
          }
        } else if (action === "delete" || action === "supprimer") {
          if (!window.confirm("Supprimer ce message pour tout le monde ?")) return;
          if (msgId && hasDb()) {
            db.collection("messages")
              .doc(String(msgId))
              .set({ deleted: true, text: "" }, { merge: true })
              .catch(function () {});
            db.collection("messages")
              .doc(String(msgId))
              .delete()
              .catch(function () {});
          }
          bubble.remove();
        }
        return;
      }

      if (!ev.target || !ev.target.closest(".msg-actions, .message-actions")) {
        document.querySelectorAll(".msg-bubble.am-menu-open, .message-item.am-menu-open").forEach(function (el) {
          el.classList.remove("am-menu-open");
        });
      }
    });

    const obs = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (node && node.nodeType === 1) normalizeBubbles(node);
        });
      });
    });

    if (document.body) {
      normalizeBubbles(document.body);
      obs.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener("beforeunload", function () {
      syncActivity("");
      hangupWebRtcCall(false);
    });

    window.africaMessengerSetPeer = watchPeerPresence;
  }

  function startApp() {
    mountShellBars();
    mountOnboardingIfNeeded();
    requestNotificationPermissionOnce();
    updateMissedCallsBadge();
    normalizeBubbles(document.body);
    listenRemoteMessages();
    listenRegisteredUsersAsContacts();
    initWebRtcCallSignaling();
    bindEvents();
    syncComposerButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startApp);
  } else {
    startApp();
  }
})();