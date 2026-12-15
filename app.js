const form = document.getElementById("chatForm");
const input = document.getElementById("messageInput");
const actionButton = document.getElementById("actionButton");
const micButton = document.getElementById("micButton");
const plusButton = document.getElementById("plusButton");
const plusMenu = document.getElementById("plusMenu");
const menuLangValue = document.getElementById("menuLangValue");
const langSelect = document.getElementById("langSelect");
const voiceStatus = document.getElementById("voiceStatus");
const footNote = document.getElementById("footNote");
const welcome = document.getElementById("welcome");
const chatArea = document.getElementById("chatArea");
const threadList = document.getElementById("threadList");
const sideNote = document.getElementById("sideNote");
const sidebar = document.getElementById("sidebar");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");
const historyButton = document.getElementById("historyButton");
const headerNewChat = document.getElementById("headerNewChat");
let pending = false;
// The saved conversation shown on screen (null = a new chat that has no messages yet).
let activeThreadId = null;

/* =====================================================================
   Languages
   ===================================================================== */

// Default regional locale for each base language (used by speech recognition and voices).
const DEFAULT_LOCALE = {
  sw: "sw-TZ", en: "en-US", hi: "hi-IN", gu: "gu-IN", fr: "fr-FR", ar: "ar-SA", es: "es-ES",
  pt: "pt-BR", de: "de-DE", it: "it-IT", nl: "nl-NL", ru: "ru-RU", uk: "uk-UA", pl: "pl-PL",
  tr: "tr-TR", zh: "zh-CN", ja: "ja-JP", ko: "ko-KR", vi: "vi-VN", th: "th-TH", id: "id-ID",
  ms: "ms-MY", fil: "fil-PH", bn: "bn-IN", pa: "pa-IN", mr: "mr-IN", ta: "ta-IN", te: "te-IN",
  kn: "kn-IN", ml: "ml-IN", or: "or-IN", ne: "ne-NP", si: "si-LK", ur: "ur-PK", fa: "fa-IR",
  he: "he-IL", el: "el-GR", am: "am-ET", my: "my-MM", km: "km-KH", lo: "lo-LA", ka: "ka-GE",
  hy: "hy-AM", so: "so-SO", zu: "zu-ZA", af: "af-ZA", yo: "yo-NG", ig: "ig-NG", ha: "ha-NG"
};
const FEATURED = ["sw-TZ", "en-US", "hi-IN", "gu-IN", "fr-FR", "ar-SA", "es-ES"];
const MORE = [
  "sw-KE", "en-GB", "en-IN", "ur-PK", "bn-IN", "pa-IN", "mr-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN",
  "ne-NP", "si-LK", "zh-CN", "zh-TW", "ja-JP", "ko-KR", "vi-VN", "th-TH", "id-ID", "ms-MY", "fil-PH",
  "pt-BR", "pt-PT", "de-DE", "it-IT", "nl-NL", "pl-PL", "ru-RU", "uk-UA", "tr-TR", "fa-IR", "he-IL",
  "el-GR", "sv-SE", "nb-NO", "da-DK", "fi-FI", "cs-CZ", "ro-RO", "hu-HU", "am-ET", "so-SO", "zu-ZA",
  "af-ZA", "yo-NG", "ig-NG", "ha-NG", "ar-EG", "fr-CA", "es-MX", "es-US"
];
// Codes that browsers and voice engines spell differently.
const BASE_ALIASES = { iw: "he", in: "id", tl: "fil", no: "nb", jw: "jv" };

function normLocale(code) {
  return String(code || "").trim().replace(/_/g, "-");
}
function baseOf(code) {
  const base = normLocale(code).split("-")[0].toLowerCase();
  return BASE_ALIASES[base] || base;
}
function isLocale(code) {
  return /^[a-z]{2,3}(-[a-z0-9]{2,8}){0,3}$/i.test(normLocale(code));
}
function canonical(code) {
  try { return Intl.getCanonicalLocales(normLocale(code))[0]; } catch { return normLocale(code); }
}

const browserLocales = (() => {
  const list = [];
  try { (navigator.languages || []).forEach(l => list.push(l)); } catch {}
  try { if (navigator.language) list.push(navigator.language); } catch {}
  return [...new Set(list.filter(isLocale).map(canonical))];
})();
const browserLocale = browserLocales[0] || "en-US";

function displayName(code, inLang) {
  try {
    return new Intl.DisplayNames([inLang], { type: "language" }).of(code) || code;
  } catch {
    return code;
  }
}
// "हिन्दी (भारत) · Hindi (India)"
function optionLabel(code) {
  const native = displayName(code, code);
  const english = displayName(code, "en");
  if (!native || native === code) return english === code ? code : english;
  return native.toLowerCase() === english.toLowerCase() ? native : `${native} · ${english}`;
}

/* ---------- Saved preferences ---------- */
function load(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, value) { try { localStorage.setItem(key, value); } catch {} }

let voicePref = "auto";
{
  const saved = load("mehta-voice-lang");
  if (saved === "sw") voicePref = "sw-TZ";          // older saved values
  else if (saved === "en") voicePref = "en-US";
  else if (saved && (saved === "auto" || isLocale(saved))) voicePref = saved;
}
let autoRead = load("mehta-auto-read") === "1";

// The language the conversation is currently in (detected from what the user writes or says).
let conversationLang = null;

function localeFor(base) {
  if (!base) return null;
  if (voicePref !== "auto" && baseOf(voicePref) === base) return voicePref;
  const fromBrowser = browserLocales.find(l => baseOf(l) === base);
  return fromBrowser || DEFAULT_LOCALE[base] || base;
}
// Language the microphone listens in.
function recognitionLocale() {
  if (voicePref !== "auto") return voicePref;
  return localeFor(conversationLang) || browserLocale;
}
// Language for app messages: Kiswahili when speaking Kiswahili, English otherwise.
function uiLang() {
  return baseOf(recognitionLocale()) === "sw" ? "sw" : "en";
}
function langName(code) {
  return displayName(code, uiLang());
}

/* ---------- App messages (Kiswahili / English) ---------- */
const STRINGS = {
  sw: {
    listening: "🎙️ Ninasikiliza ({lang})... bonyeza tena kuacha.",
    placeholderListening: "Ninasikiliza... ongea sasa",
    checkSend: "Kagua ujumbe kisha bonyeza ↑ kutuma.",
    noRecognition: "Kivinjari hiki hakiwezi kupokea sauti. Tumia Chrome, Edge au Safari, au andika ujumbe wako.",
    noSynth: "Kivinjari hiki hakina uwezo wa kusoma kwa sauti.",
    noVoice: "Kifaa hiki hakina sauti ya {lang}; sauti ya kawaida inatumika.",
    langSet: "Lugha ya sauti: {lang}",
    autoLabel: "Otomatiki",
    liveListening: "Sauti hai: ninasikiliza ({lang})... bonyeza ◼ kuacha.",
    liveThinking: "Sauti hai: MEHTA AI inafikiria...",
    liveSpeaking: "Sauti hai: MEHTA AI inaongea... bonyeza ◼ kuacha.",
    liveEnded: "Sauti hai imezimwa.",
    autoReadOn: "Majibu yatasomwa kwa sauti kiotomatiki.",
    autoReadOff: "Kusoma majibu kiotomatiki kumezimwa.",
    listen: "Sikiliza", stop: "Simamisha",
    listenAria: "Sikiliza jibu hili kwa sauti", stopAria: "Simamisha sauti",
    thinking: "MEHTA AI inafikiria...",
    micAria: "Ongea badala ya kuandika", micStopAria: "Acha kusikiliza",
    sendAria: "Tuma ujumbe", liveAria: "Anza mazungumzo ya sauti hai", liveStopAria: "Zima sauti hai",
    readAria: "Soma majibu kwa sauti", plusAria: "Ongeza picha, faili na zana", newChatAria: "Mazungumzo mapya",
    menuNew: "Mazungumzo mapya", menuAutoRead: "Soma majibu kwa sauti kiotomatiki", menuLang: "Lugha ya sauti",
    inputAria: "Andika ujumbe",
    emptyHistory: "Mazungumzo yako yataonekana hapa. Yanahifadhiwa kwenye kivinjari hiki pekee.",
    deleteChat: "Futa mazungumzo haya", confirmDelete: "Futa mazungumzo \"{title}\"?",
    historyAria: "Mazungumzo yaliyopita", conversationsAria: "Mazungumzo yaliyohifadhiwa",
    micStartFailed: "Imeshindikana kuwasha maiki. Jaribu tena.",
    "not-allowed": "Ruhusa ya maiki imekataliwa. Ruhusu maiki kwenye mipangilio ya kivinjari.",
    "no-speech": "Sikusikia sauti yoyote. Bonyeza maiki ujaribu tena.",
    "audio-capture": "Maiki haijapatikana kwenye kifaa hiki.",
    network: "Tatizo la mtandao wakati wa kutambua sauti. Jaribu tena.",
    "language-not-supported": "Kivinjari hiki hakitambui {lang} kwa sauti. Chagua lugha nyingine.",
    recognitionFailed: "Imeshindikana kutambua sauti. Jaribu tena."
  },
  en: {
    listening: "🎙️ Listening ({lang})... tap again to stop.",
    placeholderListening: "Listening... speak now",
    checkSend: "Check your message, then tap ↑ to send.",
    noRecognition: "This browser can't take voice input. Try Chrome, Edge or Safari, or type your message.",
    noSynth: "This browser can't read text aloud.",
    noVoice: "No {lang} voice is installed on this device, so the default voice is used.",
    langSet: "Voice language: {lang}",
    autoLabel: "Auto",
    liveListening: "Live voice: listening ({lang})... tap ◼ to stop.",
    liveThinking: "Live voice: MEHTA AI is thinking...",
    liveSpeaking: "Live voice: MEHTA AI is speaking... tap ◼ to stop.",
    liveEnded: "Live voice ended.",
    autoReadOn: "Replies will be read aloud automatically.",
    autoReadOff: "Automatic read-aloud is off.",
    listen: "Listen", stop: "Stop",
    listenAria: "Listen to this reply", stopAria: "Stop reading aloud",
    thinking: "MEHTA AI is thinking...",
    micAria: "Speak instead of typing", micStopAria: "Stop listening",
    sendAria: "Send message", liveAria: "Start live voice mode", liveStopAria: "End live voice mode",
    readAria: "Read replies aloud", plusAria: "Add photos, files and tools", newChatAria: "New chat",
    menuNew: "New chat", menuAutoRead: "Read replies aloud automatically", menuLang: "Voice language",
    inputAria: "Message MEHTA AI",
    emptyHistory: "Your conversations will appear here. They are saved in this browser only.",
    deleteChat: "Delete this chat", confirmDelete: "Delete the chat \"{title}\"?",
    historyAria: "Chat history", conversationsAria: "Saved conversations",
    micStartFailed: "Couldn't start the microphone. Please try again.",
    "not-allowed": "Microphone permission was blocked. Allow the microphone in your browser settings.",
    "no-speech": "I didn't hear anything. Tap the microphone and try again.",
    "audio-capture": "No microphone was found on this device.",
    network: "A network problem stopped speech recognition. Please try again.",
    "language-not-supported": "This browser can't recognise {lang} speech. Choose another language.",
    recognitionFailed: "Speech recognition failed. Please try again."
  }
};
STRINGS.sw["service-not-allowed"] = STRINGS.sw["not-allowed"];
STRINGS.en["service-not-allowed"] = STRINGS.en["not-allowed"];
function t(key, vars = {}) {
  const text = STRINGS[uiLang()][key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
}

/* ---------- Status line ---------- */
let statusTimer;
function showStatus(text, sticky = false) {
  clearTimeout(statusTimer);
  voiceStatus.textContent = text;
  voiceStatus.classList.remove("hidden");
  footNote.classList.add("hidden");
  if (!sticky) statusTimer = setTimeout(hideStatus, 5000);
}
function hideStatus() {
  clearTimeout(statusTimer);
  voiceStatus.classList.add("hidden");
  footNote.classList.remove("hidden");
}

/* =====================================================================
   Language detection (for replies and for "Auto")
   ===================================================================== */
const SCRIPTS = [
  ["gu", /[઀-૿]/g], ["deva", /[ऀ-ॿ]/g], ["bn", /[ঀ-৿]/g],
  ["pa", /[਀-੿]/g], ["or", /[଀-୿]/g], ["ta", /[஀-௿]/g],
  ["te", /[ఀ-౿]/g], ["kn", /[ಀ-೿]/g], ["ml", /[ഀ-ൿ]/g],
  ["si", /[඀-෿]/g], ["th", /[฀-๿]/g], ["lo", /[຀-໿]/g],
  ["my", /[က-႟]/g], ["ka", /[Ⴀ-ჿ]/g], ["am", /[ሀ-᎟]/g],
  ["km", /[ក-៿]/g], ["ko", /[ᄀ-ᇿ㄰-㆏가-힯]/g],
  ["kana", /[぀-ヿ]/g], ["han", /[㐀-䶿一-鿿]/g],
  ["arab", /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g], ["he", /[֐-׿]/g],
  ["el", /[Ͱ-Ͽ]/g], ["cyrl", /[Ѐ-ӿ]/g], ["hy", /[԰-֏]/g],
  ["latn", /[A-Za-zÀ-ɏḀ-ỿ]/g]
];
const WORDS = {
  sw: "na ya wa kwa ni za la katika hii huu hiyo kama lakini sana habari karibu asante mimi wewe yako yangu kuwa kwamba pia au hapa nini je ndiyo hapana tafadhali samahani jibu jaribu tena unaweza nina ninaweza kuhusu baada kabla kila wakati vizuri sasa hivyo ili bila hata zaidi watu kitu mtu leo",
  en: "the and is are you to of in that it for with this can what your be on as have will not or from an by do how my me we they hello thanks yes please would there",
  fr: "le les des est et un une je vous nous pour pas que qui dans sur avec ce cette sont au aux du mais très bonjour merci oui il elle être avoir",
  es: "el los las es y un una yo usted para por que qué en con no muy hola gracias está como pero del al su sus también puedes",
  pt: "o os é e um uma eu você para por que em com não muito olá obrigado obrigada está como mas do da dos das também",
  de: "der die das ist und ein eine ich sie wir für nicht mit auf zu den dem sehr hallo danke ja auch kann",
  it: "il lo gli è e un una io tu per che non con sono ciao grazie molto della anche questo",
  nl: "de het een is en ik je niet van voor met dat zijn op hallo dank ook",
  id: "yang dan di ini itu saya anda tidak dengan untuk ada ke dari apa bisa terima kasih adalah",
  tr: "ve bir bu ben sen için değil ile ne çok merhaba evet nasıl teşekkür",
  vi: "và là của có không tôi bạn được này một những cho với xin chào cảm ơn",
  pl: "w nie się jest to na że z do jak dla czy tak dzień dobry dziękuję"
};
const WORD_SETS = Object.fromEntries(Object.entries(WORDS).map(([lang, list]) => [lang, new Set(list.split(/\s+/))]));

/** Returns { lang, confident } where lang is a base language code (e.g. "sw", "hi") or null. */
function detectLang(text) {
  const sample = String(text || "").slice(0, 3000);
  const counts = SCRIPTS.map(([name, re]) => [name, (sample.match(re) || []).length]);
  counts.sort((a, b) => b[1] - a[1]);
  const [script, count] = counts[0];
  if (!count) return { lang: null, confident: false };
  const preferred = voicePref !== "auto" ? baseOf(voicePref) : conversationLang;
  const prefer = (options, fallback) => (options.includes(preferred) ? preferred : fallback);

  switch (script) {
    case "deva": return { lang: prefer(["mr", "ne", "sa", "kok"], "hi"), confident: true };
    case "bn": return { lang: prefer(["as"], "bn"), confident: true };
    case "arab": {
      if (["ur", "fa", "ps", "sd", "ku"].includes(preferred)) return { lang: preferred, confident: true };
      if (/[ٹڈڑںےۓ]/.test(sample)) return { lang: "ur", confident: true };
      if (/[پچژگ]/.test(sample) && !/[ةى]/.test(sample)) return { lang: "fa", confident: true };
      return { lang: "ar", confident: true };
    }
    case "cyrl": {
      if (["uk", "bg", "sr", "mk", "be", "kk", "ky", "mn", "tg"].includes(preferred)) return { lang: preferred, confident: true };
      return { lang: /[іїєґ]/i.test(sample) ? "uk" : "ru", confident: true };
    }
    case "kana": return { lang: "ja", confident: true };
    case "han": {
      const kana = counts.find(([name]) => name === "kana")[1];
      return { lang: kana ? "ja" : preferred === "ja" ? "ja" : "zh", confident: true };
    }
    case "latn": return detectLatin(sample, preferred);
    default: return { lang: script, confident: true };
  }
}
function detectLatin(text, preferred) {
  const scores = Object.fromEntries(Object.keys(WORD_SETS).map(lang => [lang, 0]));
  for (const word of text.toLowerCase().match(/[\p{L}']+/gu) || []) {
    for (const lang in WORD_SETS) if (WORD_SETS[lang].has(word)) scores[lang]++;
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0];
  const second = ranked[1][1];
  if (!bestScore) return { lang: preferred && !SCRIPT_LANGS.has(preferred) ? preferred : null, confident: false };
  // A selected language that scores as well as the top guess wins the tie.
  if (preferred && scores[preferred] === bestScore) return { lang: preferred, confident: true };
  const confident = (bestScore >= 2 && bestScore >= second * 1.5) || (bestScore >= 1 && second === 0);
  return { lang: best, confident };
}
const SCRIPT_LANGS = new Set(["hi", "mr", "ne", "gu", "bn", "pa", "or", "ta", "te", "kn", "ml", "si", "th", "lo", "my", "ka", "am", "km", "ko", "ja", "zh", "ar", "ur", "fa", "he", "el", "ru", "uk", "hy", "bg", "sr"]);

// Chrome's built-in language detector, used only when it is already downloaded on the device.
let builtInDetector = null;
(async () => {
  try {
    if (!("LanguageDetector" in self)) return;
    if ((await self.LanguageDetector.availability()) !== "available") return;
    builtInDetector = await self.LanguageDetector.create();
  } catch {
    builtInDetector = null;
  }
})();

/** Picks the language (a locale such as "hi-IN") to read a reply in. */
async function replyLocale(text) {
  const guess = detectLang(text);
  let base = guess.confident ? guess.lang : null;
  if (!base && builtInDetector) {
    try {
      const [top] = await builtInDetector.detect(String(text).slice(0, 2000));
      if (top && top.confidence > 0.6 && top.detectedLanguage !== "und") base = baseOf(top.detectedLanguage);
    } catch {}
  }
  base = base || guess.lang || conversationLang || (voicePref !== "auto" ? baseOf(voicePref) : baseOf(browserLocale));
  return localeFor(base);
}

/* =====================================================================
   Language selector
   ===================================================================== */
let voices = [];
const synth = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : null;

function buildLangOptions() {
  const seen = new Set();
  const make = code => {
    const value = canonical(code);
    const key = value.toLowerCase();
    if (!isLocale(value) || seen.has(key)) return null;
    seen.add(key);
    const option = document.createElement("option");
    option.value = value;
    option.textContent = optionLabel(value);
    return option;
  };
  const group = (label, codes) => {
    const el = document.createElement("optgroup");
    el.label = label;
    codes.map(make).filter(Boolean)
      .sort((a, b) => (label === "Popular" ? 0 : a.textContent.localeCompare(b.textContent)))
      .forEach(o => el.appendChild(o));
    return el.children.length ? el : null;
  };
  const auto = document.createElement("option");
  auto.value = "auto";
  const deviceCodes = [...browserLocales, ...voices.map(v => normLocale(v.lang))];
  const groups = [
    group("Popular", FEATURED),
    group("This browser / device", deviceCodes),
    group("More languages", [...MORE, ...Object.values(DEFAULT_LOCALE)])
  ];
  langSelect.replaceChildren(auto, ...groups.filter(Boolean));
  if (voicePref !== "auto" && !seen.has(canonical(voicePref).toLowerCase())) {
    const extra = make(voicePref);
    if (extra) langSelect.appendChild(extra);
  }
  langSelect.value = voicePref === "auto" ? "auto" : canonical(voicePref);
  renderLang();
}

function renderLang() {
  const active = recognitionLocale();
  const autoOption = langSelect.querySelector('option[value="auto"]');
  if (autoOption) autoOption.textContent = `${t("autoLabel")} · ${displayName(active, active)}`;
  menuLangValue.textContent = voicePref === "auto" ? `${t("autoLabel")} · ${langName(active)}` : langName(active);
  document.querySelectorAll("[data-label]").forEach(el => { el.textContent = t(el.dataset.label); });
  plusButton.setAttribute("aria-label", t("plusAria"));
  plusButton.title = t("plusAria");
  headerNewChat.setAttribute("aria-label", t("newChatAria"));
  headerNewChat.title = t("newChatAria");
  try { renderStudioLabels(); } catch {}
  input.setAttribute("aria-label", t("inputAria"));
  historyButton.setAttribute("aria-label", t("historyAria"));
  historyButton.title = t("historyAria");
  threadList.setAttribute("aria-label", t("conversationsAria"));
  renderThreadList();
  setListening(listening);
  renderAutoRead();
  updateActionButton();
}

langSelect.addEventListener("change", () => {
  voicePref = langSelect.value === "auto" ? "auto" : langSelect.value;
  save("mehta-voice-lang", voicePref);
  if (voicePref !== "auto") conversationLang = baseOf(voicePref);
  renderLang();
  showStatus(t("langSet", { lang: voicePref === "auto" ? `${t("autoLabel")} (${langName(recognitionLocale())})` : langName(voicePref) }));
});

/* =====================================================================
   Text to speech
   ===================================================================== */
function loadVoices() {
  let next = [];
  try { next = synth ? synth.getVoices() : []; } catch { next = []; }
  const changed = next.length !== voices.length;
  voices = next;
  if (changed) buildLangOptions();
}
if (synth) {
  try {
    if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", loadVoices);
    else synth.onvoiceschanged = loadVoices;
  } catch {}
}

/* ---------- One preferred voice per language ----------
   The first time a language is read aloud, the best matching voice is chosen and its id is saved in
   localStorage (per base language, e.g. "sw", "hi", "en"). Every later reply in that language uses the
   same voice, so it doesn't switch between voices or genders. If the saved voice is missing on this
   device (or fails), a similar voice is used without forgetting the saved one, unless it is broken. */
const VOICE_PREFS_KEY = "mehta-tts-voices";
const failedVoices = new Set(); // voices that errored during this visit

function voiceKey(voice) {
  return `${voice.voiceURI || ""}|${voice.name || ""}|${canonical(voice.lang).toLowerCase()}`;
}
function loadVoicePrefs() {
  try {
    const prefs = JSON.parse(load(VOICE_PREFS_KEY) || "{}");
    return prefs && typeof prefs === "object" && !Array.isArray(prefs) ? prefs : {};
  } catch {
    return {};
  }
}
function saveVoicePref(base, voice) {
  const prefs = loadVoicePrefs();
  prefs[base] = { uri: voice.voiceURI || "", name: voice.name || "", lang: canonical(voice.lang) };
  save(VOICE_PREFS_KEY, JSON.stringify(prefs));
}
function forgetVoicePref(base, voice) {
  const prefs = loadVoicePrefs();
  const pref = prefs[base];
  if (!pref || (voice && findSavedVoice(pref, base) !== voice)) return;
  delete prefs[base];
  save(VOICE_PREFS_KEY, JSON.stringify(prefs));
}
function findSavedVoice(pref, base) {
  if (!pref || typeof pref !== "object") return null;
  const usable = voices.filter(v => baseOf(v.lang) === base);
  const lang = String(pref.lang || "").toLowerCase();
  return (pref.uri && usable.find(v => v.voiceURI === pref.uri))
    || (pref.name && usable.find(v => v.name === pref.name && canonical(v.lang).toLowerCase() === lang))
    || (pref.name && usable.find(v => v.name === pref.name))
    || null;
}
// Voice names sometimes say which gender they are; used to keep a fallback close to the saved voice.
function genderHint(name) {
  const text = String(name || "");
  if (/female|woman|\bwomen\b|\bgirl\b|frau|femme|mujer|mulher|kike/i.test(text)) return "f";
  if (/\bmale\b|\bman\b|\bmen\b|\bboy\b|\bherr\b|homme|hombre|homem|kiume/i.test(text)) return "m";
  return null;
}
function regionOf(code) {
  const parts = canonical(code).split("-");
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : "";
}
/** Best voice for a locale, scored so the same device always gets the same answer. */
function bestVoice(locale, { gender = null } = {}) {
  const base = baseOf(locale);
  const target = canonical(locale).toLowerCase();
  const pool = voices.filter(v => baseOf(v.lang) === base && !failedVoices.has(voiceKey(v)));
  if (!pool.length) return null;
  const browserRegions = browserLocales.filter(l => baseOf(l) === base).map(regionOf);
  const defaultRegion = regionOf(DEFAULT_LOCALE[base] || "");
  const score = v => {
    const region = regionOf(v.lang);
    let s = 0;
    if (canonical(v.lang).toLowerCase() === target) s += 8;
    if (region && browserRegions.includes(region)) s += 4;
    else if (region && region === defaultRegion) s += 2;
    if (gender && genderHint(v.name) === gender) s += 3;
    if (/natural|neural|premium|enhanced|google/i.test(v.name)) s += 2;
    if (v.localService) s += 2;
    if (v.default) s += 1;
    return s;
  };
  return pool
    .map(v => ({ v, s: score(v) }))
    .sort((a, b) => b.s - a.s || String(a.v.name).localeCompare(String(b.v.name)) || String(a.v.voiceURI).localeCompare(String(b.v.voiceURI)))[0].v;
}

/** Returns the voice to read this locale with: the saved one for its language when possible. */
function pickVoice(locale) {
  if (!voices.length) loadVoices();
  if (!voices.length || !locale) return null;
  const base = baseOf(locale);
  const pref = loadVoicePrefs()[base];
  const saved = findSavedVoice(pref, base);
  // A region chosen in the voice-language menu (e.g. English (UK)) wins over a saved voice from another region.
  const chosen = voicePref !== "auto" && baseOf(voicePref) === base ? canonical(voicePref).toLowerCase() : null;
  const regionMismatch = saved && chosen && canonical(saved.lang).toLowerCase() !== chosen
    && voices.some(v => canonical(v.lang).toLowerCase() === chosen && !failedVoices.has(voiceKey(v)));
  if (saved && !failedVoices.has(voiceKey(saved)) && !regionMismatch) return saved;

  const voice = bestVoice(chosen || locale, { gender: genderHint(pref && pref.name) });
  // Keep the saved choice if it is only missing for now (e.g. an online voice while offline).
  if (voice && (!pref || saved || regionMismatch)) saveVoicePref(base, voice);
  return voice;
}
let voicesWaited = false; // only wait once: some browsers never list any voices
function waitForVoices(ms = 1200) {
  if (voices.length || !synth || voicesWaited) return Promise.resolve();
  voicesWaited = true;
  return new Promise(resolve => {
    let timer = null;
    const done = () => {
      clearTimeout(timer);
      try { synth.removeEventListener && synth.removeEventListener("voiceschanged", check); } catch {}
      resolve();
    };
    const check = () => { loadVoices(); if (voices.length) done(); };
    try { synth.addEventListener && synth.addEventListener("voiceschanged", check); } catch {}
    timer = setTimeout(() => { loadVoices(); done(); }, ms);
  });
}
function cleanForSpeech(text) {
  return String(text)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_#`>|~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
// Long text is split into short chunks: some browsers (Chrome) stop speaking after ~15 seconds per utterance.
function chunkText(text, max = 180) {
  const parts = text.match(/[^.!?;:\n。！？।॥؟]+[.!?;:。！？।॥؟]*/g) || [text];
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
  button.setAttribute("aria-label", speaking ? t("stopAria") : t("listenAria"));
  button.title = speaking ? t("stopAria") : t("listenAria");
  const label = button.querySelector(".speak-label");
  if (label) label.textContent = speaking ? t("stop") : t("listen");
}
function stopSpeaking() {
  speakToken++;
  if (synth) { try { synth.cancel(); } catch {} }
  setSpeakerState(speakingButton, false);
  speakingButton = null;
}

/**
 * Reads text aloud in the given locale. Calls onDone when it finishes on its own
 * (not when it is stopped). Falls back to the device's default voice when needed.
 */
function speak(text, { locale, button, onDone } = {}) {
  const done = () => { if (typeof onDone === "function") onDone(); };
  if (!synth) {
    showStatus(t("noSynth"));
    done();
    return;
  }
  const clean = cleanForSpeech(text);
  if (!clean) { done(); return; }
  stopSpeaking();
  const token = ++speakToken;
  const lang = locale || localeFor(detectLang(clean).lang) || browserLocale;
  const base = baseOf(lang);
  speakingButton = button || null;
  setSpeakerState(speakingButton, true);

  const finish = () => {
    if (token !== speakToken) return;
    setSpeakerState(speakingButton, false);
    speakingButton = null;
    done();
  };
  let runId = 0;
  let attempts = 0;
  const run = (useLang, useVoice) => {
    const id = ++runId;
    const chunks = chunkText(clean);
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      // Use the voice's own locale so engines that ignore .voice (some Android builds) still match it.
      const utterLang = useVoice ? normLocale(useVoice.lang) || useLang : useLang;
      if (utterLang) utterance.lang = utterLang;
      if (useVoice) { try { utterance.voice = useVoice; } catch {} }
      utterance.rate = 1;
      if (index === chunks.length - 1) utterance.onend = () => { if (id === runId) finish(); };
      utterance.onerror = event => {
        if (token !== speakToken || id !== runId) return;
        if (event.error === "interrupted" || event.error === "canceled") return;
        // The voice or language isn't usable: try another voice for the language, then the device default.
        if (attempts < 3 && ["language-unavailable", "voice-unavailable", "synthesis-unavailable", "synthesis-failed"].includes(event.error)) {
          attempts++;
          try { synth.cancel(); } catch {}
          if (useVoice) {
            failedVoices.add(voiceKey(useVoice));
            forgetVoicePref(base, useVoice);
            const next = pickVoice(lang);
            if (next) { run(lang, next); return; }
          }
          showStatus(t("noVoice", { lang: langName(lang) }));
          run(useLang && useVoice ? useLang : null, null);
          return;
        }
        finish();
      };
      try { synth.speak(utterance); } catch { if (id === runId) finish(); }
    });
    // Some browsers start paused after a previous cancel.
    try { if (synth.paused) synth.resume(); } catch {}
  };
  const start = () => {
    if (token !== speakToken) return;
    let voice = null;
    try { voice = pickVoice(lang); } catch { voice = null; }
    if (!voice && voices.length) showStatus(t("noVoice", { lang: langName(lang) }));
    run(lang, voice);
  };
  // Chrome loads its voice list a moment after the page opens; wait briefly so the saved voice is used.
  if (!voices.length) loadVoices();
  if (voices.length) start();
  else waitForVoices().then(start);
}
window.addEventListener("pagehide", () => { stopVoiceMode(false); stopSpeaking(); });

/** The Read Aloud (speaker) button for one reply, or null when this browser can't speak. */
function createSpeakerButton(row, text) {
  if (!synth || !text) return null;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "speak-button reply-action";
  button.innerHTML = '<svg class="icon-speak" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg><svg class="icon-stop-speak" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>';
  setSpeakerState(button, false);
  button.addEventListener("click", () => {
    const wasSpeaking = speakingButton === button;
    if (voiceMode) stopVoiceMode();
    if (wasSpeaking) stopSpeaking();
    else speak(text, { locale: row.dataset.lang || undefined, button });
  });
  return button;
}

/* =====================================================================
   Speech to text (microphone) and live voice mode
   ===================================================================== */
const SpeechRecognitionImpl = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const recognitionSupported = (() => {
  if (!SpeechRecognitionImpl) return false;
  try { new SpeechRecognitionImpl(); return true; } catch { return false; }
})();
let activeRec = null;      // the current recognition session; events from older sessions are ignored
let listening = false;
let listenMode = "dictate"; // "dictate" fills the box, "live" sends automatically
let listenLocale = null;
let baseText = "";
let lastInputWasVoice = false;
let lastVoiceLocale = null;

let voiceMode = false;
let silentTurns = 0;

if (!recognitionSupported) micButton.classList.add("unsupported");

// iOS only lets a page speak after speech was started from a tap, so prime it on the first tap.
let speechPrimed = false;
function primeSpeech() {
  if (speechPrimed || !synth) return;
  speechPrimed = true;
  try {
    const utterance = new SpeechSynthesisUtterance(" ");
    utterance.volume = 0;
    synth.speak(utterance);
  } catch {}
}

function setListening(state) {
  listening = state;
  const dictating = state && listenMode === "dictate";
  micButton.classList.toggle("listening", dictating);
  micButton.setAttribute("aria-pressed", String(dictating));
  const micLabel = !recognitionSupported ? t("noRecognition") : dictating ? t("micStopAria") : t("micAria");
  micButton.setAttribute("aria-label", micLabel);
  micButton.title = micLabel;
  let toolPlaceholder = "";
  try { toolPlaceholder = studioPlaceholder(); } catch {}
  input.placeholder = state ? t("placeholderListening") : toolPlaceholder || "Message MEHTA AI...";
}
function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
}

function startListening(mode) {
  if (!recognitionSupported) return false;
  let rec;
  try {
    rec = new SpeechRecognitionImpl();
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
  } catch {
    showStatus(t("noRecognition"));
    return false;
  }
  const session = { finalText: "", interimText: "", error: null };
  const locale = recognitionLocale();
  listenMode = mode;
  listenLocale = locale;
  baseText = mode === "dictate" ? input.value.trim() : "";

  rec.onresult = event => {
    if (rec !== activeRec) return;
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) session.finalText += transcript;
      else interim += transcript;
    }
    session.interimText = interim;
    const spoken = (session.finalText + interim).trim();
    input.value = [baseText, spoken].filter(Boolean).join(" ");
    resizeInput();
    updateActionButton();
  };
  rec.onerror = event => {
    if (rec !== activeRec) return;
    session.error = event.error;
    if (event.error === "aborted") return;
    if (event.error === "no-speech" && mode === "live") return; // handled in onend
    if (voiceMode) stopVoiceMode(false);
    showStatus(t(STRINGS.en[event.error] ? event.error : "recognitionFailed", { lang: langName(locale) }));
  };
  rec.onend = () => {
    if (rec !== activeRec) return;
    activeRec = null;
    setListening(false);
    // Safari sometimes ends without marking the last result final.
    const spoken = (session.finalText || session.interimText).trim();
    const error = session.error;

    if (mode === "live") {
      if (!voiceMode) return;
      if (spoken) {
        silentTurns = 0;
        sendMessage(spoken, { spoken: true, locale });
      } else if (!error || error === "no-speech") {
        silentTurns++;
        if (silentTurns >= 2) stopVoiceMode();
        else startListening("live");
      }
      return;
    }

    if (spoken) {
      input.value = [baseText, spoken].filter(Boolean).join(" ");
      resizeInput();
      lastInputWasVoice = true;
      lastVoiceLocale = locale;
      showStatus(t("checkSend"));
    } else if (!error) {
      hideStatus();
    }
    updateActionButton();
    input.focus();
  };

  activeRec = rec;
  try {
    rec.lang = locale;
    rec.start();
  } catch {
    activeRec = null;
    showStatus(t("micStartFailed"));
    return false;
  }
  setListening(true);
  showStatus(t(mode === "live" ? "liveListening" : "listening", { lang: langName(locale) }), true);
  return true;
}
function stopListening() {
  if (activeRec) { try { activeRec.stop(); } catch {} }
}
function abortListening() {
  const rec = activeRec;
  activeRec = null;
  if (rec) { try { rec.abort(); } catch {} }
  if (listening) setListening(false);
}

micButton.addEventListener("click", () => {
  if (!recognitionSupported) {
    showStatus(t("noRecognition"));
    return;
  }
  if (listening && listenMode === "dictate") {
    stopListening();
    return;
  }
  if (voiceMode) stopVoiceMode(false);
  abortListening();
  stopSpeaking();
  primeSpeech();
  startListening("dictate");
});

function startVoiceMode() {
  if (!recognitionSupported) {
    // No speech recognition: the button reads the latest reply aloud, or toggles automatic read-aloud.
    if (!synth) { showStatus(t("noRecognition")); return; }
    if (speakingButton) { stopSpeaking(); return; }
    const lastReply = [...chatArea.querySelectorAll(".message.assistant .speak-button")].pop();
    if (lastReply) lastReply.click();
    else setAutoRead(!autoRead);
    return;
  }
  abortListening();
  stopSpeaking();
  primeSpeech();
  voiceMode = true;
  silentTurns = 0;
  input.value = "";
  resizeInput();
  updateActionButton();
  if (!startListening("live")) stopVoiceMode(false);
}
function stopVoiceMode(announce = true) {
  if (!voiceMode) return;
  voiceMode = false;
  if (listenMode === "live") abortListening();
  stopSpeaking();
  if (announce) showStatus(t("liveEnded"));
  else hideStatus();
  updateActionButton();
}

/* ---------- Right-hand button: live voice / send / stop ---------- */
const ACTION_ICONS = { live: "liveAria", send: "sendAria", stop: "liveStopAria", read: "readAria" };
function updateActionButton() {
  let hasAttachment = false;
  try { hasAttachment = composerHasAttachment(); } catch {}
  const hasText = Boolean(input.value.trim()) || hasAttachment;
  const state = voiceMode ? "stop" : hasText ? "send" : recognitionSupported ? "live" : "read";
  actionButton.dataset.state = state;
  actionButton.classList.toggle("active", voiceMode);
  const label = t(ACTION_ICONS[state]);
  actionButton.setAttribute("aria-label", label);
  actionButton.title = label;
  actionButton.disabled = state === "send" && pending;
  if (state === "read" && !synth) actionButton.classList.add("unsupported");
}
actionButton.addEventListener("click", () => {
  const state = actionButton.dataset.state;
  if (state === "stop") stopVoiceMode();
  else if (state === "send") form.requestSubmit ? form.requestSubmit() : sendFromInput();
  else startVoiceMode();
});

/* ---------- Automatic read-aloud ---------- */
function renderAutoRead() {
  const item = plusMenu.querySelector('[data-action="autoread"]');
  item.setAttribute("aria-checked", String(autoRead));
  item.hidden = !synth;
}
function setAutoRead(value) {
  autoRead = value;
  save("mehta-auto-read", autoRead ? "1" : "0");
  renderAutoRead();
  showStatus(autoRead ? t("autoReadOn") : t("autoReadOff"));
}

/* ---------- "+" sheet: chat settings row (the photo, file and tool buttons live in studio.js) ---------- */
plusMenu.addEventListener("click", event => {
  const item = event.target.closest("button[data-action]");
  if (!item) return;
  if (item.dataset.action === "new") { closeAttachSheet({ focus: false }); resetChat(); }
  if (item.dataset.action === "autoread") setAutoRead(!autoRead);
  if (item.dataset.action === "lang") {
    closeAttachSheet({ focus: false });
    langSelect.focus();
    try { langSelect.showPicker(); } catch {}
  }
});

/* =====================================================================
   Saved conversations (localStorage, this browser only)
   ===================================================================== */
const THREADS_KEY = "mehta-threads-v1";
const ACTIVE_KEY = "mehta-active-thread";
const CONTEXT_MESSAGES = 24;   // earlier messages sent to /api/chat with each new message
const MAX_THREADS = 60;
const MAX_STORED_MESSAGES = 400;
let pendingThreadId = null;    // the conversation waiting for a reply

function cleanThread(raw) {
  if (!raw || typeof raw.id !== "string" || !Array.isArray(raw.messages)) return null;
  const messages = raw.messages
    .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content)
    .map(m => ({
      role: m.role,
      content: m.content,
      ...(typeof m.lang === "string" && isLocale(m.lang) ? { lang: m.lang } : {}),
      ...cleanMessageExtras(m),
      at: Number(m.at) || 0
    }));
  if (!messages.length) return null;
  return {
    id: raw.id,
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title : titleFrom(messages[0].content),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
    messages
  };
}
// Extra details on a message: a photo link (/api/images/...), the tool used, and an attached file name.
const MESSAGE_TOOLS = ["edit", "create", "video", "music", "canvas"];
function cleanMessageExtras(m) {
  const extras = {};
  if (typeof m.image === "string" && /^\/api\/images\/[a-z0-9-]{8,64}\.(jpg|png|webp)$/.test(m.image)) extras.image = m.image;
  if (MESSAGE_TOOLS.includes(m.tool)) extras.tool = m.tool;
  if (typeof m.file === "string" && m.file) extras.file = m.file.slice(0, 120);
  if (typeof m.shown === "string") extras.shown = m.shown.slice(0, 8000);
  return extras;
}
/** The text sent to /api/chat as context for an earlier message. */
function contextContent(m) {
  if (m.tool === "edit" && m.role === "user") return `[The user attached a photo and asked MEHTA AI to edit it: ${m.content}]`;
  if (m.tool === "create" && m.role === "user") return `[The user asked MEHTA AI to create an image: ${m.content}]`;
  if (m.image && m.role === "assistant") return `[MEHTA AI showed the edited or created image.] ${m.content}`;
  return m.content;
}
/** Reads saved conversations, or returns null when storage can't be read. */
function readThreads() {
  let raw;
  try { raw = localStorage.getItem(THREADS_KEY); } catch { return null; }
  if (raw === null) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.map(cleanThread).filter(Boolean) : [];
  } catch {
    return null;
  }
}
let threads = readThreads() || [];

function writeThreads() {
  threads.sort((a, b) => b.updatedAt - a.updatedAt);
  if (threads.length > MAX_THREADS) threads.length = MAX_THREADS;
  // When storage is full, drop the oldest conversations (never the open one) until it fits.
  for (;;) {
    try {
      localStorage.setItem(THREADS_KEY, JSON.stringify(threads));
      return;
    } catch (error) {
      const isQuota = error && (error.name === "QuotaExceededError" || error.code === 22 || error.code === 1014);
      let dropIndex = threads.length - 1;
      while (dropIndex >= 0 && threads[dropIndex].id === activeThreadId) dropIndex--;
      if (!isQuota || dropIndex < 0) return;
      threads.splice(dropIndex, 1);
    }
  }
}
function getThread(id) {
  return id ? threads.find(th => th.id === id) || null : null;
}
function titleFrom(text) {
  const line = String(text).replace(/\s+/g, " ").trim();
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}
function newId() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch {}
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
/** Adds a message to a conversation (creating it when needed) and returns the conversation id. */
function saveMessage(threadId, message) {
  const fresh = readThreads();            // pick up changes made in other tabs
  if (fresh) threads = fresh;
  let thread = getThread(threadId);
  if (!thread) {
    thread = { id: threadId || newId(), title: titleFrom(message.content), createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
    threads.unshift(thread);
  }
  thread.messages.push({ ...message, at: Date.now() });
  if (thread.messages.length > MAX_STORED_MESSAGES) thread.messages.splice(0, thread.messages.length - MAX_STORED_MESSAGES);
  thread.updatedAt = Date.now();
  writeThreads();
  renderThreadList();
  return thread.id;
}
function deleteThread(id) {
  const fresh = readThreads();
  if (fresh) threads = fresh;
  threads = threads.filter(th => th.id !== id);
  writeThreads();
  if (id === activeThreadId) resetChat();
  else renderThreadList();
}
function setActiveThread(id) {
  activeThreadId = id;
  if (id) save(ACTIVE_KEY, id);
  else { try { localStorage.removeItem(ACTIVE_KEY); } catch {} }
  renderThreadList();
}

// renderThreadList() lives in workspace.js (search, pinned chats and the chat menu).

/** Shows a saved conversation in the chat area. */
function renderThread(thread) {
  chatArea.replaceChildren();
  if (!thread || !thread.messages.length) {
    chatArea.classList.add("hidden");
    welcome.classList.remove("hidden");
    return;
  }
  for (const message of thread.messages) {
    if (renderStudioMessage(message, thread.id)) continue;   // photos, files and tool messages (studio.js)
    const bubble = addMessage(message.role, message.content, { scroll: false });
    const row = bubble.closest(".message");
    if (message.lang) {
      bubble.lang = message.lang;
      if (message.role === "assistant") row.dataset.lang = message.lang;
    }
    if (message.role === "assistant") addReplyActions(row, message.content, { threadId: thread.id, at: message.at });
  }
  if (pendingThreadId === thread.id) {
    if (!renderStudioPending(thread.id)) addMessage("assistant", t("thinking"), { scroll: false }).classList.add("typing");
  }
  window.scrollTo({ top: document.body.scrollHeight });
}

function openThread(id) {
  const thread = getThread(id);
  closeSidebar();
  if (!thread) return;
  if (id === activeThreadId && !chatArea.classList.contains("hidden")) return;
  stopVoiceMode(false);
  stopSpeaking();
  abortListening();
  setActiveThread(id);
  // Follow the language this conversation was in.
  if (voicePref === "auto") {
    const lastUser = [...thread.messages].reverse().find(m => m.role === "user" && m.lang);
    conversationLang = lastUser ? baseOf(lastUser.lang) : null;
  }
  input.value = "";
  resizeInput();
  lastInputWasVoice = false;
  hideStatus();
  renderThread(thread);
  renderLang();
}

/* ---------- Sidebar as a drawer on small screens ---------- */
function openSidebar() {
  sidebar.classList.add("open");
  sidebarBackdrop.classList.remove("hidden");
  historyButton.setAttribute("aria-expanded", "true");
  (sidebar.querySelector('.thread-open[aria-current="true"]') || document.getElementById("newChat")).focus();
}
function closeSidebar() {
  if (!sidebar.classList.contains("open")) return;
  sidebar.classList.remove("open");
  sidebarBackdrop.classList.add("hidden");
  historyButton.setAttribute("aria-expanded", "false");
}
historyButton.addEventListener("click", () => (sidebar.classList.contains("open") ? closeSidebar() : openSidebar()));
sidebarBackdrop.addEventListener("click", closeSidebar);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && sidebar.classList.contains("open")) { closeSidebar(); historyButton.focus(); }
});

// Keep the list in sync when another tab changes the saved conversations.
window.addEventListener("storage", event => {
  if (event.key !== THREADS_KEY && event.key !== null) return;
  const fresh = readThreads();
  if (!fresh) return;
  threads = fresh;
  if (activeThreadId && !getThread(activeThreadId) && !pending) { resetChat(); return; }
  renderThreadList();
});

/* =====================================================================
   Chat
   ===================================================================== */
function showChat() {
  welcome.classList.add("hidden");
  chatArea.classList.remove("hidden");
}
function addMessage(role, content, { scroll = true } = {}) {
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
  bubble.dir = "auto";
  bubble.textContent = content;
  body.appendChild(bubble);
  if (role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "msg-actions";
    body.appendChild(actions);
  }
  row.append(avatar, body);
  chatArea.appendChild(row);
  if (scroll) window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  return bubble;
}

// The user's current local date, time and timezone, so MEHTA AI can answer "what time / day / date is it?".
function clientClock() {
  const now = new Date();
  let timeZone = "";
  try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  return { now: now.toISOString(), timeZone, offsetMinutes: -now.getTimezoneOffset() };
}

async function sendMessage(message, { spoken = false, locale = null, tool = null, file = null, shown = null } = {}) {
  const clean = message.trim();
  if (!clean || pending) return;
  if (listening) abortListening();
  const readAloud = spoken || autoRead || voiceMode;
  lastInputWasVoice = false;
  if (!voiceMode) hideStatus();
  stopSpeaking();
  if (readAloud) primeSpeech();

  // Follow the language the user is writing or speaking in ("Auto").
  const guess = detectLang(clean);
  if (spoken && locale) conversationLang = baseOf(locale);
  else if (guess.confident && guess.lang) conversationLang = guess.lang;
  renderLang();

  const extras = cleanMessageExtras({ tool, file, shown });
  const userBubble = Object.keys(extras).length
    ? showStudioUserMessage({ role: "user", content: clean, ...extras })
    : addMessage("user", clean);
  if (guess.confident && guess.lang) userBubble.lang = guess.lang;
  // Context for the model: up to the last 24 earlier messages of this conversation.
  const earlier = (getThread(activeThreadId)?.messages || [])
    .slice(-CONTEXT_MESSAGES)
    .map(m => ({ role: m.role, content: contextContent(m) }));
  const threadId = saveMessage(activeThreadId, {
    role: "user",
    content: clean,
    ...extras,
    ...(spoken && locale && isLocale(locale) ? { lang: locale } : guess.confident && guess.lang ? { lang: guess.lang } : {})
  });
  setActiveThread(threadId);
  pendingThreadId = threadId;
  input.value = "";
  input.style.height = "auto";
  pending = true;
  updateActionButton();
  if (voiceMode) showStatus(t("liveThinking"), true);

  const replyBubble = addMessage("assistant", t("thinking"));
  replyBubble.classList.add("typing");
  const replyRow = replyBubble.closest(".message");
  let replyText = "";
  let replied = false;
  try {
    const payload = { message: clean, history: earlier, clock: clientClock() };
    if (extras.tool) payload.tool = extras.tool;
    const profile = profileForChat();     // Customize: preferences and memory notes (workspace.js)
    if (profile) payload.profile = profile;
    if (spoken) {
      payload.input = "voice";
      if (locale) payload.lang = locale;
    }
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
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
    replyText = data.reply;
    replied = true;
  } catch (error) {
    replyText = error.message || "Kumetokea hitilafu. Jaribu tena.";
  }

  let speakLocale = null;
  try { speakLocale = await replyLocale(replyText); } catch {}
  pendingThreadId = null;
  if (replied) {
    saveMessage(threadId, { role: "assistant", content: replyText, ...(speakLocale ? { lang: speakLocale } : {}) });
  }

  // The user opened another chat (or started a new one) while waiting: the reply is saved, not shown here.
  if (!replyRow.isConnected) {
    pending = false;
    updateActionButton();
    if (activeThreadId === threadId && !voiceMode) renderThread(getThread(threadId));
    return;
  }

  replyBubble.textContent = replyText;
  replyBubble.classList.remove("typing");
  if (speakLocale) {
    replyRow.dataset.lang = speakLocale;
    replyBubble.lang = speakLocale;
  }
  pending = false;
  const savedReply = replied ? getThread(threadId)?.messages.slice(-1)[0] : null;
  addReplyActions(replyRow, replyText, replied ? { threadId, at: savedReply?.at } : { error: true });
  updateActionButton();

  const continueLive = () => {
    if (voiceMode) setTimeout(() => { if (voiceMode && !listening) startListening("live"); }, 250);
  };
  if (readAloud && replyText && synth) {
    if (voiceMode) showStatus(t("liveSpeaking"), true);
    speak(replyText, { locale: speakLocale, button: replyRow.querySelector(".speak-button"), onDone: continueLive });
  } else {
    continueLive();
  }
  if (!voiceMode) input.focus();
}

function sendFromInput() {
  const spoken = lastInputWasVoice;
  const options = { spoken, locale: spoken ? lastVoiceLocale : null };
  if (studioHandleSend(options)) return;    // tools and attachments chosen from the "+" sheet (studio.js)
  sendMessage(input.value, options);
}
form.addEventListener("submit", event => {
  event.preventDefault();
  sendFromInput();
});
input.addEventListener("keydown", event => {
  // Enter sends on devices with a keyboard; Shift+Enter adds a new line. IME composition is left alone.
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return;
  event.preventDefault();
  sendFromInput();
});
input.addEventListener("input", () => {
  // Typing by hand means the reply should not be read aloud automatically.
  if (!listening) lastInputWasVoice = false;
  if (voiceMode) stopVoiceMode(false);
  resizeInput();
  updateActionButton();
});
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    lastInputWasVoice = false;
    resizeInput();
    updateActionButton();
    input.focus();
  });
});
document.getElementById("newChat").addEventListener("click", resetChat);
document.getElementById("mobileNewChat").addEventListener("click", resetChat);
headerNewChat.addEventListener("click", resetChat);
function resetChat() {
  stopVoiceMode(false);
  stopSpeaking();
  abortListening();
  setActiveThread(null);
  closeSidebar();
  try { resetComposerTools(); } catch {}
  chatArea.replaceChildren();
  chatArea.classList.add("hidden");
  welcome.classList.remove("hidden");
  input.value = "";
  resizeInput();
  lastInputWasVoice = false;
  if (voicePref === "auto") conversationLang = null;
  hideStatus();
  renderLang();
  input.focus();
}

/* ---------- Start ---------- */
if (synth) {
  try { voices = synth.getVoices(); } catch { voices = []; }
}
initStudio();
buildLangOptions();
initWorkspace();
{
  // Reopen the conversation that was open before the page was reloaded.
  const saved = getThread(load(ACTIVE_KEY));
  if (saved) {
    activeThreadId = saved.id;
    if (voicePref === "auto") {
      const lastUser = [...saved.messages].reverse().find(m => m.role === "user" && m.lang);
      if (lastUser) conversationLang = baseOf(lastUser.lang);
    }
    renderThread(saved);
    renderLang();
  } else {
    renderThreadList();
  }
}
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
