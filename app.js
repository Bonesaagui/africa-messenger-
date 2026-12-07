(function initAfricaMessengerFull() {
  "use strict";

  const STORAGE_KEYS = {
    accepted: "africaMessengerAcceptedV1",
    session: "africaMessengerSessionV1",
    businessProfile: "africaMessengerBusinessV1"
  };

  const state = {
    replyTo: null,
    editingBubble: null,
    editingMsgId: null,
    mediaRecorder: null,
    audioChunks: [],
    recordStartTime: 0,
    isRecording: false,
    typingTimer: null,
    activeStream: null,
    activePeerId: null,
    activeFilter: "all",
    searchQuery: "",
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

  function notifyTypingStatus(isTyping) {
    if (typeof db === "undefined" || !db || typeof db.collection !== "function") return;
    const myId = window.currentUserId || localStorage.getItem("africaMessengerUserId") || "";
    if (!myId) return;
    db.collection("users")
      .doc(String(myId))
      .set(
        {
          isTyping: Boolean(isTyping),
          typingTo: isTyping ? state.activePeerId || "" : "",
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
    if (!peerId || typeof db === "undefined" || !db || typeof db.collection !== "function") {
      if (peerStatus) peerStatus.textContent = "En ligne";
      return;
    }
    db.collection("users")
      .doc(String(peerId))
      .onSnapshot(function (doc) {
        if (!doc || !doc.exists || !peerStatus) return;
        const data = doc.data() || {};
        if (data.isTyping) {
          peerStatus.textContent = "En train d'écrire...";
        } else if (data.online) {
          peerStatus.textContent = "En ligne";
        } else {
          peerStatus.textContent = formatLastSeen(data.lastSeen);
        }
      }, function () {});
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
      player.src = opts.audioUrl;
      bubble.appendChild(player);
    } else {
      const textEl = document.createElement("span");
      textEl.className = "msg-text";
      textEl.textContent = opts.text || "";
      bubble.appendChild(textEl);
    }

    const meta = document.createElement("span");
    meta.className = "msg-meta";
    meta.textContent = (opts.time || formatTime()) + (isOutgoing ? " ✓✓" : "");
    bubble.appendChild(meta);
    bubble.appendChild(buildActionBar(isOutgoing, isVoice));
    return bubble;
  }

  function upgradeExistingBubbles(root) {
    const scope = root || document;
    scope.querySelectorAll(".msg-bubble, .message-item, .chat-message").forEach(function (bubble) {
      const audioSrc = bubble.dataset.audioUrl || bubble.dataset.audio || bubble.dataset.voiceUrl || "";
      const existingAudio = bubble.querySelector("audio");
      if (existingAudio) {
        existingAudio.controls = true;
        existingAudio.preload = "metadata";
      } else if (audioSrc && (bubble.textContent || "").toLowerCase().indexOf("vocal") !== -1) {
        const player = document.createElement("audio");
        player.className = "voice-player";
        player.controls = true;
        player.preload = "metadata";
        player.src = audioSrc;
        bubble.appendChild(player);
      }

      if (!bubble.querySelector(".msg-actions, .message-actions")) {
        const isOutgoing =
          bubble.classList.contains("outgoing") ||
          bubble.classList.contains("sent") ||
          bubble.classList.contains("me");
        bubble.appendChild(buildActionBar(isOutgoing, Boolean(existingAudio || audioSrc)));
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
      if (textNode) textNode.textContent = text;
      const metaNode = state.editingBubble.querySelector(".msg-meta, .msg-time");
      if (metaNode && metaNode.textContent.indexOf("Modifié") === -1) {
        metaNode.textContent = "Modifié " + metaNode.textContent;
      }
      if (state.editingMsgId && typeof db !== "undefined" && db) {
        db.collection("messages")
          .doc(String(state.editingMsgId))
          .set({ text: text, edited: true }, { merge: true })
          .catch(function () {});
      }
      clearComposerContext();
      return;
    }

    const msgData = {
      text: text,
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
    notifyTypingStatus(false);
    clearComposerContext();
  }

  async function toggleVoiceRecording() {
    const { voiceBtn, messagesList } = getEls();
    if (!voiceBtn) return;

    if (state.isRecording && state.mediaRecorder) {
      state.isRecording = false;
      voiceBtn.classList.remove("recording");
      voiceBtn.textContent = "🎤";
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
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);

      state.audioChunks = [];
      state.mediaRecorder = recorder;
      state.recordStartTime = Date.now();
      state.isRecording = true;

      voiceBtn.classList.add("recording");
      voiceBtn.textContent = "⏹";

      recorder.ondataavailable = function (event) {
        if (event.data && event.data.size > 0) state.audioChunks.push(event.data);
      };

      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) {
          t.stop();
        });
        const durationSec = (Date.now() - state.recordStartTime) / 1000;
        const blob = new Blob(state.audioChunks, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = function () {
          const voicePayload = {
            audioUrl: reader.result,
            durationSec: durationSec,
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

  function closeCallModal() {
    const { modal } = getEls();
    if (state.activeStream) {
      state.activeStream.getTracks().forEach(function (t) {
        t.stop();
      });
      state.activeStream = null;
    }
    if (modal) modal.style.display = "none";
  }

  async function startMediaCall(withVideo) {
    const { modal, modalTitle, modalBody, modalActions, peerName } = getEls();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Les appels média ne sont pas supportés sur cet appareil.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: Boolean(withVideo) });
      state.activeStream = stream;
      const target = (peerName && peerName.textContent) || "Africa Messenger";

      if (modal && modalTitle && modalBody && modalActions) {
        modalTitle.textContent = (withVideo ? "Appel vidéo" : "Appel audio") + " — " + target;
        modalBody.innerHTML = "";

        const p = document.createElement("p");
        p.textContent = "Flux média actif. Appuyez sur Raccrocher pour fermer.";
        p.style.cssText = "margin:0 0 10px;font-size:13px;color:#667781;";
        modalBody.appendChild(p);

        if (withVideo) {
          const v = document.createElement("video");
          v.autoplay = true;
          v.playsInline = true;
          v.muted = true;
          v.srcObject = stream;
          v.style.cssText = "width:100%;max-height:240px;border-radius:10px;background:#000;";
          modalBody.appendChild(v);
        }

        modalActions.innerHTML = "";
        const hangBtn = document.createElement("button");
        hangBtn.type = "button";
        hangBtn.textContent = "Raccrocher";
        hangBtn.style.cssText =
          "background:#d93025;color:#fff;border:none;padding:8px 14px;border-radius:8px;font-weight:600;cursor:pointer;";
        hangBtn.addEventListener("click", closeCallModal);
        modalActions.appendChild(hangBtn);
        modal.style.display = "flex";
      }
    } catch (e) {
      alert("Impossible d'activer le micro ou la caméra.");
    }
  }

  function openQuickRepliesModal() {
    const { modal, modalTitle, modalBody, modalActions, messageInput } = getEls();
    if (!modal || !modalTitle || !modalBody || !modalActions) return;
    modalTitle.textContent = "Réponses rapides Business";
    modalBody.innerHTML = "";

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
        modal.style.display = "none";
      });
      modalBody.appendChild(btn);
    });

    modalActions.innerHTML = `<button type="button" id="amCloseQRBtn" style="padding:7px 14px;border:none;border-radius:8px;background:#e9edef;font-weight:600;cursor:pointer;">Fermer</button>`;
    modalActions.querySelector("#amCloseQRBtn").addEventListener("click", function () {
      modal.style.display = "none";
    });
    modal.style.display = "flex";
  }

  function openBusinessModal() {
    const { modal, modalTitle, modalBody, modalActions, peerName } = getEls();
    if (!modal || !modalTitle || !modalBody || !modalActions) return;
    const biz = getBusinessProfile();
    const sess = getSession() || {};

    modalTitle.textContent = "Africa Messenger — Profil Business";
    modalBody.innerHTML = `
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

    modalActions.innerHTML = `
      <button type="button" id="amSwitchAccBtn" style="padding:7px 12px;border:none;border-radius:8px;background:#fdecea;color:#d93025;font-weight:600;cursor:pointer;margin-right:auto;">Changer</button>
      <button type="button" id="amSaveBizBtn" style="padding:7px 14px;border:none;border-radius:8px;background:#128c7e;color:#fff;font-weight:600;cursor:pointer;">Enregistrer</button>
    `;

    modalActions.querySelector("#amSaveBizBtn").addEventListener("click", function () {
      const updated = {
        brandName: (modalBody.querySelector("#amBizName").value || "").trim() || "Africa Messenger",
        hours: (modalBody.querySelector("#amBizHours").value || "").trim(),
        bio: (modalBody.querySelector("#amBizBio").value || "").trim()
      };
      localStorage.setItem(STORAGE_KEYS.businessProfile, JSON.stringify(updated));
      if (peerName) peerName.textContent = updated.brandName;
      modal.style.display = "none";
    });

    modalActions.querySelector("#amSwitchAccBtn").addEventListener("click", function () {
      localStorage.removeItem(STORAGE_KEYS.session);
      modal.style.display = "none";
      window.location.reload();
    });

    modal.style.display = "flex";
  }

  function mountHeaderAndFilterBar() {
    const { headerActions, chatMain } = getEls();
    if (headerActions && !headerActions.dataset.ready) {
      headerActions.dataset.ready = "1";

      const buttons = [
        { label: "📞", title: "Appel audio", fn: function () { startMediaCall(false); } },
        { label: "📹", title: "Appel vidéo", fn: function () { startMediaCall(true); } },
        { label: "⚡", title: "Réponses rapides", fn: openQuickRepliesModal },
        { label: "🏪", title: "Profil Business", fn: openBusinessModal }
      ];

      buttons.forEach(function (cfg) {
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
      const bar = document.createElement("div");
      bar.id = "amFilterBar";
      bar.style.cssText =
        "display:flex;align-items:center;gap:6px;padding:6px 10px;background:#f0f2f5;border-bottom:1px solid #e9edef;flex-shrink:0;";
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

  function bindEvents() {
    const { messageInput, sendBtn, voiceBtn, attachBtn, cancelReplyBtn } = getEls();

    if (messageInput) {
      messageInput.addEventListener("input", function () {
        syncComposerButtons();
        notifyTypingStatus(messageInput.value.trim().length > 0);
        clearTimeout(state.typingTimer);
        state.typingTimer = setTimeout(function () {
          notifyTypingStatus(false);
        }, 1800);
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

    document.addEventListener("click", function (ev) {
      const btn = ev.target && ev.target.closest(".msg-action-btn, .reply-btn, .edit-btn, .delete-btn, [data-action]");
      if (!btn) return;
      const action = (btn.dataset.action || btn.textContent || "").trim().toLowerCase();
      const bubble = btn.closest(".msg-bubble, .message-item, .chat-message");
      if (!bubble) return;

      const msgId = bubble.dataset.msgId || bubble.dataset.id || "";
      const textNode = bubble.querySelector(".msg-text, .message-text");
      const currentText = textNode ? textNode.textContent.trim() : "";

      if (action === "reply" || action === "répondre") {
        setReplyContext(msgId, bubble.dataset.senderName || "Contact", currentText);
      } else if (action === "edit" || action === "modifier") {
        if (!bubble.querySelector("audio")) setEditContext(bubble, msgId, currentText);
      } else if (action === "delete" || action === "supprimer") {
        if (!window.confirm("Supprimer ce message ?")) return;
        if (msgId && typeof db !== "undefined" && db) {
          db.collection("messages").doc(String(msgId)).delete().catch(function () {});
        }
        bubble.remove();
      }
    });

    const obs = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (node && node.nodeType === 1) upgradeExistingBubbles(node);
        });
      });
    });

    if (document.body) {
      upgradeExistingBubbles(document.body);
      obs.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener("beforeunload", function () {
      notifyTypingStatus(false);
      closeCallModal();
    });

    window.africaMessengerSetPeer = watchPeerPresence;
  }

  function boot() {
    mountOnboardingOverlay();
    mountHeaderAndFilterBar();
    upgradeExistingBubbles(document.body);
    bindEvents();
    syncComposerButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();