(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const VOICE_NOTE = "Voice input needs Ultron's https address (see START-HERE), or use the mic on your keyboard.";

  let pin = read("ultron-pin") || "", session = read("ultron-session") || "";
  let mode = "idle", busy = false, rec = null, audio = null, ttsWarned = false, energy = 0, wake = null, voiceBlocked = false;
  const cfg = {
    speak: read("ultron-speak") !== "off", hands: read("ultron-hands") === "on", src: read("ultron-src") || "ultron", preset: read("ultron-preset") || "",
    voice: read("ultron-voice") || "", rate: parseFloat(read("ultron-rate")) || 0.92, pitch: parseFloat(read("ultron-pitch")) || 0.7, fx: read("ultron-fx") !== "off"
  };

  // ---------- orb ----------
  const cv = $("orb"), g = cv.getContext("2d"), W = 520, C = W / 2;
  let t = 0, raf = 0;
  function draw() {
    const m = mode;
    t += reduce ? 0.004 : m === "idle" ? 0.01 : m === "thinking" ? 0.05 : 0.035;
    energy *= 0.94;
    const pulse = m === "listening" ? 1 + Math.sin(t * 6) * 0.05 : m === "speaking" ? 1 + 0.06 * Math.sin(t * 8) + energy * 0.12 : 1;
    const k = reduce ? 1 : pulse, bright = m === "idle" ? 0.7 : 1;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.setTransform(1.1, 0, 0, 1.1, -C * 0.1, -C * 0.1);
    const R = C * 0.8 * k;
    const gl = g.createRadialGradient(C, C, 8, C, C, R);
    const hot = m === "listening" ? "#ffb199" : m === "speaking" ? "#ff9a5a" : "#ff2a3d";
    gl.addColorStop(0, "#fff3e6"); gl.addColorStop(0.16, hot); gl.addColorStop(0.5, m === "thinking" ? "#7a0f2899" : "#b3122b88"); gl.addColorStop(1, "#07050a00");
    g.globalAlpha = bright; g.fillStyle = gl; g.beginPath(); g.arc(C, C, R, 0, 7); g.fill();
    g.lineWidth = 2.5; g.lineJoin = "miter";
    const n = m === "thinking" ? 9 : 7;
    for (let i = 0; i < n; i++) {
      g.strokeStyle = i % 2 ? "#ff6a3dcc" : "#ff2a3dcc";
      const r = (70 + i * 14 + Math.sin(t * 2 + i) * (m === "speaking" ? 8 + energy * 14 : 4)) * k;
      const spin = m === "thinking" ? t * (i % 2 ? 2.4 : -2.4) : t * (i % 2 ? 1 : -1);
      const sides = 3 + (i % 4), sq = 0.45 + 0.07 * i, ca = Math.cos(spin + i), sa = Math.sin(spin + i);
      g.beginPath();
      for (let s = 0; s <= sides; s++) {
        const ang = (s % sides) / sides * Math.PI * 2, jit = m === "thinking" && ((s * 7 + Math.floor(t * 9)) % 5 === 0) ? 1.12 : 1;
        const x = Math.cos(ang) * r * jit, y = Math.sin(ang) * r * sq * jit;
        const px = C + x * ca - y * sa, py = C + x * sa + y * ca;
        s ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    }
    g.strokeStyle = "#ff2a3d66"; g.lineWidth = 3; g.beginPath();   // HUD arc ring
    for (let a = 0; a < 3; a++) { const s = t * 1.5 + a * 2.09; g.moveTo(C + Math.cos(s) * 198, C + Math.sin(s) * 198); g.arc(C, C, 198, s, s + 0.7); }
    g.stroke();
    for (let i = 0; i < 30; i++) {
      const a = t * (1 + i % 3) + i * 0.9, r = (50 + (i * 11) % 150) * k;
      g.fillStyle = i % 3 ? "#ffe3d8" : "#ff2a3d";
      g.fillRect(C + Math.cos(a) * r, C + Math.sin(a * 1.3) * r * 0.8, 4, 4);
    }
    g.globalAlpha = 1;
    raf = (reduce && mode === "idle") ? 0 : requestAnimationFrame(draw);
  }
  function setMode(m) { mode = m; if (!raf) raf = requestAnimationFrame(draw); }
  draw();

  // ---------- ui helpers ----------
  const status = s => { $("status").textContent = s; };
  const idleStatus = () => status(voiceBlocked || !SR ? "Type a message below" : "Tap the orb or mic to talk");
  function note(msg) { const n = $("note"); n.textContent = msg; n.hidden = !msg; }
  function bubble(who, text) {
    const d = document.createElement("div"); d.className = "b " + who;
    if (who === "you") d.textContent = text; else rich(d, text);
    $("log").appendChild(d); $("log").scrollTop = 1e9;
  }
  // Ultron's on-screen details use simple markdown. Show **bold**, `code`, headings and bullets
  // without the symbols. Safe: only text nodes, <strong> and <code> are made, never innerHTML.
  function rich(el, text) {
    const lines = String(text).split("\n").filter(l => !/^\s*```/.test(l));
    lines.forEach((line, i) => {
      if (i) el.appendChild(document.createTextNode("\n"));
      const l = line.replace(/^\s*#{1,6}\s+(.+)$/, "**$1**").replace(/^(\s*)[-*+]\s+/, "$1\u2022 ");
      for (const part of l.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
        if (!part) continue;
        let n;
        if (/^\*\*[^*]+\*\*$/.test(part)) { n = document.createElement("strong"); n.textContent = part.slice(2, -2); }
        else if (/^`[^`]+`$/.test(part)) { n = document.createElement("code"); n.textContent = part.slice(1, -1); }
        else n = document.createTextNode(part);
        el.appendChild(n);
      }
    });
  }
  $("toggle").onclick = () => {
    const h = $("log").classList.toggle("hidden");
    $("toggle").textContent = h ? "Show conversation" : "Hide conversation"; $("toggle").setAttribute("aria-expanded", String(!h));
  };
  async function keepAwake(on) {
    try {
      if (on && navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request("screen"); wake.onrelease = () => { wake = null; }; }
      else if (!on && wake) { await wake.release(); wake = null; }
    } catch (e) {}
  }

  // ---------- API ----------
  // The laptop stops Claude after 180 s, so give up a little later in case the laptop went to sleep mid-reply.
  async function api(path, body, ms = 200000) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), ms);
    try {
      return await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ pin }, body)), signal: ac.signal });
    } finally { clearTimeout(timer); }
  }
  function needPin(msg) { pin = ""; store("ultron-pin"); $("pinerr").textContent = msg || ""; $("pinscreen").hidden = false; $("pin").value = ""; setTimeout(() => $("pin").focus(), 50); }

  async function health() {
    try {
      const j = await (await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined })).json();
      if (j && j.claude_found === false) status("Laptop is on, but Claude Code is not found.");
      else idleStatus();
      if (j) fillVoices(j.voices, j.voice_default);
      if (j && j.voice === false && cfg.src === "ultron" && !ttsWarned) { ttsWarned = true; note("Ultron's voice is not installed on the laptop yet, so I will use the phone voice."); }
    } catch (e) { status("Can't reach the laptop. Is the Ultron server running?"); }
  }

  async function send(text) {
    text = (text || "").trim(); if (!text || busy) return;
    stopAll(); busy = true; bubble("you", text); $("live").textContent = ""; setMode("thinking"); status("Thinking…"); keepAwake(true);
    let reply = "", ok = false, authFail = false;
    try {
      const r = await api("/api/chat", { text, session: session || undefined });
      if (r.status === 401) authFail = true;
      else {
        const j = await r.json();
        if (j.ok) { ok = true; reply = j.reply || ""; if (j.session) { session = j.session; store("ultron-session", session); } }
        else reply = j.error || "Something went wrong.";
      }
    } catch (e) { reply = "I can't reach the laptop. Is the Ultron server running?"; }
    busy = false;
    if (authFail) { setMode("idle"); idleStatus(); keepAwake(false); needPin("That PIN was not accepted. Try again."); return; }
    bubble("jarvis", reply);
    speak(reply, () => { setMode("idle"); idleStatus(); keepAwake(false); if (ok && cfg.hands) listen(); });
  }

  // ---------- speech out ----------
  let voices = [];
  const MALE = /Google UK English Male|Ryan|Thomas|George|Daniel|Arthur|Oliver|David|Guy|Mark|James|Male/i;
  function pickVoice() {
    const en = voices.filter(v => /^en/i.test(v.lang));
    let v = en.find(x => x.name === cfg.voice);
    if (!v) {
      const gb = en.filter(x => /en[-_]GB/i.test(x.lang) || /(GB|United Kingdom|British|UK)/i.test(x.name));
      const us = en.filter(x => /en[-_]US/i.test(x.lang));
      v = us.find(x => MALE.test(x.name)) || gb.find(x => MALE.test(x.name)) || us[0] || gb[0] || en[0];
    }
    return v || null;
  }
  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    voices = speechSynthesis.getVoices();
    const en = voices.filter(v => /^en/i.test(v.lang)), cur = pickVoice();
    $("voice").innerHTML = "";
    en.forEach(v => { const o = document.createElement("option"); o.value = v.name; o.textContent = v.name + " (" + v.lang + ")"; if (cur && v.name === cur.name) o.selected = true; $("voice").appendChild(o); });
    if (!en.length) { const o = document.createElement("option"); o.textContent = "No English voices found"; $("voice").appendChild(o); }
  }
  if ("speechSynthesis" in window) { speechSynthesis.onvoiceschanged = loadVoices; loadVoices(); }

  function stopAll() {
    try { speechSynthesis.cancel(); } catch (e) {}
    if (fxStop) fxStop();
    if (audio) { audio.onended = audio.onerror = null; audio.pause(); audio = null; }
  }
  function speakPhone(text, done) {
    if (!("speechSynthesis" in window)) return done();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[*_`#]/g, ""));
    const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-GB";
    u.rate = cfg.rate; u.pitch = cfg.pitch;
    u.onstart = () => { setMode("speaking"); status("Speaking…"); };
    u.onboundary = () => { energy = 1; };
    let fin = false; const end = () => { if (!fin) { fin = true; done(); } };
    u.onend = end; u.onerror = end;
    speechSynthesis.speak(u);
  }
  function playPlain(blob, done) {
    const url = URL.createObjectURL(blob);
    audio = new Audio(url); setMode("speaking"); status("Speaking…");
    const iv = setInterval(() => { energy = 0.5 + Math.random() * 0.5; }, 120);
    const fin = () => { clearInterval(iv); URL.revokeObjectURL(url); audio = null; done(); };
    audio.onended = fin; audio.onerror = fin;
    return audio.play().catch(fin);
  }
  let actx = null, fxStop = null;
  // Metallic AI effect on the laptop voices: Pizzicato's ring modulator (ringmod.js, MIT, after BBC R&D),
  // 40 Hz carrier kept low in the mix as in voicebox's battle_droid example.
  async function playFx(blob, done) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !window.RingModulator) throw new Error("no webaudio");
    if (!actx) actx = new AC();
    await actx.resume();
    const buf = await actx.decodeAudioData(await blob.arrayBuffer());
    const src = actx.createBufferSource(); src.buffer = buf;
    const rm = new window.RingModulator(actx, { speed: 40, distortion: 1, mix: 0.25 });
    // voicebox's chain ends with Normalize; the ring modulator's wet path has a gain of 3, so bring the peak back under 1.
    const lvl = actx.createGain(); lvl.gain.value = 0.45;
    const an = actx.createAnalyser(); an.fftSize = 512;
    src.connect(rm.inputNode); rm.outputNode.connect(lvl); lvl.connect(an); an.connect(actx.destination);
    setMode("speaking"); status("Speaking…");
    const data = new Uint8Array(an.fftSize);
    const iv = setInterval(() => { an.getByteTimeDomainData(data); let s = 0; for (const v of data) s += (v - 128) * (v - 128); energy = Math.min(1, Math.sqrt(s / data.length) / 40); }, 50);
    let fin = false;
    const cleanup = () => { clearInterval(iv); fxStop = null; rm.stop(); try { an.disconnect(); } catch (e) {} };
    const end = () => { if (fin) return; fin = true; cleanup(); done(); };
    fxStop = () => { if (fin) return; fin = true; try { src.stop(); } catch (e) {} cleanup(); };
    src.onended = end;
    src.start();
  }
  // The laptop says which Ultron voices it can speak with right now; the list shows only those.
  // Until Jan picks one, the laptop's best voice is used (for example a voice actor once one is added).
  function fillVoices(list, def) {
    if (!Array.isArray(list) || !list.length) return;
    const sel = $("preset"), ids = list.map(v => String(v.id));
    sel.textContent = "";
    for (const v of list) { const o = document.createElement("option"); o.value = String(v.id); o.textContent = String(v.label); sel.appendChild(o); }
    const want = ids.includes(cfg.preset) ? cfg.preset : (ids.includes(String(def)) ? String(def) : ids[0]);
    sel.value = want;
  }
  // Only the first paragraph is read aloud; anything after a blank line stays on the screen.
  const spokenPart = t => (t || "").trim().split(/\n\s*\n/)[0].trim();
  async function speak(text, done) {
    text = spokenPart(text);
    if (!cfg.speak || !text) return done();
    keepAwake(true);
    if (cfg.src === "ultron" || cfg.src === "mine") {
      let why = "";
      try {
        const r = await api("/api/tts", cfg.src === "ultron" ? { text, engine: "ultron", preset: cfg.preset || undefined } : { text, engine: "sovits" }, 120000);
        if (r.status === 401) { needPin("That PIN was not accepted. Try again."); return done(); }
        if (r.ok) {
          const blob = await r.blob();
          // The Ultron voice comes ready-made from the laptop; the metallic effect is only for my own voice.
          if (cfg.src === "mine" && cfg.fx) { try { return await playFx(blob, done); } catch (e) { stopAll(); } }
          return playPlain(blob, done);
        }
        try { why = (await r.json()).error || ""; } catch (e) {}
      } catch (e) { why = "I can't reach the laptop"; }
      if (!ttsWarned) { ttsWarned = true; note((why ? why + ", so " : "The laptop voice is off, so ") + "I am using the phone voice."); setTimeout(() => { if (/phone voice\.$/.test($("note").textContent)) note(""); }, 8000); }
    }
    speakPhone(text, done);
  }

  // ---------- speech in ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { voiceBlocked = true; note(VOICE_NOTE); }
  function stopListen() { if (rec) { const r = rec; rec = null; r.onend = r.onerror = r.onresult = null; try { r.abort(); } catch (e) {} } $("mic").classList.remove("live"); $("mic").setAttribute("aria-pressed", "false"); }
  function listen(lang) {
    if (!SR || busy) { if (!SR) note(VOICE_NOTE); return; }
    stopAll(); stopListen();
    lang = lang || "en-GB";
    const r = new SR(); rec = r; r.lang = lang; r.interimResults = true; r.continuous = false;
    let final = "", failed = false;
    r.onstart = () => { setMode("listening"); status("Listening…"); $("mic").classList.add("live"); $("mic").setAttribute("aria-pressed", "true"); keepAwake(true); };
    r.onresult = e => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const tr = e.results[i][0].transcript; if (e.results[i].isFinal) final += tr; else interim += tr; }
      $("live").textContent = final + interim;
    };
    r.onerror = e => {
      failed = true;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { voiceBlocked = true; note(VOICE_NOTE); }
      else if (e.error === "language-not-supported" && lang !== "en-US") { rec = null; return listen("en-US"); }
      else if (e.error === "no-speech") status("I did not hear anything.");
      else if (e.error !== "aborted") status("Voice input problem: " + e.error);
    };
    r.onend = () => {
      if (rec !== r) return;
      stopListen();
      if (final.trim()) send(final);
      else { setMode("idle"); if (!failed) idleStatus(); keepAwake(false); }
    };
    try { r.start(); } catch (e) { stopListen(); setMode("idle"); }
  }
  function toggleListen() { if (rec) { try { rec.stop(); } catch (e) {} } else listen(); }
  $("mic").onclick = toggleListen; $("orbbtn").onclick = toggleListen;

  // ---------- form, pin, settings ----------
  $("form").onsubmit = e => { e.preventDefault(); const v = $("text").value; $("text").value = ""; stopListen(); send(v); };
  // Check the PIN with the laptop straight away, so a typo is caught here and not at the first question.
  $("pinform").onsubmit = async e => {
    e.preventDefault(); const v = $("pin").value.trim(); if (!v) return;
    const btn = $("pinform").querySelector("button"); btn.disabled = true; $("pinerr").textContent = "Checking…";
    pin = v;
    try {
      const r = await api("/api/new", {}, 15000);
      if (r.status === 401) { needPin("That PIN was not accepted. Try again."); return; }
      if (r.status === 429) { needPin("Too many wrong PINs. Wait 10 minutes, then try again."); return; }
      if (!r.ok) { $("pinerr").textContent = "The laptop said no (" + r.status + "). Try again."; return; }
    } catch (err) { $("pinerr").textContent = "Can't reach the laptop. Is Ultron running, and is Tailscale on?"; return; }
    finally { btn.disabled = false; }
    store("ultron-pin", pin); $("pinscreen").hidden = true; $("pinerr").textContent = ""; health();
  };
  $("newchat").onclick = async () => {
    stopAll(); stopListen(); session = ""; store("ultron-session"); $("log").innerHTML = ""; $("live").textContent = "";
    setMode("idle"); idleStatus();
    try { const r = await api("/api/new", {}); if (r.status === 401) needPin("That PIN was not accepted. Try again."); } catch (e) { status("Can't reach the laptop. Is the Ultron server running?"); }
  };
  const openSheet = o => { $("sheet").hidden = !o; if (o) { $("close").focus(); loadVoices(); } };
  $("gear").onclick = () => openSheet(true); $("close").onclick = () => openSheet(false);
  $("speak").checked = cfg.speak; $("hands").checked = cfg.hands; $("src").value = cfg.src;
  const showRows = () => { $("presetrow").hidden = cfg.src !== "ultron"; $("fxrow").hidden = cfg.src !== "mine"; $("phonerows").hidden = cfg.src !== "phone"; };
  showRows();
  $("rate").value = cfg.rate; $("pitch").value = cfg.pitch; $("rateo").textContent = cfg.rate; $("pitcho").textContent = cfg.pitch;
  $("speak").onchange = e => { cfg.speak = e.target.checked; store("ultron-speak", cfg.speak ? "on" : "off"); if (!cfg.speak) stopAll(); };
  $("fx").checked = cfg.fx;
  $("fx").onchange = e => { cfg.fx = e.target.checked; store("ultron-fx", cfg.fx ? "on" : "off"); };
  $("hands").onchange = e => { cfg.hands = e.target.checked; store("ultron-hands", cfg.hands ? "on" : "off"); };
  $("src").onchange = e => { cfg.src = e.target.value; store("ultron-src", cfg.src); ttsWarned = false; showRows(); };
  $("preset").onchange = e => { cfg.preset = e.target.value; store("ultron-preset", cfg.preset); };
  $("voice").onchange = e => { cfg.voice = e.target.value; store("ultron-voice", cfg.voice); };
  $("rate").oninput = e => { cfg.rate = parseFloat(e.target.value); $("rateo").textContent = cfg.rate; store("ultron-rate", cfg.rate); };
  $("pitch").oninput = e => { cfg.pitch = parseFloat(e.target.value); $("pitcho").textContent = cfg.pitch; store("ultron-pitch", cfg.pitch); };
  $("testv").onclick = () => { stopAll(); speak("Good evening. Ultron is online.", () => { setMode("idle"); }); };
  $("forget").onclick = () => { openSheet(false); stopAll(); needPin(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && (mode !== "idle")) keepAwake(true); });

  if (!pin) needPin();
  health();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
