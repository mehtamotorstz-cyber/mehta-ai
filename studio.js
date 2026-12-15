/* =====================================================================
   MEHTA AI studio: the "+" bottom sheet (Camera, Photos, Files, Search Google, Create image,
   Create video, Create music, Canvas), the photo preview + instructions dialog, the in-app camera,
   file attachments, and photo / image messages in the chat.

   Photos are edited (or new images created) by POST /api/image. The uploaded photo and the result
   are stored in Netlify Blobs and chats keep only their /api/images/... links.

   Loaded after workspace.js and before app.js. It uses app.js globals (pending, threads,
   saveMessage, sendMessage, addMessage, ...) only when its functions run.
   ===================================================================== */
(() => {
  "use strict";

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
  const svg = (paths, size = 16) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const ICON = {
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 14),
    image: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', 14),
    video: svg('<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>', 14),
    music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', 14),
    canvas: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>', 14),
    edit: svg('<path d="M14.5 4h-5L7.5 6.5H5A2 2 0 0 0 3 8.5v9A2 2 0 0 0 5 19.5h14a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2.5z"/><circle cx="12" cy="13" r="3.5"/>', 14),
    file: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>', 14),
    x: svg('<path d="M6 6l12 12"/><path d="M18 6 6 18"/>', 12),
    download: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
    retouch: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    bookmark: svg('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'),
    share: svg('<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>'),
    key: svg('<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8"/><path d="m17 6 3 3"/><path d="m14 9 2 2"/>', 18)
  };

  /* ---------- Texts in Kiswahili or English (follows app.js uiLang) ---------- */
  const ST = {
    en: {
      sheetTitle: "Add to chat", camera: "Camera", photos: "Photos", files: "Files",
      search: "Search Google", searchHint: "Opens Google with what you type",
      image: "Create image", imageHint: "Make a new picture from a description",
      video: "Create video", videoHint: "Writes a ready-to-use video prompt",
      music: "Create music", musicHint: "Lyrics plus a ready-to-use music prompt",
      canvas: "Canvas", canvasHint: "Draft a full document or long piece",
      edit: "Photo edit", create: "Create image",
      phSearch: "Search Google...", phImage: "Describe the image you want...", phVideo: "Describe the video you want...",
      phMusic: "Describe the song: topic, mood, style...", phCanvas: "What should I draft? e.g. a business plan for...",
      removeTool: "Remove {name}", removeFile: "Remove attached file",
      photoTitle: "Edit photo with AI", promptLabel: "What should change?",
      photoPlaceholder: "Describe the change, e.g. restore this damaged car so it looks brand new",
      replace: "Choose another", cancel: "Cancel", editSubmit: "Edit photo", flip: "Flip",
      needPrompt: "Describe what should change first, or pick one of the ideas.",
      searchOpened: "Google search opened in a new tab.",
      notImage: "That file isn't a photo MEHTA AI can read. Try a JPG, PNG or WebP picture.",
      unsupportedFile: "MEHTA AI can attach photos and text files (TXT, CSV, JSON, Markdown, code) for now. PDF and Word files aren't supported yet.",
      fileTooBig: "That file is too large. Text files up to 1 MB can be attached.",
      fileUnreadable: "Couldn't read that file.",
      fileTrimmed: "Only the first part of the file fits in one message, so the rest was left out.",
      fileDefaultAsk: "Please look at this file.",
      cameraFailed: "Couldn't open the camera. Allow camera access in your browser, or choose a photo with Photos.",
      noCamera: "No camera was found on this device. Choose a photo with Photos instead.",
      editing: "Editing your photo... this can take up to a minute.",
      creating: "Creating your image... this can take up to a minute.",
      editedCaption: "Here is your edited photo.", createdCaption: "Here is your image.",
      download: "Download", editAgain: "Edit this image", saveLibrary: "Save to Library", share: "Share",
      saved: "Saved to Library.", saveFailed: "Couldn't save the image to your Library.",
      shareFallback: "Sharing pictures isn't available here, so the image was downloaded instead.",
      gone: "This image is no longer available.", loadFailed: "Couldn't load that image. Please try again.",
      waitReply: "Please wait for the current reply first.",
      keyTitle: "An image-editing API key is needed",
      image_api_missing: "Photo editing isn't connected yet. MEHTA AI needs an image-editing API key and model to change photos. On Netlify these come from AI Gateway, which needs AI features turned on for this project. Your photo was not changed.",
      image_api_rejected: "The image-editing API key wasn't accepted, so photo editing is turned off for now. The site owner needs to check the image API key or the project's AI features. Your photo was not changed.",
      image_model_unavailable: "The image-editing model isn't available. The site owner needs to choose an image model that the configured API supports. Your photo was not changed.",
      image_rate_limited: "The image service is busy or its usage limit was reached. Please try again in a minute.",
      image_refused: "The image model didn't return a picture for this request. Try describing the change differently.",
      image_invalid: "That photo couldn't be read. Try a JPG, PNG or WebP picture.",
      image_too_large: "That photo is too large. Try a smaller picture.",
      prompt_missing: "Describe what you'd like to create or change first.",
      image_failed: "Something went wrong while creating the image. Please try again.",
      offline: "Couldn't reach MEHTA AI. Check your internet connection and try again.",
      presets: [
        ["Restore like new", "Restore this damaged car so it looks brand new: repair every dent, scratch and rust spot, and make the paint shine."],
        ["Change colour", "Change the colour of the main subject to metallic deep blue and keep everything else the same."],
        ["Studio shot", "Place the subject in a clean professional photo studio with soft, even lighting and a seamless grey background."],
        ["Remove background", "Remove the background and replace it with plain white."],
        ["Enhance", "Enhance this photo: sharper details, better lighting and natural colours."]
      ]
    },
    sw: {
      sheetTitle: "Ongeza kwenye mazungumzo", camera: "Kamera", photos: "Picha", files: "Faili",
      search: "Tafuta Google", searchHint: "Inafungua Google na unachoandika",
      image: "Tengeneza picha", imageHint: "Picha mpya kutoka kwenye maelezo yako",
      video: "Tengeneza video", videoHint: "Inaandika maelekezo ya video yaliyo tayari",
      music: "Tengeneza muziki", musicHint: "Mashairi na maelekezo ya muziki yaliyo tayari",
      canvas: "Canvas", canvasHint: "Rasimu kamili ya hati au kazi ndefu",
      edit: "Kuhariri picha", create: "Tengeneza picha",
      phSearch: "Tafuta kwenye Google...", phImage: "Eleza picha unayotaka...", phVideo: "Eleza video unayotaka...",
      phMusic: "Eleza wimbo: mada, hisia, mtindo...", phCanvas: "Niandike nini? mfano mpango wa biashara wa...",
      removeTool: "Ondoa {name}", removeFile: "Ondoa faili lililoambatishwa",
      photoTitle: "Hariri picha kwa AI", promptLabel: "Nini kibadilishwe?",
      photoPlaceholder: "Eleza mabadiliko, mfano rekebisha gari hili lililoharibika lionekane jipya kabisa",
      replace: "Chagua nyingine", cancel: "Ghairi", editSubmit: "Hariri picha", flip: "Geuza",
      needPrompt: "Eleza kwanza kinachotakiwa kubadilika, au chagua wazo moja.",
      searchOpened: "Utafutaji wa Google umefunguliwa kwenye kichupo kipya.",
      notImage: "Faili hilo si picha ambayo MEHTA AI inaweza kusoma. Jaribu picha ya JPG, PNG au WebP.",
      unsupportedFile: "Kwa sasa MEHTA AI inaweza kuambatisha picha na faili za maandishi (TXT, CSV, JSON, Markdown, code). PDF na Word bado hazitumiki.",
      fileTooBig: "Faili ni kubwa mno. Faili za maandishi hadi MB 1 zinaweza kuambatishwa.",
      fileUnreadable: "Imeshindikana kusoma faili hilo.",
      fileTrimmed: "Sehemu ya kwanza tu ya faili inatosha kwenye ujumbe mmoja, kwa hiyo iliyobaki imeachwa.",
      fileDefaultAsk: "Tafadhali angalia faili hili.",
      cameraFailed: "Imeshindikana kufungua kamera. Ruhusu kamera kwenye kivinjari, au chagua picha kupitia Picha.",
      noCamera: "Kamera haijapatikana kwenye kifaa hiki. Chagua picha kupitia Picha.",
      editing: "Ninahariri picha yako... inaweza kuchukua hadi dakika moja.",
      creating: "Ninatengeneza picha yako... inaweza kuchukua hadi dakika moja.",
      editedCaption: "Hii ndiyo picha yako iliyohaririwa.", createdCaption: "Hii ndiyo picha yako.",
      download: "Pakua", editAgain: "Hariri picha hii", saveLibrary: "Hifadhi kwenye Maktaba", share: "Shiriki",
      saved: "Imehifadhiwa kwenye Maktaba.", saveFailed: "Imeshindikana kuhifadhi picha kwenye Maktaba.",
      shareFallback: "Kushiriki picha hakupatikani hapa, kwa hiyo picha imepakuliwa.",
      gone: "Picha hii haipatikani tena.", loadFailed: "Imeshindikana kupakia picha hiyo. Jaribu tena.",
      waitReply: "Tafadhali subiri jibu la sasa kwanza.",
      keyTitle: "Inahitajika API key ya kuhariri picha",
      image_api_missing: "Kuhariri picha bado hakujaunganishwa. MEHTA AI inahitaji API key na model ya kuhariri picha ili kubadilisha picha. Kwenye Netlify hivi vinatoka AI Gateway, ambayo inahitaji huduma za AI ziwashwe kwenye mradi huu. Picha yako haijabadilishwa.",
      image_api_rejected: "API key ya kuhariri picha haijakubaliwa, kwa hiyo kuhariri picha kumezimwa kwa sasa. Msimamizi akague API key ya picha au huduma za AI za mradi. Picha yako haijabadilishwa.",
      image_model_unavailable: "Model ya kuhariri picha haipatikani. Msimamizi achague model ya picha inayotumika na API iliyowekwa. Picha yako haijabadilishwa.",
      image_rate_limited: "Huduma ya picha ina shughuli nyingi au kikomo cha matumizi kimefikiwa. Jaribu tena baada ya dakika moja.",
      image_refused: "Model ya picha haikurudisha picha kwa ombi hili. Jaribu kueleza mabadiliko kwa njia nyingine.",
      image_invalid: "Picha hiyo haikuweza kusomwa. Jaribu picha ya JPG, PNG au WebP.",
      image_too_large: "Picha ni kubwa mno. Jaribu picha ndogo zaidi.",
      prompt_missing: "Eleza kwanza unachotaka kutengeneza au kubadilisha.",
      image_failed: "Kumetokea hitilafu wakati wa kutengeneza picha. Tafadhali jaribu tena.",
      offline: "Imeshindikana kufikia MEHTA AI. Kagua mtandao wako kisha ujaribu tena.",
      presets: [
        ["Rejesha kama mpya", "Rekebisha gari hili lililoharibika lionekane jipya kabisa: ondoa mibonyeo, mikwaruzo na kutu, na rangi ing'ae."],
        ["Badilisha rangi", "Badilisha rangi ya kitu kikuu iwe bluu iliyokolea ya metali, na mengine yabaki vilevile."],
        ["Picha ya studio", "Weka kitu hiki kwenye studio safi ya kitaalamu yenye mwanga laini na mandhari ya kijivu."],
        ["Ondoa mandhari", "Ondoa mandhari ya nyuma na uweke rangi nyeupe tupu."],
        ["Boresha picha", "Boresha picha hii: maelezo makali zaidi, mwanga bora na rangi asilia."]
      ]
    }
  };
  function lang() {
    try { return uiLang(); } catch { return "en"; }
  }
  function st(key, vars = {}) {
    const text = (ST[lang()] && ST[lang()][key]) ?? ST.en[key] ?? key;
    return typeof text === "string" ? text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "") : text;
  }
  function toast(text) {
    try { workspaceToast(text); } catch {}
  }
  const KEY_CODES = ["image_api_missing", "image_api_rejected", "image_model_unavailable"];
  const ERROR_CODES = [...KEY_CODES, "image_rate_limited", "image_refused", "image_invalid", "image_too_large", "prompt_missing", "image_failed"];

  /* ---------- Composer state: the tool chosen in the sheet and an attached text file ---------- */
  const TOOLS = {
    search: { icon: "search", placeholder: "phSearch" },
    image: { icon: "image", placeholder: "phImage" },
    video: { icon: "video", placeholder: "phVideo" },
    music: { icon: "music", placeholder: "phMusic" },
    canvas: { icon: "canvas", placeholder: "phCanvas" }
  };
  let composerTool = null;          // one of TOOLS
  let attachedFile = null;          // { name, text }
  let pendingJob = null;            // { threadId, mode, preview, prompt } while an image request runs

  function refreshComposer() {
    const tray = $("composerTray");
    if (!tray) return;
    tray.replaceChildren();
    if (composerTool) {
      const name = st(composerTool);
      tray.append(el("span", { class: "tool-chip" },
        el("span", { class: "tool-chip-icon", html: ICON[TOOLS[composerTool].icon] }),
        el("span", { text: name }),
        el("button", { type: "button", class: "chip-x", "aria-label": st("removeTool", { name }), title: st("removeTool", { name }), html: ICON.x, onclick: () => { setTool(null); input.focus(); } })));
    }
    if (attachedFile) {
      tray.append(el("span", { class: "tool-chip file-chip" },
        el("span", { class: "tool-chip-icon", html: ICON.file }),
        el("span", { class: "file-name", text: attachedFile.name, title: attachedFile.name }),
        el("button", { type: "button", class: "chip-x", "aria-label": st("removeFile"), title: st("removeFile"), html: ICON.x, onclick: () => { attachedFile = null; refreshComposer(); input.focus(); } })));
    }
    tray.classList.toggle("hidden", !tray.childElementCount);
    document.getElementById("chatForm")?.classList.toggle("has-tray", Boolean(tray.childElementCount));
    try { setListening(listening); updateActionButton(); } catch {}
  }
  function setTool(tool) {
    composerTool = tool && TOOLS[tool] ? tool : null;
    refreshComposer();
  }

  /* ---------- The "+" bottom sheet ---------- */
  const sheet = $("attachSheet");
  const sheetBackdrop = $("sheetBackdrop");
  const plus = $("plusButton");
  let sheetReturnFocus = null;

  function openAttachSheet() {
    if (!sheet || !sheet.classList.contains("hidden")) return;
    try { closeSidebar(); } catch {}
    sheetReturnFocus = document.activeElement;
    sheet.classList.remove("hidden");
    sheetBackdrop.classList.remove("hidden");
    requestAnimationFrame(() => sheet.classList.add("open"));
    plus.setAttribute("aria-expanded", "true");
    document.body.classList.add("sheet-open");
    (sheet.querySelector(".quick-btn") || sheet).focus({ preventScroll: true });
  }
  function closeAttachSheet({ focus = true } = {}) {
    if (!sheet || sheet.classList.contains("hidden")) return;
    sheet.classList.remove("open");
    sheet.classList.add("hidden");
    sheetBackdrop.classList.add("hidden");
    plus.setAttribute("aria-expanded", "false");
    document.body.classList.remove("sheet-open");
    if (focus) (sheetReturnFocus && sheetReturnFocus.isConnected ? sheetReturnFocus : plus).focus({ preventScroll: true });
  }

  function chooseTool(tool) {
    closeAttachSheet({ focus: false });
    if (tool === "camera") return openCamera();
    if (tool === "photos") return $("photoInput").click();
    if (tool === "files") return $("fileInput").click();
    if (tool === "search" && input.value.trim()) { searchGoogle(input.value.trim()); return; }
    setTool(composerTool === tool ? null : tool);
    input.focus();
  }

  function searchGoogle(query) {
    // Opened with noopener, so the new tab can't reach this page (window.open then returns null by design).
    window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, "_blank", "noopener");
    input.value = "";
    try { resizeInput(); } catch {}
    setTool(null);
    toast(st("searchOpened"));
  }

  /* ---------- Sending from the composer when a tool or file is chosen ---------- */
  function composerHasAttachment() {
    return Boolean(attachedFile);
  }
  function studioHandleSend(options = {}) {
    const text = input.value.trim();
    if (!composerTool && !attachedFile) return false;
    if (pending) { toast(st("waitReply")); return true; }
    if (composerTool === "search") {
      if (text) searchGoogle(text);
      return true;
    }
    if (composerTool === "image" && !attachedFile) {
      if (!text) { input.focus(); return true; }
      input.value = "";
      try { resizeInput(); } catch {}
      setTool(null);
      runImageJob({ mode: "create", prompt: text });
      return true;
    }
    const tool = composerTool && composerTool !== "image" ? composerTool : null;
    if (!attachedFile) {
      if (!text) { input.focus(); return true; }
      setTool(null);
      sendMessage(text, { ...options, tool });
      return true;
    }
    // A text file: its contents go with the message (within the 8,000 character limit).
    const ask = text || st("fileDefaultAsk");
    const head = `${ask}\n\n--- ${attachedFile.name} ---\n`;
    const room = 8000 - head.length - 40;
    let body = attachedFile.text;
    if (body.length > room) {
      body = `${body.slice(0, Math.max(0, room))}\n[...]`;
      toast(st("fileTrimmed"));
    }
    const file = attachedFile.name;
    attachedFile = null;
    setTool(null);
    sendMessage(head + body, { ...options, tool, file, shown: ask });
    return true;
  }
  function studioPlaceholder() {
    return composerTool ? st(TOOLS[composerTool].placeholder) : "";
  }
  function resetComposerTools() {
    composerTool = null;
    attachedFile = null;
    refreshComposer();
  }

  /* ---------- Files ---------- */
  const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|xml|html?|css|js|mjs|ts|tsx|jsx|py|java|c|cpp|h|cs|go|rb|php|sql|yml|yaml|ini|log|srt|vtt)$/i;
  async function handleFile(file) {
    if (!file) return;
    if (/^image\//.test(file.type)) return openEditor(file);
    if (!(/^text\//.test(file.type) || /json|xml|javascript|csv/.test(file.type) || TEXT_FILE.test(file.name))) {
      toast(st("unsupportedFile"));
      return;
    }
    if (file.size > 1024 * 1024) { toast(st("fileTooBig")); return; }
    let text;
    try { text = await file.text(); } catch { toast(st("fileUnreadable")); return; }
    if (!text.trim()) { toast(st("fileUnreadable")); return; }
    attachedFile = { name: file.name.slice(0, 120), text };
    refreshComposer();
    input.focus();
  }

  /* ---------- Reading photos (shrunk before upload so requests stay small) ---------- */
  function photoToDataUrl(blob, max = 1536) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const w0 = img.naturalWidth || 1;
          const h0 = img.naturalHeight || 1;
          const scale = Math.min(1, max / Math.max(w0, h0));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w0 * scale));
          canvas.height = Math.max(1, Math.round(h0 * scale));
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.9));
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

  /* ---------- Photo preview + instructions ---------- */
  const editor = $("photoEditor");
  const editorForm = $("photoForm");
  const preview = $("photoPreview");
  const promptBox = $("photoPrompt");
  let editorImage = null;            // data URL of the photo being edited
  let editorReturnFocus = null;

  function renderPresets() {
    const box = $("photoPresets");
    if (!box) return;
    box.replaceChildren(...st("presets").map(([label, text]) =>
      el("button", { type: "button", class: "chip preset-chip", onclick: () => { promptBox.value = text; promptBox.focus(); } }, label)));
  }
  async function openEditor(blob) {
    if (!blob) return;
    if (blob.type && !/^image\//.test(blob.type)) { toast(st("notImage")); return; }
    let dataUrl;
    try { dataUrl = await photoToDataUrl(blob); } catch { toast(st("notImage")); return; }
    editorImage = dataUrl;
    preview.src = dataUrl;
    renderPresets();
    promptBox.placeholder = st("photoPlaceholder");
    // Text already typed in the message box becomes the instruction.
    if (input.value.trim() && !promptBox.value.trim()) {
      promptBox.value = input.value.trim();
      input.value = "";
      try { resizeInput(); updateActionButton(); } catch {}
    }
    if (editor.classList.contains("hidden")) editorReturnFocus = document.activeElement;
    editor.classList.remove("hidden");
    document.body.classList.add("sheet-open");
    promptBox.focus();
  }
  function closeEditor({ keepPrompt = false } = {}) {
    editor.classList.add("hidden");
    document.body.classList.remove("sheet-open");
    editorImage = null;
    preview.removeAttribute("src");
    if (!keepPrompt) promptBox.value = "";
    (editorReturnFocus && editorReturnFocus.isConnected ? editorReturnFocus : input).focus({ preventScroll: true });
  }
  function submitEditor(event) {
    event.preventDefault();
    const prompt = promptBox.value.trim();
    if (!prompt) { toast(st("needPrompt")); promptBox.focus(); return; }
    if (pending) { toast(st("waitReply")); return; }
    const image = editorImage;
    promptBox.value = "";
    closeEditor();
    runImageJob({ mode: "edit", prompt, image });
  }

  /* ---------- Camera ---------- */
  const cameraModal = $("cameraModal");
  const video = $("cameraVideo");
  let stream = null;
  let facing = "environment";
  const usesPhoneCamera = () => window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  async function openCamera() {
    // Phones and tablets open their own camera app; computers get an in-app camera.
    if (usesPhoneCamera() || !navigator.mediaDevices?.getUserMedia) { $("cameraInput").click(); return; }
    cameraModal.classList.remove("hidden");
    document.body.classList.add("sheet-open");
    await startStream();
  }
  async function startStream() {
    stopStream();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      video.srcObject = stream;
      await video.play().catch(() => {});
      let cams = 0;
      try { cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput").length; } catch {}
      $("cameraFlip").classList.toggle("hidden", cams < 2);
      $("cameraShutter").focus();
    } catch (error) {
      closeCamera();
      toast(error && (error.name === "NotFoundError" || error.name === "OverconstrainedError") ? st("noCamera") : st("cameraFailed"));
    }
  }
  function stopStream() {
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
  }
  function closeCamera() {
    stopStream();
    cameraModal.classList.add("hidden");
    document.body.classList.remove("sheet-open");
  }
  function takePhoto() {
    if (!stream || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob(blob => {
      closeCamera();
      if (blob) openEditor(blob);
    }, "image/jpeg", 0.92);
  }

  /* ---------- Photo and image messages in the chat ---------- */
  function insertBeforeBubble(bubble, node) {
    bubble.parentElement.insertBefore(node, bubble);
  }
  function toolTag(tool) {
    const icon = tool === "edit" ? ICON.edit : ICON[TOOLS[tool]?.icon] || ICON.image;
    return el("span", { class: "msg-tag" }, el("span", { class: "tool-chip-icon", html: icon }), el("span", { text: st(tool) }));
  }
  function photo(src, alt, cls) {
    const img = el("img", { class: cls, src, alt, loading: "lazy", decoding: "async" });
    img.addEventListener("error", () => {
      img.replaceWith(el("div", { class: `${cls} img-missing`, text: st("gone") }));
    }, { once: true });
    return img;
  }
  /** A user message with a photo, a tool tag or a file. Returns its bubble. */
  function showStudioUserMessage(message, { scroll = true } = {}) {
    const bubble = addMessage("user", message.shown ?? message.content, { scroll });
    const row = bubble.closest(".message");
    row.classList.add("rich");
    if (message.tool) insertBeforeBubble(bubble, toolTag(message.tool));
    const src = message.preview || message.image;
    if (src) insertBeforeBubble(bubble, photo(src, message.content, "msg-photo"));
    if (message.file) {
      insertBeforeBubble(bubble, el("span", { class: "tool-chip file-chip in-msg" },
        el("span", { class: "tool-chip-icon", html: ICON.file }), el("span", { class: "file-name", text: message.file })));
    }
    return bubble;
  }
  function imageActions(row, message) {
    const actions = row.querySelector(".msg-actions");
    if (!actions) return;
    actions.replaceChildren();
    const button = (cls, label, icon, onClick) =>
      el("button", { type: "button", class: `reply-action ${cls}`, "aria-label": label, title: label, html: icon, onclick: onClick });
    const fileName = () => `mehta-ai-${message.tool === "create" ? "image" : "photo"}-${new Date(message.at || Date.now()).toISOString().slice(0, 10)}.${message.image.split(".").pop()}`;
    const fetchBlob = async () => {
      const response = await fetch(message.image);
      if (!response.ok) throw new Error("missing");
      return response.blob();
    };
    const download = () => {
      const a = el("a", { href: message.image, download: fileName() });
      document.body.append(a);
      a.click();
      a.remove();
    };
    actions.append(
      button("download", st("download"), ICON.download, download),
      button("retouch", st("editAgain"), ICON.retouch, async () => {
        try { openEditor(await fetchBlob()); } catch { toast(st("loadFailed")); }
      }),
      button("save", st("saveLibrary"), ICON.bookmark, async () => {
        let ok = false;
        try { ok = await saveImageToLibrary(await fetchBlob(), message.content); } catch {}
        toast(ok ? st("saved") : st("saveFailed"));
      }),
      button("share", st("share"), ICON.share, async () => {
        try {
          const blob = await fetchBlob();
          const file = new File([blob], fileName(), { type: blob.type });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: "MEHTA AI" });
            return;
          }
        } catch (error) {
          if (error && error.name === "AbortError") return;
        }
        download();
        toast(st("shareFallback"));
      })
    );
  }
  /** An assistant message with an edited or created image. */
  function showImageReply(message, { scroll = true } = {}) {
    const bubble = addMessage("assistant", message.content, { scroll });
    const row = bubble.closest(".message");
    row.classList.add("rich");
    if (message.lang) { bubble.lang = message.lang; row.dataset.lang = message.lang; }
    const link = el("a", { class: "msg-photo-link", href: message.image, target: "_blank", rel: "noopener" }, photo(message.image, message.content, "msg-photo result"));
    insertBeforeBubble(bubble, link);
    imageActions(row, message);
    return bubble;
  }
  function renderStudioMessage(message) {
    if (message.role === "user" && (message.image || message.tool || message.file)) {
      const bubble = showStudioUserMessage(message, { scroll: false });
      if (message.lang) bubble.lang = message.lang;
      return true;
    }
    if (message.role === "assistant" && message.image) {
      showImageReply(message, { scroll: false });
      return true;
    }
    return false;
  }
  function pendingRow(mode, scroll = true) {
    const bubble = addMessage("assistant", st(mode === "create" ? "creating" : "editing"), { scroll });
    bubble.classList.add("typing");
    const row = bubble.closest(".message");
    row.classList.add("rich", "image-pending");
    insertBeforeBubble(bubble, el("div", { class: "photo-skeleton", "aria-hidden": "true" }));
    return row;
  }
  function renderStudioPending(threadId) {
    if (!pendingJob || pendingJob.threadId !== threadId) return false;
    pendingRow(pendingJob.mode, false);
    return true;
  }
  function showImageError(row, code, fallback) {
    const bubble = row.querySelector(".bubble");
    row.classList.remove("image-pending");
    row.querySelector(".photo-skeleton")?.remove();
    bubble.classList.remove("typing");
    const text = ERROR_CODES.includes(code) ? st(code) : fallback || st("image_failed");
    if (KEY_CODES.includes(code)) {
      bubble.replaceChildren(
        el("span", { class: "notice-title" }, el("span", { class: "notice-icon", html: ICON.key }), el("strong", { text: st("keyTitle") })),
        el("span", { class: "notice-text", text })
      );
      bubble.classList.add("notice");
    } else {
      bubble.textContent = text;
      bubble.classList.add("error-text");
    }
    try { addReplyActions(row, text, { error: true }); } catch {}
  }

  /** Edits a photo (mode "edit") or creates an image (mode "create") and shows the result in the chat. */
  async function runImageJob({ mode, prompt, image = null }) {
    if (pending) { toast(st("waitReply")); return; }
    try { stopVoiceMode(false); stopSpeaking(); abortListening(); hideStatus(); } catch {}

    const userMessage = { role: "user", content: prompt, tool: mode };
    const userBubble = showStudioUserMessage({ ...userMessage, preview: image });
    const guess = (() => { try { return detectLang(prompt); } catch { return {}; } })();
    if (guess.confident && guess.lang) { userBubble.lang = guess.lang; userMessage.lang = guess.lang; }
    const threadId = saveMessage(activeThreadId, userMessage);
    const userAt = getThread(threadId)?.messages.slice(-1)[0]?.at;
    setActiveThread(threadId);
    pendingThreadId = threadId;
    pendingJob = { threadId, mode };
    pending = true;
    updateActionButton();
    const row = pendingRow(mode);

    let data = {};
    let ok = false;
    let status = 0;
    try {
      const response = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, prompt, ...(image ? { image } : {}) })
      });
      status = response.status;
      const raw = await response.text();
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
      ok = response.ok && typeof data.image === "string";
    } catch {
      data = { error: st("offline") };
    }

    pending = false;
    pendingThreadId = null;
    pendingJob = null;

    let reply = null;
    if (ok) {
      // Keep the uploaded photo's link on the user's message, then add the result.
      const fresh = readThreads();
      if (fresh) threads = fresh;
      const thread = getThread(threadId);
      const saved = thread?.messages.find(m => m.at === userAt && m.role === "user");
      if (saved && typeof data.original === "string") { saved.image = data.original; writeThreads(); }
      let locale = null;
      const caption = (typeof data.text === "string" && data.text.trim()) || st(mode === "create" ? "createdCaption" : "editedCaption");
      try { locale = await replyLocale(caption); } catch {}
      saveMessage(threadId, { role: "assistant", content: caption, image: data.image, tool: mode, ...(locale ? { lang: locale } : {}) });
      reply = getThread(threadId)?.messages.slice(-1)[0] || null;
    }
    updateActionButton();

    if (!row.isConnected) {
      if (activeThreadId === threadId) renderThread(getThread(threadId));
      return;
    }
    if (reply) {
      row.remove();
      showImageReply(reply);
    } else {
      showImageError(row, data.code, data.error || (status ? `HTTP ${status}` : ""));
    }
  }

  /* ---------- Labels that follow the app language ---------- */
  function renderStudioLabels() {
    document.querySelectorAll("[data-st]").forEach(node => { node.textContent = st(node.dataset.st); });
    $("cameraShutter")?.setAttribute("aria-label", st("camera"));
    if (promptBox) promptBox.placeholder = st("photoPlaceholder");
    refreshComposerLabels();
  }
  function refreshComposerLabels() {
    const tray = $("composerTray");
    if (tray && tray.childElementCount) {
      // Re-render chips in the current language without touching focus or the action button.
      const active = document.activeElement;
      refreshComposer();
      if (active && active.isConnected) active.focus({ preventScroll: true });
    }
  }

  /* ---------- Wiring (called once by app.js) ---------- */
  function initStudio() {
    plus?.addEventListener("click", () => (sheet.classList.contains("hidden") ? openAttachSheet() : closeAttachSheet()));
    sheetBackdrop?.addEventListener("click", () => closeAttachSheet());
    sheet?.addEventListener("click", event => {
      const item = event.target.closest("[data-tool]");
      if (item) chooseTool(item.dataset.tool);
    });
    sheet?.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeAttachSheet(); return; }
      const items = [...sheet.querySelectorAll("button:not([hidden])")].filter(b => b.offsetParent !== null);
      if (event.key === "Tab" && items.length) {
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
        const next = items.indexOf(document.activeElement) + step;
        items[(next + items.length) % items.length]?.focus();
      }
    });
    // Swipe the sheet down to close it on phones.
    let dragStart = null;
    sheet?.addEventListener("touchstart", event => {
      if (sheet.scrollTop > 0) return;
      dragStart = event.touches[0].clientY;
    }, { passive: true });
    sheet?.addEventListener("touchmove", event => {
      if (dragStart == null) return;
      const dy = Math.max(0, event.touches[0].clientY - dragStart);
      sheet.style.transform = dy ? `translateY(${dy}px)` : "";
    }, { passive: true });
    sheet?.addEventListener("touchend", event => {
      if (dragStart == null) return;
      const dy = (event.changedTouches[0]?.clientY ?? dragStart) - dragStart;
      dragStart = null;
      sheet.style.transform = "";
      if (dy > 90) closeAttachSheet();
    });

    for (const id of ["cameraInput", "photoInput"]) {
      const picker = $(id);
      picker?.addEventListener("change", () => {
        const file = picker.files && picker.files[0];
        picker.value = "";
        if (file) openEditor(file);
      });
    }
    const fileInput = $("fileInput");
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      handleFile(file);
    });

    editorForm?.addEventListener("submit", submitEditor);
    $("photoClose")?.addEventListener("click", () => closeEditor());
    $("photoCancel")?.addEventListener("click", () => closeEditor());
    $("photoReplace")?.addEventListener("click", () => $("photoInput").click());
    editor?.addEventListener("click", event => { if (event.target === editor) closeEditor(); });
    promptBox?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !(window.matchMedia && window.matchMedia("(pointer: coarse)").matches)) {
        event.preventDefault();
        editorForm.requestSubmit ? editorForm.requestSubmit() : submitEditor(event);
      }
    });
    editor?.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeEditor(); }
    });

    $("cameraShutter")?.addEventListener("click", takePhoto);
    $("cameraCancel")?.addEventListener("click", closeCamera);
    $("cameraFlip")?.addEventListener("click", () => { facing = facing === "environment" ? "user" : "environment"; startStream(); });
    cameraModal?.addEventListener("keydown", event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeCamera(); } });
    window.addEventListener("pagehide", stopStream);

    // Photos dropped or pasted into the message box open the editor too.
    const formNode = document.getElementById("chatForm");
    formNode?.addEventListener("dragover", event => { if ([...(event.dataTransfer?.items || [])].some(i => i.kind === "file")) event.preventDefault(); });
    formNode?.addEventListener("drop", event => {
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      event.preventDefault();
      handleFile(file);
    });
    document.getElementById("messageInput")?.addEventListener("paste", event => {
      const file = [...(event.clipboardData?.files || [])].find(f => /^image\//.test(f.type));
      if (!file) return;
      event.preventDefault();
      openEditor(file);
    });

    renderStudioLabels();
  }

  window.initStudio = initStudio;
  window.closeAttachSheet = closeAttachSheet;
  window.composerHasAttachment = composerHasAttachment;
  window.studioHandleSend = studioHandleSend;
  window.studioPlaceholder = studioPlaceholder;
  window.resetComposerTools = resetComposerTools;
  window.renderStudioMessage = renderStudioMessage;
  window.renderStudioPending = renderStudioPending;
  window.showStudioUserMessage = showStudioUserMessage;
  window.renderStudioLabels = renderStudioLabels;
})();
