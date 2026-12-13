(function initAfricaMessengerSuite() {
  "use strict";

  const INVITE_APP_URL =
    window.location && window.location.origin && window.location.origin.startsWith("http")
      ? window.location.origin + "/"
      : "https://africa-messenger21.vercel.app/";

  const INVITE_MSG =
    "Rejoignez Africa Messenger ! Discutez facilement avec vos proches, envoyez des messages, des vocaux et des fichiers : ";

  const KEYS = {
    accepted: "amAcceptedV4",
    lang: "amLangV4",
    session: "amSessionV4",
    contacts: "amContactsV4",
    groups: "amGroupsV4",
    calls: "amCallsV4",
    hidden: "amHiddenMsgsV4"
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
    chatFilter: "all",
    searchQuery: "",
    activePeerId: "",
    activePeerName: "",
    activePeerCountry: "",
    activeGroupId: "",
    activeGroupName: "",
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
    threadUnsub: null,
    alertsUnsub: null,
    usersUnsub: null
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

  function hasDb() {
    return typeof db !== "undefined" && db && typeof db.collection === "function";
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

  function getSession() {
    return readStore(KEYS.session, null);
  }

  function getMyId() {
    const s = getSession();
    return (s && s.phone) || "";
  }

  function getMyDisplayName() {
    const s = getSession();
    return (s && (s.username || s.name)) || "Utilisateur";
  }

  function getDirectThreadId(userA, userB) {
    const a = String(userA || "").trim();
    const b = String(userB || "").trim();
    if (!a || !b) return "";
    return [a, b].sort().join("__");
  }

  function getActiveThreadId() {
    if (state.activeGroupId) return "grp__" + state.activeGroupId;
    const me = getMyId();
    if (me && state.activePeerId) return getDirectThreadId(me, state.activePeerId);
    return "";
  }

  function getPersonalInviteLink() {
    const base = INVITE_APP_URL.split("?")[0];
    const me = getMyId();
    return me ? base + "?ref=" + encodeURIComponent(me) : base;
  }

  function copyTextToClipboard(text, btnEl, doneLabel) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).catch(function () {});
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch (e) {}
      ta.remove();
    }
    if (btnEl) {
      const prev = btnEl.textContent;
      btnEl.textContent = doneLabel || "Copié ✓";
      setTimeout(function () {
        btnEl.textContent = prev;
      }, 1300);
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

  function upsertContact(name, phone, country, sourceLabel) {
    const cleanP = cleanPhone(phone, (getSession() && getSession().countryCode) || "+229");
    if (!cleanP) return null;
    const cleanN = String(name || cleanP).trim();
    const list = readStore(KEYS.contacts, []);
    const idx = list.findIndex(function (c) {
      return c.phone === cleanP;
    });
    const entry = {
      id: cleanP,
      name: cleanN,
      phone: cleanP,
      country: country || (idx !== -1 ? list[idx].country : "") || "",
      source: sourceLabel || (idx !== -1 ? list[idx].source : "Africa Messenger")
    };
    if (idx !== -1) {
      list[idx] = Object.assign({}, list[idx], entry);
    } else {
      list.unshift(entry);
    }
    writeStore(KEYS.contacts, list.slice(0, 300));
    return entry;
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

  function syncActivity(kind) {
    if (!hasDb()) return;
    const me = getMyId();
    if (!me) return;
    db.collection("users")
      .doc(String(me))
      .set(
        {
          activity: kind || "",
          isTyping: kind === "typing",
          isRecordingVoice: kind === "recording_audio",
          online: true,
          lastSeen: Date.now()
        },
        { merge: true }
      )
      .catch(function () {});
  }

  function listenRegisteredUsers() {
    if (!hasDb() || state.usersUnsub) return;
    const me = getMyId();
    state.usersUnsub = db.collection("users").limit(100).onSnapshot(function (snap) {
      let changed = false;
      snap.forEach(function (doc) {
        const u = doc.data() || {};
        const p = cleanPhone(u.phone || doc.id, u.countryCode || "+229");
        if (!p || p === me) return;
        const label = (u.name || u.username || "").trim();
        if (label) {
          upsertContact(label, p, u.country || "", "Inscrit Africa Messenger");
          changed = true;
        }
      });
      if (changed && state.activeTab === "chats") {
        renderHomeScreen();
      }
    }, function () {});
  }

  function watchPeerStatus(peerId) {
    const { peerStatus } = getEls();
    if (state.activityUnsub) {
      state.activityUnsub();
      state.activityUnsub = null;
    }
    if (!peerId || !hasDb()) {
      if (peerStatus && !state.activeGroupId) peerStatus.textContent = "En ligne";
      return;
    }
    state.activityUnsub = db
      .collection("users")
      .doc(String(peerId))
      .onSnapshot(function (doc) {
        if (!doc || !doc.exists || !peerStatus || state.activeGroupId) return;
        const d = doc.data() || {};
        if (d.name || d.username) {
          upsertContact(d.name || d.username, peerId, d.country || "", "Inscrit Africa Messenger");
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
  }

  function isHiddenMessage(msgId) {
    if (!msgId) return false;
    const hidden = readStore(KEYS.hidden, []);
    return hidden.indexOf(String(msgId)) !== -1;
  }

  function hideMessageLocally(msgId, bubbleEl) {
    if (msgId) {
      const hidden = readStore(KEYS.hidden, []);
      if (hidden.indexOf(String(msgId)) === -1) {
        hidden.push(String(msgId));
        writeStore(KEYS.hidden, hidden.slice(-300));
      }
    }
    if (bubbleEl) bubbleEl.remove();
  }

  function buildLongPressMenu(isOutgoing, isVoice) {
    const menu = document.createElement("div");
    menu.className = "msg-actions";
    menu.style.cssText =
      "display:none;gap:6px;flex-wrap:wrap;margin-top:6px;padding:6px;border-radius:10px;background:#ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.16);z-index:12;";

    const replyBtn = document.createElement("button");
    replyBtn.type = "button";
    replyBtn.className = "msg-action-btn";
    replyBtn.dataset.action = "reply";
    replyBtn.textContent = "Répondre";
    menu.appendChild(replyBtn);

    if (isOutgoing && !isVoice) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "msg-action-btn";
      editBtn.dataset.action = "edit";
      editBtn.textContent = "Modifier";
      menu.appendChild(editBtn);
    }

    const maskBtn = document.createElement("button");
    maskBtn.type = "button";
    maskBtn.className = "msg-action-btn";
    maskBtn.dataset.action = "hide";
    maskBtn.textContent = "Masquer";
    menu.appendChild(maskBtn);

    if (isOutgoing) {
      const delAllBtn = document.createElement("button");
      delAllBtn.type = "button";
      delAllBtn.className = "msg-action-btn delete-btn";
      delAllBtn.dataset.action = "delete-all";
      delAllBtn.textContent = "Supprimer pour tous";
      menu.appendChild(delAllBtn);
    }

    return menu;
  }

  function createMessageBubble(data) {
    const opts = data || {};
    const me = getMyId();
    const isOutgoing = Boolean(me && opts.senderId === me) || opts.outgoing === true;
    const isVoice = Boolean(opts.audioUrl);

    const bubble = document.createElement("article");
    bubble.className = "msg-bubble " + (isOutgoing ? "outgoing" : "incoming");
    if (opts.id) bubble.dataset.msgId = String(opts.id);
    if (opts.senderName) bubble.dataset.senderName = opts.senderName;

    if (opts.replyTo && opts.replyTo.text) {
      const quote = document.createElement("div");
      quote.style.cssText =
        "border-left:3px solid #25d366;padding:4px 8px;margin-bottom:6px;background:rgba(0,0,0,0.06);border-radius:6px;font-size:12px;";
      quote.textContent = "↩ " + (opts.replyTo.author || "Message") + " : " + opts.replyTo.text;
      bubble.appendChild(quote);
    }

    if (opts.mediaType === "image" && opts.mediaData) {
      const img = document.createElement("img");
      img.src = opts.mediaData;
      img.alt = opts.mediaName || "Image";
      img.style.cssText = "display:block;width:100%;max-width:260px;border-radius:8px;margin-bottom:4px;";
      bubble.appendChild(img);
    } else if (opts.mediaType === "video" && opts.mediaData) {
      const vid = document.createElement("video");
      vid.controls = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      vid.src = opts.mediaData;
      vid.style.cssText = "display:block;width:100%;max-width:260px;border-radius:8px;margin-bottom:4px;";
      bubble.appendChild(vid);
    } else if (opts.mediaType === "file" && opts.mediaName) {
      const fBox = document.createElement("div");
      fBox.className = "msg-text";
      fBox.textContent = "📎 " + opts.mediaName;
      bubble.appendChild(fBox);
    }

    if (isVoice) {
      const vLbl = document.createElement("div");
      vLbl.className = "msg-text";
      vLbl.textContent = "🎤 Message vocal (" + formatDuration(opts.durationSec) + ")";
      bubble.appendChild(vLbl);

      const audio = document.createElement("audio");
      audio.className = "voice-player";
      audio.controls = true;
      audio.preload = "metadata";
      audio.setAttribute("playsinline", "");
      audio.src = opts.audioUrl;
      bubble.appendChild(audio);
    } else if (opts.text) {
      const txt = document.createElement("span");
      txt.className = "msg-text";
      linkifyElement(txt, opts.text);
      bubble.appendChild(txt);
    }

    const meta = document.createElement("span");
    meta.className = "msg-meta";
    meta.textContent =
      (opts.edited ? "Modifié • " : "") +
      (opts.time || formatTime(opts.createdAt)) +
      (isOutgoing ? " ✓✓" : "");
    bubble.appendChild(meta);
    bubble.appendChild(buildLongPressMenu(isOutgoing, isVoice));
    return bubble;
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
   function subscribeCurrentThreadMessages() {
    const { messagesList } = getEls();
    if (state.threadUnsub) {
      state.threadUnsub();
      state.threadUnsub = null;
    }
    if (messagesList) messagesList.innerHTML = "";

    const threadId = getActiveThreadId();
    if (!threadId || !hasDb()) return;

    state.threadUnsub = db
      .collection("messages")
      .where("threadId", "==", threadId)
      .onSnapshot(function (snap) {
        if (!messagesList) return;
        const items = [];
        snap.forEach(function (doc) {
          const d = doc.data() || {};
          if (d.deleted || isHiddenMessage(doc.id)) return;
          items.push(Object.assign({ id: doc.id }, d));
        });
        items.sort(function (a, b) {
          return Number(a.createdAt || 0) - Number(b.createdAt || 0);
        });

        messagesList.innerHTML = "";
        if (!items.length) {
          messagesList.innerHTML = `<div style="text-align:center;color:#667781;font-size:12px;margin-top:24px;">Démarrez la discussion en envoyant un message ou un vocal.</div>`;
          return;
        }
        items.forEach(function (it) {
          messagesList.appendChild(createMessageBubble(it));
        });
        scrollToBottom();
      }, function () {});
  }

  function openDirectChat(peerName, peerPhone, country) {
    const me = getMyId();
    const cleanP = cleanPhone(peerPhone, (getSession() && getSession().countryCode) || "+229");
    if (!cleanP) return;
    if (me && cleanP === me) {
      alert("Vous ne pouvez pas ouvrir une discussion avec votre propre numéro.");
      return;
    }

    const cleanN = String(peerName || cleanP).trim();
    upsertContact(cleanN, cleanP, country || "", "Africa Messenger");

    state.activeGroupId = "";
    state.activeGroupName = "";
    state.activePeerId = cleanP;
    state.activePeerName = cleanN;
    state.activePeerCountry = country || "";
    clearReplyOrEdit();

    const { peerName: nameEl, peerStatus: statusEl } = getEls();
    if (nameEl) nameEl.textContent = cleanN;
    if (statusEl) statusEl.textContent = cleanP;

    watchPeerStatus(cleanP);
    switchTab("chats");
    subscribeCurrentThreadMessages();
  }

  function handleSendText() {
    const { messageInput } = getEls();
    if (!messageInput) return;
    const text = messageInput.value.trim();
    if (!text) return;

    if (state.editingBubble) {
      const txtEl = state.editingBubble.querySelector(".msg-text");
      if (txtEl) linkifyElement(txtEl, text);
      if (state.editingMsgId && hasDb()) {
        db.collection("messages")
          .doc(String(state.editingMsgId))
          .set({ text: text, edited: true, updatedAt: Date.now() }, { merge: true })
          .catch(function () {});
      }
      const openMenu = state.editingBubble.querySelector(".msg-actions");
      if (openMenu) openMenu.style.display = "none";
      clearReplyOrEdit();
      return;
    }

    const me = getMyId();
    const threadId = getActiveThreadId();
    if (!me || !threadId) {
      alert("Choisissez un contact ou un groupe avant d'envoyer un message.");
      return;
    }

    const payload = {
      threadId: threadId,
      senderId: me,
      senderName: getMyDisplayName(),
      recipientId: state.activePeerId || "",
      groupId: state.activeGroupId || "",
      text: text,
      time: formatTime(),
      replyTo: state.replyTo,
      createdAt: Date.now()
    };

    if (hasDb()) {
      db.collection("messages").add(payload).catch(function () {});
    }

    syncActivity("");
    clearReplyOrEdit();
  }

  function pickAttachmentFile() {
    const me = getMyId();
    const threadId = getActiveThreadId();
    if (!me || !threadId) {
      alert("Ouvrez une discussion pour envoyer un fichier.");
      return;
    }

    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*,video/*,.pdf,.doc,.docx,.zip,.txt";
    inp.style.display = "none";
    inp.addEventListener("change", function () {
      const file = inp.files && inp.files[0];
      if (!file) return;
      if (file.size > 900 * 1024) {
        alert("Choisissez un fichier de moins de 900 Ko.");
        return;
      }
      const isImg = file.type.startsWith("image/");
      const isVid = file.type.startsWith("video/");
      const reader = new FileReader();
      reader.onload = function () {
        const payload = {
          threadId: threadId,
          senderId: me,
          senderName: getMyDisplayName(),
          recipientId: state.activePeerId || "",
          groupId: state.activeGroupId || "",
          text: isImg || isVid ? "" : "Fichier : " + file.name,
          mediaType: isImg ? "image" : isVid ? "video" : "file",
          mediaName: file.name,
          mediaData: isImg || isVid ? String(reader.result || "") : "",
          time: formatTime(),
          createdAt: Date.now()
        };
        if (hasDb()) db.collection("messages").add(payload).catch(function () {});
      };
      reader.readAsDataURL(file);
    });
    document.body.appendChild(inp);
    inp.click();
    setTimeout(function () {
      inp.remove();
    }, 3000);
  }

  async function toggleVoice() {
    const { voiceBtn } = getEls();
    if (!voiceBtn) return;

    const me = getMyId();
    const threadId = getActiveThreadId();
    if (!me || !threadId) {
      alert("Ouvrez une discussion pour envoyer un message vocal.");
      return;
    }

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
      alert("L'enregistrement vocal n'est pas disponible sur cet appareil.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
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
        const blob = new Blob(state.audioChunks, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = function () {
          const b64 = String(reader.result || "");
          if (b64.length > 900 * 1024) {
            alert("Enregistrement vocal trop long. Faites un vocal plus court.");
            return;
          }
          const payload = {
            threadId: threadId,
            senderId: me,
            senderName: getMyDisplayName(),
            recipientId: state.activePeerId || "",
            groupId: state.activeGroupId || "",
            audioUrl: b64,
            durationSec: dur,
            time: formatTime(),
            createdAt: Date.now()
          };
          if (hasDb()) db.collection("messages").add(payload).catch(function () {});
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
    } catch (err) {
      state.isRecording = false;
      voiceBtn.classList.remove("recording");
      voiceBtn.textContent = "🎤";
      syncActivity("");
      alert("Autorisez l'accès au micro.");
    }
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
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
      setTimeout(function () {
        ctx.close().catch(function () {});
      }, 300);
    } catch (e) {}
  }

  function notifyIncomingMessage(msg) {
    const senderName = msg.senderName || msg.senderId || "Nouveau message";
    const preview = msg.audioUrl
      ? "🎤 Message vocal"
      : msg.mediaName
      ? "📎 " + msg.mediaName
      : String(msg.text || "Nouveau message");

    playMessagePing();

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const n = new Notification("Africa Messenger — " + senderName, {
          body: preview,
          tag: "am-msg-" + (msg.id || Date.now())
        });
        n.onclick = function () {
          window.focus();
          if (msg.senderId) openDirectChat(senderName, msg.senderId, "");
        };
      } catch (e) {}
    }

    const old = document.getElementById("amMsgToast");
    if (old) old.remove();

    const toast = document.createElement("div");
    toast.id = "amMsgToast";
    toast.style.cssText =
      "position:fixed;top:64px;left:12px;right:12px;z-index:10045;background:#111b21;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;cursor:pointer;";
    toast.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div style="font-weight:700;color:#25d366;">${senderName}</div>
        <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${preview}</div>
      </div>
      <span style="font-size:11px;font-weight:700;background:#128c7e;padding:4px 8px;border-radius:10px;">Ouvrir</span>
    `;
    toast.addEventListener("click", function () {
      toast.remove();
      if (msg.senderId) openDirectChat(senderName, msg.senderId, "");
    });
    document.body.appendChild(toast);
    setTimeout(function () {
      if (toast && toast.parentNode) toast.remove();
    }, 4000);
  }

  function listenIncomingAlerts() {
    if (!hasDb() || state.alertsUnsub) return;
    const startup = Date.now();
    state.alertsUnsub = db.collection("messages").onSnapshot(function (snap) {
      const me = getMyId();
      const activeThread = getActiveThreadId();
      snap.docChanges().forEach(function (chg) {
        if (chg.type !== "added") return;
        const d = chg.doc.data() || {};
        if (Number(d.createdAt || 0) < startup - 2000) return;
        if (me && d.senderId === me) return;
        if (d.recipientId && d.recipientId !== me) return;
        if (d.threadId && d.threadId === activeThread && state.activeTab === "chats") {
          playMessagePing();
          return;
        }
        notifyIncomingMessage(Object.assign({ id: chg.doc.id }, d));
      });
    }, function () {});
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
    if (hasDb()) db.collection("calls").doc(item.id).set(item, { merge: true }).catch(function () {});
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

  function endCallOverlay() {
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

  function cleanupWebRtc() {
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

  function hangupCall(markMissedIfUnanswered) {
    if (markMissedIfUnanswered && !rtcState.answered && rtcState.peerId) {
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
        .set({ status: rtcState.answered ? "ended" : "missed", endedAt: Date.now() }, { merge: true })
        .catch(function () {});
    }
    cleanupWebRtc();
    endCallOverlay();
    rtcState.callDocId = "";
    rtcState.answered = false;
  }

  function applyVideoFramesLayout() {
    const mainVid = document.getElementById("amMainCallVideo");
    const pipVid = document.getElementById("amPipCallVideo");
    const pipBox = document.getElementById("amPipCallBox");
    const expandBtn = document.getElementById("amExpandPipBtn");
    if (!mainVid || !pipBox || !expandBtn) return;

    if (!rtcState.isExpanded) {
      pipBox.style.cssText =
        "position:fixed;top:76px;right:14px;width:126px;height:172px;border-radius:14px;overflow:hidden;border:2px solid #25d366;background:#111b21;box-shadow:0 8px 22px rgba(0,0,0,0.45);z-index:4;transition:all 0.22s ease;";
      expandBtn.textContent = "Élargir";
      if (rtcState.remoteStream) {
        mainVid.srcObject = rtcState.remoteStream;
        mainVid.muted = false;
        if (pipVid) {
          pipVid.srcObject = state.activeCallStream || null;
          pipVid.muted = true;
        }
      } else {
        mainVid.srcObject = state.activeCallStream || null;
        mainVid.muted = true;
      }
    } else {
      pipBox.style.cssText =
        "position:fixed;top:64px;left:12px;right:12px;bottom:86px;width:auto;height:auto;border-radius:16px;overflow:hidden;border:2px solid #25d366;background:#111b21;box-shadow:0 10px 28px rgba(0,0,0,0.65);z-index:4;transition:all 0.22s ease;";
      expandBtn.textContent = "Réduire";
      if (pipVid && state.activeCallStream) {
        pipVid.srcObject = state.activeCallStream;
        pipVid.muted = true;
      }
      if (rtcState.remoteStream) {
        mainVid.srcObject = rtcState.remoteStream;
        mainVid.muted = false;
      }
    }
  }

  function mountCallStage(targetTitle, withVideo, localStream) {
    endCallOverlay();
    state.activeCallStream = localStream;
    rtcState.isExpanded = false;

    const ov = document.createElement("div");
    ov.id = "amFullscreenCallOverlay";
    ov.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100dvh;z-index:10065;background:#0b141a;color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:16px;overflow:hidden;";

    if (withVideo) {
      const mainVideo = document.createElement("video");
      mainVideo.id = "amMainCallVideo";
      mainVideo.autoplay = true;
      mainVideo.playsInline = true;
      mainVideo.muted = true;
      mainVideo.srcObject = localStream;
      mainVideo.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;";

      const pipBox = document.createElement("div");
      pipBox.id = "amPipCallBox";
      pipBox.style.cssText =
        "position:fixed;top:76px;right:14px;width:126px;height:172px;border-radius:14px;overflow:hidden;border:2px solid #25d366;background:#111b21;box-shadow:0 8px 22px rgba(0,0,0,0.45);z-index:4;transition:all 0.22s ease;";

      const pipVideo = document.createElement("video");
      pipVideo.id = "amPipCallVideo";
      pipVideo.autoplay = true;
      pipVideo.playsInline = true;
      pipVideo.muted = true;
      pipVideo.srcObject = localStream;
      pipVideo.style.cssText = "width:100%;height:100%;object-fit:cover;";

      const pipLabel = document.createElement("div");
      pipLabel.textContent = targetTitle;
      pipLabel.style.cssText =
        "position:absolute;bottom:28px;left:6px;right:6px;font-size:11px;font-weight:700;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,0.85);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;";

      const expandBtn = document.createElement("button");
      expandBtn.id = "amExpandPipBtn";
      expandBtn.type = "button";
      expandBtn.textContent = "Élargir";
      expandBtn.style.cssText =
        "position:absolute;bottom:4px;right:4px;padding:3px 7px;border:none;border-radius:8px;background:rgba(11,20,26,0.84);color:#25d366;font-size:10px;font-weight:700;cursor:pointer;z-index:5;";

      function flipExpand(ev) {
        if (ev) ev.stopPropagation();
        rtcState.isExpanded = !rtcState.isExpanded;
        applyVideoFramesLayout();
      }

      expandBtn.addEventListener("click", flipExpand);
      pipBox.addEventListener("click", function () {
        flipExpand();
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
    top.style.cssText =
      "position:relative;z-index:3;text-align:center;padding-top:12px;text-shadow:0 1px 6px rgba(0,0,0,0.8);";
    top.innerHTML = `
      <div style="font-size:21px;font-weight:700;">${targetTitle}</div>
      <div id="amCallSubStatus" style="font-size:13px;opacity:0.92;margin-top:4px;">Appel ${withVideo ? "vidéo" : "audio"}... Sonnerie active</div>
    `;

    const bottom = document.createElement("div");
    bottom.style.cssText =
      "position:relative;z-index:5;display:flex;justify-content:center;gap:18px;padding-bottom:14px;";

    const hang = document.createElement("button");
    hang.type = "button";
    hang.textContent = "Raccrocher";
    hang.style.cssText =
      "background:#d93025;color:#fff;border:none;padding:14px 26px;border-radius:999px;font-size:15px;font-weight:700;cursor:pointer;";
    hang.addEventListener("click", function () {
      hangupCall(true);
    });

    bottom.appendChild(hang);
    ov.appendChild(top);
    ov.appendChild(bottom);
    document.body.appendChild(ov);
    startRing();
  }

  function attachRemoteStream(remoteStream, withVideo) {
    rtcState.remoteStream = remoteStream;
    const sub = document.getElementById("amCallSubStatus");
    if (sub) sub.textContent = "En ligne • Appel " + (withVideo ? "vidéo" : "audio") + " connecté";
    stopRing();

    if (withVideo) {
      applyVideoFramesLayout();
    } else {
      const aud = document.getElementById("amRemoteAudioEl");
      if (aud) {
        aud.srcObject = remoteStream;
        aud.muted = false;
      }
    }
  }

  function setupPeerConnection(callDocRef, isCaller, localStream, withVideo) {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    rtcState.pc = pc;

    localStream.getTracks().forEach(function (track) {
      pc.addTrack(track, localStream);
    });

    const remoteStream = new MediaStream();
    pc.ontrack = function (ev) {
      const targetStream = (ev.streams && ev.streams[0]) || remoteStream;
      if (!ev.streams || !ev.streams.length) targetStream.addTrack(ev.track);
      attachRemoteStream(targetStream, withVideo);
    };

    const localCands = callDocRef.collection(isCaller ? "callerCandidates" : "calleeCandidates");
    const remoteCands = callDocRef.collection(isCaller ? "calleeCandidates" : "callerCandidates");

    pc.onicecandidate = function (ev) {
      if (ev.candidate) localCands.add(ev.candidate.toJSON()).catch(function () {});
    };

    rtcState.candUnsub = remoteCands.onSnapshot(function (snap) {
      snap.docChanges().forEach(function (chg) {
        if (chg.type === "added") {
          pc.addIceCandidate(new RTCIceCandidate(chg.doc.data())).catch(function () {});
        }
      });
    }, function () {});

    return pc;
  }

  async function startWebRtcCall(withVideo) {
    if (!state.activePeerId) {
      alert("Ouvrez la discussion avec la personne à appeler.");
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Les appels ne sont pas pris en charge sur cet appareil.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: withVideo ? { facingMode: "user" } : false
      });

      const targetTitle = state.activePeerName || state.activePeerId;
      const me = getMyId() || "utilisateur";

      rtcState.callType = withVideo ? "video" : "audio";
      rtcState.peerId = state.activePeerId;
      rtcState.peerName = targetTitle;
      rtcState.direction = "outgoing";
      rtcState.answered = false;

      mountCallStage(targetTitle, Boolean(withVideo), stream);
      if (!hasDb()) return;

      const callDocRef = db.collection("callSignals").doc();
      rtcState.callDocId = callDocRef.id;
      const pc = setupPeerConnection(callDocRef, true, stream, Boolean(withVideo));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await callDocRef.set({
        fromId: me,
        fromName: getMyDisplayName(),
        toId: state.activePeerId,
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
          hangupCall(d.status === "missed");
        }
      }, function () {});
    } catch (e) {
      alert("Autorisez l'accès au micro et à la caméra pour appeler.");
    }
  }

  async function acceptIncomingCall(callDocId, data) {
    const old = document.getElementById("amIncomingCallModal");
    if (old) old.remove();

    const withVideo = data.callType === "video";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: withVideo ? { facingMode: "user" } : false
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
      const pc = setupPeerConnection(callDocRef, false, stream, withVideo);

      if (data.offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        await callDocRef.set(
          { status: "answered", answer: { type: ans.type, sdp: ans.sdp }, answeredAt: Date.now() },
          { merge: true }
        );
      }

      rtcState.callUnsub = callDocRef.onSnapshot(function (snap) {
        if (!snap || !snap.exists) return;
        const d = snap.data() || {};
        if (d.status === "ended" || d.status === "missed") hangupCall(false);
      }, function () {});
    } catch (e) {
      alert("Impossible d'accéder au micro ou à la caméra.");
    }
  }

  function declineIncomingCall(callDocId, data) {
    const old = document.getElementById("amIncomingCallModal");
    if (old) old.remove();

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

  function showIncomingCallModal(callDocId, data) {
    if (document.getElementById("amIncomingCallModal")) return;
    const modal = document.createElement("div");
    modal.id = "amIncomingCallModal";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:10070;background:rgba(11,20,26,0.88);color:#fff;display:flex;align-items:center;justify-content:center;padding:18px;";

    const kind = data.callType === "video" ? "📹 Appel vidéo entrant" : "📞 Appel audio entrant";
    modal.innerHTML = `
      <div style="width:100%;max-width:340px;background:#111b21;border-radius:20px;padding:22px;text-align:center;">
        <div style="font-size:13px;color:#25d366;font-weight:700;margin-bottom:6px;">${kind}</div>
        <div style="font-size:21px;font-weight:700;margin-bottom:4px;">${data.fromName || data.fromId || "Contact"}</div>
        <div style="font-size:12px;color:#aebac1;margin-bottom:18px;">${data.fromId || ""}</div>
        <div style="display:flex;gap:14px;justify-content:center;">
          <button type="button" id="amDeclineBtn" style="padding:12px 20px;border:none;border-radius:999px;background:#d93025;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Refuser</button>
          <button type="button" id="amAcceptBtn" style="padding:12px 20px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-size:14px;font-weight:700;cursor:pointer;">Décrocher</button>
        </div>
      </div>
    `;
    modal.querySelector("#amDeclineBtn").addEventListener("click", function () {
      declineIncomingCall(callDocId, data);
    });
    modal.querySelector("#amAcceptBtn").addEventListener("click", function () {
      acceptIncomingCall(callDocId, data);
    });
    document.body.appendChild(modal);
  }

  function initCallSignaling() {
    if (!hasDb() || rtcState.incomingUnsub) return;
    const startup = Date.now();
    rtcState.incomingUnsub = db.collection("callSignals").onSnapshot(function (snap) {
      const me = getMyId();
      snap.docChanges().forEach(function (chg) {
        if (chg.type !== "added" && chg.type !== "modified") return;
        const d = chg.doc.data() || {};
        if (!me || d.toId !== me) return;
        if (Number(d.createdAt || 0) < startup - 4000) return;

        if (d.status === "ringing") {
          showIncomingCallModal(chg.doc.id, d);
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

  function openCallMenuMask() {
    openModal("Appel", function (body, _a, close) {
      [
        { label: "📞 Appel vocal", fn: function () { startWebRtcCall(false); } },
        { label: "📹 Appel vidéo", fn: function () { startWebRtcCall(true); } },
        {
          label: "🔗 Envoyer le lien d'appel",
          fn: function () {
            const { messageInput } = getEls();
            if (messageInput) {
              messageInput.value = INVITE_MSG + getPersonalInviteLink();
              syncComposerButtons();
            }
          }
        }
      ].forEach(function (item) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = item.label;
        b.style.cssText =
          "display:block;width:100%;text-align:left;padding:11px 12px;margin-bottom:8px;border-radius:10px;border:1px solid #e9edef;background:#f8f9fa;color:#111b21;font-size:14px;font-weight:700;cursor:pointer;";
        b.addEventListener("click", function () {
          close();
          item.fn();
        });
        body.appendChild(b);
      });
    });
  }

  function openContactProfileMask() {
    const name = state.activePeerName || "Contact";
    const phone = state.activePeerId || "";
    const country = state.activePeerCountry || "";

    openModal(name, function (body, _a, close) {
      body.innerHTML = `
        <div style="text-align:center;padding:8px 0 14px;border-bottom:1px solid #f0f2f5;margin-bottom:12px;">
          <div style="font-size:18px;font-weight:700;color:#111b21;">${name}</div>
          <div style="font-size:13px;color:#667781;margin-top:2px;">${phone} ${country ? "• " + country : ""}</div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <button type="button" id="amProfVoice" style="flex:1;padding:9px;border:none;border-radius:10px;background:#e7f8ee;color:#075e54;font-weight:700;cursor:pointer;">📞 Voix</button>
          <button type="button" id="amProfVideo" style="flex:1;padding:9px;border:none;border-radius:10px;background:#e7f8ee;color:#075e54;font-weight:700;cursor:pointer;">📹 Vidéo</button>
          <button type="button" id="amProfShare" style="flex:1;padding:9px;border:none;border-radius:10px;background:#f0f2f5;color:#111b21;font-weight:700;cursor:pointer;">🔗 Partager</button>
        </div>
        <button type="button" id="amProfEdit" style="display:block;width:100%;text-align:left;padding:10px 12px;margin-bottom:8px;border-radius:10px;border:1px solid #e9edef;background:#fff;font-weight:600;cursor:pointer;">✏️ Modifier le nom</button>
        <button type="button" id="amProfInvite" style="display:block;width:100%;text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #e9edef;background:#fff;font-weight:600;cursor:pointer;">📋 Copier le lien d'invitation</button>
      `;

      body.querySelector("#amProfVoice").addEventListener("click", function () {
        close();
        startWebRtcCall(false);
      });
      body.querySelector("#amProfVideo").addEventListener("click", function () {
        close();
        startWebRtcCall(true);
      });
      body.querySelector("#amProfShare").addEventListener("click", function (ev) {
        copyTextToClipboard(INVITE_MSG + getPersonalInviteLink(), ev.currentTarget, "Copié ✓");
      });
      body.querySelector("#amProfInvite").addEventListener("click", function (ev) {
        copyTextToClipboard(getPersonalInviteLink(), ev.currentTarget, "Lien copié ✓");
      });
      body.querySelector("#amProfEdit").addEventListener("click", function () {
        const nextName = window.prompt("Nouveau nom pour ce contact :", name);
        if (nextName && nextName.trim() && phone) {
          upsertContact(nextName.trim(), phone, country, "Africa Messenger");
          state.activePeerName = nextName.trim();
          const { peerName } = getEls();
          if (peerName) peerName.textContent = nextName.trim();
          close();
          renderHomeScreen();
        }
      });
    });
  }

  function openNewContactModal() {
    const sess = getSession() || {};
    const countryOpts = COUNTRIES.map(function (c) {
      const sel = (sess.country || "Bénin") === c.name ? "selected" : "";
      return `<option value="${c.name}" data-code="${c.code}" ${sel}>${c.name} (${c.code})</option>`;
    }).join("");

    openModal("Nouveau contact", function (body, actions, close) {
      body.innerHTML = `
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Nom du contact</label>
        <input id="amNcName" type="text" placeholder="Ex. La Grâce Divine"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />

        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Pays</label>
        <select id="amNcCountry"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;">
          ${countryOpts}
        </select>

        <div style="display:flex;gap:8px;">
          <div style="width:86px;flex-shrink:0;">
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Indicatif</label>
            <input id="amNcCode" type="text" value="${sess.countryCode || "+229"}"
              style="width:100%;padding:10px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
          </div>
          <div style="flex:1;">
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Numéro de téléphone</label>
            <input id="amNcPhone" type="tel" placeholder="Ex. 97 93 49 42"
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

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Discuter";
      btn.style.cssText =
        "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
      btn.addEventListener("click", function () {
        const nVal = (body.querySelector("#amNcName").value || "").trim();
        const cVal = (body.querySelector("#amNcCountry").value || "").trim();
        const codeVal = (body.querySelector("#amNcCode").value || "+229").trim();
        const rawP = (body.querySelector("#amNcPhone").value || "").trim();
        const fullP = cleanPhone(rawP, codeVal);
        if (!fullP) return;
        close();
        openDirectChat(nVal || fullP, fullP, cVal);
      });
      actions.appendChild(btn);
    });
  }

  function ensureScreenBox() {
    const { chatMain } = getEls();
    if (!chatMain) return null;
    let box = document.getElementById("amScreenView");
    if (!box) {
      box = document.createElement("div");
      box.id = "amScreenView";
      box.style.cssText = "display:none;padding:10px;background:#ffffff;min-height:100%;";
      chatMain.appendChild(box);
    }
    return box;
  }

  function renderHomeScreen() {
    const box = ensureScreenBox();
    if (!box) return;
    const contacts = readStore(KEYS.contacts, []).filter(function (c) {
      const q = (state.searchQuery || "").toLowerCase();
      return (
        !q ||
        (c.name || "").toLowerCase().indexOf(q) !== -1 ||
        (c.phone || "").toLowerCase().indexOf(q) !== -1
      );
    });

    const rowsHtml = contacts.length
      ? contacts
          .map(function (c, i) {
            const activeBadge = state.activePeerId === c.phone ? " • Ouverte" : "";
            return `
            <div data-pick-ct="${i}" style="display:flex;align-items:center;justify-content:space-between;padding:11px 6px;border-bottom:1px solid #f0f2f5;cursor:pointer;">
              <div style="min-width:0;flex:1;">
                <div style="font-size:15px;font-weight:700;color:#111b21;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.name || c.phone}</div>
                <div style="font-size:12px;color:#667781;">${c.phone}${activeBadge}</div>
              </div>
              <span style="font-size:12px;font-weight:700;color:#128c7e;">Discuter</span>
            </div>
          `;
          })
          .join("")
      : `<div style="font-size:13px;color:#667781;padding:14px 6px;">Aucun contact enregistré. Cliquez sur « + Nouveau contact » pour démarrer.</div>`;

    box.innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input id="amHomeSearch" type="search" value="${state.searchQuery}" placeholder="Rechercher..."
          style="flex:1;padding:8px 12px;border:1px solid #d1d7db;border-radius:999px;font-size:13px;" />
        <button type="button" id="amHomeNewCt" style="padding:8px 14px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-weight:700;font-size:12px;cursor:pointer;">+ Contact</button>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 10px;background:#f0f2f5;border-radius:10px;margin-bottom:8px;">
        <span style="font-size:12px;color:#111b21;">Lien d'invitation</span>
        <button type="button" id="amHomeCopyLink" style="padding:5px 10px;border:none;border-radius:10px;background:#128c7e;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Copier le lien</button>
      </div>
      ${rowsHtml}
    `;

    const sInp = box.querySelector("#amHomeSearch");
    if (sInp) {
      sInp.addEventListener("input", function () {
        state.searchQuery = sInp.value.trim();
        renderHomeScreen();
      });
    }
    box.querySelector("#amHomeNewCt").addEventListener("click", openNewContactModal);
    box.querySelector("#amHomeCopyLink").addEventListener("click", function (ev) {
      copyTextToClipboard(INVITE_MSG + getPersonalInviteLink(), ev.currentTarget, "Copié ✓");
    });
    box.querySelectorAll("[data-pick-ct]").forEach(function (el) {
      el.addEventListener("click", function () {
        const c = contacts[Number(el.dataset.pickCt)];
        if (c) openDirectChat(c.name, c.phone, c.country || "");
      });
    });
  }

  function renderSecondaryScreen(tabName) {
    const box = ensureScreenBox();
    if (!box) return;
    box.style.display = "block";
    const sess = getSession() || {};

    if (tabName === "contacts") {
      renderHomeScreen();
    } else if (tabName === "calls") {
      const missed = readStore(KEYS.calls, []);
      const rows = missed.length
        ? missed
            .map(function (m) {
              const kind = m.callType === "video" ? "Appel vidéo" : "Appel audio";
              return `
              <div style="padding:10px 6px;border-bottom:1px solid #f0f2f5;">
                <div style="font-size:14px;font-weight:700;">${m.peerName}</div>
                <div style="font-size:12px;color:#d93025;">${kind} • ${formatTime(m.createdAt)}</div>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;padding:12px 6px;">Aucun appel récent. Ouvrez un contact pour lancer un appel audio ou vidéo.</div>`;
      box.innerHTML = `<div style="font-size:14px;font-weight:700;margin-bottom:8px;">Appels</div>${rows}`;
    } else if (tabName === "tools") {
      box.innerHTML = `
        <div style="padding:12px;border:1px solid #e9edef;border-radius:12px;margin-bottom:10px;">
          <div style="font-size:15px;font-weight:700;">${sess.name || "Utilisateur"}${sess.username ? " (" + sess.username + ")" : ""}</div>
          <div style="font-size:12px;color:#667781;margin-top:2px;">${sess.phone || ""} • ${sess.country || ""}</div>
        </div>
        <button type="button" id="amOptInvite" style="display:block;width:100%;text-align:left;padding:11px 12px;margin-bottom:8px;border:none;border-radius:10px;background:#e7f8ee;color:#075e54;font-weight:700;font-size:13px;cursor:pointer;">🔗 Copier le lien d'invitation</button>
        <button type="button" id="amOptLogout" style="display:block;width:100%;text-align:left;padding:11px 12px;border:none;border-radius:10px;background:#fdecea;color:#d93025;font-weight:700;font-size:13px;cursor:pointer;">🚪 Se déconnecter</button>
      `;
      box.querySelector("#amOptInvite").addEventListener("click", function (ev) {
        copyTextToClipboard(INVITE_MSG + getPersonalInviteLink(), ev.currentTarget, "Copié ✓");
      });
      box.querySelector("#amOptLogout").addEventListener("click", logoutSession);
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    const { messagesList } = getEls();
    const composer = document.getElementById("chatComposer");
    const box = ensureScreenBox();

    document.querySelectorAll("#amBottomNav .am-nav-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });

    if (tabName === "chats" && state.activePeerId) {
      if (box) box.style.display = "none";
      if (messagesList) messagesList.style.display = "";
      if (composer) composer.style.display = "";
    } else {
      if (messagesList) messagesList.style.display = "none";
      if (composer) composer.style.display = "none";
      renderSecondaryScreen(tabName === "chats" ? "contacts" : tabName);
    }
  }

  function logoutSession() {
    if (!window.confirm("Voulez-vous vous déconnecter ?")) return;
    if (state.threadUnsub) {
      state.threadUnsub();
      state.threadUnsub = null;
    }
    state.activePeerId = "";
    state.activePeerName = "";
    state.activeGroupId = "";
    state.activeGroupName = "";
    clearReplyOrEdit();
    localStorage.removeItem(KEYS.session);
    mountOnboardingIfNeeded();
  }

  function mountOnboardingIfNeeded() {
    const existing = document.getElementById("amOnboardingLayer");
    if (existing) existing.remove();

    const accepted = localStorage.getItem(KEYS.accepted) === "1";
    const sess = getSession();

    if (accepted && sess && sess.phone && sess.name && sess.country && sess.pin) {
      syncUserDoc(sess);
      const { peerName, peerStatus } = getEls();
      if (!state.activePeerId) {
        if (peerName) peerName.textContent = "Africa Messenger";
        if (peerStatus) peerStatus.textContent = sess.phone + " • " + sess.country;
      }
      switchTab("contacts");
      return;
    }

    const layer = document.createElement("div");
    layer.id = "amOnboardingLayer";
    layer.style.cssText =
      "position:fixed;inset:0;z-index:10060;background:#0b141a;color:#fff;display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;";

    const card = document.createElement("div");
    card.style.cssText =
      "width:100%;max-width:410px;background:#111b21;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:22px;";

    function renderWelcome() {
      const savedLang = localStorage.getItem(KEYS.lang) || "fr";
      card.innerHTML = `
        <div style="text-align:center;margin-bottom:18px;">
          <h2 style="margin:0 0 8px;font-size:22px;">Bienvenue sur Africa Messenger</h2>
          <p style="margin:0 0 14px;font-size:13px;color:#aebac1;line-height:1.45;">
            Consultez nos <span style="color:#25d366;font-weight:600;">Politiques de confidentialité</span> et acceptez nos <span style="color:#25d366;font-weight:600;">Conditions d'utilisation</span>.
          </p>
          <select id="amLangSel" style="padding:8px 14px;border-radius:999px;background:#202c33;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:13px;">
            <option value="fr" ${savedLang === "fr" ? "selected" : ""}>🌐 Français</option>
            <option value="en" ${savedLang === "en" ? "selected" : ""}>🌐 English</option>
            <option value="de" ${savedLang === "de" ? "selected" : ""}>🌐 Deutsch</option>
          </select>
        </div>
        <button type="button" id="amAcceptBtn" style="width:100%;padding:13px 16px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-size:15px;font-weight:700;cursor:pointer;">Accepter et continuer</button>
      `;
      card.querySelector("#amLangSel").addEventListener("change", function (ev) {
        localStorage.setItem(KEYS.lang, ev.target.value);
      });
      card.querySelector("#amAcceptBtn").addEventListener("click", function () {
        localStorage.setItem(KEYS.accepted, "1");
        renderReg();
      });
    }

    function renderReg() {
      const prev = sess || {};
      const opts = COUNTRIES.map(function (c) {
        const sel = (prev.country || "Bénin") === c.name ? "selected" : "";
        return `<option value="${c.name}" data-code="${c.code}" ${sel}>${c.name} (${c.code})</option>`;
      }).join("");

      card.innerHTML = `
        <h2 style="margin:0 0 4px;font-size:19px;">Inscription & Sécurité PIN</h2>
        <p style="margin:0 0 14px;font-size:12px;color:#aebac1;">Pays, identité/numéro et PIN sont obligatoires. Le nom d'utilisateur est facultatif.</p>

        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Identité / Nom (obligatoire)</label>
        <input id="amRegName" type="text" placeholder="Ex. SAAGUI Alphonse" value="${prev.name || ""}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;" />

        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Nom d'utilisateur (facultatif)</label>
        <input id="amRegUser" type="text" placeholder="Ex. @alphonse (optionnel)" value="${prev.username || ""}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;" />

        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Pays & Indicatif (obligatoire)</label>
        <select id="amRegCountry" style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;">
          ${opts}
        </select>

        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <div style="width:88px;flex-shrink:0;">
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Indicatif</label>
            <input id="amRegCode" type="text" value="${prev.countryCode || "+229"}"
              style="width:100%;padding:10px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;" />
          </div>
          <div style="flex:1;">
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Numéro de téléphone (obligatoire)</label>
            <input id="amRegPhone" type="tel" placeholder="Ex. 0191457371" value="${prev.localPhone || ""}"
              style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;" />
          </div>
        </div>

        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Code PIN (obligatoire, 4 à 8 chiffres)</label>
        <input id="amRegPin" type="password" inputmode="numeric" maxlength="8" placeholder="Ex. 1234" value="${prev.pin || ""}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #2a3942;background:#202c33;color:#fff;font-size:14px;margin-bottom:10px;" />

        <div id="amRegErr" style="color:#ff6b6b;font-size:12px;min-height:16px;margin-bottom:8px;"></div>

        <button type="button" id="amRegSaveBtn" style="width:100%;padding:12px 16px;border:none;border-radius:999px;background:#25d366;color:#0b141a;font-size:15px;font-weight:700;cursor:pointer;">Confirmer et ouvrir Africa Messenger</button>
      `;

      const cSel = card.querySelector("#amRegCountry");
      const cCode = card.querySelector("#amRegCode");
      if (cSel && cCode) {
        cSel.addEventListener("change", function () {
          const opt = cSel.options[cSel.selectedIndex];
          if (opt && opt.dataset.code) cCode.value = opt.dataset.code;
        });
      }

      card.querySelector("#amRegSaveBtn").addEventListener("click", function () {
        const nameVal = (card.querySelector("#amRegName").value || "").trim();
        const userVal = (card.querySelector("#amRegUser").value || "").trim();
        const countryVal = (card.querySelector("#amRegCountry").value || "").trim();
        const codeVal = (card.querySelector("#amRegCode").value || "").trim();
        const localVal = (card.querySelector("#amRegPhone").value || "").replace(/\s+/g, "").trim();
        const pinVal = (card.querySelector("#amRegPin").value || "").trim();
        const errEl = card.querySelector("#amRegErr");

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
        const sessObj = {
          name: nameVal,
          username: userVal,
          country: countryVal,
          countryCode: codeVal.startsWith("+") ? codeVal : "+" + codeVal,
          localPhone: localVal,
          phone: fullPhone,
          pin: pinVal,
          createdAt: Date.now()
        };

        state.activePeerId = "";
        state.activePeerName = "";
        state.activeGroupId = "";
        state.activeGroupName = "";
        clearReplyOrEdit();

        writeStore(KEYS.session, sessObj);
        syncUserDoc(sessObj);
        layer.remove();
        switchTab("contacts");
      });
    }

    if (accepted) renderReg();
    else renderWelcome();

    layer.appendChild(card);
    document.body.appendChild(layer);
  }

  function mountHeaderAndNav() {
    const { headerActions, app } = getEls();

    if (headerActions && !headerActions.dataset.amReady) {
      headerActions.dataset.amReady = "1";
      [
        { label: "📞", title: "Appeler", fn: openCallMenuMask },
        { label: "⋮", title: "Infos contact", fn: openContactProfileMask }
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

    const host = app || document.body;
    if (!document.getElementById("amBottomNav")) {
      const nav = document.createElement("nav");
      nav.id = "amBottomNav";
      nav.setAttribute("aria-label", "Navigation");
      nav.innerHTML = `
        <button type="button" class="am-nav-btn active" data-tab="chats"><span>💬</span><span>Discussions</span></button>
        <button type="button" class="am-nav-btn" data-tab="calls"><span>📞</span><span>Appels</span></button>
        <button type="button" class="am-nav-btn" data-tab="contacts"><span>📇</span><span>Contacts</span></button>
        <button type="button" class="am-nav-btn" data-tab="tools"><span>⚙️</span><span>Outils</span></button>
      `;
      host.appendChild(nav);
      nav.querySelectorAll(".am-nav-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          switchTab(btn.dataset.tab);
        });
      });
    }
  }

  function openBubbleMenu(bubble) {
    document.querySelectorAll(".msg-bubble .msg-actions").forEach(function (m) {
      m.style.display = "none";
    });
    const menu = bubble && bubble.querySelector(".msg-actions");
    if (menu) menu.style.display = "flex";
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
        }, 1600);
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
    if (attachBtn) attachBtn.addEventListener("click", pickAttachmentFile);
    if (cancelReplyBtn) cancelReplyBtn.addEventListener("click", clearReplyOrEdit);

    document.addEventListener("touchstart", function (ev) {
      const bubble = ev.target && ev.target.closest(".msg-bubble");
      if (!bubble) return;
      clearTimeout(state.longPressTimer);
      state.longPressTimer = setTimeout(function () {
        openBubbleMenu(bubble);
      }, 450);
    }, { passive: true });

    document.addEventListener("touchend", function () {
      clearTimeout(state.longPressTimer);
    }, { passive: true });

    document.addEventListener("contextmenu", function (ev) {
      const bubble = ev.target && ev.target.closest(".msg-bubble");
      if (!bubble) return;
      ev.preventDefault();
      openBubbleMenu(bubble);
    });

    document.addEventListener("click", function (ev) {
      const btn = ev.target && ev.target.closest(".msg-action-btn");
      if (btn) {
        const bubble = btn.closest(".msg-bubble");
        if (!bubble) return;
        const action = btn.dataset.action || "";
        const msgId = bubble.dataset.msgId || "";
        const txtEl = bubble.querySelector(".msg-text");
        const curText = txtEl ? txtEl.textContent.trim() : "";

        if (action === "reply") {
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
        } else if (action === "edit" && !bubble.querySelector("audio")) {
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
        } else if (action === "hide") {
          hideMessageLocally(msgId, bubble);
        } else if (action === "delete-all") {
          if (!window.confirm("Supprimer ce message pour tout le monde ?")) return;
          if (msgId && hasDb()) {
            db.collection("messages")
              .doc(String(msgId))
              .set({ deleted: true, text: "" }, { merge: true })
              .catch(function () {});
          }
          bubble.remove();
        }
        return;
      }

      if (!ev.target || !ev.target.closest(".msg-actions")) {
        document.querySelectorAll(".msg-bubble .msg-actions").forEach(function (m) {
          m.style.display = "none";
        });
      }
    });

    window.addEventListener("beforeunload", function () {
      syncActivity("");
      hangupCall(false);
    });
  }

  function startApp() {
    mountHeaderAndNav();
    mountOnboardingIfNeeded();
    requestNotificationPermissionOnce();
    listenRegisteredUsers();
    listenIncomingAlerts();
    initCallSignaling();
    bindEvents();
    syncComposerButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startApp);
  } else {
    startApp();
  }
  function resolveChatDom() {
    const messagesList =
      document.getElementById("messagesList") ||
      document.querySelector(".messages-list, #chatMessages, [data-messages-list]");
    const messageInput =
      document.getElementById("messageInput") ||
      document.querySelector("input[type='text'], textarea, #chatInput");
    const sendBtn =
      document.getElementById("sendMessageBtn") ||
      document.querySelector("#sendBtn, [data-send-message], .send-btn");
    const voiceBtn =
      document.getElementById("voiceRecordBtn") ||
      document.querySelector("#voiceBtn, [data-voice-record], .voice-btn");
    const attachBtn =
      document.getElementById("attachBtn") ||
      document.querySelector("[data-attach], .attach-btn");
    const chatMain =
      document.getElementById("chatMain") ||
      (messagesList ? messagesList.parentElement : null);

    return { messagesList, messageInput, sendBtn, voiceBtn, attachBtn, chatMain };
  }

  function appendBubbleSafely(bubbleEl) {
    const { messagesList, chatMain } = resolveChatDom();
    if (!messagesList || !bubbleEl) return;

    const screenBox = document.getElementById("amScreenView");
    if (screenBox) screenBox.style.display = "none";

    messagesList.style.display = "flex";
    messagesList.style.flexDirection = "column";
    messagesList.style.gap = "8px";
    messagesList.style.padding = "10px";

    const msgId = bubbleEl.dataset.msgId;
    if (msgId && messagesList.querySelector('[data-msg-id="' + msgId + '"]')) {
      return;
    }

    messagesList.appendChild(bubbleEl);
    if (chatMain) chatMain.scrollTop = chatMain.scrollHeight;
    messagesList.scrollTop = messagesList.scrollHeight;
  }

  function leaveCurrentChatToList() {
    state.activePeerId = "";
    state.activePeerName = "";
    state.activePeerCountry = "";
    state.activeGroupId = "";
    state.activeGroupName = "";
    if (typeof clearReplyOrEdit === "function") clearReplyOrEdit();

    const { peerName, peerStatus } = getEls();
    const sess = getSession() || {};
    if (peerName) peerName.textContent = "Africa Messenger";
    if (peerStatus) peerStatus.textContent = sess.phone || "En ligne";

    switchTab("contacts");
  }

  function bindBackArrowAndControls() {
    const headerCandidates = document.querySelectorAll(
      "#chatHeader button, .chat-header button, header button, .back-btn, #backBtn"
    );
    headerCandidates.forEach(function (btn) {
      const txt = (btn.textContent || "").trim();
      const aria = (btn.getAttribute("aria-label") || "").toLowerCase();
      const title = (btn.title || "").toLowerCase();
      const isBack =
        txt === "←" ||
        txt === "‹" ||
        aria.indexOf("retour") !== -1 ||
        aria.indexOf("back") !== -1 ||
        title.indexOf("retour") !== -1 ||
        title.indexOf("back") !== -1 ||
        btn.classList.contains("back-btn") ||
        btn.id === "backBtn";

      if (isBack && !btn.dataset.amBackBound) {
        btn.dataset.amBackBound = "1";
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          leaveCurrentChatToList();
        });
      }
    });

    const { messageInput, sendBtn, voiceBtn, attachBtn } = resolveChatDom();

    if (messageInput && !messageInput.dataset.amFixBound) {
      messageInput.dataset.amFixBound = "1";
      messageInput.addEventListener("input", function () {
        if (sendBtn && voiceBtn) {
          const hasVal = messageInput.value.trim().length > 0;
          sendBtn.style.display = hasVal ? "inline-flex" : "none";
          voiceBtn.style.display = hasVal ? "none" : "inline-flex";
        }
      });
      messageInput.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          const txt = messageInput.value.trim();
          if (!txt) return;
          const localBubble = createMessageBubble({
            id: "local_" + Date.now(),
            senderId: getMyId() || "me",
            senderName: getMyDisplayName(),
            text: txt,
            time: formatTime(),
            replyTo: state.replyTo,
            outgoing: true
          });
          appendBubbleSafely(localBubble);
          handleSendText();
        }
      });
    }

    if (sendBtn && !sendBtn.dataset.amFixBound) {
      sendBtn.dataset.amFixBound = "1";
      sendBtn.addEventListener("click", function () {
        const txt = messageInput ? messageInput.value.trim() : "";
        if (!txt) return;
        const localBubble = createMessageBubble({
          id: "local_" + Date.now(),
          senderId: getMyId() || "me",
          senderName: getMyDisplayName(),
          text: txt,
          time: formatTime(),
          replyTo: state.replyTo,
          outgoing: true
        });
        appendBubbleSafely(localBubble);
      });
    }

    if (voiceBtn && !voiceBtn.dataset.amFixBound) {
      voiceBtn.dataset.amFixBound = "1";
      voiceBtn.addEventListener("click", function () {
        setTimeout(function () {
          if (!state.isRecording && state.audioChunks && state.audioChunks.length) {
            const dur = (Date.now() - (state.recordStartTime || Date.now())) / 1000;
            const blob = new Blob(state.audioChunks, { type: "audio/webm" });
            const url = URL.createObjectURL(blob);
            const vBubble = createMessageBubble({
              id: "voice_" + Date.now(),
              senderId: getMyId() || "me",
              senderName: getMyDisplayName(),
              audioUrl: url,
              durationSec: dur,
              time: formatTime(),
              outgoing: true
            });
            appendBubbleSafely(vBubble);
          }
        }, 250);
      });
    }

    if (attachBtn && !attachBtn.dataset.amFixBound) {
      attachBtn.dataset.amFixBound = "1";
    }
  }

  const fixObserver = new MutationObserver(function () {
    bindBackArrowAndControls();
  });
  fixObserver.observe(document.body, { childList: true, subtree: true });
  setTimeout(bindBackArrowAndControls, 200);
   window.amFormatPresenceStatus = function (d) {
    if (!d) return "Hors ligne";
    const last = Number(d.lastSeen || 0);
    const recent = last > 0 && Date.now() - last < 120000;
    if (d.activity === "recording_audio" || d.isRecordingVoice) {
      return recent ? "Enregistre un message vocal..." : "Hors ligne";
    }
    if (d.activity === "typing" || d.isTyping) {
      return recent ? "En train d'écrire..." : "Hors ligne";
    }
    if (d.online === true && recent) {
      return "En ligne";
    }
    return last > 0 ? formatLastSeen(last) : "Hors ligne";
  };

  setInterval(function () {
    const sess = getSession();
    if (sess && sess.phone && hasDb() && document.visibilityState === "visible") {
      db.collection("users")
        .doc(String(sess.phone))
        .set({ online: true, lastSeen: Date.now() }, { merge: true })
        .catch(function () {});
    }
  }, 45000);
  (function unifyPhoneAndThreadId() {
    window.amNormalizePhoneKey = function (raw) {
      let digits = String(raw || "").replace(/\D+/g, "");
      if (!digits) return "";
      if (digits.startsWith("229") && digits.length === 11) {
        digits = "22901" + digits.slice(3);
      }
      return digits;
    };

    if (typeof getDirectThreadId === "function") {
      const origGetDirectThreadId = getDirectThreadId;
      window.getDirectThreadId = function (a, b) {
        const ka = window.amNormalizePhoneKey(a);
        const kb = window.amNormalizePhoneKey(b);
        if (ka && kb) {
          return [ka, kb].sort().join("__");
        }
        return origGetDirectThreadId(a, b);
      };
    }
  })();
  
})();

