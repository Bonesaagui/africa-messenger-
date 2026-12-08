(function initAfricaMessengerComplete() {
  "use strict";

  const STORAGE_KEYS = {
    accepted: "africaMessengerAcceptedV1",
    session: "africaMessengerSessionV1",
    businessProfile: "africaMessengerBusinessV1",
    myPhoto: "africaMessengerMyPhoto"
  };

  const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;

  const state = {
    replyTo: null,
    editingBubble: null,
    editingMsgId: null,
    mediaRecorder: null,
    audioChunks: [],
    recordStartTime: 0,
    isRecording: false,
    typingTimer: null,
    activePeerId: null,
    activeFilter: "all",
    searchQuery: "",
    longPressTimer: null,
    ringTimer: null,
    audioCtx: null,
    activeCallStream: null,
    activityUnsub: null,
    messagesUnsub: null,
    quickReplies: [
      "Bonjour ! Merci pour votre message, je vous réponds tout de suite.",
      "Voici le lien direct pour commander ou payer en toute simplicité.",
      "Pouvez-vous me confirmer votre nom et votre numéro svp ?"
    ]
  };

  const AFRICA_AM_SVG = `
    <svg viewBox="0 0 120 120" width="76" height="76" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="60" cy="60" r="58" fill="#128c7e" />
      <path
        d="M44 22 L66 20 L78 30 L88 46 L82 64 L70 82 L58 100 L50 96 L52 76 L38 62 L32 44 Z"
        fill="#25d366"
        stroke="#ffffff"
        stroke-width="2.5"
      />
      <text
        x="60"
        y="67"
        text-anchor="middle"
        fill="#075e54"
        font-family="Arial, sans-serif"
        font-size="28"
        font-weight="900"
      >AM</text>
    </svg>
  `;

  function getEls() {
    return {
      messagesList: document.getElementById("messagesList"),
      chatMain: document.getElementById("chatMain"),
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

  function getMyId() {
    return window.currentUserId || localStorage.getItem("africaMessengerUserId") || "";
  }

  function formatTime(dateObj) {
    const d = dateObj || new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function formatDuration(seconds) {
    const total = Math.max(1, Math.round(seconds || 1));
    return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }

  function formatLastSeen(ts) {
    if (!ts) return "Hors ligne";
    const d = typeof ts === "number" ? new Date(ts) : ts.toDate ? ts.toDate() : new Date(ts);
    if (isNaN(d.getTime())) return "Hors ligne";
    const now = new Date();
    const sameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const hm = formatTime(d);
    return sameDay ? "Vu aujourd'hui à " + hm : "Vu le " + d.toLocaleDateString("fr-FR") + " à " + hm;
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

  function linkifyIntoElement(container, rawText) {
    container.innerHTML = "";
    const text = String(rawText || "");
    let lastIndex = 0;
    URL_REGEX.lastIndex = 0;
    let match;

    while ((match = URL_REGEX.exec(text)) !== null) {
      if (match.index > lastIndex) {
        container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const rawUrl = match[0];
      const href = rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl;
      const a = document.createElement("a");
      a.href = href;
      a.textContent = rawUrl;
      a.className = "msg-link";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      container.appendChild(a);
      lastIndex = match.index + rawUrl.length;
    }

    if (lastIndex < text.length) {
      container.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    container.dataset.linkified = "1";
  }

  function resizeImageToDataUrl(file, maxSize, callback) {
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* === SESSION & ONBOARDING === */
  function getSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.session);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(sessionObj) {
    try {
      localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(sessionObj));
      window.currentUserId = sessionObj.phone;
      window.currentUserName = sessionObj.name;
      localStorage.setItem("africaMessengerUserId", sessionObj.phone);
    } catch (e) {}
  }

  function getBusinessProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.businessProfile);
      return raw
        ? JSON.parse(raw)
        : {
            brandName: "Africa Messenger",
            hours: "Lun–Sam • 08h00 – 21h00",
            bio: "Messagerie et espace Business Africa Messenger."
          };
    } catch (e) {
      return {
        brandName: "Africa Messenger",
        hours: "Lun–Sam • 08h00 – 21h00",
        bio: "Messagerie et espace Business Africa Messenger."
      };
    }
  }

  function syncUserToFirestore(sessionObj) {
    if (typeof db === "undefined" || !db || typeof db.collection !== "function") return;
    db.collection("users")
      .doc(String(sessionObj.phone))
      .set(
        {
          name: sessionObj.name,
          phone: sessionObj.phone,
          countryCode: sessionObj.countryCode || "+229",
          pinHash: btoa(unescape(encodeURIComponent(String(sessionObj.pin || "")))),
          online: true,
          lastSeen: Date.now(),
          updatedAt: Date.now()
        },
        { merge: true }
      )
      .catch(function () {});
  }

  function mountOnboardingOverlay() {
    const existingSession = getSession();
    const hasAccepted = localStorage.getItem(STORAGE_KEYS.accepted) === "1";

    if (existingSession && existingSession.phone && existingSession.name && hasAccepted) {
      window.currentUserId = existingSession.phone;
      window.currentUserName = existingSession.name;
      syncUserToFirestore(existingSession);
      return;
    }

    if (document.getElementById("amOnboardingScreen")) return;

    const overlay = document.createElement("section");
    overlay.id = "amOnboardingScreen";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#efeae2;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;";

    const card = document.createElement("div");
    card.style.cssText =
      "width:100%;max-width:420px;background:#ffffff;border-radius:16px;padding:22px;box-shadow:0 10px 28px rgba(17,27,33,0.16);";

    function renderWelcomeStep() {
      card.innerHTML = `
        <div style="text-align:center;margin-bottom:16px;">
          <div style="display:flex;justify-content:center;margin-bottom:10px;">${AFRICA_AM_SVG}</div>
          <h2 style="margin:0 0 6px;font-size:21px;color:#111b21;">Africa Messenger</h2>
          <p style="margin:0;font-size:13px;color:#667781;line-height:1.45;">
            Bienvenue sur Africa Messenger. Appuyez sur <strong>Accepter</strong> pour configurer votre numéro, votre nom et votre code PIN.
          </p>
        </div>
        <button id="amAcceptWelcomeBtn" type="button" style="width:100%;padding:12px 16px;border:none;border-radius:10px;background:#128c7e;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">
          Accepter et continuer
        </button>
      `;
      const btn = card.querySelector("#amAcceptWelcomeBtn");
      if (btn) {
        btn.addEventListener("click", function () {
          localStorage.setItem(STORAGE_KEYS.accepted, "1");
          renderAuthStep();
        });
      }
    }

    function renderAuthStep() {
      const prev = existingSession || {};
      card.innerHTML = `
        <h2 style="margin:0 0 4px;font-size:19px;color:#111b21;">Africa Messenger — Connexion</h2>
        <p style="margin:0 0 14px;font-size:12px;color:#667781;">
          Saisissez votre nom, votre indicatif + numéro et votre code PIN.
        </p>
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Nom</label>
        <input id="amAuthName" type="text" placeholder="Ex. Alphonse Saagui" value="${prev.name || ""}"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <div style="width:94px;flex-shrink:0;">
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Indicatif</label>
            <input id="amAuthCode" type="text" value="${prev.countryCode || "+229"}"
              style="width:100%;padding:10px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
          </div>
          <div style="flex:1;">
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Numéro</label>
            <input id="amAuthPhone" type="tel" placeholder="Ex. 90000000" value="${prev.rawPhone || ""}"
              style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
          </div>
        </div>
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Code PIN</label>
        <input id="amAuthPin" type="password" inputmode="numeric" maxlength="8" placeholder="Ex. 1234" value="${prev.pin || ""}"
          style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:12px;" />
        <div id="amAuthError" style="color:#d93025;font-size:12px;min-height:16px;margin-bottom:8px;"></div>
        <button id="amAuthSubmitBtn" type="button" style="width:100%;padding:12px 16px;border:none;border-radius:10px;background:#128c7e;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">
          Valider et entrer
        </button>
      `;

      const submitBtn = card.querySelector("#amAuthSubmitBtn");
      const errorEl = card.querySelector("#amAuthError");
      if (submitBtn) {
        submitBtn.addEventListener("click", function () {
          const nameVal = (card.querySelector("#amAuthName").value || "").trim();
          const codeVal = (card.querySelector("#amAuthCode").value || "+229").trim();
          const rawPhone = (card.querySelector("#amAuthPhone").value || "").replace(/\s+/g, "").trim();
          const pinVal = (card.querySelector("#amAuthPin").value || "").trim();

          if (nameVal.length < 2) {
            errorEl.textContent = "Veuillez saisir votre nom.";
            return;
          }
          if (rawPhone.length < 6) {
            errorEl.textContent = "Veuillez saisir un numéro valide.";
            return;
          }
          if (pinVal.length < 4) {
            errorEl.textContent = "Le code PIN doit contenir au moins 4 caractères.";
            return;
          }

          const cleanCode = codeVal.startsWith("+") ? codeVal : "+" + codeVal;
          const sessionObj = {
            name: nameVal,
            countryCode: cleanCode,
            rawPhone: rawPhone,
            phone: cleanCode + rawPhone.replace(/^0+/, ""),
            pin: pinVal,
            loggedInAt: Date.now()
          };
          saveSession(sessionObj);
          syncUserToFirestore(sessionObj);
          overlay.remove();
        });
      }
    }

    if (hasAccepted) {
      renderAuthStep();
    } else {
      renderWelcomeStep();
    }
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  /* === ACTIVITÉ EN DIRECT (ÉCRITURE / ENREGISTREMENT VOCAL) === */
  function syncActivity(activityType) {
    if (typeof db === "undefined" || !db || typeof db.collection !== "function") return;
    const myId = getMyId();
    if (!myId) return;
    db.collection("users")
      .doc(String(myId))
      .set(
        {
          activity: activityType || "",
          isTyping: activityType === "typing",
          isRecordingVoice: activityType === "recording_audio",
          lastSeen: Date.now(),
          online: true
        },
        { merge: true }
      )
      .catch(function () {});
  }

  function watchPeerPresence(peerId) {
    const { peerStatus } = getEls();
    state.activePeerId = peerId || null;
    window.activePeerId = peerId || null;
    if (!peerId || typeof db === "undefined" || !db || typeof db.collection !== "function") {
      if (peerStatus) peerStatus.textContent = "En ligne";
      return;
    }
    if (state.activityUnsub) {
      state.activityUnsub();
      state.activityUnsub = null;
    }
    state.activityUnsub = db.collection("users").doc(String(peerId)).onSnapshot(function (doc) {
      if (!doc || !doc.exists || !peerStatus) return;
      const d = doc.data() || {};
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

  /* === MENU APPUIS LONG & ACTIONS MESSAGES === */
  function openBubbleMenu(bubble) {
    document.querySelectorAll(".msg-bubble.am-menu-open, .message-item.am-menu-open").forEach(function (el) {
      if (el !== bubble) el.classList.remove("am-menu-open");
    });
    bubble.classList.add("am-menu-open");
  }

  function setReplyContext(msgId, authorName, snippet) {
    const { replyBar, replyTitle, replyText, messageInput } = getEls();
    state.replyTo = { id: msgId || "", author: authorName || "Message", text: (snippet || "").trim() };
    state.editingBubble = null;
    state.editingMsgId = null;
    if (replyBar && replyTitle && replyText) {
      replyTitle.textContent = "Répondre à " + state.replyTo.author;
      replyText.textContent = state.replyTo.text || "Message";
      replyBar.style.display = "flex";
    }
    if (messageInput) messageInput.focus();
  }

  function setEditContext(bubble, msgId, currentText) {
    const { replyBar, replyTitle, replyText, messageInput } = getEls();
    state.editingBubble = bubble;
    state.editingMsgId = msgId || null;
    state.replyTo = null;
    if (replyBar && replyTitle && replyText) {
      replyTitle.textContent = "Modifier le message";
      replyText.textContent = currentText;
      replyBar.style.display = "flex";
    }
    if (messageInput) {
      messageInput.value = currentText;
      syncComposerButtons();
      messageInput.focus();
    }
  }

  function clearComposerContext() {
    const { replyBar, messageInput } = getEls();
    state.replyTo = null;
    state.editingBubble = null;
    state.editingMsgId = null;
    if (replyBar) replyBar.style.display = "none";
    if (messageInput) {
      messageInput.value = "";
      syncComposerButtons();
    }
  }

  function buildActionBar(isOutgoing, isVoice) {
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
      const existing = bar.querySelector(".am-react");
      if (existing) {
        existing.remove();
      } else {
        const tag = document.createElement("span");
        tag.className = "am-react";
        tag.textContent = "👍";
        tag.style.cssText = "padding:1px 6px;border-radius:10px;background:rgba(18,140,126,0.14);font-size:12px;";
        bar.appendChild(tag);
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
      const txtEl = bubble && bubble.querySelector(".msg-text, .message-text");
      const val = txtEl ? txtEl.textContent.trim() : "";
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

  function createBubbleElement(options) {
    const opts = options || {};
    const isOutgoing = opts.outgoing !== false;
    const isVoice = Boolean(opts.audioUrl);

    const bubble = document.createElement("article");
    bubble.className = "msg-bubble " + (isOutgoing ? "outgoing" : "incoming");
    if (opts.id) bubble.dataset.msgId = String(opts.id);
    if (opts.senderName) bubble.dataset.senderName = opts.senderName;
    if (opts.audioUrl) bubble.dataset.audioUrl = opts.audioUrl;

     if (opts.replyTo && opts.replyTo.text) {
      const quote = document.createElement("div");
      quote.style.cssText =
        "border-left:3px solid #128c7e;padding:4px 8px;margin-bottom:6px;background:rgba(0,0,0,0.05);border-radius:6px;font-size:12px;";
      quote.textContent = "↩ " + (opts.replyTo.author || "Message") + " : " + opts.replyTo.text;
      bubble.appendChild(quote);
    }

    if (isVoice) {
      const title = document.createElement("div");
      title.className = "msg-text";
      title.textContent = "🎤 Message vocal (" + formatDuration(opts.durationSec) + ")";
      bubble.appendChild(title);

      const player = document.createElement("audio");
      player.className = "voice-player";
      player.controls = true;
      player.preload = "metadata";
      player.setAttribute("playsinline", "");
      player.src = opts.audioUrl;
      bubble.appendChild(player);
    } else {
      const textEl = document.createElement("span");
      textEl.className = "msg-text";
      linkifyIntoElement(textEl, opts.text || "");
      bubble.appendChild(textEl);
    }

    const meta = document.createElement("span");
    meta.className = "msg-meta";
    meta.textContent = (opts.time || formatTime()) + (isOutgoing ? " ✓✓" : "");
    bubble.appendChild(meta);
    bubble.appendChild(buildActionBar(isOutgoing, isVoice));
    return bubble;
  }

  function normalizeAllBubbles(root) {
    const scope = root || document;
    scope.querySelectorAll(".msg-bubble, .message-item, .chat-message").forEach(function (bubble) {
      const textEl = bubble.querySelector(".msg-text, .message-text");
      const rawText = textEl ? textEl.textContent : "";

      if (textEl && !textEl.dataset.linkified && URL_REGEX.test(rawText)) {
        linkifyIntoElement(textEl, rawText);
      }

      const audioSrc =
        bubble.dataset.audioUrl ||
        bubble.dataset.audio ||
        bubble.dataset.voiceUrl ||
        bubble.getAttribute("data-audio") ||
        "";
      let audioEl = bubble.querySelector("audio");

      if (!audioEl && audioSrc) {
        audioEl = document.createElement("audio");
        audioEl.className = "voice-player";
        audioEl.controls = true;
        audioEl.preload = "metadata";
        audioEl.setAttribute("playsinline", "");
        audioEl.src = audioSrc;
        const actions = bubble.querySelector(".msg-actions, .message-actions");
        if (actions) {
          bubble.insertBefore(audioEl, actions);
        } else {
          bubble.appendChild(audioEl);
        }
      } else if (audioEl) {
        audioEl.controls = true;
        audioEl.preload = "metadata";
        audioEl.setAttribute("playsinline", "");
      }

      if (!bubble.querySelector(".msg-actions, .message-actions")) {
        const isOutgoing =
          bubble.classList.contains("outgoing") ||
          bubble.classList.contains("sent") ||
          bubble.classList.contains("me");
        bubble.appendChild(buildActionBar(isOutgoing, Boolean(audioEl || audioSrc)));
      }
    });
  }

  function persistMessage(payload) {
    if (typeof db !== "undefined" && db && typeof db.collection === "function") {
      return db.collection("messages").add(payload).catch(function () {
        return null;
      });
    }
    return Promise.resolve(null);
  }

  function handleSendMessage() {
    const { messagesList, messageInput } = getEls();
    if (!messageInput) return;
    const text = messageInput.value.trim();
    if (!text) return;

    if (state.editingBubble) {
      const textNode = state.editingBubble.querySelector(".msg-text, .message-text");
      if (textNode) linkifyIntoElement(textNode, text);
      const metaNode = state.editingBubble.querySelector(".msg-meta, .msg-time");
      if (metaNode && metaNode.textContent.indexOf("Modifié") === -1) {
        metaNode.textContent = "Modifié " + metaNode.textContent;
      }
      if (state.editingMsgId && typeof db !== "undefined" && db) {
        db.collection("messages")
          .doc(String(state.editingMsgId))
          .set({ text: text, edited: true, updatedAt: Date.now() }, { merge: true })
          .catch(function () {});
      }
      state.editingBubble.classList.remove("am-menu-open");
      clearComposerContext();
      return;
    }

    const msgData = {
      text: text,
      senderId: getMyId(),
      outgoing: true,
      time: formatTime(),
      replyTo: state.replyTo,
      createdAt: Date.now()
    };

    if (messagesList) {
      const bubble = createBubbleElement(msgData);
      messagesList.appendChild(bubble);
      scrollToBottom();
      persistMessage(msgData).then(function (docRef) {
        if (docRef && docRef.id) bubble.dataset.msgId = docRef.id;
      });
    }
    syncActivity("");
    clearComposerContext();
  }

  function listenRemoteMessageUpdates() {
    if (typeof db === "undefined" || !db || typeof db.collection !== "function") return;
    if (state.messagesUnsub) return;

    state.messagesUnsub = db.collection("messages").onSnapshot(function (snap) {
      snap.docChanges().forEach(function (change) {
        const docId = change.doc.id;
        const bubble = document.querySelector('[data-msg-id="' + docId + '"], [data-id="' + docId + '"]');
        if (!bubble) return;

        if (change.type === "removed") {
          bubble.remove();
        } else if (change.type === "modified") {
          const data = change.doc.data() || {};
          if (data.deleted) {
            bubble.remove();
            return;
          }
          const txtEl = bubble.querySelector(".msg-text, .message-text");
          if (txtEl && typeof data.text === "string") {
            linkifyIntoElement(txtEl, data.text);
          }
        }
      });
    }, function () {});
  }

  /* === ENREGISTREMENT VOCAL & MÉDIAS === */
  async function toggleVoiceRecording() {
    const { voiceBtn, messagesList } = getEls();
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
      alert("L'enregistrement vocal n'est pas supporté sur ce navigateur.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);

      state.audioChunks = [];
      state.mediaRecorder = recorder;
      state.recordStartTime = Date.now();
      state.isRecording = true;

      voiceBtn.classList.add("recording");
      voiceBtn.textContent = "⏹";
      syncActivity("recording_audio");

      recorder.ondataavailable = function (event) {
        if (event.data && event.data.size > 0) state.audioChunks.push(event.data);
      };

      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) {
          t.stop();
        });
        const durationSec = (Date.now() - state.recordStartTime) / 1000;
        const blob = new Blob(state.audioChunks, { type: recorder.mimeType || "audio/mp4" });
        const reader = new FileReader();
        reader.onloadend = function () {
          const voicePayload = {
            audioUrl: reader.result,
            durationSec: durationSec,
            senderId: getMyId(),
            outgoing: true,
            time: formatTime(),
            replyTo: state.replyTo,
            createdAt: Date.now()
          };
          if (messagesList) {
            const bubble = createBubbleElement(voicePayload);
            messagesList.appendChild(bubble);
            scrollToBottom();
            persistMessage(voicePayload).then(function (docRef) {
              if (docRef && docRef.id) bubble.dataset.msgId = docRef.id;
            });
          }
          clearComposerContext();
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
    } catch (err) {
      state.isRecording = false;
      voiceBtn.classList.remove("recording");
      voiceBtn.textContent = "🎤";
      syncActivity("");
      alert("Autorisez l'accès au micro dans les paramètres du navigateur.");
    }
  }

  function openMediaPicker() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,video/*";
    input.style.display = "none";

    input.addEventListener("change", function () {
      const file = input.files && input.files[0];
      if (!file) return;
      if (file.type.startsWith("video/") && file.size > 12 * 1024 * 1024) {
        alert("Choisissez une vidéo de moins de 12 Mo.");
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        const { messagesList } = getEls();
        if (!messagesList || !reader.result) return;
        const isVideo = file.type.startsWith("video/");
        const bubble = document.createElement("article");
        bubble.className = "msg-bubble outgoing";

        if (isVideo) {
          const vid = document.createElement("video");
          vid.controls = true;
          vid.playsInline = true;
          vid.preload = "metadata";
          vid.src = reader.result;
          vid.style.cssText = "display:block;width:100%;max-width:270px;border-radius:8px;margin-bottom:4px;";
          bubble.appendChild(vid);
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
        bubble.appendChild(buildActionBar(true, true));
        messagesList.appendChild(bubble);
        scrollToBottom();
      };
      reader.readAsDataURL(file);
    });

    document.body.appendChild(input);
    input.click();
    setTimeout(function () {
      input.remove();
    }, 3000);
  }

  /* === APPEL PLEIN ÉCRAN + SONNERIE === */
  function stopRingTone() {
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

  function playRingTone() {
    stopRingTone();
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      state.audioCtx = ctx;

      function ringPulse() {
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

      ringPulse();
      state.ringTimer = setInterval(ringPulse, 1600);
    } catch (e) {}
  }

  function closeFullscreenCall() {
    stopRingTone();
    if (state.activeCallStream) {
      state.activeCallStream.getTracks().forEach(function (t) {
        t.stop();
      });
      state.activeCallStream = null;
    }
    const overlay = document.getElementById("amFullscreenCallOverlay");
    if (overlay) overlay.remove();
  }

  async function launchFullscreenCall(withVideo) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Les appels ne sont pas disponibles sur cet appareil.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: Boolean(withVideo)
      });
      closeFullscreenCall();
      state.activeCallStream = stream;

      const { peerName } = getEls();
      const contactTitle = (peerName && peerName.textContent.trim()) || "Contact";

      const overlay = document.createElement("div");
      overlay.id = "amFullscreenCallOverlay";

      if (withVideo) {
        const vid = document.createElement("video");
        vid.autoplay = true;
        vid.playsInline = true;
        vid.muted = true;
        vid.srcObject = stream;
        overlay.appendChild(vid);
      }

      const topBar = document.createElement("div");
      topBar.className = "am-call-top";
      topBar.style.cssText = "text-align:center;padding-top:16px;text-shadow:0 1px 6px rgba(0,0,0,0.75);";
      topBar.innerHTML = `
        <div style="font-size:22px;font-weight:700;">${contactTitle}</div>
        <div style="font-size:14px;opacity:0.92;margin-top:4px;">Appel ${withVideo ? "vidéo" : "audio"} en cours... Sonnerie active</div>
      `;

      const bottomBar = document.createElement("div");
      bottomBar.className = "am-call-bottom";
      bottomBar.style.cssText = "display:flex;justify-content:center;gap:18px;padding-bottom:14px;";

      const hangBtn = document.createElement("button");
      hangBtn.type = "button";
      hangBtn.textContent = "Terminer l'appel";
      hangBtn.style.cssText =
        "background:#d93025;color:#fff;border:none;padding:14px 24px;border-radius:999px;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.4);";
      hangBtn.addEventListener("click", closeFullscreenCall);

      bottomBar.appendChild(hangBtn);
      overlay.appendChild(topBar);
      overlay.appendChild(bottomBar);
      document.body.appendChild(overlay);

      playRingTone();

      if (typeof db !== "undefined" && db && typeof db.collection === "function") {
        db.collection("calls")
          .add({
            from: getMyId() || "utilisateur",
            target: state.activePeerId || contactTitle,
            type: withVideo ? "video" : "audio",
            status: "ringing",
            createdAt: Date.now()
          })
          .catch(function () {});
      }
    } catch (e) {
      alert("Autorisez l'accès au micro et à la caméra pour lancer l'appel.");
    }
  }

  /* === PROFILS, GROUPE & RÉPONSES RAPIDES === */
  function openModalBox(titleText, buildBodyFn, buildActionsFn) {
    const { modal, modalTitle, modalBody, modalActions } = getEls();
    if (!modal || !modalTitle || !modalBody || !modalActions) return;
    modalTitle.textContent = titleText;
    modalBody.innerHTML = "";
    modalActions.innerHTML = "";
    buildBodyFn(modalBody);
    buildActionsFn(modalActions, function close() {
      modal.style.display = "none";
    });
    modal.style.display = "flex";
  }

  function openMyProfileEditor() {
    const session = getSession() || {};
    const currentPhoto = localStorage.getItem(STORAGE_KEYS.myPhoto) || "";

    openModalBox(
      "Mon Profil & Photo",
      function (body) {
        body.innerHTML = `
          <div style="text-align:center;margin-bottom:12px;">
            <img id="amMyAvatarPreview" src="${currentPhoto}" alt="Avatar"
              style="width:76px;height:76px;border-radius:50%;object-fit:cover;background:#128c7e;display:${currentPhoto ? "inline-block" : "none"};" />
            <div style="margin-top:8px;">
              <label style="display:inline-block;padding:6px 12px;background:#f0f2f5;border:1px solid #d1d7db;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">
                📷 Choisir / Changer ma photo
                <input id="amMyPhotoInput" type="file" accept="image/*" style="display:none;" />
              </label>
            </div>
          </div>
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Nom affiché</label>
          <input id="amMyProfileName" type="text" value="${session.name || ""}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Actu / Statut</label>
          <input id="amMyProfileBio" type="text" value="${session.bio || "Disponible sur Africa Messenger"}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;" />
        `;
        const fileInput = body.querySelector("#amMyPhotoInput");
        const previewImg = body.querySelector("#amMyAvatarPreview");
        if (fileInput) {
          fileInput.addEventListener("change", function () {
            const f = fileInput.files && fileInput.files[0];
            if (!f) return;
            resizeImageToDataUrl(f, 320, function (dataUrl) {
              previewImg.src = dataUrl;
              previewImg.style.display = "inline-block";
              previewImg.dataset.newPhoto = dataUrl;
            });
          });
        }
      },
      function (actions, close) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Fermer";
        cancelBtn.style.cssText = "padding:7px 12px;border:none;border-radius:8px;background:#e9edef;font-weight:600;cursor:pointer;";
        cancelBtn.addEventListener("click", close);

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.textContent = "Enregistrer";
        saveBtn.style.cssText = "padding:7px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;";
        saveBtn.addEventListener("click", function () {
          const modalBody = document.getElementById("appModalBody");
          const newName = (modalBody.querySelector("#amMyProfileName").value || "").trim();
          const newBio = (modalBody.querySelector("#amMyProfileBio").value || "").trim();
          const previewImg = modalBody.querySelector("#amMyAvatarPreview");
          const photoData = (previewImg && previewImg.dataset.newPhoto) || currentPhoto;

          if (photoData) localStorage.setItem(STORAGE_KEYS.myPhoto, photoData);
          if (newName) session.name = newName;
          session.bio = newBio;
          saveSession(session);

          if (session.phone && typeof db !== "undefined" && db) {
            db.collection("users")
              .doc(String(session.phone))
              .set({ name: session.name, bio: newBio, photoUrl: photoData || "", updatedAt: Date.now() }, { merge: true })
              .catch(function () {});
          }
          close();
        });

        actions.appendChild(cancelBtn);
        actions.appendChild(saveBtn);
      }
    );
  }

  function openActiveChatOrGroupInspector() {
    const { peerName, peerStatus } = getEls();
    const currentTitle = (peerName && peerName.textContent.trim()) || "Africa Messenger";
    const currentStatus = (peerStatus && peerStatus.textContent.trim()) || "En ligne";
    const groupId = window.activeGroupId || "";
    const peerId = state.activePeerId || window.activePeerId || "";

    openModalBox(
      "Mon Profil & Photo",
      function (body) {
        body.innerHTML = `
          <div style="text-align:center;margin-bottom:12px;">
            <img id="amMyAvatarPreview" src="${currentPhoto}" alt="Avatar"
              style="width:76px;height:76px;border-radius:50%;object-fit:cover;background:#128c7e;display:${currentPhoto ? "inline-block" : "none"};" />
            <div style="margin-top:8px;">
              <label style="display:inline-block;padding:6px 12px;background:#f0f2f5;border:1px solid #d1d7db;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">
                📷 Choisir / Changer ma photo
                <input id="amMyPhotoInput" type="file" accept="image/*" style="display:none;" />
              </label>
            </div>
          </div>
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Nom affiché</label>
          <input id="amMyProfileName" type="text" value="${session.name || ""}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Actu / Statut</label>
          <input id="amMyProfileBio" type="text" value="${session.bio || "Disponible sur Africa Messenger"}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;" />
        `;
        const fileInput = body.querySelector("#amMyPhotoInput");
        const previewImg = body.querySelector("#amMyAvatarPreview");
        if (fileInput) {
          fileInput.addEventListener("change", function () {
            const f = fileInput.files && fileInput.files[0];
            if (!f) return;
            resizeImageToDataUrl(f, 320, function (dataUrl) {
              previewImg.src = dataUrl;
              previewImg.style.display = "inline-block";
              previewImg.dataset.newPhoto = dataUrl;
            });
          });
        }
      },
      function (actions, close) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Fermer";
        cancelBtn.style.cssText = "padding:7px 12px;border:none;border-radius:8px;background:#e9edef;font-weight:600;cursor:pointer;";
        cancelBtn.addEventListener("click", close);

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.textContent = "Enregistrer";
        saveBtn.style.cssText = "padding:7px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;";
        saveBtn.addEventListener("click", function () {
          const modalBody = document.getElementById("appModalBody");
          const newName = (modalBody.querySelector("#amMyProfileName").value || "").trim();
          const newBio = (modalBody.querySelector("#amMyProfileBio").value || "").trim();
          const previewImg = modalBody.querySelector("#amMyAvatarPreview");
          const photoData = (previewImg && previewImg.dataset.newPhoto) || currentPhoto;

          if (photoData) localStorage.setItem(STORAGE_KEYS.myPhoto, photoData);
          if (newName) session.name = newName;
          session.bio = newBio;
          saveSession(session);

          if (session.phone && typeof db !== "undefined" && db) {
            db.collection("users")
              .doc(String(session.phone))
              .set({ name: session.name, bio: newBio, photoUrl: photoData || "", updatedAt: Date.now() }, { merge: true })
              .catch(function () {});
          }
          close();
        });

        actions.appendChild(cancelBtn);
        actions.appendChild(saveBtn);
      }
    );
  }

  function openActiveChatOrGroupInspector() {
    const { peerName, peerStatus } = getEls();
    const currentTitle = (peerName && peerName.textContent.trim()) || "Africa Messenger";
    const currentStatus = (peerStatus && peerStatus.textContent.trim()) || "En ligne";
    const groupId = window.activeGroupId || "";
    const peerId = state.activePeerId || window.activePeerId || "";

    openModalBox(
      groupId ? "Administration du Groupe / Projet" : "Profil du contact",
      function (body) {
        const storedGroupPhoto = groupId ? localStorage.getItem("amGroupPhoto_" + groupId) || "" : "";
        body.innerHTML = `
          <div style="text-align:center;margin-bottom:10px;">
            <img id="amPeerModalAvatar" src="${storedGroupPhoto}" alt=""
              style="width:72px;height:72px;border-radius:50%;object-fit:cover;background:#128c7e;display:${storedGroupPhoto ? "inline-block" : "none"};" />
            <div style="font-size:17px;font-weight:700;margin-top:6px;">${currentTitle}</div>
            <div style="font-size:12px;color:#667781;">${peerId || currentStatus}</div>
          </div>
          ${
            groupId
              ? `
            <div style="border-top:1px solid #e9edef;padding-top:10px;margin-top:8px;">
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Photo du groupe / projet</label>
              <input id="amGroupPhotoInput" type="file" accept="image/*" style="margin-bottom:10px;font-size:12px;" />

              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Modifier le nom du groupe / projet</label>
              <input id="amGroupNameInput" type="text" value="${currentTitle}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:10px;" />

              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Ajouter un membre (numéro ou identifiant)</label>
              <div style="display:flex;gap:6px;">
                <input id="amAddMemberInput" type="text" placeholder="Ex. +22990000000" style="flex:1;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;" />
                <button type="button" id="amAddMemberBtn" style="padding:8px 12px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;">+ Ajouter</button>
              </div>
              <div id="amGroupFeedback" style="font-size:12px;color:#128c7e;margin-top:6px;"></div>
            </div>
          `
              : `
            <p style="font-size:13px;color:#667781;text-align:center;margin:8px 0 0;">
              Discussion sécurisée sur Africa Messenger.
            </p>
          `
          }
        `;

        if (groupId) {
          const photoInput = body.querySelector("#amGroupPhotoInput");
          const avatarImg = body.querySelector("#amPeerModalAvatar");
          const addBtn = body.querySelector("#amAddMemberBtn");
          const memberInput = body.querySelector("#amAddMemberInput");
          const feedback = body.querySelector("#amGroupFeedback");

          if (photoInput) {
            photoInput.addEventListener("change", function () {
              const f = photoInput.files && photoInput.files[0];
              if (!f) return;
              resizeImageToDataUrl(f, 320, function (dataUrl) {
                avatarImg.src = dataUrl;
                avatarImg.style.display = "inline-block";
                avatarImg.dataset.newPhoto = dataUrl;
              });
            });
          }

          if (addBtn && memberInput) {
            addBtn.addEventListener("click", function () {
              const newMember = memberInput.value.trim();
              if (!newMember) return;
              if (typeof db !== "undefined" && db && window.firebase && firebase.firestore) {
                db.collection("groups")
                  .doc(String(groupId))
                  .set(
                    {
                      members: firebase.firestore.FieldValue.arrayUnion(newMember),
                      updatedAt: Date.now()
                    },
                    { merge: true }
                  )
                  .then(function () {
                    feedback.textContent = "Membre " + newMember + " ajouté au groupe.";
                    memberInput.value = "";
                  })
                  .catch(function () {
                    feedback.textContent = "Impossible d'ajouter ce membre pour le moment.";
                  });
              }
            });
          }
        }
      },
      function (actions, close) {
        const myProfBtn = document.createElement("button");
        myProfBtn.type = "button";
        myProfBtn.textContent = "Mon Profil";
        myProfBtn.style.cssText = "padding:7px 12px;border:none;border-radius:8px;background:#f0f2f5;font-weight:600;cursor:pointer;margin-right:auto;";
        myProfBtn.addEventListener("click", openMyProfileEditor);
        actions.appendChild(myProfBtn);

        if (groupId) {
          const saveGroupBtn = document.createElement("button");
          saveGroupBtn.type = "button";
          saveGroupBtn.textContent = "Enregistrer";
          saveGroupBtn.style.cssText = "padding:7px 12px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;";
          saveGroupBtn.addEventListener("click", function () {
            const modalBody = document.getElementById("appModalBody");
            const newGroupName = (modalBody.querySelector("#amGroupNameInput").value || "").trim();
            const avatarImg = modalBody.querySelector("#amPeerModalAvatar");
            const newPhoto = avatarImg && avatarImg.dataset.newPhoto;

            if (newPhoto) localStorage.setItem("amGroupPhoto_" + groupId, newPhoto);
            if (newGroupName && peerName) peerName.textContent = newGroupName;

            if (typeof db !== "undefined" && db) {
              const payload = { updatedAt: Date.now() };
              if (newGroupName) payload.name = newGroupName;
              if (newPhoto) payload.photoUrl = newPhoto;
              db.collection("groups").doc(String(groupId)).set(payload, { merge: true }).catch(function () {});
            }
            close();
          });
          actions.appendChild(saveGroupBtn);
        }

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.textContent = "Fermer";
        closeBtn.style.cssText = "padding:7px 12px;border:none;border-radius:8px;background:#e9edef;font-weight:600;cursor:pointer;";
        closeBtn.addEventListener("click", close);
        actions.appendChild(closeBtn);
      }
    );
  }

  function openQuickRepliesModal() {
    const { messageInput } = getEls();
    openModalBox(
      "Réponses rapides Business",
      function (body) {
        state.quickReplies.forEach(function (phrase) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = phrase;
          btn.style.cssText =
            "display:block;width:100%;text-align:left;padding:9px 10px;margin-bottom:6px;background:#f0f2f5;border:1px solid #d1d7db;border-radius:8px;font-size:13px;cursor:pointer;";
          btn.addEventListener("click", function () {
            if (messageInput) {
              messageInput.value = phrase;
              syncComposerButtons();
              messageInput.focus();
            }
            const modal = document.getElementById("appModal");
            if (modal) modal.style.display = "none";
          });
          body.appendChild(btn);
        });
      },
      function (actions, close) {
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.textContent = "Fermer";
        closeBtn.style.cssText = "padding:7px 14px;border:none;border-radius:8px;background:#e9edef;font-weight:600;cursor:pointer;";
        closeBtn.addEventListener("click", close);
        actions.appendChild(closeBtn);
      }
    );
  }

  function openBusinessModal() {
    const { peerName } = getEls();
    const biz = getBusinessProfile();
    const sess = getSession() || {};

    openModalBox(
      "Africa Messenger — Espace Business",
      function (body) {
        body.innerHTML = `
          <div style="font-size:12px;color:#667781;margin-bottom:10px;">
            Compte : <strong>${sess.name || "Utilisateur"}</strong> (${sess.phone || "Non défini"})
          </div>
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Nom Business</label>
          <input id="amBizName" type="text" value="${biz.brandName}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Horaires</label>
          <input id="amBizHours" type="text" value="${biz.hours}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
          <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Présentation</label>
          <textarea id="amBizBio" rows="2" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;">${biz.bio}</textarea>
        `;
      },
      function (actions, close) {
        const switchBtn = document.createElement("button");
        switchBtn.type = "button";
        switchBtn.textContent = "Changer compte";
        switchBtn.style.cssText = "padding:7px 12px;border:none;border-radius:8px;background:#fdecea;color:#d93025;font-weight:600;cursor:pointer;margin-right:auto;";
        switchBtn.addEventListener("click", function () {
          localStorage.removeItem(STORAGE_KEYS.session);
          close();
          window.location.reload();
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.textContent = "Enregistrer";
        saveBtn.style.cssText = "padding:7px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;";
        saveBtn.addEventListener("click", function () {
          const modalBody = document.getElementById("appModalBody");
          const updated = {
            brandName: (modalBody.querySelector("#amBizName").value || "").trim() || "Africa Messenger",
            hours: (modalBody.querySelector("#amBizHours").value || "").trim(),
            bio: (modalBody.querySelector("#amBizBio").value || "").trim()
          };
          localStorage.setItem(STORAGE_KEYS.businessProfile, JSON.stringify(updated));
          if (peerName) peerName.textContent = updated.brandName;
          close();
        });

        actions.appendChild(switchBtn);
        actions.appendChild(saveBtn);
      }
    );
  }

  function mountHeaderAndFilterBar() {
    const { headerActions, chatMain } = getEls();
    if (headerActions && !headerActions.dataset.ready) {
      headerActions.dataset.ready = "1";
      [
        { label: "📞", title: "Appel audio", fn: function () { launchFullscreenCall(false); } },
        { label: "📹", title: "Appel vidéo", fn: function () { launchFullscreenCall(true); } },
        { label: "⚡", title: "Réponses rapides", fn: openQuickRepliesModal },
        { label: "🏪", title: "Espace Business", fn: openBusinessModal }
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

    const headerLeft = document.querySelector(".chat-header-left");
    if (headerLeft && !headerLeft.dataset.profileBound) {
      headerLeft.dataset.profileBound = "1";
      headerLeft.addEventListener("click", function (ev) {
        if (ev.target && ev.target.closest("#backBtn")) return;
        openActiveChatOrGroupInspector();
      });
    }

    if (chatMain && !document.getElementById("amFilterBar")) {
      const bar = document.createElement("div");
      bar.id = "amFilterBar";
      bar.style.cssText =
        "display:flex;align-items:center;gap:6px;padding:6px 10px;background:#f0f2f5;border-bottom:1px solid #e9edef;";
      bar.innerHTML = `
        <input id="amSearchInput" type="search" placeholder="Rechercher..."
          style="flex:1;min-width:110px;padding:6px 10px;border:1px solid #d1d7db;border-radius:16px;font-size:12px;background:#fff;" />
        <button type="button" data-f="all" style="padding:5px 9px;border:none;border-radius:14px;font-size:11px;font-weight:700;background:#128c7e;color:#fff;cursor:pointer;">Tous</button>
        <button type="button" data-f="media" style="padding:5px 9px;border:none;border-radius:14px;font-size:11px;font-weight:600;background:#fff;color:#111b21;cursor:pointer;">Médias</button>
        <button type="button" id="amReloadBtn" title="Actualiser" style="padding:5px 8px;border:none;border-radius:14px;font-size:12px;background:#fff;color:#111b21;cursor:pointer;">↻</button>
      `;
      chatMain.parentNode.insertBefore(bar, chatMain);

      const searchEl = bar.querySelector("#amSearchInput");
      const filterBtns = bar.querySelectorAll("[data-f]");
      const reloadBtn = bar.querySelector("#amReloadBtn");

      function runFilter() {
        const q = (state.searchQuery || "").toLowerCase();
        document.querySelectorAll("#messagesList .msg-bubble, #messagesList .message-item, #messagesList .chat-message").forEach(function (el) {
          const matchText = !q || (el.textContent || "").toLowerCase().indexOf(q) !== -1;
          const matchMedia = state.activeFilter === "all" || Boolean(el.querySelector("audio, video, img"));
          el.style.display = matchText && matchMedia ? "" : "none";
        });
      }

      if (searchEl) {
        searchEl.addEventListener("input", function () {
          state.searchQuery = searchEl.value.trim();
          runFilter();
        });
      }

      filterBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.activeFilter = btn.dataset.f;
          filterBtns.forEach(function (b) {
            const active = b === btn;
            b.style.background = active ? "#128c7e" : "#fff";
            b.style.color = active ? "#fff" : "#111b21";
          });
          runFilter();
        });
      });

      if (reloadBtn) {
        reloadBtn.addEventListener("click", function () {
          window.location.reload();
        });
      }
    }
  }

  function bindAllEvents() {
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
          handleSendMessage();
        }
      });
    }

    if (sendBtn) sendBtn.addEventListener("click", handleSendMessage);
    if (voiceBtn) voiceBtn.addEventListener("click", toggleVoiceRecording);
    if (attachBtn) attachBtn.addEventListener("click", openMediaPicker);
    if (cancelReplyBtn) cancelReplyBtn.addEventListener("click", clearComposerContext);

    /* Appui long (tactile) et clic droit (ordinateur) */
    document.addEventListener("touchstart", function (ev) {
      const bubble = ev.target && ev.target.closest(".msg-bubble, .message-item, .chat-message");
      if (!bubble) return;
      clearTimeout(state.longPressTimer);
      state.longPressTimer = setTimeout(function () {
        openBubbleMenu(bubble);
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
      openBubbleMenu(bubble);
    });

    document.addEventListener("click", function (ev) {
      const btn = ev.target && ev.target.closest(".msg-action-btn, .reply-btn, .edit-btn, .delete-btn, [data-action]");
      if (btn) {
        const action = (btn.dataset.action || btn.textContent || "").trim().toLowerCase();
        const bubble = btn.closest(".msg-bubble, .message-item, .chat-message");
        if (!bubble) return;

        const msgId = bubble.dataset.msgId || bubble.dataset.id || "";
        const textNode = bubble.querySelector(".msg-text, .message-text");
        const currentText = textNode ? textNode.textContent.trim() : "";

        if (action === "reply" || action === "répondre") {
          setReplyContext(msgId, bubble.dataset.senderName || "Contact", currentText);
          bubble.classList.remove("am-menu-open");
        } else if (action === "edit" || action === "modifier") {
          if (!bubble.querySelector("audio")) setEditContext(bubble, msgId, currentText);
        } else if (action === "delete" || action === "supprimer") {
          if (!window.confirm("Supprimer ce message pour tout le monde ?")) return;
          if (msgId && typeof db !== "undefined" && db) {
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
          if (node && node.nodeType === 1) normalizeAllBubbles(node);
        });
      });
    });

    if (document.body) {
      normalizeAllBubbles(document.body);
      obs.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener("beforeunload", function () {
      syncActivity("");
      closeFullscreenCall();
    });

    window.africaMessengerSetPeer = watchPeerPresence;
  }

  function boot() {
    mountOnboardingOverlay();
    mountHeaderAndFilterBar();
    normalizeAllBubbles(document.body);
    listenRemoteMessageUpdates();
    bindAllEvents();
    syncComposerButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
/* === ALIGNEMENT EXACT CAPTURES AFRICA MESSENGER (DISCUSSIONS, GROUPES, CONTACTS, NOUVEAU CONTACT & GROUPE) === */
(function initAfricaMessengerExactScreens() {
  "use strict";

  const REF_STORE = {
    contacts: "amExactContactsV1",
    groups: "amExactGroupsV1",
    chats: "amExactChatsV1"
  };

  function getStored(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function setStored(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function formatNowHHMM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function openExactModal(titleText, htmlContent, wireFn) {
    const modal = document.getElementById("appModal");
    const titleEl = document.getElementById("appModalTitle");
    const bodyEl = document.getElementById("appModalBody");
    const actionsEl = document.getElementById("appModalActions");
    if (!modal || !titleEl || !bodyEl || !actionsEl) return;

    titleEl.textContent = titleText;
    bodyEl.innerHTML = htmlContent;
    actionsEl.innerHTML = "";
    modal.style.display = "flex";

    if (typeof wireFn === "function") {
      wireFn(bodyEl, actionsEl, function closeModal() {
        modal.style.display = "none";
      });
    }
  }

  function addContactAndOpenChat(contactName, rawPhone) {
    const cleanPhone = String(rawPhone || "").replace(/\s+/g, "").trim();
    const cleanName = String(contactName || cleanPhone).trim();
    if (!cleanPhone) return;

    const contacts = getStored(REF_STORE.contacts, []);
    const exists = contacts.some(function (c) {
      return c.phone === cleanPhone;
    });
    if (!exists) {
      contacts.unshift({
        id: cleanPhone,
        name: cleanName,
        phone: cleanPhone,
        source: "Africa Messenger"
      });
      setStored(REF_STORE.contacts, contacts);
    }

    const chats = getStored(REF_STORE.chats, []);
    const withoutDup = chats.filter(function (ch) {
      return ch.id !== cleanPhone;
    });
    withoutDup.unshift({
      id: cleanPhone,
      name: cleanName,
      phone: cleanPhone,
      lastMessage: "Nouvelle discussion",
      time: formatNowHHMM(),
      isGroup: false
    });
    setStored(REF_STORE.chats, withoutDup);

    if (typeof db !== "undefined" && db && typeof db.collection === "function") {
      db.collection("contacts")
        .doc(cleanPhone)
        .set({ name: cleanName, phone: cleanPhone, updatedAt: Date.now() }, { merge: true })
        .catch(function () {});
    }

    window.activePeerId = cleanPhone;
    window.activeGroupId = "";
    const peerNameEl = document.getElementById("peerName");
    const peerStatusEl = document.getElementById("peerStatus");
    if (peerNameEl) peerNameEl.textContent = cleanName;
    if (peerStatusEl) peerStatusEl.textContent = cleanPhone;

    if (typeof window.africaMessengerSetPeer === "function") {
      window.africaMessengerSetPeer(cleanPhone);
    }

    const discTab = document.querySelector('#amBottomNav [data-tab="chats"]');
    if (discTab) discTab.click();
    renderExactTabView("chats");
  }

  function openNewContactDialog() {
    openExactModal(
      "Nouveau contact",
      `
      <p style="margin:0 0 10px;font-size:13px;color:#667781;">
        Saisissez le nom et le numéro du contact pour l'enregistrer et démarrer la discussion immédiatement.
      </p>
      <label style="display:block;font-size:12px;font-weight:700;color:#111b21;margin-bottom:4px;">Nom du contact</label>
      <input id="amExactContactName" type="text" placeholder="Ex. Kofi Mensah"
        style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />
      <label style="display:block;font-size:12px;font-weight:700;color:#111b21;margin-bottom:4px;">Numéro de téléphone (format international)</label>
      <input id="amExactContactPhone" type="tel" placeholder="+229 01 90 00 00 00"
        style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;" />
      `,
      function (bodyEl, actionsEl, closeModal) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Annuler";
        cancelBtn.style.cssText =
          "padding:8px 14px;border:none;border-radius:18px;background:transparent;color:#128c7e;font-weight:700;cursor:pointer;";
        cancelBtn.addEventListener("click", closeModal);

        const chatBtn = document.createElement("button");
        chatBtn.type = "button";
        chatBtn.textContent = "Discuter";
        chatBtn.style.cssText =
          "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
        chatBtn.addEventListener("click", function () {
          const nVal = (bodyEl.querySelector("#amExactContactName").value || "").trim();
          const pVal = (bodyEl.querySelector("#amExactContactPhone").value || "").trim();
          if (!pVal) return;
          closeModal();
          addContactAndOpenChat(nVal || pVal, pVal);
        });

        actionsEl.appendChild(cancelBtn);
        actionsEl.appendChild(chatBtn);
      }
    );
  }

  function openNewGroupDialog() {
    const contacts = getStored(REF_STORE.contacts, []);
    const checks = contacts.length
      ? contacts
          .map(function (c, idx) {
            return `
            <label style="display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid #f0f2f5;font-size:13px;">
              <input type="checkbox" class="am-exact-grp-chk" value="${c.phone}" id="amExactGrp_${idx}" />
              <span>${c.name || c.phone} (${c.phone})</span>
            </label>
          `;
          })
          .join("")
      : `<div style="font-size:12px;color:#667781;padding:6px 0;">Ajoutez un numéro supplémentaire ci-dessus ou ajoutez des contacts.</div>`;

    openExactModal(
      "Nouveau groupe",
      `
      <p style="margin:0 0 10px;font-size:13px;color:#667781;">
        Donnez un nom au groupe et sélectionnez les contacts à ajouter.
      </p>
      <label style="display:block;font-size:12px;font-weight:700;color:#111b21;margin-bottom:4px;">Nom du groupe</label>
      <input id="amExactGroupName" type="text" placeholder="Ex. Famille, Commerce, Équipe..."
        style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />
      <label style="display:block;font-size:12px;font-weight:700;color:#111b21;margin-bottom:4px;">Ajouter un numéro supplémentaire (facultatif)</label>
      <input id="amExactGroupExtra" type="tel" placeholder="+229 01 90 00 00 00"
        style="width:100%;padding:10px 12px;border:1px solid #d1d7db;border-radius:10px;font-size:14px;margin-bottom:10px;" />
      <label style="display:block;font-size:12px;font-weight:700;color:#111b21;margin-bottom:4px;">Sélectionner vos contacts :</label>
      <div style="max-height:150px;overflow-y:auto;border:1px solid #e9edef;border-radius:10px;padding:4px 8px;">${checks}</div>
      `,
      function (bodyEl, actionsEl, closeModal) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Annuler";
        cancelBtn.style.cssText =
          "padding:8px 14px;border:none;border-radius:18px;background:transparent;color:#128c7e;font-weight:700;cursor:pointer;";
        cancelBtn.addEventListener("click", closeModal);

        const createBtn = document.createElement("button");
        createBtn.type = "button";
        createBtn.textContent = "Créer le groupe";
        createBtn.style.cssText =
          "padding:8px 18px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-weight:700;cursor:pointer;";
        createBtn.addEventListener("click", function () {
          const gName = (bodyEl.querySelector("#amExactGroupName").value || "").trim();
          if (!gName) return;

          const members = [];
          bodyEl.querySelectorAll(".am-exact-grp-chk:checked").forEach(function (chk) {
            if (chk.value && members.indexOf(chk.value) === -1) members.push(chk.value);
          });
          const extraNum = (bodyEl.querySelector("#amExactGroupExtra").value || "").replace(/\s+/g, "").trim();
          if (extraNum && members.indexOf(extraNum) === -1) members.push(extraNum);

          const groupId = "grp_" + Date.now();
          const groups = getStored(REF_STORE.groups, []);
          const newGrp = {
            id: groupId,
            name: gName,
            members: members,
            createdAt: Date.now()
          };
          groups.unshift(newGrp);
          setStored(REF_STORE.groups, groups);

          const chats = getStored(REF_STORE.chats, []);
          chats.unshift({
            id: groupId,
            name: gName,
            lastMessage: (members.length || 1) + " membre(s)",
            time: formatNowHHMM(),
            isGroup: true
          });
          setStored(REF_STORE.chats, chats);

          if (typeof db !== "undefined" && db && typeof db.collection === "function") {
            db.collection("groups").doc(groupId).set(newGrp, { merge: true }).catch(function () {});
          }

          closeModal();
          window.activeGroupId = groupId;
          window.activePeerId = "";
          const peerNameEl = document.getElementById("peerName");
          const peerStatusEl = document.getElementById("peerStatus");
          if (peerNameEl) peerNameEl.textContent = gName;
          if (peerStatusEl) peerStatusEl.textContent = (members.length || 1) + " membre(s)";
          renderExactTabView("chats");
        });

        actionsEl.appendChild(cancelBtn);
        actionsEl.appendChild(createBtn);
      }
    );
  }

  function triggerPhoneContactsImport() {
    if (navigator.contacts && typeof navigator.contacts.select === "function") {
      navigator.contacts
        .select(["name", "tel"], { multiple: true })
        .then(function (picked) {
          if (!picked || !picked.length) return;
          const contacts = getStored(REF_STORE.contacts, []);
          picked.forEach(function (item) {
            const cName = (item.name && item.name[0]) || "Contact";
            const cPhone = ((item.tel && item.tel[0]) || "").replace(/\s+/g, "").trim();
            if (cPhone && !contacts.some(function (c) { return c.phone === cPhone; })) {
              contacts.unshift({ id: cPhone, name: cName, phone: cPhone, source: "Téléphone" });
            }
          });
          setStored(REF_STORE.contacts, contacts);
          renderExactTabView("contacts");
        })
        .catch(function () {
          openVcfFilePicker();
        });
      return;
    }
    openVcfFilePicker();
  }

  function openVcfFilePicker() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".vcf,text/vcard";
    inp.style.display = "none";
    inp.addEventListener("change", function () {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        const raw = String(reader.result || "");
        const lines = raw.split(/\r?\n/);
        let curName = "";
        let curTel = "";
        const contacts = getStored(REF_STORE.contacts, []);

        function flushCard() {
          const cleanT = curTel.replace(/\s+/g, "").trim();
          if (cleanT && !contacts.some(function (c) { return c.phone === cleanT; })) {
            contacts.unshift({
              id: cleanT,
              name: curName || cleanT,
              phone: cleanT,
              source: ".vcf / Carnet"
            });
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
            flushCard();
          }
        });

        setStored(REF_STORE.contacts, contacts);
        renderExactTabView("contacts");
      };
      reader.readAsText(file);
    });
    document.body.appendChild(inp);
    inp.click();
    setTimeout(function () {
      inp.remove();
    }, 3000);
  }

  function renderExactTabView(tabName) {
    const hubView = document.getElementById("amHubView");
    if (!hubView) return;

    const contacts = getStored(REF_STORE.contacts, []);
    const groups = getStored(REF_STORE.groups, []);
    const chats = getStored(REF_STORE.chats, []);

    if (tabName === "contacts") {
      const rows = contacts.length
        ? contacts
            .map(function (c, i) {
              const badge = (c.phone || "AM").replace(/\D/g, "").slice(-2) || "AM";
              return `
              <div data-exact-ct="${i}" style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid #f0f2f5;cursor:pointer;">
                <span style="width:40px;height:40px;border-radius:50%;background:#f0f2f5;color:#111b21;font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${badge}</span>
                <div style="min-width:0;flex:1;">
                  <div style="font-size:15px;font-weight:700;color:#111b21;">${c.name || c.phone}</div>
                  <div style="font-size:12px;color:#667781;">${c.phone} • ${c.source || "Africa Messenger"}</div>
                </div>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;padding:10px 0;">Aucun contact enregistré. Utilisez « Nouveau contact (Nom & Numéro) ».</div>`;

      hubView.innerHTML = `
        <div class="am-tab-panel">
          <div style="font-size:16px;font-weight:700;color:#111b21;">Sélectionner un contact</div>
          <div style="font-size:12px;color:#667781;margin-bottom:12px;">${contacts.length} contact(s)</div>

          <button type="button" id="amExactRowNewGroup" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:9px 4px;border:none;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">
            <span style="width:38px;height:38px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:16px;">👥+</span>
            <span>Nouveau groupe</span>
          </button>

          <button type="button" id="amExactRowNewContact" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:9px 4px;border:none;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">
            <span style="width:38px;height:38px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:16px;">👤+</span>
            <span>Nouveau contact (Nom & Numéro)</span>
          </button>

          <button type="button" id="amExactRowPhoneContacts" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:9px 4px;border:none;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">
            <span style="width:38px;height:38px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:16px;">📇</span>
            <span>Contacts du téléphone (.vcf / Carnet)</span>
          </button>
        </div>

        <div class="am-tab-panel">
          <div style="font-size:13px;font-weight:700;color:#667781;margin-bottom:6px;">Contacts sur Africa Messenger & Téléphone</div>
          ${rows}
        </div>
      `;

      hubView.querySelector("#amExactRowNewGroup").addEventListener("click", openNewGroupDialog);
      hubView.querySelector("#amExactRowNewContact").addEventListener("click", openNewContactDialog);
      hubView.querySelector("#amExactRowPhoneContacts").addEventListener("click", triggerPhoneContactsImport);

      hubView.querySelectorAll("[data-exact-ct]").forEach(function (el) {
        el.addEventListener("click", function () {
          const c = contacts[Number(el.dataset.exactCt)];
          if (c) addContactAndOpenChat(c.name, c.phone);
        });
      });
    } else if (tabName === "groups") {
      const grpRows = groups.length
        ? groups
            .map(function (g) {
              const count = (g.members && g.members.length) || 1;
              return `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 4px;border-bottom:1px solid #f0f2f5;">
                <div>
                  <div style="font-size:15px;font-weight:700;">${g.name}</div>
                  <div style="font-size:12px;color:#667781;">${count} membre(s)</div>
                </div>
                <button type="button" data-open-exact-grp="${g.id}" style="padding:6px 12px;border:none;border-radius:14px;background:#128c7e;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Ouvrir</button>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;">Aucun groupe actif.</div>`;

      hubView.innerHTML = `
        <div class="am-tab-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <div style="font-size:16px;font-weight:700;">Groupes</div>
            <button type="button" id="amExactCreateGrpTop" style="padding:7px 12px;border:none;border-radius:16px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;">+ Nouveau groupe</button>
          </div>
          ${grpRows}
        </div>
      `;
      hubView.querySelector("#amExactCreateGrpTop").addEventListener("click", openNewGroupDialog);
      hubView.querySelectorAll("[data-open-exact-grp]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const found = groups.find(function (item) { return item.id === btn.dataset.openExactGrp; });
          if (found) {
            window.activeGroupId = found.id;
            const peerNameEl = document.getElementById("peerName");
            if (peerNameEl) peerNameEl.textContent = found.name;
            const dTab = document.querySelector('#amBottomNav [data-tab="chats"]');
            if (dTab) dTab.click();
          }
        });
      });
    } else if (tabName === "chats" && chats.length) {
      // S'assure que les discussions créées figurent aussi facilement en tête de liste
      const strip = document.getElementById("amLiveContactsStrip");
      if (strip) {
        strip.innerHTML = chats
          .slice(0, 12)
          .map(function (ch, idx) {
            return `
            <button type="button" data-exact-chat-pill="${idx}"
              style="display:flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #d1d7db;border-radius:999px;background:#f0f2f5;color:#111b21;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;flex-shrink:0;">
              <span>${ch.isGroup ? "👥" : "💬"}</span>
              <span>${ch.name}</span>
            </button>
          `;
          })
          .join("");

        strip.querySelectorAll("[data-exact-chat-pill]").forEach(function (pill) {
          pill.addEventListener("click", function () {
            const ch = chats[Number(pill.dataset.exactChatPill)];
            if (!ch) return;
            window.activeGroupId = ch.isGroup ? ch.id : "";
            window.activePeerId = ch.isGroup ? "" : ch.id;
            const peerNameEl = document.getElementById("peerName");
            const peerStatusEl = document.getElementById("peerStatus");
            if (peerNameEl) peerNameEl.textContent = ch.name;
            if (peerStatusEl) peerStatusEl.textContent = ch.lastMessage || "En ligne";
          });
        });
      }
    }
  }

  function bindExactNavAndFab() {
    const nav = document.getElementById("amBottomNav");
    if (nav && !nav.dataset.exactLabelsApplied) {
      nav.dataset.exactLabelsApplied = "1";
      nav.innerHTML = `
        <button type="button" class="am-nav-btn active" data-tab="chats"><span>💬</span><span>Discussions</span></button>
        <button type="button" class="am-nav-btn" data-tab="groups"><span>◎</span><span>Groupes</span></button>
        <button type="button" class="am-nav-btn" data-tab="contacts"><span>👥</span><span>Contacts</span></button>
        <button type="button" class="am-nav-btn" data-tab="tools"><span>🏪</span><span>Outils</span></button>
      `;

      nav.querySelectorAll(".am-nav-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const targetTab = btn.dataset.tab;
          nav.querySelectorAll(".am-nav-btn").forEach(function (b) {
            b.classList.toggle("active", b === btn);
          });

          const messagesList = document.getElementById("messagesList");
          const hubView = document.getElementById("amHubView");
          const composer = document.getElementById("chatComposer");
          const filterBar = document.getElementById("amFilterBar");

          if (targetTab === "chats") {
            if (messagesList) messagesList.style.display = "";
            if (hubView) hubView.style.display = "none";
            if (composer) composer.style.display = "";
            if (filterBar) filterBar.style.display = "";
            renderExactTabView("chats");
          } else {
            if (messagesList) messagesList.style.display = "none";
            if (hubView) hubView.style.display = "block";
            if (composer) composer.style.display = "none";
            if (filterBar) filterBar.style.display = "none";
            renderExactTabView(targetTab);
          }
        });
      });
    }

    const fab = document.getElementById("amFabNew");
    if (fab && !fab.dataset.exactFabBound) {
      fab.dataset.exactFabBound = "1";
      fab.style.background = "#25d366";
      fab.style.color = "#0b141a";
      fab.addEventListener("click", function (ev) {
        ev.stopImmediatePropagation();
        const activeBtn = document.querySelector("#amBottomNav .am-nav-btn.active");
        const curTab = (activeBtn && activeBtn.dataset.tab) || "chats";
        if (curTab === "groups") {
          openNewGroupDialog();
        } else {
          openNewContactDialog();
        }
      }, true);
    }

    renderExactTabView("chats");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindExactNavAndFab);
  } else {
    bindExactNavAndFab();
  }
})();
/* === MENUS ⋮ (LISTE & CONVERSATION), RECHERCHE DISCUSSIONS, FAB ADAPTATIF & OUTILS COMPLETS === */
(function initAfricaMessengerFullReferenceUI() {
  "use strict";

  const REF_KEYS = {
    lists: "amCustomListsV1",
    starred: "amStarredItemsV1",
    muted: "amMutedChatsV1",
    ephemeral: "amEphemeralChatsV1",
    blocked: "amBlockedUsersV1",
    bizTools: "amBusinessToolsConfigV1",
    contacts: "amContactsListV1",
    groups: "amGroupsListV1"
  };

  function readRef(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeRef(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function showRefModal(titleText, bodyHtml, onReady) {
    const modal = document.getElementById("appModal");
    const titleEl = document.getElementById("appModalTitle");
    const bodyEl = document.getElementById("appModalBody");
    const actionsEl = document.getElementById("appModalActions");
    if (!modal || !titleEl || !bodyEl || !actionsEl) return;

    titleEl.textContent = titleText;
    bodyEl.innerHTML = bodyHtml;
    actionsEl.innerHTML = "";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Fermer";
    closeBtn.style.cssText =
      "padding:7px 14px;border:none;border-radius:8px;background:#e9edef;color:#111b21;font-weight:600;cursor:pointer;";
    closeBtn.addEventListener("click", function () {
      modal.style.display = "none";
    });
    actionsEl.appendChild(closeBtn);

    modal.style.display = "flex";
    if (typeof onReady === "function") {
      onReady(bodyEl, actionsEl, function closeNow() {
        modal.style.display = "none";
      });
    }
  }

  function openListOverflowMenu() {
    showRefModal(
      "Options",
      `
      <div style="display:flex;flex-direction:column;gap:6px;">
        <button type="button" data-ref-act="new-group" style="text-align:left;padding:10px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;font-weight:600;cursor:pointer;">👥 Nouveau groupe</button>
        <button type="button" data-ref-act="lists" style="text-align:left;padding:10px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;font-weight:600;cursor:pointer;">📋 Listes</button>
        <button type="button" data-ref-act="devices" style="text-align:left;padding:10px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;font-weight:600;cursor:pointer;">💻 Appareils connectés</button>
        <button type="button" data-ref-act="starred" style="text-align:left;padding:10px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;font-weight:600;cursor:pointer;">⭐ Important</button>
        <button type="button" data-ref-act="events" style="text-align:left;padding:10px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;font-weight:600;cursor:pointer;">📅 Événements</button>
        <button type="button" data-ref-act="settings" style="text-align:left;padding:10px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;font-weight:600;cursor:pointer;">⚙️ Paramètres</button>
        <button type="button" data-ref-act="logout" style="text-align:left;padding:10px 12px;border:1px solid #fdecea;border-radius:8px;background:#fdecea;color:#d93025;font-size:14px;font-weight:700;cursor:pointer;">🚪 Se déconnecter</button>
      </div>
      `,
      function (bodyEl, _actionsEl, closeNow) {
        bodyEl.querySelectorAll("[data-ref-act]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const act = btn.dataset.refAct;
            closeNow();
            if (act === "new-group") {
              const gBtn = document.getElementById("amHubCreateGroupBtn") || document.getElementById("amMenuNewGroup");
              if (gBtn) gBtn.click();
            } else if (act === "lists") {
              const lists = readRef(REF_KEYS.lists, ["Clients VIP", "Équipe"]);
              showRefModal(
                "Listes",
                `<div style="font-size:13px;margin-bottom:8px;">Listes enregistrées : <strong>${lists.join(", ") || "Aucune"}</strong></div>
                 <input id="amNewListInp" type="text" placeholder="Nom de la nouvelle liste" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;" />`,
                function (b, a, c) {
                  const addL = document.createElement("button");
                  addL.type = "button";
                  addL.textContent = "Ajouter";
                  addL.style.cssText = "padding:7px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;";
                  addL.addEventListener("click", function () {
                    const val = (b.querySelector("#amNewListInp").value || "").trim();
                    if (val) {
                      lists.push(val);
                      writeRef(REF_KEYS.lists, lists);
                    }
                    c();
                  });
                  a.appendChild(addL);
                }
              );
            } else if (act === "devices") {
              showRefModal(
                "Appareils connectés",
                `<div style="font-size:13px;color:#111b21;">Session active sur ce navigateur / PWA.</div>
                 <div style="font-size:12px;color:#667781;margin-top:4px;">Plateforme : ${navigator.platform || "Mobile / Web"}</div>`
              );
            } else if (act === "starred") {
              const starred = readRef(REF_KEYS.starred, []);
              showRefModal(
                "Messages importants",
                starred.length
                  ? starred.map(function (s) { return `<div style="padding:6px 0;border-bottom:1px solid #f0f2f5;font-size:13px;">⭐ ${s}</div>`; }).join("")
                  : `<div style="font-size:13px;color:#667781;">Aucun message marqué important.</div>`
              );
            } else if (act === "events") {
              showRefModal(
                "Événements",
                `<div style="font-size:13px;color:#667781;">Aucun événement planifié pour le moment.</div>`
              );
            } else if (act === "settings") {
              const toolsTab = document.querySelector('#amBottomNav [data-tab="tools"]');
              if (toolsTab) toolsTab.click();
            } else if (act === "logout") {
              localStorage.removeItem("africaMessengerSessionV1");
              localStorage.removeItem("africaMessengerUserId");
              window.location.reload();
            }
          });
        });
      }
    );
  }

  function openChatOverflowMenu() {
    const peerName = (document.getElementById("peerName") && document.getElementById("peerName").textContent.trim()) || "Contact";
    const peerKey = window.activePeerId || window.activeGroupId || peerName;
    const mutedList = readRef(REF_KEYS.muted, []);
    const ephemeralList = readRef(REF_KEYS.ephemeral, []);
    const isMuted = mutedList.indexOf(peerKey) !== -1;
    const isEph = ephemeralList.indexOf(peerKey) !== -1;

    showRefModal(
      peerName,
      `
      <div style="display:flex;flex-direction:column;gap:6px;">
        <button type="button" data-chat-act="info" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;cursor:pointer;">👤 Afficher le contact</button>
        <button type="button" data-chat-act="search" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;cursor:pointer;">🔍 Rechercher</button>
        <button type="button" data-chat-act="add-list" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;cursor:pointer;">📋 Ajouter à la liste</button>
        <button type="button" data-chat-act="mute" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;cursor:pointer;">🔕 Mode silencieux (${isMuted ? "Activé" : "Désactivé"})</button>
        <button type="button" data-chat-act="ephemeral" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;cursor:pointer;">⏳ Messages éphémères (${isEph ? "Activé" : "Désactivé"})</button>
        <button type="button" data-chat-act="new-group" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;font-size:14px;cursor:pointer;">👥 Nouveau groupe</button>
        <button type="button" data-chat-act="block" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;color:#d93025;font-size:14px;cursor:pointer;">🚫 Bloquer</button>
        <button type="button" data-chat-act="report" style="text-align:left;padding:9px 12px;border:1px solid #e9edef;border-radius:8px;background:#f8f9fa;color:#d93025;font-size:14px;cursor:pointer;">⚠️ Signaler</button>
      </div>
      `,
      function (bodyEl, _actionsEl, closeNow) {
        bodyEl.querySelectorAll("[data-chat-act]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const act = btn.dataset.chatAct;
            closeNow();
            if (act === "info") {
              const headerLeft = document.querySelector(".chat-header-left");
              if (headerLeft) headerLeft.click();
            } else if (act === "search") {
              const sInp = document.getElementById("amSearchInput");
              if (sInp) sInp.focus();
            } else if (act === "add-list") {
              const lists = readRef(REF_KEYS.lists, ["Clients VIP"]);
              writeRef(REF_KEYS.lists, lists);
              alert(peerName + " associé à vos listes (" + lists[0] + ").");
            } else if (act === "mute") {
              const idx = mutedList.indexOf(peerKey);
              if (idx === -1) mutedList.push(peerKey);
              else mutedList.splice(idx, 1);
              writeRef(REF_KEYS.muted, mutedList);
            } else if (act === "ephemeral") {
              const idx = ephemeralList.indexOf(peerKey);
              if (idx === -1) ephemeralList.push(peerKey);
              else ephemeralList.splice(idx, 1);
              writeRef(REF_KEYS.ephemeral, ephemeralList);
            } else if (act === "new-group") {
              const gBtn = document.getElementById("amHubCreateGroupBtn") || document.getElementById("amMenuNewGroup");
              if (gBtn) gBtn.click();
            } else if (act === "block") {
              const blocked = readRef(REF_KEYS.blocked, []);
              if (blocked.indexOf(peerKey) === -1) blocked.push(peerKey);
              writeRef(REF_KEYS.blocked, blocked);
              alert(peerName + " a été bloqué.");
            } else if (act === "report") {
              alert("Signalement enregistré pour " + peerName + ".");
            }
          });
        });
      }
    );
  }

  function enhanceToolsPanelWithBusinessItems() {
    const hubView = document.getElementById("amHubView");
    if (!hubView || hubView.dataset.refBizAdded === "1") return;

    const bizCfg = readRef(REF_KEYS.bizTools, {
      welcomeMsg: "Bienvenue sur Africa Messenger ! Comment puis-je vous aider ?",
      awayMsg: "Nous sommes actuellement indisponibles, nous vous répondons dès que possible.",
      address: "Cotonou / Abomey-Calavi, Bénin",
      website: "https://africa-messenger21.vercel.app/"
    });

    const panel = document.createElement("div");
    panel.className = "am-tab-panel";
    panel.innerHTML = `
      <div style="font-size:14px;font-weight:700;margin-bottom:8px;">Outils Business & Compte</div>
      <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
        <div style="padding:8px;background:#f8f9fa;border-radius:8px;">
          <strong>Message d'accueil :</strong> ${bizCfg.welcomeMsg}
        </div>
        <div style="padding:8px;background:#f8f9fa;border-radius:8px;">
          <strong>Message d'absence :</strong> ${bizCfg.awayMsg}
        </div>
        <div style="padding:8px;background:#f8f9fa;border-radius:8px;">
          <strong>Profil entreprise :</strong> ${bizCfg.address} • <a href="${bizCfg.website}" target="_blank" rel="noopener noreferrer" class="msg-link">${bizCfg.website}</a>
        </div>
        <button type="button" id="amEditBizToolsBtn" style="padding:8px 12px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:700;cursor:pointer;align-self:flex-start;">
          Modifier les outils Business
        </button>
      </div>
    `;

    panel.querySelector("#amEditBizToolsBtn").addEventListener("click", function () {
      showRefModal(
        "Configurer les outils Business",
        `
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Message d'accueil</label>
        <input id="amCfgWelcome" type="text" value="${bizCfg.welcomeMsg}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Message d'absence</label>
        <input id="amCfgAway" type="text" value="${bizCfg.awayMsg}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:3px;">Adresse & Site web</label>
        <input id="amCfgAddress" type="text" value="${bizCfg.address}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;margin-bottom:8px;" />
        <input id="amCfgWebsite" type="text" value="${bizCfg.website}" style="width:100%;padding:8px 10px;border:1px solid #d1d7db;border-radius:8px;" />
        `,
        function (b, a, c) {
          const saveB = document.createElement("button");
          saveB.type = "button";
          saveB.textContent = "Enregistrer";
          saveB.style.cssText = "padding:7px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;";
          saveB.addEventListener("click", function () {
            const next = {
              welcomeMsg: (b.querySelector("#amCfgWelcome").value || "").trim(),
              awayMsg: (b.querySelector("#amCfgAway").value || "").trim(),
              address: (b.querySelector("#amCfgAddress").value || "").trim(),
              website: (b.querySelector("#amCfgWebsite").value || "").trim()
            };
            writeRef(REF_KEYS.bizTools, next);
            hubView.dataset.refBizAdded = "";
            c();
            enhanceToolsPanelWithBusinessItems();
          });
          a.appendChild(saveB);
        }
      );
    });

    hubView.appendChild(panel);
    hubView.dataset.refBizAdded = "1";
  }

  function mountOverflowButtons() {
    const headerActions = document.getElementById("chatHeaderActions");
    if (headerActions && !headerActions.dataset.refMoreBound) {
      headerActions.dataset.refMoreBound = "1";

      const chatMoreBtn = document.createElement("button");
      chatMoreBtn.type = "button";
      chatMoreBtn.className = "icon-btn";
      chatMoreBtn.title = "Plus d'options";
      chatMoreBtn.setAttribute("aria-label", "Plus d'options");
      chatMoreBtn.textContent = "⋮";
      chatMoreBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        openChatOverflowMenu();
      });
      headerActions.appendChild(chatMoreBtn);
    }

    const filterBar = document.getElementById("amFilterBar");
    if (filterBar && !document.getElementById("amListMenuBtn")) {
      const listMore = document.createElement("button");
      listMore.id = "amListMenuBtn";
      listMore.type = "button";
      listMore.title = "Menu principal";
      listMore.textContent = "⋮";
      listMore.style.cssText =
        "padding:5px 8px;border:none;border-radius:14px;font-size:14px;font-weight:700;background:#fff;color:#111b21;cursor:pointer;";
      listMore.addEventListener("click", openListOverflowMenu);
      filterBar.appendChild(listMore);
    }

    document.querySelectorAll("#amBottomNav .am-nav-btn").forEach(function (tabBtn) {
      if (tabBtn.dataset.refTabHooked) return;
      tabBtn.dataset.refTabHooked = "1";
      tabBtn.addEventListener("click", function () {
        const t = tabBtn.dataset.tab;
        const fab = document.getElementById("amFabNew");
        if (fab) {
          if (t === "updates") fab.textContent = "✎";
          else if (t === "calls") fab.textContent = "📞";
          else fab.textContent = "+";
        }
        if (t === "tools") {
          setTimeout(enhanceToolsPanelWithBusinessItems, 60);
        }
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountOverflowButtons);
  } else {
    mountOverflowButtons();
  }
})();
/* === FORCE GROS BOUTON VERT + , 4 ONGLETS & ÉCRANS AFRICA MESSENGER (CAPTURES RÉFÉRENCE) === */
(function forceAfricaMessengerReferenceUI() {
  "use strict";

  const STORE = {
    contacts: "amExactContactsV1",
    groups: "amExactGroupsV1",
    chats: "amExactChatsV1"
  };

  function loadArr(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveArr(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (e) {}
  }

  function nowHM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function ensureModalBox() {
    let modal = document.getElementById("appModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "appModal";
      modal.style.cssText =
        "position:fixed;inset:0;background:rgba(11,20,26,0.58);display:flex;align-items:center;justify-content:center;padding:16px;z-index:10050;";
      modal.innerHTML = `
        <div style="width:100%;max-width:410px;background:#ffffff;border-radius:22px;padding:18px;box-shadow:0 12px 32px rgba(0,0,0,0.28);max-height:88dvh;overflow-y:auto;">
          <h3 id="appModalTitle" style="margin:0 0 8px;font-size:18px;color:#111b21;"></h3>
          <div id="appModalBody"></div>
          <div id="appModalActions" style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    return {
      modal: modal,
      title: modal.querySelector("#appModalTitle") || document.getElementById("appModalTitle"),
      body: modal.querySelector("#appModalBody") || document.getElementById("appModalBody"),
      actions: modal.querySelector("#appModalActions") || document.getElementById("appModalActions")
    };
  }

  function openRefModal(titleText, htmlBody, setupFn) {
    const { modal, title, body, actions } = ensureModalBox();
    if (!modal || !title || !body || !actions) return;

    title.textContent = titleText;
    body.innerHTML = htmlBody;
    actions.innerHTML = "";
    modal.style.display = "flex";

    const close = function () {
      modal.style.display = "none";
    };

    if (typeof setupFn === "function") {
      setupFn(body, actions, close);
    }
  }

  function openChatWithContact(name, phone) {
    const cleanPhone = String(phone || "").replace(/\s+/g, "").trim();
    const cleanName = String(name || cleanPhone).trim();
    if (!cleanPhone) return;

    const contacts = loadArr(STORE.contacts);
    if (!contacts.some(function (c) { return c.phone === cleanPhone; })) {
      contacts.unshift({ id: cleanPhone, name: cleanName, phone: cleanPhone, source: "Africa Messenger" });
      saveArr(STORE.contacts, contacts);
    }

    const chats = loadArr(STORE.chats).filter(function (ch) { return ch.id !== cleanPhone; });
    chats.unshift({
      id: cleanPhone,
      name: cleanName,
      phone: cleanPhone,
      lastMessage: "Nouvelle discussion",
      time: nowHM(),
      isGroup: false
    });
    saveArr(STORE.chats, chats);

    window.activePeerId = cleanPhone;
    window.activeGroupId = "";

    const peerNameEl = document.getElementById("peerName");
    const peerStatusEl = document.getElementById("peerStatus");
    if (peerNameEl) peerNameEl.textContent = cleanName;
    if (peerStatusEl) peerStatusEl.textContent = cleanPhone;

    if (typeof window.africaMessengerSetPeer === "function") {
      window.africaMessengerSetPeer(cleanPhone);
    }

    showScreenTab("chats");
  }

  function openNewContactModal() {
    openRefModal(
      "Nouveau contact",
      `
      <p style="margin:0 0 12px;font-size:13px;color:#667781;line-height:1.4;">
        Saisissez le nom et le numéro du contact pour l'enregistrer et démarrer la discussion immédiatement.
      </p>
      <label style="display:block;font-size:13px;font-weight:700;color:#111b21;margin-bottom:5px;">Nom du contact</label>
      <input id="amRefContactName" type="text" placeholder="Ex. Kofi Mensah"
        style="width:100%;padding:11px 12px;border:1.5px solid #25d366;border-radius:12px;font-size:15px;margin-bottom:12px;box-sizing:border-box;" />
      <label style="display:block;font-size:13px;font-weight:700;color:#111b21;margin-bottom:5px;">Numéro de téléphone (format international)</label>
      <input id="amRefContactPhone" type="tel" placeholder="+229 01 90 00 00 00"
        style="width:100%;padding:11px 12px;border:1px solid #d1d7db;border-radius:12px;font-size:15px;box-sizing:border-box;" />
      `,
      function (body, actions, close) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Annuler";
        cancelBtn.style.cssText =
          "padding:9px 16px;border:none;border-radius:20px;background:transparent;color:#128c7e;font-size:14px;font-weight:700;cursor:pointer;";
        cancelBtn.addEventListener("click", close);

        const discussBtn = document.createElement("button");
        discussBtn.type = "button";
        discussBtn.textContent = "Discuter";
        discussBtn.style.cssText =
          "padding:9px 20px;border:none;border-radius:20px;background:#25d366;color:#0b141a;font-size:14px;font-weight:700;cursor:pointer;";
        discussBtn.addEventListener("click", function () {
          const nVal = (body.querySelector("#amRefContactName").value || "").trim();
          const pVal = (body.querySelector("#amRefContactPhone").value || "").trim();
          if (!pVal) return;
          close();
          openChatWithContact(nVal || pVal, pVal);
        });

        actions.appendChild(cancelBtn);
        actions.appendChild(discussBtn);
      }
    );
  }

  function openNewGroupModal() {
    const contacts = loadArr(STORE.contacts);
    const checksHtml = contacts.length
      ? contacts
          .map(function (c, idx) {
            return `
            <label style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid #f0f2f5;font-size:14px;cursor:pointer;">
              <input type="checkbox" class="am-ref-grp-chk" value="${c.phone}" id="amRefGrpChk_${idx}" style="width:17px;height:17px;" />
              <span>${c.name || c.phone} (${c.phone})</span>
            </label>
          `;
          })
          .join("")
      : `<div style="font-size:13px;color:#667781;padding:8px 4px;">Ajoutez un numéro supplémentaire ci-dessus ou ajoutez des contacts.</div>`;

    openRefModal(
      "Nouveau groupe",
      `
      <p style="margin:0 0 12px;font-size:13px;color:#667781;line-height:1.4;">
        Donnez un nom au groupe et sélectionnez les contacts à ajouter.
      </p>
      <label style="display:block;font-size:13px;font-weight:700;color:#111b21;margin-bottom:5px;">Nom du groupe</label>
      <input id="amRefGroupName" type="text" placeholder="Ex. Famille, Commerce, Équipe..."
        style="width:100%;padding:11px 12px;border:1.5px solid #25d366;border-radius:12px;font-size:15px;margin-bottom:12px;box-sizing:border-box;" />
      <label style="display:block;font-size:13px;font-weight:700;color:#111b21;margin-bottom:5px;">Ajouter un numéro supplémentaire (facultatif)</label>
      <input id="amRefGroupExtra" type="tel" placeholder="+229 01 90 00 00 00"
        style="width:100%;padding:11px 12px;border:1px solid #d1d7db;border-radius:12px;font-size:15px;margin-bottom:12px;box-sizing:border-box;" />
      <label style="display:block;font-size:13px;font-weight:700;color:#111b21;margin-bottom:5px;">Sélectionner vos contacts :</label>
      <div style="max-height:150px;overflow-y:auto;border:1px solid #e9edef;border-radius:12px;padding:4px 8px;">${checksHtml}</div>
      `,
      function (body, actions, close) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Annuler";
        cancelBtn.style.cssText =
          "padding:9px 16px;border:none;border-radius:20px;background:transparent;color:#128c7e;font-size:14px;font-weight:700;cursor:pointer;";
        cancelBtn.addEventListener("click", close);

        const createBtn = document.createElement("button");
        createBtn.type = "button";
        createBtn.textContent = "Créer le groupe";
        createBtn.style.cssText =
          "padding:9px 20px;border:none;border-radius:20px;background:#25d366;color:#0b141a;font-size:14px;font-weight:700;cursor:pointer;";
        createBtn.addEventListener("click", function () {
          const gName = (body.querySelector("#amRefGroupName").value || "").trim();
          if (!gName) return;

          const members = [];
          body.querySelectorAll(".am-ref-grp-chk:checked").forEach(function (chk) {
            if (chk.value && members.indexOf(chk.value) === -1) members.push(chk.value);
          });
          const extra = (body.querySelector("#amRefGroupExtra").value || "").replace(/\s+/g, "").trim();
          if (extra && members.indexOf(extra) === -1) members.push(extra);

          const groupId = "grp_" + Date.now();
          const groups = loadArr(STORE.groups);
          groups.unshift({ id: groupId, name: gName, members: members, createdAt: Date.now() });
          saveArr(STORE.groups, groups);

          const chats = loadArr(STORE.chats);
          chats.unshift({
            id: groupId,
            name: gName,
            lastMessage: (members.length || 1) + " membre(s)",
            time: nowHM(),
            isGroup: true
          });
          saveArr(STORE.chats, chats);

          close();
          window.activeGroupId = groupId;
          window.activePeerId = "";
          const peerNameEl = document.getElementById("peerName");
          if (peerNameEl) peerNameEl.textContent = gName;
          showScreenTab("chats");
        });

        actions.appendChild(cancelBtn);
        actions.appendChild(createBtn);
      }
    );
  }

  function importPhoneOrVcfContacts() {
    if (navigator.contacts && typeof navigator.contacts.select === "function") {
      navigator.contacts
        .select(["name", "tel"], { multiple: true })
        .then(function (list) {
          if (!list || !list.length) return;
          const contacts = loadArr(STORE.contacts);
          list.forEach(function (item) {
            const cName = (item.name && item.name[0]) || "Contact";
            const cPhone = ((item.tel && item.tel[0]) || "").replace(/\s+/g, "").trim();
            if (cPhone && !contacts.some(function (c) { return c.phone === cPhone; })) {
              contacts.unshift({ id: cPhone, name: cName, phone: cPhone, source: "Téléphone" });
            }
          });
          saveArr(STORE.contacts, contacts);
          showScreenTab("contacts");
        })
        .catch(function () {
          pickVcfFile();
        });
      return;
    }
    pickVcfFile();
  }

  function pickVcfFile() {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".vcf,text/vcard";
    fileInput.style.display = "none";
    fileInput.addEventListener("change", function () {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = function () {
        const text = String(reader.result || "");
        const lines = text.split(/\r?\n/);
        let n = "";
        let t = "";
        const contacts = loadArr(STORE.contacts);

        function saveCard() {
          const clean = t.replace(/\s+/g, "").trim();
          if (clean && !contacts.some(function (c) { return c.phone === clean; })) {
            contacts.unshift({ id: clean, name: n || clean, phone: clean, source: ".vcf" });
          }
          n = "";
          t = "";
        }

        lines.forEach(function (line) {
          if (/^BEGIN:VCARD/i.test(line)) {
            n = "";
            t = "";
          } else if (/^FN[:;]/i.test(line)) {
            n = line.replace(/^FN[^:]*:/i, "").trim();
          } else if (/^TEL[:;]/i.test(line)) {
            t = line.replace(/^TEL[^:]*:/i, "").trim();
          } else if (/^END:VCARD/i.test(line)) {
            saveCard();
          }
        });

        saveArr(STORE.contacts, contacts);
        showScreenTab("contacts");
      };
      reader.readAsText(f);
    });
    document.body.appendChild(fileInput);
    fileInput.click();
    setTimeout(function () {
      fileInput.remove();
    }, 3000);
  }

  function ensureScreenContainer() {
    let box = document.getElementById("amForceScreenView");
    if (!box) {
      box = document.createElement("section");
      box.id = "amForceScreenView";
      box.style.cssText =
        "display:none;position:fixed;left:0;right:0;top:58px;bottom:56px;overflow-y:auto;background:#ffffff;z-index:28;padding:12px 14px 86px;";
      document.body.appendChild(box);
    }
    return box;
  }

  function showScreenTab(tabName) {
    const box = ensureScreenContainer();
    const contacts = loadArr(STORE.contacts);
    const groups = loadArr(STORE.groups);
    const chats = loadArr(STORE.chats);

    document.querySelectorAll("#amForceBottomBar button").forEach(function (btn) {
      const active = btn.dataset.refTab === tabName;
      btn.style.color = active ? "#075e54" : "#667781";
      btn.style.fontWeight = active ? "700" : "600";
    });

    if (tabName === "chats") {
      box.style.display = "none";
      return;
    }

    box.style.display = "block";

    if (tabName === "contacts") {
      const listHtml = contacts.length
        ? contacts
            .map(function (c, i) {
              const badge = (c.phone || "AM").replace(/\D/g, "").slice(-2) || "AM";
              return `
              <div data-open-ref-ct="${i}" style="display:flex;align-items:center;gap:12px;padding:10px 2px;border-bottom:1px solid #f0f2f5;cursor:pointer;">
                <span style="width:42px;height:42px;border-radius:50%;background:#f0f2f5;color:#111b21;font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${badge}</span>
                <div>
                  <div style="font-size:15px;font-weight:700;color:#111b21;">${c.name || c.phone}</div>
                  <div style="font-size:12px;color:#667781;">${c.phone} • ${c.source || "Africa Messenger"}</div>
                </div>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;padding:10px 0;">Aucun contact enregistré. Cliquez sur « Nouveau contact (Nom & Numéro) ».</div>`;

      box.innerHTML = `
        <div style="font-size:17px;font-weight:700;color:#111b21;">Sélectionner un contact</div>
        <div style="font-size:12px;color:#667781;margin-bottom:14px;">${contacts.length} contact(s)</div>

        <button type="button" id="amBtnNewGroupRef" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 2px;border:none;background:#fff;font-size:15px;font-weight:600;color:#111b21;cursor:pointer;">
          <span style="width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;">👥+</span>
          <span>Nouveau groupe</span>
        </button>

        <button type="button" id="amBtnNewContactRef" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 2px;border:none;background:#fff;font-size:15px;font-weight:600;color:#111b21;cursor:pointer;">
          <span style="width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;">👤+</span>
          <span>Nouveau contact (Nom & Numéro)</span>
        </button>

        <button type="button" id="amBtnPhoneContactsRef" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 2px;border:none;background:#fff;font-size:15px;font-weight:600;color:#111b21;cursor:pointer;">
          <span style="width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;">📇</span>
          <span>Contacts du téléphone (.vcf / Carnet)</span>
        </button>

        <div style="font-size:13px;font-weight:700;color:#667781;margin:16px 0 6px;">Contacts sur Africa Messenger & Téléphone</div>
        <div>${listHtml}</div>
      `;

      box.querySelector("#amBtnNewGroupRef").addEventListener("click", openNewGroupModal);
      box.querySelector("#amBtnNewContactRef").addEventListener("click", openNewContactModal);
      box.querySelector("#amBtnPhoneContactsRef").addEventListener("click", importPhoneOrVcfContacts);
      box.querySelectorAll("[data-open-ref-ct]").forEach(function (row) {
        row.addEventListener("click", function () {
          const ct = contacts[Number(row.dataset.openRefCt)];
          if (ct) openChatWithContact(ct.name, ct.phone);
        });
      });
    } else if (tabName === "groups") {
      const grpHtml = groups.length
        ? groups
            .map(function (g) {
              return `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 4px;border-bottom:1px solid #f0f2f5;">
                <div>
                  <div style="font-size:15px;font-weight:700;">${g.name}</div>
                  <div style="font-size:12px;color:#667781;">${(g.members && g.members.length) || 1} membre(s)</div>
                </div>
                <button type="button" data-ref-grp-open="${g.id}" style="padding:7px 14px;border:none;border-radius:16px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;">Ouvrir</button>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;">Aucun groupe créé.</div>`;

      box.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div style="font-size:17px;font-weight:700;">Groupes</div>
          <button type="button" id="amRefCreateGrpBtn" style="padding:8px 14px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-size:13px;font-weight:700;cursor:pointer;">+ Nouveau groupe</button>
        </div>
        ${grpHtml}
      `;
      box.querySelector("#amRefCreateGrpBtn").addEventListener("click", openNewGroupModal);
      box.querySelectorAll("[data-ref-grp-open]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const grp = groups.find(function (item) { return item.id === btn.dataset.refGrpOpen; });
          if (grp) {
            window.activeGroupId = grp.id;
            const peerNameEl = document.getElementById("peerName");
            if (peerNameEl) peerNameEl.textContent = grp.name;
            showScreenTab("chats");
          }
        });
      });
    } else if (tabName === "tools") {
      box.innerHTML = `
        <div style="font-size:17px;font-weight:700;color:#111b21;">Sélectionner un contact</div>
        <div style="font-size:12px;color:#667781;margin-bottom:14px;">${contacts.length} contact(s)</div>

        <button type="button" id="amBtnNewGroupRef" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 2px;border:none;background:#fff;font-size:15px;font-weight:600;color:#111b21;cursor:pointer;">
          <span style="width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;">👥+</span>
          <span>Nouveau groupe</span>
        </button>

        <button type="button" id="amBtnNewContactRef" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 2px;border:none;background:#fff;font-size:15px;font-weight:600;color:#111b21;cursor:pointer;">
          <span style="width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;">👤+</span>
          <span>Nouveau contact (Nom & Numéro)</span>
        </button>

        <button type="button" id="amBtnPhoneContactsRef" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 2px;border:none;background:#fff;font-size:15px;font-weight:600;color:#111b21;cursor:pointer;">
          <span style="width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:18px;">📇</span>
          <span>Contacts du téléphone (.vcf / Carnet)</span>
        </button>

        <div style="font-size:13px;font-weight:700;color:#667781;margin:16px 0 6px;">Contacts sur Africa Messenger & Téléphone</div>
        <div>${listHtml}</div>
      `;

      box.querySelector("#amBtnNewGroupRef").addEventListener("click", openNewGroupModal);
      box.querySelector("#amBtnNewContactRef").addEventListener("click", openNewContactModal);
      box.querySelector("#amBtnPhoneContactsRef").addEventListener("click", importPhoneOrVcfContacts);
      box.querySelectorAll("[data-open-ref-ct]").forEach(function (row) {
        row.addEventListener("click", function () {
          const ct = contacts[Number(row.dataset.openRefCt)];
          if (ct) openChatWithContact(ct.name, ct.phone);
        });
      });
    } else if (tabName === "groups") {
      const grpHtml = groups.length
        ? groups
            .map(function (g) {
              return `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 4px;border-bottom:1px solid #f0f2f5;">
                <div>
                  <div style="font-size:15px;font-weight:700;">${g.name}</div>
                  <div style="font-size:12px;color:#667781;">${(g.members && g.members.length) || 1} membre(s)</div>
                </div>
                <button type="button" data-ref-grp-open="${g.id}" style="padding:7px 14px;border:none;border-radius:16px;background:#25d366;color:#0b141a;font-size:12px;font-weight:700;cursor:pointer;">Ouvrir</button>
              </div>
            `;
            })
            .join("")
        : `<div style="font-size:13px;color:#667781;">Aucun groupe créé.</div>`;

      box.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div style="font-size:17px;font-weight:700;">Groupes</div>
          <button type="button" id="amRefCreateGrpBtn" style="padding:8px 14px;border:none;border-radius:18px;background:#25d366;color:#0b141a;font-size:13px;font-weight:700;cursor:pointer;">+ Nouveau groupe</button>
        </div>
        ${grpHtml}
      `;
      box.querySelector("#amRefCreateGrpBtn").addEventListener("click", openNewGroupModal);
      box.querySelectorAll("[data-ref-grp-open]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const grp = groups.find(function (item) { return item.id === btn.dataset.refGrpOpen; });
          if (grp) {
            window.activeGroupId = grp.id;
            const peerNameEl = document.getElementById("peerName");
            if (peerNameEl) peerNameEl.textContent = grp.name;
            showScreenTab("chats");
          }
        });
      });
    } else if (tabName === "tools") {
      box.innerHTML = `
        <div style="font-size:17px;font-weight:700;margin-bottom:12px;">Outils & Compte</div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" id="amRefToolNewContact" style="text-align:left;padding:12px;border:1px solid #e9edef;border-radius:12px;background:#f8f9fa;font-size:14px;font-weight:700;cursor:pointer;">👤 Nouveau contact (Nom & Numéro)</button>
          <button type="button" id="amRefToolNewGroup" style="text-align:left;padding:12px;border:1px solid #e9edef;border-radius:12px;background:#f8f9fa;font-size:14px;font-weight:700;cursor:pointer;">👥 Nouveau groupe</button>
          <button type="button" id="amRefToolVcf" style="text-align:left;padding:12px;border:1px solid #e9edef;border-radius:12px;background:#f8f9fa;font-size:14px;font-weight:700;cursor:pointer;">📇 Contacts du téléphone (.vcf / Carnet)</button>
          <button type="button" id="amRefToolLogout" style="text-align:left;padding:12px;border:1px solid #fdecea;border-radius:12px;background:#fdecea;color:#d93025;font-size:14px;font-weight:700;cursor:pointer;">🚪 Se déconnecter</button>
        </div>
        <div style="margin-top:16px;font-size:12px;color:#667781;">Discussions enregistrées : ${chats.length}</div>
      `;
      box.querySelector("#amRefToolNewContact").addEventListener("click", openNewContactModal);
      box.querySelector("#amRefToolNewGroup").addEventListener("click", openNewGroupModal);
      box.querySelector("#amRefToolVcf").addEventListener("click", importPhoneOrVcfContacts);
      box.querySelector("#amRefToolLogout").addEventListener("click", function () {
        localStorage.removeItem("africaMessengerSessionV1");
        localStorage.removeItem("africaMessengerUserId");
        window.location.reload();
      });
    }
  }

  function mountForcedPlusAndBottomBar() {
    if (!document.getElementById("amForcePlusFab")) {
      const plusBtn = document.createElement("button");
      plusBtn.id = "amForcePlusFab";
      plusBtn.type = "button";
      plusBtn.title = "Nouveau contact / groupe";
      plusBtn.setAttribute("aria-label", "Nouveau contact / groupe");
      plusBtn.textContent = "+";
      plusBtn.style.cssText = [
        "position:fixed",
        "right:18px",
        "bottom:74px",
        "width:58px",
        "height:58px",
        "border-radius:18px",
        "border:none",
        "background:#25d366",
        "color:#0b141a",
        "font-size:30px",
        "font-weight:700",
        "line-height:1",
        "display:flex",
        "align-items:center",
        "justify-content:center",
        "box-shadow:0 6px 18px rgba(11,20,26,0.32)",
        "z-index:10020",
        "cursor:pointer"
      ].join(";");

      plusBtn.addEventListener("click", function () {
        openRefModal(
          "Nouvelle action",
          `
          <button type="button" id="amPlusActContact" style="display:block;width:100%;text-align:left;padding:12px;margin-bottom:8px;border:1px solid #d1d7db;border-radius:12px;background:#f0f2f5;font-size:14px;font-weight:700;cursor:pointer;">
            👤 Nouveau contact (Nom & Numéro)
          </button>
          <button type="button" id="amPlusActGroup" style="display:block;width:100%;text-align:left;padding:12px;margin-bottom:8px;border:1px solid #d1d7db;border-radius:12px;background:#f0f2f5;font-size:14px;font-weight:700;cursor:pointer;">
            👥 Nouveau groupe
          </button>
          <button type="button" id="amPlusActVcf" style="display:block;width:100%;text-align:left;padding:12px;border:1px solid #d1d7db;border-radius:12px;background:#f0f2f5;font-size:14px;font-weight:700;cursor:pointer;">
            📇 Contacts du téléphone (.vcf / Carnet)
          </button>
          `,
          function (body, _actions, close) {
            body.querySelector("#amPlusActContact").addEventListener("click", function () {
              close();
              openNewContactModal();
            });
            body.querySelector("#amPlusActGroup").addEventListener("click", function () {
              close();
              openNewGroupModal();
            });
            body.querySelector("#amPlusActVcf").addEventListener("click", function () {
              close();
              importPhoneOrVcfContacts();
            });
          }
        );
      });

      document.body.appendChild(plusBtn);
    }

    if (!document.getElementById("amForceBottomBar")) {
      const bar = document.createElement("nav");
      bar.id = "amForceBottomBar";
      bar.style.cssText = [
        "position:fixed",
        "left:0",
        "right:0",
        "bottom:0",
        "height:56px",
        "background:#ffffff",
        "border-top:1px solid #e9edef",
        "display:grid",
        "grid-template-columns:repeat(4,1fr)",
        "z-index:10015"
      ].join(";");

      bar.innerHTML = `
        <button type="button" data-ref-tab="chats" style="border:none;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:700;color:#075e54;cursor:pointer;"><span>💬</span><span>Discussions</span></button>
        <button type="button" data-ref-tab="groups" style="border:none;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:600;color:#667781;cursor:pointer;"><span>◎</span><span>Groupes</span></button>
        <button type="button" data-ref-tab="contacts" style="border:none;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:600;color:#667781;cursor:pointer;"><span>👥</span><span>Contacts</span></button>
        <button type="button" data-ref-tab="tools" style="border:none;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:600;color:#667781;cursor:pointer;"><span>🏪</span><span>Outils</span></button>
      `;

      bar.querySelectorAll("[data-ref-tab]").forEach(function (b) {
        b.addEventListener("click", function () {
          showScreenTab(b.dataset.refTab);
        });
      });

      document.body.appendChild(bar);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountForcedPlusAndBottomBar);
  } else {
    mountForcedPlusAndBottomBar();
  }
})();
