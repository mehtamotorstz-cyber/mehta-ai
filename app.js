const form = document.getElementById("chatForm");
const input = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const micButton = document.getElementById("micButton");
const langToggle = document.getElementById("langToggle");
const langLabel = document.getElementById("langLabel");
const voiceStatus = document.getElementById("voiceStatus");
const footNote = document.getElementById("footNote");
const welcome = document.getElementById("welcome");
const chatArea = document.getElementById("chatArea");
const history = [];

/* ---------- Voice language (Kiswahili / English) ---------- */
const LANGS = {
  sw: { code: "sw-TZ", label: "Kiswahili" },
  en: { code: "en-US", label: "English" }
};
let voiceLang = "sw";
try {
  const saved = localStorage.getItem("mehta-voice-lang");
  if (saved && LANGS[saved]) voiceLang = saved;
} catch {}

function renderLang() {
  langLabel.textContent = LANGS[voiceLang].label;
  langToggle.title = voiceLang === "sw"
    ? "Lugha ya sauti: Kiswahili (bonyeza kubadilisha kwenda English)"
    : "Voice language: English (tap to switch to Kiswahili)";
  if (recognition) recognition.lang = LANGS[voiceLang].code;
}
langToggle.addEventListener("click", () => {
  voiceLang = voiceLang === "sw" ? "en" : "sw";
  try { localStorage.setItem("mehta-voice-lang", voiceLang); } catch {}
  renderLang();
  showStatus(voiceLang === "sw" ? "Lugha ya sauti: Kiswahili" : "Voice language: English");
});

let statusTimer;
function showStatus(text, sticky = false) {
  clearTimeout(statusTimer);
  voiceStatus.textContent = text;
  voiceStatus.classList.remove("hidden");
  footNote.classList.add("hidden");
  if (!sticky) statusTimer = setTimeout(hideStatus, 4500);
}
function hideStatus() {
  clearTimeout(statusTimer);
  voiceStatus.classList.add("hidden");
  footNote.classList.remove("hidden");
}

/* ---------- Text to speech (speaker button) ---------- */
const synth = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : null;
let voices = [];
function loadVoices() {
  try { voices = synth ? synth.getVoices() : []; } catch { voices = []; }
}
if (synth) {
  loadVoices();
  if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", loadVoices);
  else synth.onvoiceschanged = loadVoices;
}

const SW_WORDS = new Set("na ya wa kwa ni za la katika hii huu hiyo kama lakini sana habari karibu asante mimi wewe yako yangu kuwa kwamba pia au hapa nini je ndiyo hapana tafadhali samahani jibu jaribu tena unaweza nina ninaweza kuhusu baada kabla kila wakati vizuri sasa hivyo ili bila hata zaidi".split(" "));
const EN_WORDS = new Set("the and is are you to of in that it for with this can what your be on as have will not or from an by do how my me we they".split(" "));
function detectLang(text) {
  let sw = 0, en = 0;
  for (const word of text.toLowerCase().match(/[a-z']+/g) || []) {
    if (SW_WORDS.has(word)) sw++;
    if (EN_WORDS.has(word)) en++;
  }
  if (sw === en) return voiceLang;
  return sw > en ? "sw" : "en";
}
function pickVoice(code) {
  const norm = v => (v.lang || "").replace("_", "-").toLowerCase();
  const target = code.toLowerCase();
  const prefix = target.split("-")[0];
  return voices.find(v => norm(v) === target) || voices.find(v => norm(v).startsWith(prefix)) || null;
}
function cleanForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_#`>|~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
// Long text is split into short chunks: some browsers (Chrome) stop speaking after ~15 seconds per utterance.
function chunkText(text, max = 200) {
  const parts = text.match(/[^.!?;:\n]+[.!?;:]*/g) || [text];
  const chunks = [];
  let current = "";
  for (let part of parts) {
    part = part.trim();
    if (!part) continue;
    while (part.length > max) {
      let cut = part.lastIndexOf(" ", max);
      if (cut < 40) cut = max;
      if (current) { chunks.push(current); current = ""; }
      chunks.push(part.slice(0, cut));
      part = part.slice(cut).trim();
    }
    if ((current + " " + part).trim().length > max) {
      if (current) chunks.push(current);
      current = part;
    } else {
      current = (current + " " + part).trim();
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

let speakingButton = null;
let speakToken = 0;
function setSpeakerState(button, speaking) {
  if (!button) return;
  button.classList.toggle("speaking", speaking);
  button.setAttribute("aria-pressed", String(speaking));
  button.setAttribute("aria-label", speaking ? "Simamisha sauti" : "Sikiliza jibu hili kwa sauti");
  button.title = speaking ? "Simamisha sauti" : "Sikiliza kwa sauti";
  button.querySelector(".speak-label").textContent = speaking ? "Simamisha" : "Sikiliza";
}
function stopSpeaking() {
  speakToken++;
  if (synth) { try { synth.cancel(); } catch {} }
  setSpeakerState(speakingButton, false);
  speakingButton = null;
}
function speak(text, button) {
  if (!synth) {
    showStatus("Kivinjari hiki hakina uwezo wa kusoma kwa sauti. Jaribu Chrome, Edge au Safari.");
    return;
  }
  const clean = cleanForSpeech(text);
  if (!clean) return;
  stopSpeaking();
  const token = ++speakToken;
  const code = LANGS[detectLang(clean)].code;
  if (!voices.length) loadVoices();
  const voice = pickVoice(code);
  const chunks = chunkText(clean);
  speakingButton = button || null;
  setSpeakerState(speakingButton, true);
  if (!voice && code.startsWith("sw")) {
    showStatus("Kifaa hiki hakina sauti ya Kiswahili; sauti iliyopo itatumika.");
  }
  const finish = () => {
    if (token !== speakToken) return;
    setSpeakerState(speakingButton, false);
    speakingButton = null;
  };
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = code;
    if (voice) utterance.voice = voice;
    utterance.rate = 1;
    if (index === chunks.length - 1) utterance.onend = finish;
    utterance.onerror = event => {
      if (event.error !== "interrupted" && event.error !== "canceled") finish();
    };
    try { synth.speak(utterance); } catch { finish(); }
  });
  // Some browsers start paused after a previous cancel.
  try { if (synth.paused) synth.resume(); } catch {}
}
window.addEventListener("pagehide", stopSpeaking);

function addSpeakerButton(row, text) {
  if (!synth || !text) return;
  const actions = row.querySelector(".msg-actions");
  actions.replaceChildren();
  const button = document.createElement("button");
  button.type = "button";
  button.className = "speak-button";
  button.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg><span class="speak-label">Sikiliza</span>';
  setSpeakerState(button, false);
  button.addEventListener("click", () => {
    if (speakingButton === button) stopSpeaking();
    else speak(text, button);
  });
  actions.appendChild(button);
}

/* ---------- Speech to text (microphone button) ---------- */
const SpeechRecognitionImpl = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let recognition = null;
let listening = false;
let baseText = "";
let finalText = "";
let lastInputWasVoice = false;

if (SpeechRecognitionImpl) {
  try {
    recognition = new SpeechRecognitionImpl();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
  } catch {
    recognition = null;
  }
}
if (!recognition) {
  micButton.classList.add("unsupported");
  micButton.title = "Kivinjari hiki hakiwezi kupokea sauti";
}

function setListening(state) {
  listening = state;
  micButton.classList.toggle("listening", state);
  micButton.setAttribute("aria-pressed", String(state));
  micButton.setAttribute("aria-label", state ? "Acha kusikiliza" : "Ongea badala ya kuandika");
  input.placeholder = state
    ? (voiceLang === "sw" ? "Ninasikiliza... ongea sasa" : "Listening... speak now")
    : "Message MEHTA AI...";
}
function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
}

if (recognition) {
  recognition.onresult = event => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalText += transcript;
      else interim += transcript;
    }
    const spoken = (finalText + interim).trim();
    input.value = [baseText, spoken].filter(Boolean).join(" ");
    resizeInput();
  };
  recognition.onerror = event => {
    const messages = {
      "not-allowed": "Ruhusa ya maiki imekataliwa. Ruhusu maiki kwenye mipangilio ya kivinjari.",
      "service-not-allowed": "Ruhusa ya maiki imekataliwa. Ruhusu maiki kwenye mipangilio ya kivinjari.",
      "no-speech": "Sikusikia sauti yoyote. Bonyeza maiki ujaribu tena.",
      "audio-capture": "Maiki haijapatikana kwenye kifaa hiki.",
      "network": "Tatizo la mtandao wakati wa kutambua sauti. Jaribu tena.",
      "language-not-supported": "Lugha hii haitumiki kwenye kivinjari hiki. Badilisha lugha ya sauti."
    };
    delete voiceStatus.dataset.listening;
    if (event.error !== "aborted") showStatus(messages[event.error] || "Imeshindikana kutambua sauti. Jaribu tena.");
  };
  recognition.onend = () => {
    const gotSpeech = Boolean(finalText.trim());
    setListening(false);
    if (gotSpeech) {
      lastInputWasVoice = true;
      showStatus(voiceLang === "sw" ? "Kagua ujumbe kisha bonyeza ↑ kutuma." : "Check your message, then tap ↑ to send.");
    } else if (voiceStatus.dataset.listening) {
      hideStatus();
    }
    delete voiceStatus.dataset.listening;
    input.focus();
  };
}

micButton.addEventListener("click", () => {
  if (!recognition) {
    showStatus("Kivinjari hiki hakiwezi kupokea sauti. Tumia Chrome, Edge au Safari, au andika ujumbe wako.");
    return;
  }
  if (listening) {
    try { recognition.stop(); } catch {}
    return;
  }
  stopSpeaking();
  baseText = input.value.trim();
  finalText = "";
  recognition.lang = LANGS[voiceLang].code;
  try {
    recognition.start();
    setListening(true);
    voiceStatus.dataset.listening = "1";
    showStatus(voiceLang === "sw" ? "🎙️ Ninasikiliza (Kiswahili)... bonyeza tena kuacha." : "🎙️ Listening (English)... tap again to stop.", true);
  } catch {
    setListening(false);
    showStatus("Imeshindikana kuwasha maiki. Jaribu tena.");
  }
});
renderLang();

/* ---------- Chat ---------- */
function showChat() {
  welcome.classList.add("hidden");
  chatArea.classList.remove("hidden");
}
function addMessage(role, content) {
  showChat();
  const row = document.createElement("div");
  row.className = `message ${role}`;
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "YOU" : "M";
  const body = document.createElement("div");
  body.className = "msg-body";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = content;
  body.appendChild(bubble);
  if (role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "msg-actions";
    body.appendChild(actions);
  }
  row.append(avatar, body);
  chatArea.appendChild(row);
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  return bubble;
}
async function sendMessage(message) {
  const clean = message.trim();
  if (!clean) return;
  if (listening && recognition) { finalText = ""; delete voiceStatus.dataset.listening; try { recognition.abort(); } catch {} }
  const readAloud = lastInputWasVoice;
  lastInputWasVoice = false;
  hideStatus();
  stopSpeaking();
  addMessage("user", clean);
  history.push({ role: "user", content: clean });
  input.value = "";
  input.style.height = "auto";
  sendButton.disabled = true;
  const replyBubble = addMessage("assistant", "MEHTA AI inafikiria...");
  replyBubble.classList.add("typing");
  const replyRow = replyBubble.closest(".message");
  let replyText = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: clean, history: history.slice(0, -1) })
    });
    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = {};
    }
    if (!response.ok) {
      throw new Error(data.error || `Seva haikujibu ipasavyo (HTTP ${response.status}). Tafadhali jaribu tena.`);
    }
    if (!data.reply) throw new Error("Samahani, sijapata jibu. Jaribu tena.");
    replyBubble.textContent = data.reply;
    replyText = data.reply;
    history.push({ role: "assistant", content: data.reply });
  } catch (error) {
    replyText = error.message || "Kumetokea hitilafu. Jaribu tena.";
    replyBubble.textContent = replyText;
  } finally {
    replyBubble.classList.remove("typing");
    sendButton.disabled = false;
    addSpeakerButton(replyRow, replyText);
    // When the question was spoken, read the answer aloud automatically.
    if (readAloud && replyText) speak(replyText, replyRow.querySelector(".speak-button"));
    input.focus();
  }
}
form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});
input.addEventListener("input", () => {
  // Typing by hand means the reply should not be read aloud automatically.
  if (!listening) lastInputWasVoice = false;
  resizeInput();
});
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    lastInputWasVoice = false;
    input.focus();
  });
});
document.getElementById("newChat").addEventListener("click", resetChat);
document.getElementById("mobileNewChat").addEventListener("click", resetChat);
function resetChat() {
  stopSpeaking();
  if (listening && recognition) { finalText = ""; delete voiceStatus.dataset.listening; try { recognition.abort(); } catch {} }
  history.length = 0;
  chatArea.replaceChildren();
  chatArea.classList.add("hidden");
  welcome.classList.remove("hidden");
  input.value = "";
  lastInputWasVoice = false;
  hideStatus();
  input.focus();
}
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
