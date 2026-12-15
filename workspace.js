/* =====================================================================
   MEHTA AI workspace: the navigation drawer (search, pinned chats, Images, Library, Projects,
   Customize, Explore & tips), the action buttons on every reply, and the data behind them.

   Everything is stored in this browser's localStorage only:
     mehta-library-v1    saved replies and uploaded images
     mehta-projects-v1   project folders with chats, notes and saved items (each can be pinned)
     mehta-customize-v1  name, about, reply preferences and memory notes
     mehta-pins-v1       chats pinned to the top of the chat list
     mehta-feedback-v1   thumbs up / down per reply

   This file is loaded before app.js and only exposes four functions (renderThreadList,
   addReplyActions, profileForChat, initWorkspace). It uses app.js globals such as threads,
   activeThreadId, sendMessage and openThread only when those functions run.
   ===================================================================== */
(() => {
  "use strict";

  const KEYS = {
    library: "mehta-library-v1",
    projects: "mehta-projects-v1",
    customize: "mehta-customize-v1",
    pins: "mehta-pins-v1",
    feedback: "mehta-feedback-v1"
  };
  const LIMITS = { texts: 200, images: 40, projects: 50, projectItems: 200, notes: 30, noteLength: 300, feedback: 1000 };

  /* ---------- Small helpers ---------- */
  const $ = id => document.getElementById(id);
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "html") node.innerHTML = value;          // static icon markup only
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : String(value));
    }
    for (const child of children.flat()) if (child != null && child !== false) node.append(child);
    return node;
  }
  const uid = () => {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch {}
    return `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  };
  const str = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");
  const oneLine = text => String(text || "").replace(/\s+/g, " ").trim();
  const shortTitle = (text, max = 60) => {
    const line = oneLine(text);
    return line.length > max ? `${line.slice(0, max - 3).trimEnd()}…` : line;
  };
  const fmtDate = ts => {
    try { return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; }
  };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function debounce(fn, ms) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  }
  const isMobile = () => window.matchMedia && window.matchMedia("(max-width: 700px)").matches;
  const allThreads = () => (typeof threads !== "undefined" && Array.isArray(threads) ? threads : []);
  const findThread = id => allThreads().find(th => th.id === id) || null;

  const svg = (paths, size = 16) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const ICON = {
    copy: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    up: svg('<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>'),
    down: svg('<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>'),
    share: svg('<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>'),
    more: svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
    folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
    pin: svg('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
    unpin: svg('<path d="M12 17v5"/><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89"/><path d="m2 2 20 20"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
    edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    download: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
    upload: svg('<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>'),
    chat: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
    note: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>'),
    bookmark: svg('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'),
    image: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/>'),
    open: svg('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>'),
    sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17v4"/><path d="M17 19h4"/>'),
    x: svg('<path d="M6 6l12 12"/><path d="M18 6 6 18"/>')
  };

  /* ---------- Messages shown in Kiswahili or English (follows app.js uiLang) ---------- */
  const WS = {
    en: {
      copy: "Copy", copied: "Copied to clipboard.", copyFailed: "Couldn't copy. Select the text and copy it manually.",
      good: "Good reply", bad: "Bad reply",
      thanksUp: "Thanks! Glad it helped.", thanksDown: "Thanks for the feedback. Try asking again in a different way.",
      share: "Share", shareCopied: "Reply copied, ready to paste and share.",
      more: "More options", saveLibrary: "Save to Library", savedLibrary: "Saved to Library.", alreadySaved: "Already in your Library.",
      addProject: "Add to project", addedProject: "Added to \"{name}\".", alreadyInProject: "Already in \"{name}\".", newProject: "New project",
      pinChat: "Pin chat", unpinChat: "Unpin chat", pinned: "Chat pinned to the top.", unpinned: "Chat unpinned.",
      download: "Download as text", rename: "Rename", del: "Delete", chatMenu: "Chat options",
      storageFull: "Couldn't save: this browser's storage is full or turned off. Delete some saved items or images and try again.",
      noMatches: "No chats match \"{q}\".", pinnedLabel: "PINNED", chatsLabel: "CHATS", resultsLabel: "RESULTS",
      searchPlaceholder: "Search chats", waitReply: "Please wait for the current reply first."
    },
    sw: {
      copy: "Nakili", copied: "Imenakiliwa.", copyFailed: "Imeshindikana kunakili. Chagua maandishi unakili mwenyewe.",
      good: "Jibu zuri", bad: "Jibu baya",
      thanksUp: "Asante! Nimefurahi limekusaidia.", thanksDown: "Asante kwa maoni yako. Jaribu kuuliza kwa njia nyingine.",
      share: "Shiriki", shareCopied: "Jibu limenakiliwa, tayari kubandika na kushiriki.",
      more: "Chaguo zaidi", saveLibrary: "Hifadhi kwenye Maktaba", savedLibrary: "Imehifadhiwa kwenye Maktaba.", alreadySaved: "Tayari iko kwenye Maktaba.",
      addProject: "Ongeza kwenye mradi", addedProject: "Imeongezwa kwenye \"{name}\".", alreadyInProject: "Tayari iko kwenye \"{name}\".", newProject: "Mradi mpya",
      pinChat: "Bandika mazungumzo", unpinChat: "Ondoa kibandiko", pinned: "Mazungumzo yamebandikwa juu.", unpinned: "Kibandiko kimeondolewa.",
      download: "Pakua kama maandishi", rename: "Badilisha jina", del: "Futa", chatMenu: "Chaguo za mazungumzo",
      storageFull: "Imeshindikana kuhifadhi: hifadhi ya kivinjari imejaa au imezimwa. Futa baadhi ya vitu au picha kisha ujaribu tena.",
      noMatches: "Hakuna mazungumzo yanayolingana na \"{q}\".", pinnedLabel: "YALIYOBANDIKWA", chatsLabel: "MAZUNGUMZO", resultsLabel: "MATOKEO",
      searchPlaceholder: "Tafuta mazungumzo", waitReply: "Tafadhali subiri jibu la sasa kwanza."
    }
  };
  function wt(key, vars = {}) {
    let lang = "en";
    try { lang = uiLang(); } catch {}
    const text = (WS[lang] && WS[lang][key]) ?? WS.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
  }

  /* ---------- Storage ---------- */
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      const value = JSON.parse(raw);
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      toast(wt("storageFull"));
      return false;
    }
  }

  function cleanLibrary(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(item => item && typeof item.id === "string" && (
      (item.type === "text" && typeof item.text === "string" && item.text) ||
      (item.type === "image" && typeof item.src === "string" && item.src.startsWith("data:image/"))
    )).map(item => ({
      id: item.id,
      type: item.type,
      title: str(item.title, 120) || (item.type === "text" ? shortTitle(item.text) : "Image"),
      ...(item.type === "text" ? { text: str(item.text, 20000) } : { src: item.src }),
      ...(typeof item.threadId === "string" ? { threadId: item.threadId } : {}),
      createdAt: Number(item.createdAt) || Date.now()
    }));
  }
  function cleanProjects(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(p => p && typeof p.id === "string" && typeof p.name === "string").map(p => ({
      id: p.id,
      name: str(p.name, 80) || "Project",
      createdAt: Number(p.createdAt) || Date.now(),
      updatedAt: Number(p.updatedAt) || Date.now(),
      items: (Array.isArray(p.items) ? p.items : []).filter(it => it && typeof it.id === "string" && (
        ((it.type === "chat" || it.type === "saved") && typeof it.ref === "string") ||
        (it.type === "note" && typeof it.text === "string" && it.text)
      )).map(it => ({
        id: it.id,
        type: it.type,
        ...(it.type === "note" ? { text: str(it.text, 4000) } : { ref: it.ref }),
        pinned: Boolean(it.pinned),
        addedAt: Number(it.addedAt) || Date.now()
      }))
    }));
  }
  const CUSTOMIZE_DEFAULTS = { name: "", about: "", length: "auto", tone: "auto", useMemory: true, memory: [] };
  function cleanCustomize(raw) {
    const c = raw && typeof raw === "object" ? raw : {};
    return {
      name: str(c.name, 80),
      about: str(c.about, 600),
      length: ["auto", "short", "detailed"].includes(c.length) ? c.length : "auto",
      tone: ["auto", "friendly", "professional", "simple"].includes(c.tone) ? c.tone : "auto",
      useMemory: c.useMemory !== false,
      memory: (Array.isArray(c.memory) ? c.memory : [])
        .filter(m => m && typeof m.text === "string" && m.text.trim())
        .slice(0, LIMITS.notes)
        .map(m => ({ id: typeof m.id === "string" ? m.id : uid(), text: str(m.text, LIMITS.noteLength), at: Number(m.at) || Date.now() }))
    };
  }
  const cleanPins = raw => (Array.isArray(raw) ? raw.filter(id => typeof id === "string") : []);
  const cleanFeedback = raw => {
    const out = {};
    if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw)) if (v === "up" || v === "down") out[k] = v;
    return out;
  };

  let library = cleanLibrary(readJSON(KEYS.library, []));
  let projects = cleanProjects(readJSON(KEYS.projects, []));
  let customize = cleanCustomize(readJSON(KEYS.customize, CUSTOMIZE_DEFAULTS));
  let pins = cleanPins(readJSON(KEYS.pins, []));
  let feedback = cleanFeedback(readJSON(KEYS.feedback, {}));

  const saveLibrary = () => writeJSON(KEYS.library, library);
  const saveProjects = () => writeJSON(KEYS.projects, projects);
  const saveCustomize = () => writeJSON(KEYS.customize, customize);
  const savePins = () => writeJSON(KEYS.pins, pins);
  const saveFeedback = () => writeJSON(KEYS.feedback, feedback);

  /** Something in Library or Projects changed: refresh counts and the open section. */
  function changed() {
    updateCounts();
    if (view && view.name !== "customize") renderPanel({ keepScroll: true });
  }

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(text) {
    const box = $("toast");
    if (!box) return;
    box.textContent = text;
    box.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.add("hidden"), 2800);
  }

  /* ---------- Clipboard, share and downloads ---------- */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const area = el("textarea", { readonly: true, style: "position:fixed;top:-1000px;left:0;opacity:0" });
      area.value = text;
      document.body.append(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
  async function shareText(text) {
    const body = `${text}\n\n— MEHTA AI`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "MEHTA AI", text: body });
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;   // the user closed the share sheet
      }
    }
    const ok = await copyText(body);
    toast(ok ? wt("shareCopied") : wt("copyFailed"));
  }
  function downloadHref(name, href) {
    const link = el("a", { href, download: name });
    document.body.append(link);
    link.click();
    link.remove();
  }
  function downloadText(name, text, type = "text/plain") {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
      downloadHref(name, url);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      toast(wt("copyFailed"));
    }
  }
  const safeFileName = text => (oneLine(text).slice(0, 40).replace(/[\\/:*?"<>|]+/g, "").trim() || "mehta-ai");

  /* ---------- Small menu (popover) ---------- */
  const popover = $("popover");
  let popAnchor = null;
  function closeMenu({ focus = false } = {}) {
    if (!popover || popover.classList.contains("hidden")) return;
    popover.classList.add("hidden");
    popover.replaceChildren();
    if (popAnchor) {
      popAnchor.setAttribute("aria-expanded", "false");
      if (focus && popAnchor.isConnected) popAnchor.focus();
    }
    popAnchor = null;
  }
  /** items: [{ icon, label, onSelect, danger, hint }] or "sep". Clicking the same button again closes it. */
  function openMenu(anchor, items, heading) {
    if (!popover) return;
    if (popAnchor === anchor && !popover.classList.contains("hidden")) { closeMenu(); return; }
    closeMenu();
    const nodes = [];
    if (heading) nodes.push(el("div", { class: "popover-heading", text: heading }));
    for (const item of items) {
      if (!item) continue;
      if (item === "sep") { nodes.push(el("div", { class: "popover-sep", role: "separator" })); continue; }
      nodes.push(el("button", {
        type: "button", role: "menuitem", class: item.danger ? "danger" : null, dir: "auto",
        onclick: () => { closeMenu(); try { item.onSelect(); } catch (error) { console.error(error); } }
      }, el("span", { class: "popover-icon", html: item.icon || "" }), el("span", { class: "popover-label", text: item.label }),
      item.hint ? el("small", { text: item.hint }) : null));
    }
    popover.replaceChildren(...nodes);
    popover.classList.remove("hidden");
    popAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    positionMenu();
    popover.querySelector("button")?.focus({ preventScroll: true });
  }
  function positionMenu() {
    if (!popAnchor) return;
    const rect = popAnchor.getBoundingClientRect();
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    let left = rect.left + width <= window.innerWidth - 8 ? rect.left : rect.right - width;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  /* ---------- Text prompt dialog (new project, rename) ---------- */
  function askText(title, { value = "", placeholder = "", ok = "Save" } = {}) {
    return new Promise(resolve => {
      const modal = $("textModal");
      const formEl = $("textModalForm");
      const field = $("textModalInput");
      const cancel = $("textModalCancel");
      if (!modal || !formEl || !field) { resolve(null); return; }
      const before = document.activeElement;
      $("textModalTitle").textContent = title;
      $("textModalOk").textContent = ok;
      field.value = value;
      field.placeholder = placeholder;
      modal.classList.remove("hidden");
      field.focus();
      field.select();
      const finish = result => {
        modal.classList.add("hidden");
        formEl.removeEventListener("submit", onSubmit);
        cancel.removeEventListener("click", onCancel);
        modal.removeEventListener("keydown", onKey);
        modal.removeEventListener("pointerdown", onBackdrop);
        if (before && before.isConnected && typeof before.focus === "function") before.focus({ preventScroll: true });
        resolve(result);
      };
      const onSubmit = event => {
        event.preventDefault();
        const text = field.value.trim();
        if (!text) { field.focus(); return; }
        finish(text);
      };
      const onCancel = () => finish(null);
      const onKey = event => {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); finish(null); }
      };
      const onBackdrop = event => { if (event.target === modal) finish(null); };
      formEl.addEventListener("submit", onSubmit);
      cancel.addEventListener("click", onCancel);
      modal.addEventListener("keydown", onKey);
      modal.addEventListener("pointerdown", onBackdrop);
    });
  }

  /* =====================================================================
     Library: saved replies and images
     ===================================================================== */
  function saveReply(text, meta = {}) {
    const existing = library.find(item => item.type === "text" && item.text === text);
    if (existing) return { item: existing, isNew: false };
    if (library.filter(item => item.type === "text").length >= LIMITS.texts) {
      toast(`Your Library holds up to ${LIMITS.texts} saved replies. Delete some first.`);
      return null;
    }
    const item = {
      id: uid(), type: "text", title: shortTitle(text.split("\n").find(line => line.trim()) || text), text: str(text, 20000),
      ...(meta.threadId ? { threadId: meta.threadId } : {}), createdAt: Date.now()
    };
    library.unshift(item);
    if (!saveLibrary()) { library = library.filter(i => i !== item); return null; }
    changed();
    return { item, isNew: true };
  }
  function deleteLibraryItem(id) {
    library = library.filter(item => item.id !== id);
    saveLibrary();
    // Remove it from projects too.
    let touched = false;
    for (const project of projects) {
      const before = project.items.length;
      project.items = project.items.filter(it => !(it.type === "saved" && it.ref === id));
      if (project.items.length !== before) touched = true;
    }
    if (touched) saveProjects();
    changed();
  }
  async function renameLibraryItem(item) {
    const name = await askText("Rename", { value: item.title, ok: "Save" });
    if (!name) return;
    item.title = name.slice(0, 120);
    saveLibrary();
    changed();
  }

  /** Reads an image file and shrinks it so it fits in localStorage. */
  function imageToDataUrl(file, max = 1024) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        } catch (error) {
          reject(error);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable")); };
      img.src = url;
    });
  }
  async function addImages(files) {
    const list = [...(files || [])].filter(file => file && /^image\//.test(file.type)).slice(0, 10);
    if (!list.length) { toast("Choose an image file (JPG, PNG, WebP or GIF)."); return; }
    let added = 0;
    for (const file of list) {
      if (library.filter(item => item.type === "image").length >= LIMITS.images) {
        toast(`Your Library holds up to ${LIMITS.images} images. Delete some first.`);
        break;
      }
      let src;
      try { src = await imageToDataUrl(file); } catch { toast(`Couldn't read "${file.name}". Try a JPG or PNG image.`); continue; }
      const item = { id: uid(), type: "image", title: shortTitle(file.name.replace(/\.[a-z0-9]+$/i, "")) || "Image", src, createdAt: Date.now() };
      library.unshift(item);
      if (!saveLibrary()) { library = library.filter(i => i !== item); break; }
      added++;
    }
    if (added) {
      toast(added === 1 ? "Image saved to your Library." : `${added} images saved to your Library.`);
      changed();
    }
  }
  let uploadTarget = null;   // project to add uploaded images to, if any
  function pickImages(projectId = null) {
    uploadTarget = projectId;
    $("imageUpload")?.click();
  }

  /* =====================================================================
     Projects
     ===================================================================== */
  function createProject(name) {
    if (projects.length >= LIMITS.projects) { toast(`You can have up to ${LIMITS.projects} projects.`); return null; }
    const project = { id: uid(), name: name.slice(0, 80), createdAt: Date.now(), updatedAt: Date.now(), items: [] };
    projects.unshift(project);
    if (!saveProjects()) { projects = projects.filter(p => p !== project); return null; }
    changed();
    return project;
  }
  function addToProject(project, item) {
    const live = projects.find(p => p.id === project.id);
    if (!live) return;
    if (item.ref && live.items.some(it => it.type === item.type && it.ref === item.ref)) {
      toast(wt("alreadyInProject", { name: live.name }));
      return;
    }
    if (live.items.length >= LIMITS.projectItems) { toast(`A project holds up to ${LIMITS.projectItems} items.`); return; }
    live.items.unshift({ id: uid(), pinned: false, addedAt: Date.now(), ...item });
    live.updatedAt = Date.now();
    if (saveProjects()) toast(wt("addedProject", { name: live.name }));
    changed();
  }
  /** Shows a list of projects (plus "New project…") at the anchor. */
  function pickProject(anchor, onPick) {
    const items = [...projects].sort((a, b) => b.updatedAt - a.updatedAt)
      .map(project => ({ icon: ICON.folder, label: project.name, onSelect: () => onPick(project) }));
    if (items.length) items.push("sep");
    items.push({
      icon: ICON.plus, label: `${wt("newProject")}…`,
      onSelect: async () => {
        const name = await askText(wt("newProject"), { placeholder: "e.g. Shop marketing", ok: "Create" });
        if (!name) return;
        const project = createProject(name);
        if (project) onPick(project);
      }
    });
    openMenu(anchor, items, wt("addProject"));
  }
  /** What a project item points to, or null when it no longer exists (deleted chat or Library item). */
  function resolveItem(item) {
    if (item.type === "chat") {
      const thread = findThread(item.ref);
      return thread ? { kind: "chat", thread } : null;
    }
    if (item.type === "saved") {
      const saved = library.find(entry => entry.id === item.ref);
      return saved ? { kind: saved.type === "image" ? "image" : "text", saved } : null;
    }
    return { kind: "note" };
  }
  function projectSummary(project) {
    const counts = { chat: 0, note: 0, saved: 0, pinned: 0 };
    for (const item of project.items) {
      if (!resolveItem(item)) continue;
      counts[item.type]++;
      if (item.pinned) counts.pinned++;
    }
    const parts = [];
    if (counts.chat) parts.push(plural(counts.chat, "chat", "chats"));
    if (counts.note) parts.push(plural(counts.note, "note", "notes"));
    if (counts.saved) parts.push(plural(counts.saved, "saved item", "saved items"));
    return { text: parts.join(" · ") || "Empty", pinned: counts.pinned, total: counts.chat + counts.note + counts.saved };
  }

  /* =====================================================================
     Pinned chats and the chat list in the drawer
     ===================================================================== */
  let searchQuery = "";
  const isPinned = id => pins.includes(id);
  function togglePin(id) {
    const existing = new Set(allThreads().map(th => th.id));
    pins = pins.filter(p => existing.has(p));
    const pinning = !pins.includes(id);
    pins = pinning ? [id, ...pins] : pins.filter(p => p !== id);
    if (savePins()) toast(pinning ? wt("pinned") : wt("unpinned"));
    renderThreadList();
  }
  function threadMatches(thread, query) {
    if (!query) return true;
    if (thread.title.toLocaleLowerCase().includes(query)) return true;
    return thread.messages.some(message => message.content.toLocaleLowerCase().includes(query));
  }
  async function renameThread(id) {
    const thread = findThread(id);
    if (!thread) return;
    const name = await askText(wt("rename"), { value: thread.title, ok: "Save" });
    if (!name) return;
    const fresh = readThreads();
    if (fresh) threads = fresh;
    const live = findThread(id);
    if (!live) return;
    live.title = name.slice(0, 80);
    writeThreads();
    renderThreadList();
    changed();
  }
  function chatMenu(anchor, thread) {
    openMenu(anchor, [
      { icon: isPinned(thread.id) ? ICON.unpin : ICON.pin, label: isPinned(thread.id) ? wt("unpinChat") : wt("pinChat"), onSelect: () => togglePin(thread.id) },
      { icon: ICON.edit, label: wt("rename"), onSelect: () => renameThread(thread.id) },
      { icon: ICON.folder, label: `${wt("addProject")}…`, onSelect: () => pickProject(anchor, project => addToProject(project, { type: "chat", ref: thread.id })) },
      "sep",
      {
        icon: ICON.trash, label: wt("del"), danger: true,
        onSelect: () => {
          if (!window.confirm(t("confirmDelete", { title: thread.title }))) return;
          pins = pins.filter(p => p !== thread.id);
          savePins();
          deleteThread(thread.id);
          changed();
        }
      }
    ]);
  }
  function threadItem(thread) {
    const open = el("button", {
      type: "button", class: "thread-open", dir: "auto", title: thread.title,
      "aria-current": thread.id === activeThreadId ? "true" : null,
      onclick: () => { closePanel({ restoreFocus: false }); openThread(thread.id); }
    }, isPinned(thread.id) ? el("span", { class: "thread-pin", html: svg('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>', 12) }) : null,
    el("span", { class: "thread-title", text: thread.title }));
    const more = el("button", {
      type: "button", class: "thread-more", title: wt("chatMenu"), "aria-label": `${wt("chatMenu")}: ${thread.title}`,
      "aria-haspopup": "menu", "aria-expanded": "false", html: ICON.more
    });
    more.addEventListener("click", event => { event.stopPropagation(); chatMenu(more, thread); });
    return el("li", { class: "thread-item" }, open, more);
  }

  /** Draws the pinned and recent chats in the drawer, filtered by the search bar. Called by app.js. */
  function renderThreadList() {
    const list = $("threadList");
    const pinnedList = $("pinnedList");
    const note = $("sideNote");
    if (!list) return;
    const query = searchQuery.trim().toLocaleLowerCase();
    const sorted = [...allThreads()].sort((a, b) => b.updatedAt - a.updatedAt);
    const shown = sorted.filter(thread => threadMatches(thread, query));
    const pinnedThreads = pins.map(id => shown.find(th => th.id === id)).filter(Boolean);
    const rest = shown.filter(thread => !isPinned(thread.id));
    if (pinnedList) pinnedList.replaceChildren(...pinnedThreads.map(threadItem));
    list.replaceChildren(...rest.map(threadItem));
    const pinnedLabel = $("pinnedLabel");
    const chatsLabel = $("chatsLabel");
    if (pinnedLabel) {
      pinnedLabel.textContent = wt("pinnedLabel");
      pinnedLabel.classList.toggle("hidden", !pinnedThreads.length);
    }
    if (chatsLabel) {
      chatsLabel.textContent = query ? wt("resultsLabel") : wt("chatsLabel");
      chatsLabel.classList.toggle("hidden", !rest.length);
    }
    const search = $("chatSearch");
    if (search) {
      search.placeholder = wt("searchPlaceholder");
      search.setAttribute("aria-label", wt("searchPlaceholder"));
    }
    if (note) {
      let message = "";
      if (!sorted.length) { try { message = t("emptyHistory"); } catch { message = ""; } }
      else if (query && !shown.length) message = wt("noMatches", { q: searchQuery.trim() });
      note.textContent = message;
      note.classList.toggle("hidden", !message);
    }
    updateCounts();
  }

  function updateCounts() {
    const images = library.filter(item => item.type === "image").length;
    const counts = { images: images || "", library: library.length || "", projects: projects.length || "" };
    document.querySelectorAll("[data-count]").forEach(node => { node.textContent = counts[node.dataset.count] ?? ""; });
  }

  /* =====================================================================
     Action buttons on every reply: Copy, 👍, 👎, Read aloud, Share, More
     ===================================================================== */
  function replyButton(cls, label, icon, onClick) {
    return el("button", { type: "button", class: `reply-action ${cls}`, "aria-label": label, title: label, html: icon, onclick: onClick });
  }
  function addReplyActions(row, text, meta = {}) {
    const actions = row && row.querySelector(".msg-actions");
    if (!actions) return;
    actions.replaceChildren();
    if (!text) return;

    const copy = replyButton("copy", wt("copy"), ICON.copy, async () => {
      const ok = await copyText(text);
      toast(ok ? wt("copied") : wt("copyFailed"));
      if (!ok) return;
      copy.innerHTML = ICON.check;
      copy.classList.add("done");
      setTimeout(() => { copy.innerHTML = ICON.copy; copy.classList.remove("done"); }, 1600);
    });
    actions.append(copy);

    if (!meta.error) {
      const key = meta.threadId && meta.at ? `${meta.threadId}:${meta.at}` : null;
      const current = () => (key ? feedback[key] : row.dataset.feedback) || null;
      const up = replyButton("thumb thumb-up", wt("good"), ICON.up, () => rate("up"));
      const down = replyButton("thumb thumb-down", wt("bad"), ICON.down, () => rate("down"));
      const paint = () => {
        up.setAttribute("aria-pressed", String(current() === "up"));
        down.setAttribute("aria-pressed", String(current() === "down"));
      };
      const rate = value => {
        const next = current() === value ? null : value;
        if (key) {
          if (next) feedback[key] = next;
          else delete feedback[key];
          const keys = Object.keys(feedback);
          if (keys.length > LIMITS.feedback) keys.slice(0, keys.length - LIMITS.feedback).forEach(k => delete feedback[k]);
          saveFeedback();
        } else {
          row.dataset.feedback = next || "";
        }
        paint();
        if (next) toast(next === "up" ? wt("thanksUp") : wt("thanksDown"));
      };
      paint();
      actions.append(up, down);
    }

    let speaker = null;
    try { speaker = createSpeakerButton(row, text); } catch { speaker = null; }
    if (speaker) actions.append(speaker);

    if (!meta.error) {
      actions.append(replyButton("share", wt("share"), ICON.share, () => shareText(text)));
      const more = replyButton("more", wt("more"), ICON.more, () => openMenu(more, replyMenu(more, text, meta)));
      more.setAttribute("aria-haspopup", "menu");
      more.setAttribute("aria-expanded", "false");
      actions.append(more);
    }
  }
  function replyMenu(anchor, text, meta) {
    const thread = meta.threadId ? findThread(meta.threadId) : null;
    return [
      {
        icon: ICON.bookmark, label: wt("saveLibrary"),
        onSelect: () => { const result = saveReply(text, meta); if (result) toast(result.isNew ? wt("savedLibrary") : wt("alreadySaved")); }
      },
      {
        icon: ICON.folder, label: `${wt("addProject")}…`,
        onSelect: () => pickProject(anchor, project => {
          const result = saveReply(text, meta);
          if (result) addToProject(project, { type: "saved", ref: result.item.id });
        })
      },
      thread ? { icon: isPinned(thread.id) ? ICON.unpin : ICON.pin, label: isPinned(thread.id) ? wt("unpinChat") : wt("pinChat"), onSelect: () => togglePin(thread.id) } : null,
      { icon: ICON.download, label: wt("download"), onSelect: () => downloadText(`${safeFileName(text)}.txt`, text) }
    ];
  }

  /** Customize preferences and memory notes sent with each message (null when off or empty). */
  function profileForChat() {
    try {
      if (!customize.useMemory) return null;
      const profile = {};
      if (customize.name.trim()) profile.name = customize.name.trim();
      if (customize.about.trim()) profile.about = customize.about.trim();
      if (customize.length !== "auto") profile.length = customize.length;
      if (customize.tone !== "auto") profile.tone = customize.tone;
      const notes = customize.memory.map(m => m.text.trim()).filter(Boolean);
      if (notes.length) profile.memory = notes;
      return Object.keys(profile).length ? profile : null;
    } catch {
      return null;
    }
  }

  /* =====================================================================
     Section panels
     ===================================================================== */
  const panel = $("panel");
  const panelBody = $("panelBody");
  const panelBackdrop = $("panelBackdrop");
  let view = null;          // { name, projectId?, itemId?, back? }
  let returnFocus = null;

  const PANELS = {
    images: { title: "Images", subtitle: "Create image prompts and keep your pictures", render: renderImages },
    library: { title: "Library", subtitle: "Saved replies and images", render: renderLibrary },
    projects: { title: "Projects", subtitle: "Folders for chats, notes and saved items", render: renderProjects },
    customize: { title: "Customize", subtitle: "Your preferences and what MEHTA AI remembers", render: renderCustomize },
    explore: { title: "Explore & tips", subtitle: "Ideas to try and ways to get more from MEHTA AI", render: renderExplore }
  };

  function openPanel(name, extra = {}, { push = false } = {}) {
    if (!PANELS[name] || !panel) return;
    closeMenu();
    try { closeSidebar(); } catch {}
    if (panel.classList.contains("hidden")) {
      returnFocus = document.activeElement;
      panelBody.scrollTop = 0;
    }
    view = { name, ...extra, back: push ? view : null };
    panel.classList.remove("hidden");
    panelBackdrop.classList.remove("hidden");
    document.body.classList.add("panel-open");
    renderPanel();
    markNav();
    panel.focus({ preventScroll: true });
  }
  function closePanel({ restoreFocus = true } = {}) {
    if (!panel || panel.classList.contains("hidden")) return;
    closeMenu();
    panel.classList.add("hidden");
    panelBackdrop.classList.add("hidden");
    document.body.classList.remove("panel-open");
    view = null;
    editingNote = null;
    markNav();
    if (!restoreFocus) return;
    let target = returnFocus;
    if (target && sidebar.contains(target) && isMobile()) target = historyButton;
    if (target && target.isConnected && typeof target.focus === "function") target.focus({ preventScroll: true });
    else input.focus();
  }
  function goBack() {
    if (!view) return;
    const back = view.back;
    view = back || { name: view.name };
    editingNote = null;
    panelBody.scrollTop = 0;
    renderPanel();
  }
  function markNav() {
    document.querySelectorAll(".nav-item[data-panel]").forEach(button => {
      if (view && view.name === button.dataset.panel) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }
  function setHeader(title, subtitle, showBack) {
    $("panelTitle").textContent = title;
    $("panelSubtitle").textContent = subtitle || "";
    $("panelBack").classList.toggle("hidden", !showBack);
  }
  function renderPanel({ keepScroll = false } = {}) {
    if (!view) return;
    const scroll = panelBody.scrollTop;
    const focusKey = document.activeElement && panelBody.contains(document.activeElement) ? document.activeElement.dataset.fkey : null;
    const config = PANELS[view.name];
    let nodes;
    try {
      nodes = config.render(view);
    } catch (error) {
      console.error("MEHTA AI panel failed:", error);
      setHeader(config.title, "", false);
      nodes = [emptyState(ICON.x, "Something went wrong", "Close this section and try again.")];
    }
    panelBody.replaceChildren(...[].concat(nodes).filter(Boolean));
    if (keepScroll) panelBody.scrollTop = scroll;
    if (focusKey) panelBody.querySelector(`[data-fkey="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  }

  /* ---------- Building blocks ---------- */
  const section = (title, description, ...children) =>
    el("section", { class: "ws-section" }, title ? el("h3", { text: title }) : null, description ? el("p", { class: "ws-desc", text: description }) : null, ...children);
  const emptyState = (icon, title, text, ...extra) =>
    el("div", { class: "ws-empty" }, el("span", { class: "ws-empty-icon", html: svg(icon.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] || "", 26) }), el("strong", { text: title }), el("p", { text }), ...extra);
  const button = (label, onClick, { icon = "", kind = "ghost", fkey = null, type = "button", title = null } = {}) =>
    el("button", { type, class: `btn ${kind}`, "data-fkey": fkey, title, onclick: onClick, html: icon }, el("span", { text: label }));
  const iconButton = (label, icon, onClick, { fkey = null, danger = false, pressed = null } = {}) =>
    el("button", { type: "button", class: `ws-icon${danger ? " danger" : ""}`, "aria-label": label, title: label, html: icon, "data-fkey": fkey, "aria-pressed": pressed == null ? null : String(pressed), onclick: onClick });

  function useInChat(prompt, { send = false } = {}) {
    closePanel({ restoreFocus: false });
    if (send) {
      if (pending) { toast(wt("waitReply")); return; }
      sendMessage(prompt);
      return;
    }
    input.value = prompt;
    lastInputWasVoice = false;
    resizeInput();
    updateActionButton();
    input.focus();
    try { input.setSelectionRange(input.value.length, input.value.length); } catch {}
  }

  function imageGrid(items, onOpen) {
    return el("div", { class: "image-grid" }, items.map(item =>
      el("button", { type: "button", class: "image-tile", title: item.title, "data-fkey": `img-${item.id}`, onclick: () => onOpen(item) },
        el("img", { src: item.src, alt: item.title, loading: "lazy" }),
        el("span", { class: "image-tile-name", text: item.title, dir: "auto" }))));
  }

  /* ---------- Image detail (from Images, Library or a project) ---------- */
  function renderImageDetail(item) {
    setHeader(item.title, `Saved ${fmtDate(item.createdAt)}`, true);
    return [
      el("figure", { class: "image-view" }, el("img", { src: item.src, alt: item.title })),
      el("div", { class: "ws-toolbar" },
        button("Download", () => downloadHref(`${safeFileName(item.title)}.jpg`, item.src), { icon: ICON.download }),
        button("Rename", () => renameLibraryItem(item), { icon: ICON.edit }),
        (() => {
          const add = button("Add to project", () => pickProject(add, project => addToProject(project, { type: "saved", ref: item.id })), { icon: ICON.folder });
          add.setAttribute("aria-haspopup", "menu");
          return add;
        })(),
        button("Delete", () => {
          if (!window.confirm(`Delete the image "${item.title}" from your Library?`)) return;
          deleteLibraryItem(item.id);
          goBack();
        }, { icon: ICON.trash, kind: "ghost danger" }))
    ];
  }

  /* ---------- Images ---------- */
  const IMAGE_STYLES = ["Photo-realistic", "Illustration", "3D render", "Logo", "Poster", "Watercolor", "Cinematic"];
  const IMAGE_SHAPES = ["Square", "Portrait", "Landscape"];
  const STYLE_SW = { "Photo-realistic": "picha halisi", Illustration: "mchoro", "3D render": "3D", Logo: "nembo", Poster: "bango", Watercolor: "rangi za maji", Cinematic: "kama filamu" };
  const SHAPE_SW = { Square: "mraba", Portrait: "wima", Landscape: "mlalo" };
  const imageDraft = { idea: "", style: "Photo-realistic", shape: "Square" };

  function imagePromptMessage() {
    const idea = imageDraft.idea.trim();
    let swahili = false;
    try {
      const guess = detectLang(idea);
      swahili = guess.lang === "sw" || (!guess.confident && uiLang() === "sw");
    } catch {}
    return swahili
      ? `Niandikie prompt ya kina, tayari kubandika kwenye zana ya kutengeneza picha, kwa ajili ya: ${idea}\nMtindo: ${STYLE_SW[imageDraft.style] || imageDraft.style}. Umbo: ${SHAPE_SW[imageDraft.shape] || imageDraft.shape}.`
      : `Write a detailed, ready-to-paste image generation prompt for: ${idea}\nStyle: ${imageDraft.style}. Format: ${imageDraft.shape.toLowerCase()}.`;
  }
  function chips(options, selected, onPick, label) {
    return el("div", { class: "chips", role: "group", "aria-label": label }, options.map(option =>
      el("button", { type: "button", class: "chip", "aria-pressed": String(option === selected), "data-fkey": `chip-${label}-${option}`, onclick: () => onPick(option) }, option)));
  }
  function renderImages(current) {
    const images = library.filter(item => item.type === "image");
    if (current.itemId) {
      const item = images.find(i => i.id === current.itemId);
      if (item) return renderImageDetail(item);
    }
    setHeader(PANELS.images.title, PANELS.images.subtitle, false);
    const idea = el("textarea", {
      class: "field", rows: 3, maxlength: 1500, dir: "auto", "data-fkey": "img-idea",
      placeholder: "Describe the picture, e.g. a modern spare-parts shop in Dar es Salaam at sunset",
      "aria-label": "Describe the picture",
      oninput: event => { imageDraft.idea = event.target.value; create.disabled = !imageDraft.idea.trim(); }
    });
    idea.value = imageDraft.idea;
    const create = button("Create prompt in chat", () => {
      if (!imageDraft.idea.trim()) { idea.focus(); return; }
      const message = imagePromptMessage();
      imageDraft.idea = "";
      useInChat(message, { send: true });
    }, { icon: ICON.sparkle, kind: "primary", fkey: "img-create" });
    create.disabled = !imageDraft.idea.trim();
    return [
      section("Create an image prompt",
        "Describe what you want and MEHTA AI writes a detailed prompt you can paste into any image generator. Save the reply to your Library with ⋯ → Save to Library.",
        idea,
        el("div", { class: "ws-label", text: "Style" }),
        chips(IMAGE_STYLES, imageDraft.style, value => { imageDraft.style = value; renderPanel({ keepScroll: true }); }, "Style"),
        el("div", { class: "ws-label", text: "Format" }),
        chips(IMAGE_SHAPES, imageDraft.shape, value => { imageDraft.shape = value; renderPanel({ keepScroll: true }); }, "Format"),
        el("div", { class: "ws-toolbar" }, create)),
      section("Your images",
        `Upload pictures to keep them in your Library (saved in this browser, up to ${LIMITS.images}).`,
        el("div", { class: "ws-toolbar" }, button("Upload images", () => pickImages(), { icon: ICON.upload, fkey: "img-upload" })),
        images.length
          ? imageGrid(images, item => openPanel("images", { itemId: item.id }, { push: true }))
          : emptyState(ICON.image, "No images yet", "Uploaded images appear here and in your Library."))
    ];
  }

  /* ---------- Library ---------- */
  let libraryTab = "all";
  let libraryQuery = "";
  const expanded = new Set();
  function savedTextCard(item, { inProject = null } = {}) {
    const thread = item.threadId ? findThread(item.threadId) : null;
    const isOpen = expanded.has(item.id);
    const card = el("article", { class: `saved-card${isOpen ? " open" : ""}` },
      el("button", {
        type: "button", class: "saved-title", dir: "auto", "aria-expanded": String(isOpen), "data-fkey": `saved-${item.id}`,
        onclick: () => { if (expanded.has(item.id)) expanded.delete(item.id); else expanded.add(item.id); renderPanel({ keepScroll: true }); }
      }, item.title),
      el("p", { class: "saved-text", dir: "auto", text: item.text }),
      el("div", { class: "saved-foot" },
        el("small", { text: `Saved reply · ${fmtDate(item.createdAt)}` }),
        el("div", { class: "saved-actions" },
          iconButton(wt("copy"), ICON.copy, async () => toast((await copyText(item.text)) ? wt("copied") : wt("copyFailed"))),
          thread ? iconButton("Open chat", ICON.open, () => { closePanel({ restoreFocus: false }); openThread(thread.id); }) : null,
          inProject ? null : (() => {
            const add = iconButton(wt("addProject"), ICON.folder, () => pickProject(add, project => addToProject(project, { type: "saved", ref: item.id })));
            add.setAttribute("aria-haspopup", "menu");
            return add;
          })(),
          inProject ? null : iconButton(wt("del"), ICON.trash, () => {
            if (window.confirm(`Delete "${item.title}" from your Library?`)) deleteLibraryItem(item.id);
          }, { danger: true }))));
    return card;
  }
  function renderLibrary(current) {
    if (current.itemId) {
      const item = library.find(i => i.id === current.itemId && i.type === "image");
      if (item) return renderImageDetail(item);
    }
    setHeader(PANELS.library.title, PANELS.library.subtitle, false);
    if (!library.length) {
      return [
        el("div", { class: "ws-toolbar" }, button("Upload images", () => pickImages(), { icon: ICON.upload, fkey: "lib-upload" })),
        emptyState(ICON.bookmark, "Your Library is empty", "On any reply, tap ⋯ and choose Save to Library. Images you upload are kept here too.")
      ];
    }
    const tabsBox = el("div", { class: "tabs", role: "tablist", "aria-label": "Library filter" });
    const results = el("div", { class: "lib-results" });
    // Typing in the search box only redraws the tabs and results, so the box keeps focus.
    const refresh = () => {
      const query = libraryQuery.trim().toLocaleLowerCase();
      const matches = item => !query || item.title.toLocaleLowerCase().includes(query) || (item.text || "").toLocaleLowerCase().includes(query);
      const texts = library.filter(item => item.type === "text" && matches(item));
      const images = library.filter(item => item.type === "image" && matches(item));
      const tabs = [["all", "All", texts.length + images.length], ["text", "Replies", texts.length], ["image", "Images", images.length]];
      tabsBox.replaceChildren(...tabs.map(([key, label, count]) =>
        el("button", { type: "button", role: "tab", class: "tab", "aria-selected": String(libraryTab === key), "data-fkey": `tab-${key}`, onclick: () => { libraryTab = key; renderPanel({ keepScroll: true }); } },
          label, el("small", { text: String(count) }))));
      const nodes = [];
      if (libraryTab !== "image") {
        nodes.push(section(libraryTab === "all" ? "Saved replies" : null, null,
          texts.length ? el("div", { class: "saved-list" }, texts.map(item => savedTextCard(item)))
            : el("p", { class: "ws-muted", text: query ? "No saved replies match your search." : "No saved replies yet. Use ⋯ → Save to Library on any reply." })));
      }
      if (libraryTab !== "text") {
        nodes.push(section(libraryTab === "all" ? "Images" : null, null,
          images.length ? imageGrid(images, item => openPanel("library", { itemId: item.id }, { push: true }))
            : el("p", { class: "ws-muted", text: query ? "No images match your search." : "No images yet." })));
      }
      results.replaceChildren(...nodes);
    };
    const search = el("input", {
      type: "search", class: "field", placeholder: "Search your Library", "aria-label": "Search your Library", dir: "auto", "data-fkey": "lib-search",
      oninput: debounce(event => { libraryQuery = event.target.value; refresh(); }, 150)
    });
    search.value = libraryQuery;
    refresh();
    return [
      el("div", { class: "ws-row" }, tabsBox, button("Upload images", () => pickImages(), { icon: ICON.upload, fkey: "lib-upload" })),
      search,
      results
    ];
  }

  /* ---------- Projects ---------- */
  let editingNote = null;
  function renderProjects(current) {
    const project = current.projectId ? projects.find(p => p.id === current.projectId) : null;
    if (project) return renderProjectDetail(project);
    setHeader(PANELS.projects.title, PANELS.projects.subtitle, false);
    const nameField = el("input", { type: "text", class: "field", maxlength: 80, placeholder: "New project name, e.g. Shop marketing", "aria-label": "New project name", dir: "auto", "data-fkey": "proj-name" });
    const createForm = el("form", {
      class: "ws-inline-form",
      onsubmit: event => {
        event.preventDefault();
        const name = nameField.value.trim();
        if (!name) { nameField.focus(); return; }
        const created = createProject(name);
        if (created) openPanel("projects", { projectId: created.id });
      }
    }, nameField, button("Create", null, { icon: ICON.plus, kind: "primary", type: "submit" }));
    const sorted = [...projects].sort((a, b) => b.updatedAt - a.updatedAt);
    return [
      createForm,
      sorted.length
        ? el("div", { class: "project-grid" }, sorted.map(p => {
          const summary = projectSummary(p);
          return el("button", { type: "button", class: "project-card", "data-fkey": `proj-${p.id}`, onclick: () => openPanel("projects", { projectId: p.id }) },
            el("span", { class: "project-icon", html: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', 22) }),
            el("strong", { dir: "auto", text: p.name }),
            el("small", { text: summary.text }),
            summary.pinned ? el("span", { class: "project-pins", html: svg('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>', 12) }, el("span", { text: `${summary.pinned} pinned` })) : null);
        }))
        : emptyState(ICON.folder, "No projects yet", "Create a project to keep related chats, notes and saved replies together, for example one per customer or business idea.")
    ];
  }
  function projectItemRow(project, item) {
    const target = resolveItem(item);
    if (!target) return null;
    const save = () => { project.updatedAt = Date.now(); saveProjects(); changed(); };
    const pin = iconButton(item.pinned ? "Unpin" : "Pin to top", item.pinned ? ICON.unpin : ICON.pin, () => { item.pinned = !item.pinned; save(); }, { fkey: `pin-${item.id}`, pressed: item.pinned });
    const remove = iconButton("Remove from project", ICON.x, () => {
      if (item.type === "note" && !window.confirm("Delete this note?")) return;
      project.items = project.items.filter(it => it.id !== item.id);
      save();
    }, { danger: true });
    let icon, main, extra = null;
    if (target.kind === "chat") {
      icon = ICON.chat;
      main = [
        el("button", { type: "button", class: "pitem-title", dir: "auto", "data-fkey": `open-${item.id}`, onclick: () => { closePanel({ restoreFocus: false }); openThread(target.thread.id); } }, target.thread.title),
        el("small", { class: "pitem-meta", text: `Chat · ${plural(target.thread.messages.length, "message", "messages")} · ${fmtDate(target.thread.updatedAt)}` })
      ];
    } else if (target.kind === "image") {
      icon = ICON.image;
      main = [
        el("button", { type: "button", class: "pitem-image", "data-fkey": `open-${item.id}`, onclick: () => openPanel("library", { itemId: target.saved.id }, { push: true }) },
          el("img", { src: target.saved.src, alt: target.saved.title, loading: "lazy" })),
        el("small", { class: "pitem-meta", text: `Image · ${target.saved.title}` })
      ];
    } else if (target.kind === "text") {
      icon = ICON.bookmark;
      main = [savedTextCard(target.saved, { inProject: project })];
    } else if (editingNote === item.id) {
      icon = ICON.note;
      const area = el("textarea", { class: "field", rows: 4, maxlength: 4000, dir: "auto", "aria-label": "Edit note" });
      area.value = item.text;
      main = [el("form", {
        class: "note-edit",
        onsubmit: event => {
          event.preventDefault();
          const text = area.value.trim();
          if (!text) { area.focus(); return; }
          item.text = text;
          editingNote = null;
          save();
        }
      }, area, el("div", { class: "ws-toolbar" },
        button("Cancel", () => { editingNote = null; renderPanel({ keepScroll: true }); }),
        button("Save note", null, { kind: "primary", type: "submit" })))];
      setTimeout(() => area.focus(), 0);
    } else {
      icon = ICON.note;
      main = [
        el("p", { class: "pitem-note", dir: "auto", text: item.text }),
        el("small", { class: "pitem-meta", text: `Note · ${fmtDate(item.addedAt)}` })
      ];
      extra = iconButton("Edit note", ICON.edit, () => { editingNote = item.id; renderPanel({ keepScroll: true }); }, { fkey: `edit-${item.id}` });
    }
    return el("li", { class: `pitem${item.pinned ? " pinned" : ""}` },
      el("span", { class: "pitem-icon", html: icon }),
      el("div", { class: "pitem-main" }, ...main),
      el("div", { class: "pitem-actions" }, pin, extra, remove));
  }
  function renderProjectDetail(project) {
    const summary = projectSummary(project);
    setHeader(project.name, summary.text, true);
    const noteField = el("textarea", { class: "field", rows: 2, maxlength: 4000, dir: "auto", placeholder: "Write a note for this project…", "aria-label": "New note", "data-fkey": "note-new" });
    const noteForm = el("form", {
      class: "ws-inline-form note-form",
      onsubmit: event => {
        event.preventDefault();
        const text = noteField.value.trim();
        if (!text) { noteField.focus(); return; }
        addToProject(project, { type: "note", text });
        panelBody.querySelector('[data-fkey="note-new"]')?.focus();
      }
    }, noteField, button("Add note", null, { icon: ICON.plus, kind: "primary", type: "submit" }));

    const addChat = button("Add chat", () => {
      const inProject = new Set(project.items.filter(it => it.type === "chat").map(it => it.ref));
      const options = [...allThreads()].sort((a, b) => b.updatedAt - a.updatedAt).filter(th => !inProject.has(th.id)).slice(0, 25);
      if (!options.length) { toast(allThreads().length ? "All your chats are already in this project." : "You have no chats yet. Start one first."); return; }
      openMenu(addChat, options.map(th => ({ icon: ICON.chat, label: th.title, onSelect: () => addToProject(project, { type: "chat", ref: th.id }) })), "Add a chat");
    }, { icon: ICON.chat, fkey: "proj-addchat" });
    addChat.setAttribute("aria-haspopup", "menu");
    const addSaved = button("Add from Library", () => {
      const inProject = new Set(project.items.filter(it => it.type === "saved").map(it => it.ref));
      const options = library.filter(item => !inProject.has(item.id)).slice(0, 25);
      if (!options.length) { toast(library.length ? "Everything in your Library is already here." : "Your Library is empty. Save a reply or upload an image first."); return; }
      openMenu(addSaved, options.map(item => ({ icon: item.type === "image" ? ICON.image : ICON.bookmark, label: item.title, onSelect: () => addToProject(project, { type: "saved", ref: item.id }) })), "Add from Library");
    }, { icon: ICON.bookmark, fkey: "proj-addsaved" });
    addSaved.setAttribute("aria-haspopup", "menu");

    const items = [...project.items].sort((a, b) => b.addedAt - a.addedAt);
    const pinnedRows = items.filter(it => it.pinned).map(it => projectItemRow(project, it)).filter(Boolean);
    const otherRows = items.filter(it => !it.pinned).map(it => projectItemRow(project, it)).filter(Boolean);

    return [
      el("div", { class: "ws-toolbar" },
        addChat, addSaved,
        button("Upload image", () => pickImages(project.id), { icon: ICON.upload }),
        el("span", { class: "ws-spacer" }),
        iconButton("Rename project", ICON.edit, async () => {
          const name = await askText("Rename project", { value: project.name, ok: "Save" });
          if (!name) return;
          project.name = name.slice(0, 80);
          project.updatedAt = Date.now();
          saveProjects();
          changed();
        }),
        iconButton("Delete project", ICON.trash, () => {
          if (!window.confirm(`Delete the project "${project.name}"? Its notes are deleted; your chats and Library items stay.`)) return;
          projects = projects.filter(p => p.id !== project.id);
          saveProjects();
          view = { name: "projects" };
          changed();
        }, { danger: true })),
      noteForm,
      pinnedRows.length ? section("Pinned", null, el("ul", { class: "pitem-list" }, pinnedRows)) : null,
      otherRows.length ? section(pinnedRows.length ? "Everything else" : "Items", null, el("ul", { class: "pitem-list" }, otherRows)) : null,
      !pinnedRows.length && !otherRows.length
        ? emptyState(ICON.folder, "This project is empty", "Add chats, notes, saved replies or images. You can also use ⋯ on any reply or chat and choose Add to project.")
        : null
    ];
  }

  /* ---------- Customize ---------- */
  function renderCustomize() {
    setHeader(PANELS.customize.title, PANELS.customize.subtitle, false);
    const status = el("span", { class: "save-state", role: "status", "aria-live": "polite" });
    const saved = () => {
      if (!saveCustomize()) return;
      status.textContent = "Saved";
      clearTimeout(status._timer);
      status._timer = setTimeout(() => { status.textContent = ""; }, 1800);
    };
    const saveSoon = debounce(saved, 350);

    const field = (label, control, hint) => el("label", { class: "ws-field" }, el("span", { class: "ws-label", text: label }), control, hint ? el("small", { class: "ws-muted", text: hint }) : null);
    const nameInput = el("input", { type: "text", class: "field", maxlength: 80, dir: "auto", placeholder: "e.g. Hitesh", oninput: e => { customize.name = e.target.value; saveSoon(); } });
    nameInput.value = customize.name;
    const about = el("textarea", { class: "field", rows: 3, maxlength: 600, dir: "auto", placeholder: "e.g. I run a car spare-parts shop in Dar es Salaam and write to customers in Kiswahili and English.", oninput: e => { customize.about = e.target.value; saveSoon(); } });
    about.value = customize.about;
    const select = (key, options) => {
      const node = el("select", { class: "field", onchange: e => { customize[key] = e.target.value; saved(); } },
        options.map(([value, label]) => el("option", { value, selected: customize[key] === value ? true : null }, label)));
      node.value = customize[key];
      return node;
    };
    const toggle = (label, hint, checked, onChange) => el("label", { class: "ws-toggle" },
      el("input", { type: "checkbox", checked: checked ? true : null, onchange: e => onChange(e.target.checked) }),
      el("span", { class: "ws-switch", "aria-hidden": "true" }),
      el("span", { class: "ws-toggle-text" }, el("strong", { text: label }), hint ? el("small", { text: hint }) : null));

    const memoryInput = el("input", { type: "text", class: "field", maxlength: LIMITS.noteLength, dir: "auto", placeholder: "e.g. My shop is called Mehta Motors and is open 8am–6pm", "aria-label": "New memory note", "data-fkey": "mem-input" });
    const memoryForm = el("form", {
      class: "ws-inline-form",
      onsubmit: event => {
        event.preventDefault();
        const text = memoryInput.value.trim();
        if (!text) { memoryInput.focus(); return; }
        if (customize.memory.length >= LIMITS.notes) { toast(`You can keep up to ${LIMITS.notes} memory notes.`); return; }
        customize.memory.push({ id: uid(), text: text.slice(0, LIMITS.noteLength), at: Date.now() });
        saved();
        renderPanel({ keepScroll: true });
      }
    }, memoryInput, button("Add", null, { icon: ICON.plus, kind: "primary", type: "submit" }));
    const memoryList = customize.memory.length
      ? el("ul", { class: "memory-list" }, customize.memory.map(note => el("li", {},
        el("span", { dir: "auto", text: note.text }),
        iconButton("Forget this note", ICON.x, () => {
          customize.memory = customize.memory.filter(m => m.id !== note.id);
          saved();
          renderPanel({ keepScroll: true });
          panelBody.querySelector('[data-fkey="mem-input"]')?.focus({ preventScroll: true });
        }, { danger: true }))))
      : el("p", { class: "ws-muted", text: "No memory notes yet." });

    let canSpeak = false;
    try { canSpeak = Boolean(synth); } catch {}

    return [
      section("About you", "Helps MEHTA AI tailor its answers to you.",
        field("Your name", nameInput),
        field("About you and your work", about)),
      section("How MEHTA AI replies", null,
        el("div", { class: "ws-two" },
          field("Reply length", select("length", [["auto", "Automatic"], ["short", "Short and direct"], ["detailed", "Detailed"]])),
          field("Tone", select("tone", [["auto", "Automatic"], ["friendly", "Friendly"], ["professional", "Professional"], ["simple", "Very simple words"]]))),
        toggle("Use my preferences and memory in replies", "Sent with each message so replies fit you. Turn off to chat without them.", customize.useMemory, value => { customize.useMemory = value; saved(); }),
        canSpeak ? toggle("Read replies aloud automatically", "Same as the option in the + menu.", autoRead, value => { if (value !== autoRead) setAutoRead(value); }) : null),
      section(`Memory · ${customize.memory.length}/${LIMITS.notes}`, "Facts MEHTA AI should always keep in mind, like your business, products, prices or how you like things written.",
        memoryForm, memoryList),
      section("Your data", "Chats, Library, Projects and these settings are saved in this browser only. Clearing your browser data removes them.",
        el("div", { class: "ws-toolbar" }, button("Export my data", exportData, { icon: ICON.download }), status))
    ];
  }
  function exportData() {
    const data = { app: "MEHTA AI", exportedAt: new Date().toISOString() };
    for (const key of ["mehta-threads-v1", ...Object.values(KEYS)]) data[key] = readJSON(key, null);
    downloadText(`mehta-ai-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
  }

  /* ---------- Explore & tips ---------- */
  const IDEAS = [
    {
      group: "AI Brain", hint: "Clear answers, step by step",
      items: [
        ["📘", "Explain simply", "Explain how compound interest works, with a simple everyday example.", "Nieleze jinsi riba ya mchanganyiko inavyofanya kazi, kwa mfano rahisi wa maisha ya kila siku."],
        ["🧮", "Solve step by step", "I bought stock for 450,000 and sold it for 585,000. What is my profit percentage? Show the steps.", "Nimenunua bidhaa kwa 450,000 na kuuza kwa 585,000. Asilimia ya faida ni ngapi? Onyesha hatua."],
        ["⚖️", "Compare options", "Should I open a second shop or sell online first? Compare the pros, cons and risks.", "Nifungue duka la pili au nianze kuuza mtandaoni kwanza? Linganisha faida, hasara na hatari."]
      ]
    },
    {
      group: "Personal Assistant", hint: "Emails, documents and plans",
      items: [
        ["✉️", "Write an email", "Write a polite email to a customer explaining that prices will rise next month.", "Niandikie barua pepe ya heshima kwa mteja ikieleza kuwa bei zitapanda mwezi ujao."],
        ["🗓️", "Plan my day", "Plan my day tomorrow: supplier meeting, stock count, two customer calls and a gym session.", "Panga siku yangu kesho: mkutano na msambazaji, kuhesabu stoo, simu mbili za wateja na mazoezi."],
        ["📄", "Business proposal", "Draft a short business proposal for supplying spare parts to a transport company.", "Andaa pendekezo fupi la biashara la kusambaza vipuri kwa kampuni ya usafirishaji."]
      ]
    },
    {
      group: "Creative Studio", hint: "Songs, stories and prompts",
      items: [
        ["🎵", "Write a song", "Write a short, upbeat song about chasing your dreams.", "Niandikie wimbo mfupi wenye furaha kuhusu kufuata ndoto zako."],
        ["📖", "Short story", "Write a short story about a young mechanic who builds a car from scrap.", "Niandikie hadithi fupi kuhusu fundi kijana anayetengeneza gari kutoka vyuma chakavu."],
        ["🎬", "Video prompt", "Create a video generation prompt for a 15-second advert for a car spare-parts shop.", "Niandikie prompt ya kutengeneza video ya tangazo la sekunde 15 la duka la vipuri vya magari."]
      ]
    },
    {
      group: "Languages", hint: "Translate and practise",
      items: [
        ["🌍", "Translate", "Translate this into English, French and Hindi: Karibu dukani kwetu, tuko tayari kukuhudumia.", "Tafsiri kwa Kiingereza, Kifaransa na Kihindi: Karibu dukani kwetu, tuko tayari kukuhudumia."],
        ["🗣️", "Practise a language", "Help me practise simple English conversation for talking to customers. Start with a short dialogue.", "Nisaidie kufanya mazoezi ya mazungumzo rahisi ya Kiingereza na wateja. Anza na mazungumzo mafupi."]
      ]
    }
  ];
  const TIPS = [
    ["🎙️", "Talk instead of typing", "Tap the microphone to dictate, or the sound-wave button for a hands-free live voice conversation."],
    ["🔊", "Listen to any reply", "Tap the speaker under a reply. Turn on automatic read-aloud and pick a voice language from the + menu."],
    ["👍", "Rate, copy and share", "Every reply has Copy, thumbs up and down, Share and ⋯ for more, such as Save to Library or Download."],
    ["📌", "Pin important chats", "Use ⋯ next to a chat in the menu to pin it to the top, rename it or add it to a project."],
    ["📁", "Organise with Projects", "Group chats, notes, saved replies and images into folders, and pin the most important items in each."],
    ["🧠", "Teach MEHTA AI about you", "Add memory notes in Customize, like your business name or writing style, and MEHTA AI uses them in replies."],
    ["🔎", "Find old chats fast", "Type in the search bar at the top of the menu. It searches chat titles and messages."],
    ["🔒", "Your data stays here", "Chats, Library, Projects and Customize are saved in this browser only. Export a copy from Customize."]
  ];
  function renderExplore() {
    setHeader(PANELS.explore.title, PANELS.explore.subtitle, false);
    let swahili = false;
    try { swahili = uiLang() === "sw"; } catch {}
    return [
      ...IDEAS.map(group => section(group.group, group.hint,
        el("div", { class: "idea-grid" }, group.items.map(([emoji, title, en, sw]) =>
          el("button", { type: "button", class: "idea-card", "data-fkey": `idea-${title}`, onclick: () => useInChat(swahili ? sw : en) },
            el("span", { class: "idea-emoji", "aria-hidden": "true", text: emoji }),
            el("span", { class: "idea-text" }, el("strong", { text: title }), el("small", { dir: "auto", text: swahili ? sw : en }))))))),
      section("Tips", null, el("ul", { class: "tip-list" }, TIPS.map(([emoji, title, text]) =>
        el("li", {}, el("span", { class: "idea-emoji", "aria-hidden": "true", text: emoji }), el("span", {}, el("strong", { text: title }), el("small", { text }))))))
    ];
  }

  /* =====================================================================
     Wiring (called once by app.js after it has loaded)
     ===================================================================== */
  function initWorkspace() {
    document.querySelectorAll(".nav-item[data-panel]").forEach(item => {
      item.addEventListener("click", () => openPanel(item.dataset.panel));
    });
    $("panelClose")?.addEventListener("click", () => closePanel());
    $("panelBack")?.addEventListener("click", goBack);
    panelBackdrop?.addEventListener("click", () => closePanel());
    $("drawerClose")?.addEventListener("click", () => { try { closeSidebar(); historyButton.focus(); } catch {} });

    const search = $("chatSearch");
    if (search) {
      search.addEventListener("input", () => { searchQuery = search.value; renderThreadList(); });
      search.addEventListener("keydown", event => {
        if (event.key === "Escape" && search.value) { event.stopPropagation(); search.value = ""; searchQuery = ""; renderThreadList(); }
      });
    }

    const upload = $("imageUpload");
    if (upload) {
      upload.addEventListener("change", async () => {
        const files = [...(upload.files || [])];
        const projectId = uploadTarget;
        uploadTarget = null;
        upload.value = "";
        const before = new Set(library.map(item => item.id));
        await addImages(files);
        const project = projectId ? projects.find(p => p.id === projectId) : null;
        if (project) {
          library.filter(item => !before.has(item.id)).reverse().forEach(item => addToProject(project, { type: "saved", ref: item.id }));
        }
      });
    }

    // Menus close on outside press, Escape, scroll and resize.
    document.addEventListener("pointerdown", event => {
      if (!popAnchor) return;
      if (popover.contains(event.target) || popAnchor.contains(event.target)) return;
      closeMenu();
    }, true);
    popover?.addEventListener("keydown", event => {
      const items = [...popover.querySelectorAll("button")];
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeMenu({ focus: true }); }
      else if (event.key === "Tab") closeMenu();
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const next = items.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
        items[(next + items.length) % items.length]?.focus();
      }
    });
    window.addEventListener("resize", () => closeMenu());
    document.addEventListener("scroll", event => { if (!popover.contains(event.target)) closeMenu(); }, true);

    // Escape closes the open section; Tab stays inside it.
    document.addEventListener("keydown", event => {
      if (!view || !$("textModal").classList.contains("hidden")) return;
      if (event.key === "Escape") { event.preventDefault(); closePanel(); return; }
      if (event.key !== "Tab" || !popover.classList.contains("hidden")) return;
      const focusable = [...panel.querySelectorAll("button, input, textarea, select, a[href], [tabindex]:not([tabindex='-1'])")]
        .filter(node => !node.disabled && node.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });

    // Keep in step with other tabs.
    window.addEventListener("storage", event => {
      if (event.key === null || event.key === KEYS.library) library = cleanLibrary(readJSON(KEYS.library, []));
      if (event.key === null || event.key === KEYS.projects) projects = cleanProjects(readJSON(KEYS.projects, []));
      if (event.key === null || event.key === KEYS.customize) customize = cleanCustomize(readJSON(KEYS.customize, CUSTOMIZE_DEFAULTS));
      if (event.key === null || event.key === KEYS.pins) { pins = cleanPins(readJSON(KEYS.pins, [])); renderThreadList(); }
      if (event.key === null || event.key === KEYS.feedback) feedback = cleanFeedback(readJSON(KEYS.feedback, {}));
      if (event.key === null || Object.values(KEYS).includes(event.key) || event.key === "mehta-threads-v1") changed();
    });

    updateCounts();
  }

  /** Saves a picture (a Blob, e.g. an edited photo) to the Library. Returns true when saved. */
  async function saveImageToLibrary(blob, title) {
    if (library.filter(item => item.type === "image").length >= LIMITS.images) {
      toast(`Your Library holds up to ${LIMITS.images} images. Delete some first.`);
      return false;
    }
    let src;
    try { src = await imageToDataUrl(blob); } catch { return false; }
    const item = { id: uid(), type: "image", title: shortTitle(title || "Image") || "Image", src, createdAt: Date.now() };
    library.unshift(item);
    if (!saveLibrary()) { library = library.filter(i => i !== item); return false; }
    changed();
    return true;
  }

  window.workspaceToast = toast;
  window.saveImageToLibrary = saveImageToLibrary;
  window.renderThreadList = renderThreadList;
  window.addReplyActions = addReplyActions;
  window.profileForChat = profileForChat;
  window.initWorkspace = initWorkspace;
})();
