import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBpk4fWWvqKr4kV-jz-F6t2ogqNzVE8Fos",
  authDomain: "africa-messenger-ba2b0.firebaseapp.com",
  projectId: "africa-messenger-ba2b0",
  storageBucket: "africa-messenger-ba2b0.firebasestorage.app",
  messagingSenderId: "998989686688",
  appId: "1:998989686688:web:c611bceab7c857e8b926c5",
  measurementId: "G-1T7M78TB2C"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let confirmationResult = null;
let normalizedPhone = "";

window.recaptchaVerifier = new RecaptchaVerifier(auth, "recaptcha-container", { size: "invisible" });

const statusEl = document.getElementById("auth-status");

document.getElementById("send-otp-btn").addEventListener("click", async () => {
  const code = document.getElementById("country-code").value;
  const raw = document.getElementById("phone-number").value.replace(/\s+/g, "");
  if (!raw || raw.length < 6) {
    statusEl.textContent = "Veuillez saisir un numéro valide.";
    return;
  }

  normalizedPhone = `${code}${raw}`;
  statusEl.textContent = "Envoi du code de vérification en cours...";

  try {
    confirmationResult = await signInWithPhoneNumber(auth, normalizedPhone, window.recaptchaVerifier);
    document.getElementById("step-phone").classList.add("hidden");
    document.getElementById("step-otp").classList.remove("hidden");
    statusEl.textContent = `Code envoyé au ${normalizedPhone}.`;
  } catch (err) {
    statusEl.textContent = "Erreur lors de l'envoi du code : " + err.message;
  }
});

document.getElementById("verify-otp-btn").addEventListener("click", async () => {
  const otp = document.getElementById("otp-code").value.trim();
  if (!otp || !confirmationResult) return;

  statusEl.textContent = "Vérification du code...";
  try {
    const result = await confirmationResult.confirm(otp);
    const user = result.user;

    // Règle d'unicité : 1 numéro international = 1 seul compte AFRICA MESSAGERIE
    const userRef = doc(db, "users", normalizedPhone);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        phone: normalizedPhone,
        displayName: normalizedPhone,
        isBusiness: false,
        linkQuota: { countToday: 0, windowStart: Date.now(), pausedUntil: null },
        createdAt: serverTimestamp()
      });
      statusEl.textContent = "Compte unique créé avec succès ! Bienvenue sur AFRICA MESSAGERIE.";
    } else {
      statusEl.textContent = "Connexion réussie à votre compte AFRICA MESSAGERIE.";
    }
  } catch (err) {
    statusEl.textContent = "Code invalide ou expiré. Vérifiez le SMS reçu.";
  }
});
