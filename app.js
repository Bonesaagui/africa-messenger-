/* Africa Messenger — app.js (Partie 1 : Coeur, Firestore, Normalisation & Présence) */
(() => {
  "use strict";

  const APP_CONSTANTS = {
    STORAGE_USER_KEY: "am_current_user_v2",
    STORAGE_CONTACTS_KEY: "am_local_contacts_v2",
    STORAGE_THREADS_KEY: "am_local_threads_v2",
    STORAGE_SETTINGS_KEY: "am_local_settings_v2",
    ONLINE_WINDOW_MS: 90 * 1000,
    HEARTBEAT_INTERVAL_MS: 30 * 1000,
    COLLECTIONS: {
      USERS: "users",
      MESSAGES: "messages",
      CALL_SIGNALS: "callSignals"
    }
  };

  function amNormalizePhoneKey(raw) {
    let digits = String(raw || "").replace(/\D+/g, "");
    if (!digits) return "";
    if (digits.startsWith("00") && digits.length > 4) {
      digits = digits.slice(2);
    }
    if (digits.startsWith("229") && digits.length === 11) {
      digits = "22901" + digits.slice(3);
    }
    return digits;
  }

  function amFormatDisplayPhone(raw) {
    const key = amNormalizePhoneKey(raw);
    return key ? "+" + key : String(raw || "").trim();
  }

  function amGetDirectThreadId(userA, userB) {
    const ka = amNormalizePhoneKey(userA);
    const kb = amNormalizePhoneKey(userB);
    if (!ka || !kb) return "";
    return [ka, kb].sort().join("__");
  }

  function amEscapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function amFormatClock(ts) {
    if (!ts) return "";
    const date = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }

  function amIsUserOnline(userDoc) {
    if (!userDoc) return false;
    if (userDoc.online === false) return false;
    const rawSeen = userDoc.lastSeen;
    if (!rawSeen) return Boolean(userDoc.online);
    const seenMs = typeof rawSeen.toMillis === "function"
      ? rawSeen.toMillis()
      : (typeof rawSeen.toDate === "function" ? rawSeen.toDate().getTime() : new Date(rawSeen).getTime());
    if (!seenMs || Number.isNaN(seenMs)) return Boolean(userDoc.online);
    return (Date.now() - seenMs) <= APP_CONSTANTS.ONLINE_WINDOW_MS;
  }

  function amFormatPresenceLabel(userDoc) {
    if (!userDoc) return "Hors ligne";
    if (amIsUserOnline(userDoc)) return "En ligne";
    const clock = amFormatClock(userDoc.lastSeen);
    return clock ? `Vu à ${clock}` : "Hors ligne";
  }

  const state = {
    db: window.db || null,
    currentUser: null,
    activePeer: null,
    activeThreadId: "",
    activeView: "home", // "home" | "chat"
    activeTab: "discussions", // "discussions" | "calls" | "contacts" | "tools"
    replyTarget: null,
    editTarget: null,
    messagesCache: new Map(),
    usersCache: new Map(),
    contactsList: [],
    unsubMessages: null,
    unsubUsers: null,
    unsubCalls: null,
    heartbeatTimer: null
  };

  window.AfricaMessengerCore = {
    constants: APP_CONSTANTS,
    normalizePhoneKey: amNormalizePhoneKey,
    formatDisplayPhone: amFormatDisplayPhone,
    getDirectThreadId: amGetDirectThreadId,
    escapeHtml: amEscapeHtml,
    formatClock: amFormatClock,
    isUserOnline: amIsUserOnline,
    formatPresenceLabel: amFormatPresenceLabel,
    state
  };

  function getDb() {
    if (state.db) return state.db;
    if (window.db) {
      state.db = window.db;
      return state.db;
    }
    if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length && typeof firebase.firestore === "function") {
      state.db = firebase.firestore();
      window.db = state.db;
      return state.db;
    }
    return null;
  }

  function loadStoredJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveStoredJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function ensureLocalUser() {
    let saved = loadStoredJson(APP_CONSTANTS.STORAGE_USER_KEY, null);
    if (!saved || !amNormalizePhoneKey(saved.phoneNumber || saved.phone)) {
      const fallbackPhone = "2290150696667";
      saved = {
        id: fallbackPhone,
        phoneNumber: fallbackPhone,
        phone: fallbackPhone,
        displayName: "Utilisateur Africa Messenger",
        name: "Utilisateur Africa Messenger",
        aboutText: "Disponible sur Africa Messenger",
        online: true,
        lastSeen: Date.now()
      };
      saveStoredJson(APP_CONSTANTS.STORAGE_USER_KEY, saved);
    } else {
      const normKey = amNormalizePhoneKey(saved.phoneNumber || saved.phone);
      saved.id = normKey;
      saved.phoneNumber = normKey;
      saved.phone = normKey;
      saved.displayName = saved.displayName || saved.name || amFormatDisplayPhone(normKey);
      saved.name = saved.displayName;
      saveStoredJson(APP_CONSTANTS.STORAGE_USER_KEY, saved);
    }
    state.currentUser = saved;
    return saved;
  }

  async function syncPresenceToFirestore(isOnline = true) {
    const db = getDb();
    const user = state.currentUser || ensureLocalUser();
    const userId = amNormalizePhoneKey(user.phoneNumber || user.phone || user.id);
    if (!db || !userId) return;

    const payload = {
      id: userId,
      phoneNumber: userId,
      phone: userId,
      displayName: user.displayName || user.name || amFormatDisplayPhone(userId),
      name: user.displayName || user.name || amFormatDisplayPhone(userId),
      aboutText: user.aboutText || "",
      online: Boolean(isOnline),
      lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
      await db.collection(APP_CONSTANTS.COLLECTIONS.USERS).doc(userId).set(payload, { merge: true });
    } catch (err) {
      console.warn("Erreur mise à jour présence Firestore :", err);
    }
  }

  function startPresenceHeartbeat() {
    syncPresenceToFirestore(true);
    if (state.heartbeatTimer) {
      clearInterval(state.heartbeatTimer);
    }
    state.heartbeatTimer = setInterval(() => {
      const visible = document.visibilityState !== "hidden";
      syncPresenceToFirestore(visible);
    }, APP_CONSTANTS.HEARTBEAT_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
      syncPresenceToFirestore(document.visibilityState !== "hidden");
    });

    window.addEventListener("beforeunload", () => {
      syncPresenceToFirestore(false);
    });
  }

  function openModal(title, bodyHtml, actions = []) {
    const modal = document.getElementById("appModal");
    const titleEl = document.getElementById("appModalTitle");
    const bodyEl = document.getElementById("appModalBody");
    const actionsEl = document.getElementById("appModalActions");
    if (!modal || !titleEl || !bodyEl || !actionsEl) return;

    titleEl.textContent = title || "Action";
    bodyEl.innerHTML = bodyHtml || "";
    actionsEl.innerHTML = "";

    actions.forEach((act) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = act.className || "modal-btn";
      btn.textContent = act.label || "OK";
      btn.addEventListener("click", async () => {
        if (typeof act.onClick === "function") {
          await act.onClick(bodyEl);
        }
        if (act.closeOnClick !== false) {
          closeModal();
        }
      });
      actionsEl.appendChild(btn);
    });

    modal.style.display = "flex";
  }

  function closeModal() {
    const modal = document.getElementById("appModal");
    if (modal) {
      modal.style.display = "none";
    }
  }

  window.amOpenModal = openModal;
  window.amCloseModal = closeModal;
  window.amGetDb = getDb;
  window.amSyncPresence = syncPresenceToFirestore;
   /* Africa Messenger — app.js (Partie 2 : Discussions, Contacts, Messages Texte/Vocaux & Présence) */

  function getCurrentUserId() {
    const u = state.currentUser || ensureLocalUser();
    return amNormalizePhoneKey(u.phoneNumber || u.phone || u.id);
  }

  function loadContacts() {
    const saved = loadStoredJson(APP_CONSTANTS.STORAGE_CONTACTS_KEY, []);
    state.contactsList = Array.isArray(saved) ? saved : [];
    return state.contactsList;
  }

  function saveContacts(list) {
    state.contactsList = Array.isArray(list) ? list : [];
    saveStoredJson(APP_CONSTANTS.STORAGE_CONTACTS_KEY, state.contactsList);
  }

  function upsertContact(contactInput) {
    const normId = amNormalizePhoneKey(contactInput.phoneNumber || contactInput.phone || contactInput.id);
    if (!normId) return null;

    const list = loadContacts();
    const existingIdx = list.findIndex((c) => amNormalizePhoneKey(c.phoneNumber || c.phone || c.id) === normId);
    const fsUser = state.usersCache.get(normId) || {};

    const entry = {
      id: normId,
      phoneNumber: normId,
      phone: normId,
      displayName: (contactInput.displayName || contactInput.name || fsUser.displayName || fsUser.name || amFormatDisplayPhone(normId)).trim(),
      name: (contactInput.displayName || contactInput.name || fsUser.displayName || fsUser.name || amFormatDisplayPhone(normId)).trim(),
      aboutText: contactInput.aboutText ?? fsUser.aboutText ?? "Disponible sur Africa Messenger",
      updatedAt: Date.now()
    };

    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...entry };
    } else {
      list.unshift(entry);
    }
    saveContacts(list);
    renderCurrentHomeView();
    return entry;
  }

  function startUsersListener() {
    const db = getDb();
    if (!db) return;
    if (state.unsubUsers) {
      state.unsubUsers();
      state.unsubUsers = null;
    }

    state.unsubUsers = db.collection(APP_CONSTANTS.COLLECTIONS.USERS).onSnapshot(
      (snap) => {
        state.usersCache.clear();
        snap.forEach((doc) => {
          const data = doc.data() || {};
          const normId = amNormalizePhoneKey(doc.id || data.phoneNumber || data.phone || data.id);
          if (!normId) return;
          const merged = {
            ...data,
            id: normId,
            phoneNumber: normId,
            phone: normId,
            displayName: data.displayName || data.name || amFormatDisplayPhone(normId),
            name: data.displayName || data.name || amFormatDisplayPhone(normId)
          };
          state.usersCache.set(normId, merged);
        });

        if (state.activePeer) {
          const peerId = amNormalizePhoneKey(state.activePeer.phoneNumber || state.activePeer.phone || state.activePeer.id);
          if (peerId && state.usersCache.has(peerId)) {
            state.activePeer = { ...state.activePeer, ...state.usersCache.get(peerId) };
            updateChatHeader();
          }
        }
        renderCurrentHomeView();
      },
      (err) => console.warn("Erreur écoute users :", err)
    );
  }

  function ensureBottomNavBar() {
    let nav = document.getElementById("amBottomNav");
    if (!nav) {
      nav = document.createElement("nav");
      nav.id = "amBottomNav";
      nav.className = "am-bottom-nav";
      nav.style.cssText =
        "display:flex;justify-content:space-around;align-items:center;padding:8px 6px;background:#ffffff;border-top:1px solid #e5e7eb;position:sticky;bottom:0;z-index:20;";
      const tabs = [
        { id: "discussions", label: "Discussions", icon: "💬" },
        { id: "calls", label: "Appels", icon: "📞" },
        { id: "contacts", label: "Contacts", icon: "👥" },
        { id: "tools", label: "Outils", icon: "⚙️" }
      ];
      tabs.forEach((t) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.tab = t.id;
        btn.className = "am-nav-btn";
        btn.style.cssText =
          "display:flex;flex-direction:column;align-items:center;gap:2px;border:none;background:transparent;font-size:12px;cursor:pointer;padding:4px 8px;color:#374151;";
        btn.innerHTML = `<span>${t.icon}</span><span>${t.label}</span>`;
        btn.addEventListener("click", () => {
          state.activeTab = t.id;
          showHomeView();
        });
        nav.appendChild(btn);
      });
      const appShell = document.getElementById("app") || document.body;
      appShell.appendChild(nav);
    }

    nav.querySelectorAll(".am-nav-btn").forEach((btn) => {
      const active = btn.dataset.tab === state.activeTab;
      btn.style.color = active ? "#128c7e" : "#6b7280";
      btn.style.fontWeight = active ? "700" : "500";
    });
    return nav;
  }

  function updateChatHeader() {
    const peerNameEl = document.getElementById("peerName");
    const peerStatusEl = document.getElementById("peerStatus");
    const backBtn = document.getElementById("backBtn");

    if (backBtn) {
      backBtn.style.display = state.activeView === "chat" ? "inline-flex" : "none";
    }

    if (state.activeView === "chat" && state.activePeer) {
      const peerId = amNormalizePhoneKey(state.activePeer.phoneNumber || state.activePeer.phone || state.activePeer.id);
      const liveUser = state.usersCache.get(peerId) || state.activePeer;
      const displayTitle = liveUser.displayName || liveUser.name || amFormatDisplayPhone(peerId) || "Contact";
      if (peerNameEl) peerNameEl.textContent = displayTitle;
      if (peerStatusEl) peerStatusEl.textContent = amFormatPresenceLabel(liveUser);
    } else {
      const me = state.currentUser || ensureLocalUser();
      if (peerNameEl) peerNameEl.textContent = me.displayName || "Africa Messenger";
      if (peerStatusEl) {
        const tabLabels = {
          discussions: "Discussions",
          calls: "Appels récents",
          contacts: "Contacts",
          tools: "Profil & Outils"
        };
        peerStatusEl.textContent = `${tabLabels[state.activeTab] || "En ligne"} • ${amFormatDisplayPhone(getCurrentUserId())}`;
      }
    }
  }

  function showHomeView() {
    state.activeView = "home";
    state.activePeer = null;
    state.activeThreadId = "";
    if (state.unsubMessages) {
      state.unsubMessages();
      state.unsubMessages = null;
    }

    const composer = document.getElementById("chatComposer");
    const replyBar = document.getElementById("replyPreviewBar");
    if (composer) composer.style.display = "none";
    if (replyBar) replyBar.style.display = "none";

    updateChatHeader();
    ensureBottomNavBar();
    renderCurrentHomeView();
  }

  function buildCombinedPeerList() {
    const myId = getCurrentUserId();
    const map = new Map();

    loadContacts().forEach((c) => {
      const cid = amNormalizePhoneKey(c.phoneNumber || c.phone || c.id);
      if (!cid || cid === myId) return;
      map.set(cid, { ...c, id: cid, phoneNumber: cid, phone: cid });
    });

    state.usersCache.forEach((u, uid) => {
      if (!uid || uid === myId) return;
      const existing = map.get(uid) || {};
      map.set(uid, {
        ...existing,
        ...u,
        id: uid,
        phoneNumber: uid,
        phone: uid,
        displayName: existing.displayName || u.displayName || u.name || amFormatDisplayPhone(uid),
        name: existing.displayName || u.displayName || u.name || amFormatDisplayPhone(uid)
      });
    });

    return Array.from(map.values());
  }

  function renderCurrentHomeView() {
    if (state.activeView !== "home") return;
    const listEl = document.getElementById("messagesList");
    if (!listEl) return;

    updateChatHeader();
    ensureBottomNavBar();

    if (state.activeTab === "tools") {
      const me = state.currentUser || ensureLocalUser();
      listEl.innerHTML = `
        <div style="padding:14px;display:flex;flex-direction:column;gap:12px;">
          <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px;">
            <div style="font-weight:700;font-size:16px;color:#111827;">${amEscapeHtml(me.displayName || "Mon profil")}</div>
            <div style="font-size:13px;color:#4b5563;margin-top:4px;">Numéro normalisé : ${amEscapeHtml(amFormatDisplayPhone(getCurrentUserId()))}</div>
            <div style="font-size:13px;color:#6b7280;margin-top:4px;">À propos : ${amEscapeHtml(me.aboutText || "Disponible sur Africa Messenger")}</div>
          </div>
          <button type="button" id="amEditProfileBtn" style="padding:12px;border:none;border-radius:10px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;">
            Modifier mon profil et mon numéro
          </button>
          <button type="button" id="amAddContactToolBtn" style="padding:12px;border:1px solid #128c7e;border-radius:10px;background:#fff;color:#128c7e;font-weight:600;cursor:pointer;">
            + Ajouter un nouveau contact
          </button>
        </div>
      `;

      const editBtn = document.getElementById("amEditProfileBtn");
      if (editBtn) {
        editBtn.addEventListener("click", () => {
          openModal(
            "Modifier mon profil",
            `
              <label style="display:block;font-size:13px;margin-bottom:4px;">Nom affiché</label>
              <input id="amProfileNameInput" type="text" value="${amEscapeHtml(me.displayName || "")}" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;" />
              <label style="display:block;font-size:13px;margin-bottom:4px;">Numéro de téléphone (ex. 2290150696667)</label>
              <input id="amProfilePhoneInput" type="text" value="${amEscapeHtml(getCurrentUserId())}" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;" />
              <label style="display:block;font-size:13px;margin-bottom:4px;">À propos</label>
              <input id="amProfileAboutInput" type="text" value="${amEscapeHtml(me.aboutText || "")}" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;" />
            `,
            [
              { label: "Annuler", className: "modal-btn secondary" },
              {
                label: "Enregistrer",
                className: "modal-btn primary",
                onClick: async (bodyEl) => {
                  const newName = (bodyEl.querySelector("#amProfileNameInput")?.value || "").trim();
                  const newPhone = amNormalizePhoneKey(bodyEl.querySelector("#amProfilePhoneInput")?.value || "");
                  const newAbout = (bodyEl.querySelector("#amProfileAboutInput")?.value || "").trim();
                  if (!newPhone) return;
                  state.currentUser = {
                    ...state.currentUser,
                    id: newPhone,
                    phoneNumber: newPhone,
                    phone: newPhone,
                    displayName: newName || amFormatDisplayPhone(newPhone),
                    name: newName || amFormatDisplayPhone(newPhone),
                    aboutText: newAbout || "Disponible sur Africa Messenger",
                    online: true,
                    lastSeen: Date.now()
                  };
                  saveStoredJson(APP_CONSTANTS.STORAGE_USER_KEY, state.currentUser);
                  await syncPresenceToFirestore(true);
                  renderCurrentHomeView();
                }
              }
            ]
          );
        });
      }

      const addBtn = document.getElementById("amAddContactToolBtn");
      if (addBtn) addBtn.addEventListener("click", openNewContactModal);
      return;
    }

    const peers = buildCombinedPeerList();
    let html = `
      <div style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #f3f4f6;">
        <span style="font-size:13px;font-weight:600;color:#374151;">
          ${state.activeTab === "contacts" ? `Contacts (${peers.length})` : state.activeTab === "calls" ? "Appels directs" : `Discussions (${peers.length})`}
        </span>
        <button type="button" id="amQuickNewContactBtn" style="padding:6px 12px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">
          + Nouveau contact
        </button>
      </div>
    `;

    if (!peers.length) {
      html += `
        <div style="padding:28px 16px;text-align:center;color:#6b7280;font-size:14px;">
          Aucun contact ou discussion pour le moment.<br/>
          Appuyez sur <strong>+ Nouveau contact</strong> pour démarrer une conversation.
        </div>
      `;
    } else {
      peers.forEach((peer) => {
        const peerId = amNormalizePhoneKey(peer.phoneNumber || peer.phone || peer.id);
        const live = state.usersCache.get(peerId) || peer;
        const online = amIsUserOnline(live);
        const statusLabel = amFormatPresenceLabel(live);
        const name = peer.displayName || live.displayName || amFormatDisplayPhone(peerId);

        html += `
          <div class="am-peer-row" data-peer-id="${amEscapeHtml(peerId)}" style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #f3f4f6;cursor:pointer;background:#fff;">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:600;font-size:15px;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${amEscapeHtml(name)}
              </div>
              <div style="font-size:12px;color:${online ? "#128c7e" : "#6b7280"};margin-top:2px;">
                ${online ? "● " : ""}${amEscapeHtml(statusLabel)} • ${amEscapeHtml(amFormatDisplayPhone(peerId))}
              </div>
            </div>
            <button type="button" class="am-call-quick-btn" data-call-id="${amEscapeHtml(peerId)}" style="margin-left:10px;padding:7px 10px;border:1px solid #d1d5db;border-radius:8px;background:#f9fafb;cursor:pointer;font-size:13px;" title="Appeler">
              📞
            </button>
          </div>
        `;
      });
    }

    listEl.innerHTML = html;

    const quickAdd = document.getElementById("amQuickNewContactBtn");
    if (quickAdd) quickAdd.addEventListener("click", openNewContactModal);

    listEl.querySelectorAll(".am-peer-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest(".am-call-quick-btn")) return;
        const pid = row.dataset.peerId;
        const pObj = peers.find((x) => amNormalizePhoneKey(x.phoneNumber || x.phone || x.id) === pid) || {
          id: pid,
          phoneNumber: pid,
          phone: pid,
          displayName: amFormatDisplayPhone(pid)
        };
        openChatWithPeer(pObj);
      });
    });

    listEl.querySelectorAll(".am-call-quick-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const pid = btn.dataset.callId;
        const pObj = peers.find((x) => amNormalizePhoneKey(x.phoneNumber || x.phone || x.id) === pid) || {
          id: pid,
          phoneNumber: pid,
          phone: pid,
          displayName: amFormatDisplayPhone(pid)
        };
        if (typeof window.amStartCall === "function") {
          window.amStartCall(pObj, "audio");
        } else {
          openChatWithPeer(pObj);
        }
      });
    });
  }

  function openNewContactModal() {
    openModal(
      "Nouveau contact",
      `
        <label style="display:block;font-size:13px;margin-bottom:4px;">Nom du contact</label>
        <input id="amNewContactName" type="text" placeholder="Ex. My Love" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;" />
        <label style="display:block;font-size:13px;margin-bottom:4px;">Numéro de téléphone</label>
        <input id="amNewContactPhone" type="tel" placeholder="Ex. 2290150998464 ou +229..." style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;" />
      `,
      [
        { label: "Annuler", className: "modal-btn secondary" },
        {
          label: "Enregistrer & Discuter",
          className: "modal-btn primary",
          onClick: (bodyEl) => {
            const cName = (bodyEl.querySelector("#amNewContactName")?.value || "").trim();
            const rawPhone = (bodyEl.querySelector("#amNewContactPhone")?.value || "").trim();
            const normId = amNormalizePhoneKey(rawPhone);
            if (!normId) return;
            const savedContact = upsertContact({
              id: normId,
              phoneNumber: normId,
              phone: normId,
              displayName: cName || amFormatDisplayPhone(normId),
              name: cName || amFormatDisplayPhone(normId)
            });
            if (savedContact) {
              openChatWithPeer(savedContact);
            }
          }
        }
      ]
    );
  }

  function openChatWithPeer(peer) {
    const myId = getCurrentUserId();
    const peerId = amNormalizePhoneKey(peer.phoneNumber || peer.phone || peer.id);
    if (!peerId) return;

    const live = state.usersCache.get(peerId) || {};
    state.activePeer = {
      ...peer,
      ...live,
      id: peerId,
      phoneNumber: peerId,
      phone: peerId,
      displayName: peer.displayName || live.displayName || live.name || amFormatDisplayPhone(peerId),
      name: peer.displayName || live.displayName || live.name || amFormatDisplayPhone(peerId)
    };
    state.activeThreadId = amGetDirectThreadId(myId, peerId);
    state.activeView = "chat";
    state.replyTarget = null;
    state.editTarget = null;

    const composer = document.getElementById("chatComposer");
    const replyBar = document.getElementById("replyPreviewBar");
    if (composer) composer.style.display = "flex";
    if (replyBar) replyBar.style.display = "none";

    updateChatHeader();
    subscribeToThreadMessages(state.activeThreadId);
  }

  function subscribeToThreadMessages(threadId) {
    const db = getDb();
    if (state.unsubMessages) {
      state.unsubMessages();
      state.unsubMessages = null;
    }

    const listEl = document.getElementById("messagesList");
    if (!db || !threadId) {
      if (listEl) {
        listEl.innerHTML = `<div style="padding:20px;text-align:center;color:#6b7280;">Base Firestore non connectée.</div>`;
      }
      return;
    }

    state.unsubMessages = db
      .collection(APP_CONSTANTS.COLLECTIONS.MESSAGES)
      .where("threadId", "==", threadId)
      .onSnapshot(
        (snap) => {
          const items = [];
          snap.forEach((doc) => {
            items.push({ id: doc.id, ...doc.data() });
          });

          items.sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : (Number(a.clientTs) || 0);
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : (Number(b.clientTs) || 0);
            return ta - tb;
          });

          renderMessagesList(items);
        },
        (err) => {
          console.warn("Erreur écoute messages :", err);
        }
      );
  }

  function renderMessagesList(messages) {
    const listEl = document.getElementById("messagesList");
    if (!listEl) return;

    const myId = getCurrentUserId();
    const visibleMessages = messages.filter((m) => {
      if (m.deletedForEveryone) return false;
      if (Array.isArray(m.hiddenFor) && m.hiddenFor.includes(myId)) return false;
      return true;
    });

    if (!visibleMessages.length) {
      listEl.innerHTML = `
        <div style="padding:24px 16px;text-align:center;color:#6b7280;font-size:13px;">
          Aucun message dans cette discussion.<br/>
          Écrivez un message ou envoyez un vocal ci-dessous.
        </div>
      `;
      return;
    }

    listEl.innerHTML = visibleMessages
      .map((msg) => {
        const senderKey = amNormalizePhoneKey(msg.senderId || msg.from);
        const isMine = senderKey === myId;
        const timeStr = amFormatClock(msg.createdAt) || amFormatClock(msg.clientTs);
        const ticks = isMine ? (msg.read || msg.seen ? "✓✓" : "✓") : "";

        let bodyHtml = "";
        if (msg.type === "audio" && msg.audioDataUrl) {
          bodyHtml = `
            <div style="font-size:12px;font-weight:600;margin-bottom:4px;">🎤 Message vocal${msg.durationSec ? ` (${msg.durationSec}s)` : ""}</div>
            <audio controls src="${msg.audioDataUrl}" style="max-width:230px;height:34px;"></audio>
          `;
        } else {
          bodyHtml = `<div style="white-space:pre-wrap;word-break:break-word;font-size:14px;">${amEscapeHtml(msg.text || "")}</div>`;
        }

        const replyHtml = msg.replyToText
          ? `<div style="font-size:11px;padding:4px 8px;margin-bottom:6px;border-left:3px solid #128c7e;background:rgba(0,0,0,0.05);border-radius:4px;">${amEscapeHtml(msg.replyToText)}</div>`
          : "";

        return `
          <div class="am-msg-row" data-msg-id="${amEscapeHtml(msg.id)}" style="display:flex;justify-content:${isMine ? "flex-end" : "flex-start"};margin:6px 12px;">
            <div style="max-width:80%;padding:8px 11px;border-radius:12px;background:${isMine ? "#dcf8c6" : "#ffffff"};border:1px solid ${isMine ? "#c6efab" : "#e5e7eb"};color:#111827;box-shadow:0 1px 1px rgba(0,0,0,0.04);">
              ${replyHtml}
              ${bodyHtml}
              <div style="display:flex;justify-content:flex-end;align-items:center;gap:4px;font-size:11px;color:#4b5563;margin-top:4px;">
                ${msg.edited ? "<span>modifié</span>" : ""}
                <span>${amEscapeHtml(timeStr)}</span>
                ${isMine ? `<span style="color:#0284c7;font-weight:700;">${ticks}</span>` : ""}
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    const mainEl = document.getElementById("chatMain");
    if (mainEl) {
      mainEl.scrollTop = mainEl.scrollHeight;
    }

    listEl.querySelectorAll(".am-msg-row").forEach((row) => {
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const msgId = row.dataset.msgId;
        const msgObj = visibleMessages.find((m) => m.id === msgId);
        if (msgObj) openMessageActionsModal(msgObj);
      });
      row.addEventListener("dblclick", () => {
        const msgId = row.dataset.msgId;
        const msgObj = visibleMessages.find((m) => m.id === msgId);
        if (msgObj) openMessageActionsModal(msgObj);
      });
    });
  }

  function openMessageActionsModal(msg) {
    const db = getDb();
    const myId = getCurrentUserId();
    const isMine = amNormalizePhoneKey(msg.senderId || msg.from) === myId;
    const actions = [
      {
        label: "Répondre",
        className: "modal-btn primary",
        onClick: () => {
          state.replyTarget = msg;
          state.editTarget = null;
          const bar = document.getElementById("replyPreviewBar");
          const title = document.getElementById("replyPreviewTitle");
          const text = document.getElementById("replyPreviewText");
          if (bar && title && text) {
            title.textContent = "Répondre à";
            text.textContent = msg.text || "Message vocal";
            bar.style.display = "flex";
          }
          document.getElementById("messageInput")?.focus();
        }
      }
    ];

    if (isMine && msg.type !== "audio") {
      actions.push({
        label: "Modifier",
        className: "modal-btn secondary",
        onClick: () => {
          state.editTarget = msg;
          state.replyTarget = null;
          const input = document.getElementById("messageInput");
          const bar = document.getElementById("replyPreviewBar");
          const title = document.getElementById("replyPreviewTitle");
          const text = document.getElementById("replyPreviewText");
          if (input) {
            input.value = msg.text || "";
            input.focus();
            toggleComposerSendButton();
          }
          if (bar && title && text) {
            title.textContent = "Modification du message";
            text.textContent = msg.text || "";
            bar.style.display = "flex";
          }
        }
      });
    }

    actions.push({
      label: "Masquer pour moi",
      className: "modal-btn secondary",
      onClick: async () => {
        if (!db || !msg.id) return;
        await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).doc(msg.id).update({
          hiddenFor: firebase.firestore.FieldValue.arrayUnion(myId)
        });
      }
    });

    if (isMine) {
      actions.push({
        label: "Supprimer pour tous",
        className: "modal-btn danger",
        onClick: async () => {
          if (!db || !msg.id) return;
          await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).doc(msg.id).update({
            deletedForEveryone: true,
            text: ""
          });
        }
      });
    }

    actions.push({ label: "Fermer", className: "modal-btn" });
    openModal("Options du message", `<p style="font-size:13px;color:#374151;">${amEscapeHtml(msg.text || "Message vocal")}</p>`, actions);
  }

  async function sendTextMessage() {
    const input = document.getElementById("messageInput");
    if (!input) return;
    const rawText = input.value.trim();
    if (!rawText) return;

    const db = getDb();
    const myId = getCurrentUserId();
    const peerId = amNormalizePhoneKey(state.activePeer?.phoneNumber || state.activePeer?.phone || state.activePeer?.id);
    const threadId = state.activeThreadId || amGetDirectThreadId(myId, peerId);
    if (!db || !myId || !peerId || !threadId) return;

    if (state.editTarget && state.editTarget.id) {
      await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).doc(state.editTarget.id).update({
        text: rawText,
        edited: true,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      state.editTarget = null;
    } else {
      const payload = {
        threadId,
        participants: [myId, peerId].sort(),
        senderId: myId,
        recipientId: peerId,
        type: "text",
        text: rawText,
        replyToId: state.replyTarget?.id || null,
        replyToText: state.replyTarget?.text || (state.replyTarget?.type === "audio" ? "🎤 Message vocal" : null),
        read: false,
        seen: false,
        deletedForEveryone: false,
        hiddenFor: [],
        clientTs: Date.now(),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).add(payload);
      state.replyTarget = null;
    }

    input.value = "";
    const bar = document.getElementById("replyPreviewBar");
    if (bar) bar.style.display = "none";
    toggleComposerSendButton();
    syncPresenceToFirestore(true);
  }

  let activeRecorder = null;
  let audioChunks = [];
  let recordStartMs = 0;

  async function toggleVoiceRecording() {
    const voiceBtn = document.getElementById("voiceRecordBtn");
    const db = getDb();
    const myId = getCurrentUserId();
    const peerId = amNormalizePhoneKey(state.activePeer?.phoneNumber || state.activePeer?.phone || state.activePeer?.id);
    const threadId = state.activeThreadId || amGetDirectThreadId(myId, peerId);
    if (!db || !myId || !peerId || !threadId) return;

    if (activeRecorder && activeRecorder.state === "recording") {
      activeRecorder.stop();
      if (voiceBtn) voiceBtn.textContent = "🎤";
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      openModal("Micro indisponible", "<p>L'enregistrement vocal n'est pas supporté sur ce navigateur.</p>", [{ label: "OK" }]);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      recordStartMs = Date.now();
      activeRecorder = new MediaRecorder(stream);

      activeRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunks.push(e.data);
      };

      activeRecorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartMs) / 1000));
        const blob = new Blob(audioChunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const audioDataUrl = reader.result;
          if (!audioDataUrl) return;
          await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).add({
            threadId,
            participants: [myId, peerId].sort(),
            senderId: myId,
            recipientId: peerId,
            type: "audio",
            text: "",
            audioDataUrl,
            durationSec,
            read: false,
            seen: false,
            deletedForEveryone: false,
            hiddenFor: [],
            clientTs: Date.now(),
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          syncPresenceToFirestore(true);
        };
        reader.readAsDataURL(blob);
      };

      activeRecorder.start();
      if (voiceBtn) voiceBtn.textContent = "⏹️";
    } catch (err) {
      console.warn("Erreur micro :", err);
    }
  }

  function toggleComposerSendButton() {
    const input = document.getElementById("messageInput");
    const sendBtn = document.getElementById("sendMessageBtn");
    const voiceBtn = document.getElementById("voiceRecordBtn");
    if (!input || !sendBtn || !voiceBtn) return;

    const hasText = input.value.trim().length > 0;
    sendBtn.style.display = hasText ? "inline-flex" : "none";
    voiceBtn.style.display = hasText ? "none" : "inline-flex";
  }

  window.amOpenChatWithPeer = openChatWithPeer;
  window.amShowHomeView = showHomeView;
  window.amSendTextMessage = sendTextMessage;
  window.amToggleVoiceRecording = toggleVoiceRecording;
  window.amToggleComposerSendButton = toggleComposerSendButton; 
  /* Africa Messenger — app.js (Partie 3 : Appels WebRTC, Pièces jointes, Navigation & Démarrage) */

  let activePeerConnection = null;
  let activeLocalStream = null;
  let currentCallDocId = null;

  function ensureHeaderCallButtons() {
    const actionsEl = document.getElementById("chatHeaderActions");
    if (!actionsEl) return;

    if (state.activeView !== "chat" || !state.activePeer) {
      actionsEl.innerHTML = "";
      return;
    }

    actionsEl.innerHTML = `
      <button type="button" id="amAudioCallBtn" class="icon-btn" title="Appel audio" style="background:transparent;border:none;color:inherit;font-size:18px;cursor:pointer;padding:6px;">📞</button>
      <button type="button" id="amVideoCallBtn" class="icon-btn" title="Appel vidéo" style="background:transparent;border:none;color:inherit;font-size:18px;cursor:pointer;padding:6px;">📹</button>
    `;

    const audioBtn = document.getElementById("amAudioCallBtn");
    const videoBtn = document.getElementById("amVideoCallBtn");
    if (audioBtn) {
      audioBtn.addEventListener("click", () => startWebRtcCall(state.activePeer, "audio"));
    }
    if (videoBtn) {
      videoBtn.addEventListener("click", () => startWebRtcCall(state.activePeer, "video"));
    }
  }

  function cleanupCallMedia() {
    if (activeLocalStream) {
      activeLocalStream.getTracks().forEach((tr) => tr.stop());
      activeLocalStream = null;
    }
    if (activePeerConnection) {
      try {
        activePeerConnection.close();
      } catch (_) {}
      activePeerConnection = null;
    }
    const localVid = document.getElementById("amLocalVideo");
    const remoteVid = document.getElementById("amRemoteVideo");
    if (localVid) localVid.remove();
    if (remoteVid) remoteVid.remove();
  }

  async function hangupCall(updateDoc = true) {
    const db = getDb();
    const docId = currentCallDocId;
    currentCallDocId = null;
    cleanupCallMedia();
    closeModal();

    if (db && docId && updateDoc) {
      try {
        await db.collection(APP_CONSTANTS.COLLECTIONS.CALL_SIGNALS).doc(docId).update({
          status: "ended",
          endedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } catch (_) {}
    }
  }

  async function startWebRtcCall(peer, mode = "audio") {
    const db = getDb();
    const myId = getCurrentUserId();
    const peerId = amNormalizePhoneKey(peer?.phoneNumber || peer?.phone || peer?.id);
    if (!db || !myId || !peerId) return;

    cleanupCallMedia();

    const rtcConfig = {
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    };

    try {
      const constraints = mode === "video" ? { audio: true, video: true } : { audio: true, video: false };
      activeLocalStream = await navigator.mediaDevices.getUserMedia(constraints);
      activePeerConnection = new RTCPeerConnection(rtcConfig);

      activeLocalStream.getTracks().forEach((track) => {
        activePeerConnection.addTrack(track, activeLocalStream);
      });

      const remoteStream = new MediaStream();
      const remoteAudioEl = document.createElement("audio");
      remoteAudioEl.autoplay = true;
      remoteAudioEl.playsInline = true;
      remoteAudioEl.srcObject = remoteStream;
      remoteAudioEl.id = "amRemoteVideo";
      document.body.appendChild(remoteAudioEl);

      activePeerConnection.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => remoteStream.addTrack(track));
        if (mode === "video") {
          let vid = document.getElementById("amRemoteVideoTag");
          if (!vid) {
            vid = document.createElement("video");
            vid.id = "amRemoteVideoTag";
            vid.autoplay = true;
            vid.playsInline = true;
            vid.style.cssText = "width:100%;max-height:200px;border-radius:10px;background:#000;margin-top:8px;";
            const bodyEl = document.getElementById("appModalBody");
            if (bodyEl) bodyEl.appendChild(vid);
          }
          vid.srcObject = remoteStream;
        }
      };

      const callRef = db.collection(APP_CONSTANTS.COLLECTIONS.CALL_SIGNALS).doc();
      currentCallDocId = callRef.id;

      activePeerConnection.onicecandidate = async (event) => {
        if (event.candidate) {
          await callRef.collection("callerCandidates").add(event.candidate.toJSON());
        }
      };

      const offer = await activePeerConnection.createOffer();
      await activePeerConnection.setLocalDescription(offer);

      await callRef.set({
        callerId: myId,
        calleeId: peerId,
        threadId: amGetDirectThreadId(myId, peerId),
        mode,
        status: "calling",
        offer: { type: offer.type, sdp: offer.sdp },
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      openModal(
        mode === "video" ? "Appel vidéo en cours..." : "Appel audio en cours...",
        `<p style="font-size:14px;color:#374151;">Appel vers <strong>${amEscapeHtml(peer.displayName || amFormatDisplayPhone(peerId))}</strong>...</p>`,
        [
          {
            label: "Raccrocher",
            className: "modal-btn danger",
            onClick: () => hangupCall(true)
          }
        ]
      );

      callRef.onSnapshot(async (snap) => {
        const data = snap.data();
        if (!data) return;
        if (data.answer && activePeerConnection && !activePeerConnection.currentRemoteDescription) {
          await activePeerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
          const titleEl = document.getElementById("appModalTitle");
          if (titleEl) titleEl.textContent = "En communication";
        }
        if (data.status === "ended" || data.status === "declined") {
          await hangupCall(false);
        }
      });

      callRef.collection("calleeCandidates").onSnapshot(async (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type === "added" && activePeerConnection) {
            try {
              await activePeerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            } catch (_) {}
          }
        }
      });
    } catch (err) {
      console.warn("Erreur démarrage appel :", err);
      cleanupCallMedia();
      openModal("Appel impossible", "<p>Vérifiez l'accès au micro/caméra ou votre connexion.</p>", [{ label: "OK" }]);
    }
  }

  async function answerIncomingCall(callDoc) {
    const db = getDb();
    const data = callDoc.data() || {};
    if (!db || !data.offer) return;

    cleanupCallMedia();
    currentCallDocId = callDoc.id;

    const rtcConfig = {
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    };

    try {
      const mode = data.mode === "video" ? "video" : "audio";
      activeLocalStream = await navigator.mediaDevices.getUserMedia(
        mode === "video" ? { audio: true, video: true } : { audio: true, video: false }
      );
      activePeerConnection = new RTCPeerConnection(rtcConfig);

      activeLocalStream.getTracks().forEach((track) => {
        activePeerConnection.addTrack(track, activeLocalStream);
      });

      const remoteStream = new MediaStream();
      const remoteAudioEl = document.createElement("audio");
      remoteAudioEl.autoplay = true;
      remoteAudioEl.playsInline = true;
      remoteAudioEl.srcObject = remoteStream;
      remoteAudioEl.id = "amRemoteVideo";
      document.body.appendChild(remoteAudioEl);

      activePeerConnection.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => remoteStream.addTrack(track));
      };

      const callRef = db.collection(APP_CONSTANTS.COLLECTIONS.CALL_SIGNALS).doc(callDoc.id);

      activePeerConnection.onicecandidate = async (event) => {
        if (event.candidate) {
          await callRef.collection("calleeCandidates").add(event.candidate.toJSON());
        }
      };

      await activePeerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await activePeerConnection.createAnswer();
      await activePeerConnection.setLocalDescription(answer);

      await callRef.update({
        status: "connected",
        answer: { type: answer.type, sdp: answer.sdp }
      });

      openModal(
        "En communication",
        `<p style="font-size:14px;color:#374151;">Appel avec <strong>${amEscapeHtml(amFormatDisplayPhone(data.callerId))}</strong></p>`,
        [
          {
            label: "Raccrocher",
            className: "modal-btn danger",
            onClick: () => hangupCall(true)
          }
        ]
      );

      callRef.collection("callerCandidates").onSnapshot(async (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type === "added" && activePeerConnection) {
            try {
              await activePeerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            } catch (_) {}
          }
        }
      });

      callRef.onSnapshot(async (snap) => {
        const updated = snap.data();
        if (updated && (updated.status === "ended" || updated.status === "declined")) {
          await hangupCall(false);
        }
      });
    } catch (err) {
      console.warn("Erreur réponse appel :", err);
      await hangupCall(true);
    }
  }

  function startIncomingCallsListener() {
    const db = getDb();
    const myId = getCurrentUserId();
    if (!db || !myId) return;

    if (state.unsubCalls) {
      state.unsubCalls();
      state.unsubCalls = null;
    }

    state.unsubCalls = db
      .collection(APP_CONSTANTS.COLLECTIONS.CALL_SIGNALS)
      .where("calleeId", "==", myId)
      .where("status", "==", "calling")
      .onSnapshot((snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === "added") {
            const docSnap = change.doc;
            const callData = docSnap.data() || {};
            const callerDisplay = amFormatDisplayPhone(callData.callerId);
            openModal(
              callData.mode === "video" ? "Appel vidéo entrant" : "Appel audio entrant",
              `<p style="font-size:14px;color:#374151;">Appel de <strong>${amEscapeHtml(callerDisplay)}</strong></p>`,
              [
                {
                  label: "Refuser",
                  className: "modal-btn danger",
                  onClick: async () => {
                    await db.collection(APP_CONSTANTS.COLLECTIONS.CALL_SIGNALS).doc(docSnap.id).update({
                      status: "declined"
                    });
                  }
                },
                {
                  label: "Répondre",
                  className: "modal-btn primary",
                  onClick: () => answerIncomingCall(docSnap)
                }
              ]
            );
          }
        });
      });
  }

  function openAttachmentModal() {
    openModal(
      "Joindre un élément",
      `
        <label style="display:block;font-size:13px;margin-bottom:6px;">Partager un lien ou un texte rapide</label>
        <input id="amAttachLinkInput" type="text" placeholder="https://... ou note" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;" />
        <label style="display:block;font-size:13px;margin-bottom:6px;">Ou choisir une image</label>
        <input id="amAttachFileInput" type="file" accept="image/*" style="width:100%;font-size:13px;" />
      `,
      [
        { label: "Annuler", className: "modal-btn secondary" },
        {
          label: "Envoyer",
          className: "modal-btn primary",
          onClick: async (bodyEl) => {
            const linkVal = (bodyEl.querySelector("#amAttachLinkInput")?.value || "").trim();
            const fileInput = bodyEl.querySelector("#amAttachFileInput");
            const db = getDb();
            const myId = getCurrentUserId();
            const peerId = amNormalizePhoneKey(state.activePeer?.phoneNumber || state.activePeer?.phone || state.activePeer?.id);
            const threadId = state.activeThreadId || amGetDirectThreadId(myId, peerId);
            if (!db || !myId || !peerId || !threadId) return;

            if (linkVal) {
              await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).add({
                threadId,
                participants: [myId, peerId].sort(),
                senderId: myId,
                recipientId: peerId,
                type: "text",
                text: linkVal,
                read: false,
                seen: false,
                deletedForEveryone: false,
                hiddenFor: [],
                clientTs: Date.now(),
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
              });
            }

            const file = fileInput?.files?.[0];
            if (file) {
              const reader = new FileReader();
              reader.onloadend = async () => {
                await db.collection(APP_CONSTANTS.COLLECTIONS.MESSAGES).add({
                  threadId,
                  participants: [myId, peerId].sort(),
                  senderId: myId,
                  recipientId: peerId,
                  type: "text",
                  text: `📎 Fichier joint : ${file.name} (${Math.round(file.size / 1024)} Ko)`,
                  read: false,
                  seen: false,
                  deletedForEveryone: false,
                  hiddenFor: [],
                  clientTs: Date.now(),
                  createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
              };
              reader.readAsDataURL(file);
            }
          }
        }
      ]
    );
  }

  function bindGlobalUiEvents() {
    const backBtn = document.getElementById("backBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        showHomeView();
      });
    }

    const msgInput = document.getElementById("messageInput");
    if (msgInput) {
      msgInput.addEventListener("input", toggleComposerSendButton);
      msgInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendTextMessage();
        }
      });
    }

    const sendBtn = document.getElementById("sendMessageBtn");
    if (sendBtn) {
      sendBtn.addEventListener("click", sendTextMessage);
    }

    const voiceBtn = document.getElementById("voiceRecordBtn");
    if (voiceBtn) {
      voiceBtn.addEventListener("click", toggleVoiceRecording);
    }

    const attachBtn = document.getElementById("attachBtn");
    if (attachBtn) {
      attachBtn.addEventListener("click", openAttachmentModal);
    }

    const cancelReplyBtn = document.getElementById("cancelReplyBtn");
    if (cancelReplyBtn) {
      cancelReplyBtn.addEventListener("click", () => {
        state.replyTarget = null;
        state.editTarget = null;
        const bar = document.getElementById("replyPreviewBar");
        if (bar) bar.style.display = "none";
      });
    }

    const origOpenChat = window.amOpenChatWithPeer;
    window.amOpenChatWithPeer = (peer) => {
      origOpenChat(peer);
      ensureHeaderCallButtons();
    };

    const origShowHome = window.amShowHomeView;
    window.amShowHomeView = () => {
      origShowHome();
      ensureHeaderCallButtons();
    };
  }

  function initAfricaMessenger() {
    ensureLocalUser();
    loadContacts();
    bindGlobalUiEvents();
    startPresenceHeartbeat();
    startUsersListener();
    startIncomingCallsListener();
    showHomeView();
    toggleComposerSendButton();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAfricaMessenger);
  } else {
    initAfricaMessenger();
  }
(() => {
  "use strict";

  const COUNTRY_CODES = [
    { name: "Bénin", dial: "229", flag: "🇧🇯" },
    { name: "Côte d'Ivoire", dial: "225", flag: "🇨🇮" },
    { name: "Togo", dial: "228", flag: "🇹🇬" },
    { name: "Sénégal", dial: "221", flag: "🇸🇳" },
    { name: "Burkina Faso", dial: "226", flag: "🇧🇫" },
    { name: "Mali", dial: "223", flag: "🇲🇱" },
    { name: "Niger", dial: "227", flag: "🇳🇪" },
    { name: "Cameroun", dial: "237", flag: "🇨🇲" },
    { name: "Nigeria", dial: "234", flag: "🇳🇬" },
    { name: "Ghana", dial: "233", flag: "🇬🇭" },
    { name: "RD Congo", dial: "243", flag: "🇨🇩" },
    { name: "France", dial: "33", flag: "🇫🇷" }
  ];

  function buildCountryOptionsHtml(selectedDial = "229") {
    return COUNTRY_CODES.map((c) => {
      const sel = c.dial === selectedDial ? " selected" : "";
      return `<option value="${c.dial}"${sel}>${c.flag} ${c.name} (+${c.dial})</option>`;
    }).join("");
  }

  function combineDialAndPhone(dialCode, rawNumber) {
    const cleanDial = String(dialCode || "229").replace(/\D+/g, "");
    let digits = String(rawNumber || "").replace(/\D+/g, "");
    if (!digits) return "";
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (!digits.startsWith(cleanDial)) {
      digits = cleanDial + digits.replace(/^0+/, "");
    }
    if (typeof window.AfricaMessengerCore?.normalizePhoneKey === "function") {
      return window.AfricaMessengerCore.normalizePhoneKey(digits);
    }
    return digits;
  }

  function openCountrySignupModal(isForcedLogout = false) {
    const html = `
      <p style="font-size:13px;color:#374151;margin-bottom:10px;">
        ${isForcedLogout ? "Vous êtes déconnecté. Connectez-vous ou inscrivez-vous avec votre pays :" : "Inscription / Connexion avec indicatif pays :"}
      </p>
      <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Nom ou pseudo</label>
      <input id="amSignupName" type="text" placeholder="Ex. Alphonse" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;" />
      <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Pays & indicatif</label>
      <select id="amSignupCountry" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;background:#fff;">
        ${buildCountryOptionsHtml("229")}
      </select>
      <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Numéro de téléphone</label>
      <input id="amSignupPhone" type="tel" placeholder="Ex. 0150696667" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;" />
    `;

    const actions = [];
    if (!isForcedLogout) {
      actions.push({ label: "Fermer", className: "modal-btn secondary" });
    }
    actions.push({
      label: "Valider l'inscription",
      className: "modal-btn primary",
      onClick: async (bodyEl) => {
        const nameVal = (bodyEl.querySelector("#amSignupName")?.value || "").trim();
        const dialVal = bodyEl.querySelector("#amSignupCountry")?.value || "229";
        const phoneVal = bodyEl.querySelector("#amSignupPhone")?.value || "";
        const normPhone = combineDialAndPhone(dialVal, phoneVal);
        if (!normPhone) return;

        const core = window.AfricaMessengerCore;
        const displayName = nameVal || (core ? core.formatDisplayPhone(normPhone) : "+" + normPhone);
        const userObj = {
          id: normPhone,
          phoneNumber: normPhone,
          phone: normPhone,
          countryDial: dialVal,
          displayName,
          name: displayName,
          aboutText: "Disponible sur Africa Messenger",
          online: true,
          lastSeen: Date.now()
        };

        try {
          localStorage.setItem(core?.constants?.STORAGE_USER_KEY || "am_current_user_v2", JSON.stringify(userObj));
        } catch (_) {}

        if (core?.state) {
          core.state.currentUser = userObj;
        }
        if (typeof window.amSyncPresence === "function") {
          await window.amSyncPresence(true);
        }
        if (typeof window.amShowHomeView === "function") {
          window.amShowHomeView();
        }
      }
    });

    if (typeof window.amOpenModal === "function") {
      window.amOpenModal("Inscription Africa Messenger", html, actions);
    }
  }

  async function logoutCurrentUser() {
    const core = window.AfricaMessengerCore;
    const db = typeof window.amGetDb === "function" ? window.amGetDb() : null;
    const current = core?.state?.currentUser;
    const userId = current
      ? (core?.normalizePhoneKey ? core.normalizePhoneKey(current.phoneNumber || current.phone || current.id) : current.id)
      : "";

    if (db && userId) {
      try {
        await db.collection("users").doc(userId).set(
          {
            online: false,
            lastSeen: firebase.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      } catch (_) {}
    }

    try {
      localStorage.removeItem(core?.constants?.STORAGE_USER_KEY || "am_current_user_v2");
    } catch (_) {}

    if (core?.state) {
      core.state.currentUser = null;
    }

    openCountrySignupModal(true);
  }

  function injectSignupAndLogoutButtons() {
    const messagesList = document.getElementById("messagesList");
    if (!messagesList) return;

    const editProfileBtn = document.getElementById("amEditProfileBtn");
    if (editProfileBtn && !document.getElementById("amCountrySignupBtn")) {
      const signupBtn = document.createElement("button");
      signupBtn.type = "button";
      signupBtn.id = "amCountrySignupBtn";
      signupBtn.textContent = "S'inscrire avec indicatif pays";
      signupBtn.style.cssText =
        "padding:11px;border:1px solid #128c7e;border-radius:10px;background:#ecfdf5;color:#065f46;font-weight:600;cursor:pointer;";
      signupBtn.addEventListener("click", () => openCountrySignupModal(false));
      editProfileBtn.parentElement.insertBefore(signupBtn, editProfileBtn.nextSibling);
    }

    if (editProfileBtn && !document.getElementById("amLogoutBtn")) {
      const logoutBtn = document.createElement("button");
      logoutBtn.type = "button";
      logoutBtn.id = "amLogoutBtn";
      logoutBtn.textContent = "Se déconnecter";
      logoutBtn.style.cssText =
        "padding:11px;border:none;border-radius:10px;background:#dc2626;color:#fff;font-weight:600;cursor:pointer;margin-top:4px;";
      logoutBtn.addEventListener("click", logoutCurrentUser);
      editProfileBtn.parentElement.appendChild(logoutBtn);
    }
  }

  const mo = new MutationObserver(() => injectSignupAndLogoutButtons());
  mo.observe(document.body, { childList: true, subtree: true });
  setTimeout(injectSignupAndLogoutButtons, 250);

/* Africa Messenger — app.js (Partie 4 : Statuts 24h, Profil photo, Groupes & Accusés avancés) */
(() => {
  "use strict";

  const STATUS_TTL_MS = 24 * 60 * 60 * 1000;
  const extState = {
    statuses: [],
    groups: [],
    activeGroup: null,
    lastMessagesByThread: new Map(),
    unsubStatuses: null,
    unsubGroups: null,
    unsubAllRecentMsgs: null
  };

  function getDbSafe() {
    if (typeof window.amGetDb === "function") return window.amGetDb();
    return window.db || null;
  }

  function getCoreSafe() {
    return window.AfricaMessengerCore || null;
  }

  function normPhoneSafe(val) {
    const core = getCoreSafe();
    if (core && typeof core.normalizePhoneKey === "function") {
      return core.normalizePhoneKey(val);
    }
    return String(val || "").replace(/\D+/g, "");
  }

  function dispPhoneSafe(val) {
    const core = getCoreSafe();
    if (core && typeof core.formatDisplayPhone === "function") {
      return core.formatDisplayPhone(val);
    }
    const n = normPhoneSafe(val);
    return n ? "+" + n : String(val || "");
  }

  function escSafe(s) {
    const core = getCoreSafe();
    if (core && typeof core.escapeHtml === "function") return core.escapeHtml(s);
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function getMeSafe() {
    const core = getCoreSafe();
    if (core?.state?.currentUser) return core.state.currentUser;
    try {
      const raw = localStorage.getItem("am_current_user_v2");
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { id: "2290150696667", phoneNumber: "2290150696667", displayName: "Utilisateur Africa Messenger" };
  }

  function getMyIdSafe() {
    const me = getMeSafe();
    return normPhoneSafe(me?.phoneNumber || me?.phone || me?.id);
  }

  function compressImageToDataUrl(file, maxSize = 480, quality = 0.72) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("Aucun fichier"));
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let w = img.width;
          let h = img.height;
          if (w > h && w > maxSize) {
            h = Math.round((h * maxSize) / w);
            w = maxSize;
          } else if (h >= w && h > maxSize) {
            w = Math.round((w * maxSize) / h);
            h = maxSize;
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // --- 1. PHOTO DE PROFIL & STATUTS 24H ---
  async function updateMyAvatar(file) {
    const db = getDbSafe();
    const myId = getMyIdSafe();
    const me = getMeSafe();
    if (!myId || !file) return;

    const avatarDataUrl = await compressImageToDataUrl(file, 240, 0.75);
    const updatedUser = { ...me, avatarUrl: avatarDataUrl };

    const core = getCoreSafe();
    if (core?.state) core.state.currentUser = updatedUser;
    try {
      localStorage.setItem(core?.constants?.STORAGE_USER_KEY || "am_current_user_v2", JSON.stringify(updatedUser));
    } catch (_) {}

    if (db) {
      await db.collection("users").doc(myId).set(
        {
          avatarUrl: avatarDataUrl,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }

    const avatarImg = document.getElementById("peerAvatarImg");
    const avatarSvg = document.getElementById("peerAvatarSvg");
    if (avatarImg && avatarSvg) {
      avatarImg.src = avatarDataUrl;
      avatarImg.style.display = "block";
      avatarSvg.style.display = "none";
    }
  }

  function startStatusesListener() {
    const db = getDbSafe();
    if (!db) return;
    if (extState.unsubStatuses) extState.unsubStatuses();

    extState.unsubStatuses = db.collection("statuses").onSnapshot((snap) => {
      const now = Date.now();
      const list = [];
      snap.forEach((doc) => {
        const d = doc.data() || {};
        const createdMs = d.createdAt?.toMillis ? d.createdAt.toMillis() : (Number(d.clientTs) || 0);
        if (createdMs && now - createdMs > STATUS_TTL_MS) return;
        list.push({ id: doc.id, ...d, createdMs });
      });
      list.sort((a, b) => b.createdMs - a.createdMs);
      extState.statuses = list;
      renderStatusesBarInHome();
    });
  }

  async function publishNewStatus(textValue, fileObj) {
    const db = getDbSafe();
    const myId = getMyIdSafe();
    const me = getMeSafe();
    if (!db || !myId) return;

    let imageDataUrl = "";
    if (fileObj) {
      imageDataUrl = await compressImageToDataUrl(fileObj, 640, 0.72);
    }
    const cleanText = String(textValue || "").trim();
    if (!cleanText && !imageDataUrl) return;

    await db.collection("statuses").add({
      ownerId: myId,
      ownerName: me.displayName || me.name || dispPhoneSafe(myId),
      text: cleanText,
      imageDataUrl,
      clientTs: Date.now(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  function openStatusesModal() {
    const activeList = extState.statuses;
    const itemsHtml = activeList.length
      ? activeList
          .map((st) => {
            const imgPart = st.imageDataUrl
              ? `<img src="${st.imageDataUrl}" alt="Statut" style="width:100%;max-height:180px;object-fit:cover;border-radius:8px;margin-top:6px;" />`
              : "";
            return `
              <div style="padding:10px;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:8px;background:#fff;">
                <div style="font-weight:700;font-size:13px;color:#111827;">${escSafe(st.ownerName || dispPhoneSafe(st.ownerId))}</div>
                ${st.text ? `<div style="font-size:13px;color:#374151;margin-top:4px;">${escSafe(st.text)}</div>` : ""}
                ${imgPart}
              </div>
            `;
          })
          .join("")
      : `<p style="font-size:13px;color:#6b7280;">Aucun statut actif dans les dernières 24h.</p>`;

    const bodyHtml = `
      <div style="margin-bottom:12px;padding:10px;background:#f9fafb;border-radius:10px;border:1px solid #e5e7eb;">
        <div style="font-size:12px;font-weight:700;color:#128c7e;margin-bottom:6px;">Publier un statut (24h)</div>
        <input id="amStatusTextInput" type="text" placeholder="Ex. Disponible aujourd'hui..." style="width:100%;padding:8px;margin-bottom:8px;border:1px solid #d1d5db;border-radius:8px;" />
        <input id="amStatusImgInput" type="file" accept="image/*" style="width:100%;font-size:12px;" />
      </div>
      <div style="max-height:240px;overflow-y:auto;">${itemsHtml}</div>
    `;

    if (typeof window.amOpenModal === "function") {
      window.amOpenModal("Statuts 24h", bodyHtml, [
        { label: "Fermer", className: "modal-btn secondary" },
        {
          label: "Publier",
          className: "modal-btn primary",
          onClick: async (bodyEl) => {
            const t = bodyEl.querySelector("#amStatusTextInput")?.value || "";
            const f = bodyEl.querySelector("#amStatusImgInput")?.files?.[0] || null;
            await publishNewStatus(t, f);
          }
        }
      ]);
    }
  }

  function renderStatusesBarInHome() {
    const messagesList = document.getElementById("messagesList");
    const composer = document.getElementById("chatComposer");
    const isChatOpen = composer && composer.style.display === "flex";
    if (!messagesList || isChatOpen) return;

    let bar = document.getElementById("amStatusesStrip");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "amStatusesStrip";
      bar.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#f0fdf4;border-bottom:1px solid #dcfce7;cursor:pointer;";
      bar.addEventListener("click", openStatusesModal);
      messagesList.insertBefore(bar, messagesList.firstChild);
    }

    const count = extState.statuses.length;
    bar.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:#065f46;">🟢 Statuts 24h (${count}) — Voir ou publier</span>
      <span style="font-size:12px;color:#128c7e;font-weight:600;">Ouvrir ›</span>
    `;
  }

  // --- 2. GROUPES DE DISCUSSION ---
  function startGroupsListener() {
    const db = getDbSafe();
    const myId = getMyIdSafe();
    if (!db || !myId) return;
    if (extState.unsubGroups) extState.unsubGroups();

    extState.unsubGroups = db
      .collection("groups")
      .where("members", "array-contains", myId)
      .onSnapshot((snap) => {
        const list = [];
        snap.forEach((doc) => {
          list.push({ id: doc.id, ...doc.data() });
        });
        extState.groups = list;
        renderGroupsSectionInHome();
      });
  }

  function openCreateGroupModal() {
    const myId = getMyIdSafe();
    const bodyHtml = `
      <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Nom du groupe</label>
      <input id="amGroupNameInput" type="text" placeholder="Ex. Équipe Projet" style="width:100%;padding:8px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:8px;" />
      <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Membres (numéros séparés par des virgules)</label>
      <input id="amGroupMembersInput" type="text" placeholder="Ex. 2290150998464, 2290191457371" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;" />
    `;

    if (typeof window.amOpenModal === "function") {
      window.amOpenModal("Nouveau groupe", bodyHtml, [
        { label: "Annuler", className: "modal-btn secondary" },
        {
          label: "Créer le groupe",
          className: "modal-btn primary",
          onClick: async (bodyEl) => {
            const db = getDbSafe();
            if (!db || !myId) return;
            const gName = (bodyEl.querySelector("#amGroupNameInput")?.value || "").trim() || "Groupe Africa Messenger";
            const rawMembers = (bodyEl.querySelector("#amGroupMembersInput")?.value || "").split(",");
            const membersSet = new Set([myId]);
            rawMembers.forEach((m) => {
              const k = normPhoneSafe(m);
              if (k) membersSet.add(k);
            });
            const members = Array.from(membersSet);
            const threadId = "group__" + Date.now() + "__" + myId;

            await db.collection("groups").add({
              name: gName,
              threadId,
              createdBy: myId,
              members,
              createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
          }
        }
      ]);
    }
  }

  function openGroupChat(group) {
    const core = getCoreSafe();
    if (!core || !group) return;

    extState.activeGroup = group;
    core.state.activeView = "chat";
    core.state.activePeer = {
      id: group.id,
      phoneNumber: group.threadId,
      phone: group.threadId,
      displayName: "👥 " + (group.name || "Groupe"),
      isGroup: true,
      members: group.members || []
    };
    core.state.activeThreadId = group.threadId;

    const composer = document.getElementById("chatComposer");
    const bottomNav = document.getElementById("amBottomNav");
    const peerNameEl = document.getElementById("peerName");
    const peerStatusEl = document.getElementById("peerStatus");
    const backBtn = document.getElementById("backBtn");

    if (composer) composer.style.display = "flex";
    if (bottomNav) bottomNav.style.display = "none";
    if (backBtn) backBtn.style.display = "inline-flex";
    if (peerNameEl) peerNameEl.textContent = "👥 " + (group.name || "Groupe");
    if (peerStatusEl) peerStatusEl.textContent = `${(group.members || []).length} membres`;

    const db = getDbSafe();
    if (core.state.unsubMessages) {
      core.state.unsubMessages();
      core.state.unsubMessages = null;
    }

    if (db && group.threadId) {
      core.state.unsubMessages = db
        .collection("messages")
        .where("threadId", "==", group.threadId)
        .onSnapshot((snap) => {
          const items = [];
          snap.forEach((doc) => items.push({ id: doc.id, ...doc.data() }));
          items.sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : (Number(a.clientTs) || 0);
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : (Number(b.clientTs) || 0);
            return ta - tb;
          });
          const listEl = document.getElementById("messagesList");
          if (!listEl) return;
          const myId = getMyIdSafe();
          listEl.innerHTML = items
            .filter((m) => !m.deletedForEveryone)
            .map((m) => {
              const isMine = normPhoneSafe(m.senderId) === myId;
              const senderLabel = isMine ? "Moi" : escSafe(m.senderName || dispPhoneSafe(m.senderId));
              return `
                <div style="display:flex;justify-content:${isMine ? "flex-end" : "flex-start"};margin:6px 12px;">
                  <div style="max-width:80%;padding:8px 11px;border-radius:12px;background:${isMine ? "#dcf8c6" : "#fff"};border:1px solid #e5e7eb;">
                    <div style="font-size:11px;font-weight:700;color:#128c7e;margin-bottom:2px;">${senderLabel}</div>
                    <div style="font-size:14px;color:#111827;white-space:pre-wrap;">${escSafe(m.text || (m.type === "audio" ? "🎤 Message vocal" : ""))}</div>
                  </div>
                </div>
              `;
            })
            .join("");
        });
    }
  }

  function renderGroupsSectionInHome() {
    const messagesList = document.getElementById("messagesList");
    const composer = document.getElementById("chatComposer");
    const isChatOpen = composer && composer.style.display === "flex";
    if (!messagesList || isChatOpen) return;

    let grpBox = document.getElementById("amGroupsSection");
    if (!grpBox) {
      grpBox = document.createElement("div");
      grpBox.id = "amGroupsSection";
      grpBox.style.cssText = "padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#fafafa;";
      messagesList.appendChild(grpBox);
    }

    const rowsHtml = extState.groups.length
      ? extState.groups
          .map(
            (g) => `
          <div class="am-grp-item" data-gid="${escSafe(g.id)}" style="padding:8px 6px;border-top:1px solid #f3f4f6;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
            <span style="font-weight:600;font-size:14px;color:#111827;">👥 ${escSafe(g.name || "Groupe")}</span>
            <span style="font-size:12px;color:#6b7280;">${(g.members || []).length} membres</span>
          </div>
        `
          )
          .join("")
      : `<div style="font-size:12px;color:#6b7280;padding:4px 0;">Aucun groupe créé.</div>`;

    grpBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <span style="font-size:12px;font-weight:700;color:#374151;">Groupes (${extState.groups.length})</span>
        <button type="button" id="amCreateGroupBtn" style="padding:4px 9px;border:1px solid #128c7e;border-radius:7px;background:#fff;color:#128c7e;font-size:11px;font-weight:600;cursor:pointer;">+ Groupe</button>
      </div>
      ${rowsHtml}
    `;

    const createBtn = document.getElementById("amCreateGroupBtn");
    if (createBtn) createBtn.addEventListener("click", openCreateGroupModal);

    grpBox.querySelectorAll(".am-grp-item").forEach((el) => {
      el.addEventListener("click", () => {
        const g = extState.groups.find((x) => x.id === el.dataset.gid);
        if (g) openGroupChat(g);
      });
    });
  }

  // --- 3. ACCUSÉS DE RÉCEPTION / LECTURE & DERNIER MESSAGE ---
  function startReceiptsAndPreviewsListener() {
    const db = getDbSafe();
    const myId = getMyIdSafe();
    if (!db || !myId) return;
    if (extState.unsubAllRecentMsgs) extState.unsubAllRecentMsgs();

    extState.unsubAllRecentMsgs = db.collection("messages").onSnapshot((snap) => {
      const latestMap = new Map();
      snap.forEach((doc) => {
        const d = doc.data() || {};
        const participants = Array.isArray(d.participants) ? d.participants : [];
        const isInvolved =
          participants.includes(myId) ||
          normPhoneSafe(d.senderId) === myId ||
          normPhoneSafe(d.recipientId) === myId;
        if (!isInvolved || d.deletedForEveryone) return;

        const ts = d.createdAt?.toMillis ? d.createdAt.toMillis() : (Number(d.clientTs) || 0);
        const tid = d.threadId || "";
        if (tid) {
          const prev = latestMap.get(tid);
          if (!prev || ts >= prev.ts) {
            latestMap.set(tid, {
              ts,
              text: d.type === "audio" ? "🎤 Message vocal" : (d.text || ""),
              senderId: normPhoneSafe(d.senderId),
              read: Boolean(d.read || d.seen),
              delivered: Boolean(d.delivered || d.read || d.seen)
            });
          }
        }

        if (normPhoneSafe(d.recipientId) === myId && !d.delivered) {
          db.collection("messages").doc(doc.id).update({ delivered: true }).catch(() => {});
        }
      });

      extState.lastMessagesByThread = latestMap;
      enhancePeerRowsWithLastMessage();
      enhanceCurrentChatTicks();
    });
  }

  function enhanceCurrentChatTicks() {
    const core = getCoreSafe();
    const db = getDbSafe();
    const myId = getMyIdSafe();
    if (!core || core.state.activeView !== "chat" || !core.state.activeThreadId) return;

    if (db && myId) {
      db.collection("messages")
        .where("threadId", "==", core.state.activeThreadId)
        .where("recipientId", "==", myId)
        .get()
        .then((qs) => {
          qs.forEach((doc) => {
            const data = doc.data() || {};
            if (!data.read && !data.seen) {
              doc.ref.update({ read: true, seen: true, delivered: true }).catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }

  function enhancePeerRowsWithLastMessage() {
    const core = getCoreSafe();
    const myId = getMyIdSafe();
    if (!core || !myId) return;

    document.querySelectorAll(".am-peer-row").forEach((row) => {
      const peerId = normPhoneSafe(row.dataset.peerId);
      if (!peerId || typeof core.getDirectThreadId !== "function") return;
      const tid = core.getDirectThreadId(myId, peerId);
      const last = extState.lastMessagesByThread.get(tid);
      if (!last || !last.text) return;

      let subEl = row.querySelector(".am-last-msg-preview");
      if (!subEl) {
        subEl = document.createElement("div");
        subEl.className = "am-last-msg-preview";
        subEl.style.cssText = "font-size:12px;color:#4b5563;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
        const leftCol = row.firstElementChild;
        if (leftCol) leftCol.appendChild(subEl);
      }

      const tick = last.senderId === myId ? (last.read ? "✓✓ " : last.delivered ? "✓✓ " : "✓ ") : "";
      subEl.textContent = `${tick}${last.text}`;
      if (last.senderId === myId && last.read) {
        subEl.style.color = "#0284c7";
      } else {
        subEl.style.color = "#4b5563";
      }
    });
  }

  function injectProfileAvatarUploaderInTools() {
    const editBtn = document.getElementById("amEditProfileBtn");
    if (!editBtn || document.getElementById("amAvatarUploadWrap")) return;

    const wrap = document.createElement("div");
    wrap.id = "amAvatarUploadWrap";
    wrap.style.cssText = "padding:10px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;margin-bottom:4px;";
    wrap.innerHTML = `
      <label style="display:block;font-size:12px;font-weight:700;color:#374151;margin-bottom:6px;">Photo de profil</label>
      <input id="amAvatarFileInput" type="file" accept="image/*" style="width:100%;font-size:12px;" />
    `;
    editBtn.parentElement.insertBefore(wrap, editBtn);

    const fileInput = document.getElementById("amAvatarFileInput");
    if (fileInput) {
      fileInput.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (f) {
          await updateMyAvatar(f);
        }
      });
    }
  }

  function initPart4Extensions() {
    startStatusesListener();
    startGroupsListener();
    startReceiptsAndPreviewsListener();
    renderStatusesBarInHome();
    renderGroupsSectionInHome();
    enhancePeerRowsWithLastMessage();
    enhanceCurrentChatTicks();
    injectProfileAvatarUploaderInTools();
  }

  const obs4 = new MutationObserver(() => {
    renderStatusesBarInHome();
    renderGroupsSectionInHome();
    enhancePeerRowsWithLastMessage();
    enhanceCurrentChatTicks();
    injectProfileAvatarUploaderInTools();
  });
  obs4.observe(document.body, { childList: true, subtree: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initPart4Extensions, 200));
  } else {
    setTimeout(initPart4Extensions, 200);
  }
/* Africa Messenger — Réparation d'affichage et sécurité d'initialisation */
(() => {
  "use strict";

  function repairAfricaMessengerLayout() {
    try {
      const core = window.AfricaMessengerCore;
      const messagesList = document.getElementById("messagesList");
      const composer = document.getElementById("chatComposer");
      const bottomNav = document.getElementById("amBottomNav");
      const peerNameEl = document.getElementById("peerName");
      const peerStatusEl = document.getElementById("peerStatus");

      const hasActivePeer = Boolean(core && core.state && core.state.activeView === "chat" && core.state.activePeer);

      if (!hasActivePeer) {
        if (composer) composer.style.display = "none";
        if (bottomNav) bottomNav.style.display = "flex";
        if (peerNameEl && (!peerNameEl.textContent || peerNameEl.textContent.trim() === "")) {
          peerNameEl.textContent = "Africa Messenger";
        }
        if (peerStatusEl && (!peerStatusEl.textContent || peerStatusEl.textContent.trim() === "")) {
          peerStatusEl.textContent = "Discussions";
        }

        if (messagesList && messagesList.children.length === 0) {
          if (typeof window.amShowHomeView === "function") {
            window.amShowHomeView();
          } else {
            messagesList.innerHTML = `
              <div style="padding:20px;text-align:center;color:#374151;font-size:14px;">
                <div style="font-weight:700;margin-bottom:8px;">Africa Messenger prêt</div>
                <button type="button" onclick="location.reload()" style="padding:8px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;">
                  Actualiser l'affichage
                </button>
              </div>
            `;
          }
        }
      } else {
        if (composer) composer.style.display = "flex";
        if (bottomNav) bottomNav.style.display = "none";
      }
    } catch (err) {
      console.warn("Réparation layout :", err);
    }
  }

  window.addEventListener("error", () => {
    setTimeout(repairAfricaMessengerLayout, 150);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(repairAfricaMessengerLayout, 300);
      setTimeout(repairAfricaMessengerLayout, 1000);
    });
  } else {
    setTimeout(repairAfricaMessengerLayout, 300);
    setTimeout(repairAfricaMessengerLayout, 1000);
  }
})();
                
