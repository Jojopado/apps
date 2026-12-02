"use strict";
/* KARAOKE STAGE — static site version.
   Songs live in this browser (IndexedDB). Rooms are browser-to-browser (PeerJS / WebRTC):
   the host's tab is the room; songs are sent from the host to guests inside the room. */
const $ = id => document.getElementById(id);
const $$ = s => document.querySelectorAll(s);
const Q = new URLSearchParams(location.search);
const TEST = Q.get("test") === "1";          // test mode: vocals stem acts as the microphone
const TEST_SHIFT = parseFloat(Q.get("shift") || "0");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const COLORS = ["#4ff0ff", "#ff5ea8", "#a6ff4d", "#ffb340", "#b98cff", "#ff6b6b"];
const PEER_PREFIX = "kstage-room-";
const MAX_PLAYERS = 6;
const SONG_FILES = ["chart.json", "inst.m4a", "vocals.m4a", "mv.mp4", "mv.webm"];
const MIME = { "chart.json": "application/json", "inst.m4a": "audio/mp4", "vocals.m4a": "audio/mp4", "mv.mp4": "video/mp4", "mv.webm": "video/webm" };

function show(id) { for (const s of $$(".screen")) s.classList.toggle("on", s.id === id); }
let toastT = 0;
function toast(msg) { $("toast").textContent = msg; $("toast").classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("on"), 3500); }

/* ====================================================== IndexedDB song store */
const DB = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open("karaoke-stage", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("meta"); r.result.createObjectStore("files"); r.result.createObjectStore("kv"); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    put: (st, k, v) => run(st, "readwrite", s => s.put(v, k)),
    get: (st, k) => run(st, "readonly", s => s.get(k)),
    all: st => run(st, "readonly", s => s.getAll()),
    del: (st, k) => run(st, "readwrite", s => s.delete(k)),
  };
})();
async function saveSong(meta, files) {          // files: {name: Blob}
  for (const [name, blob] of Object.entries(files)) await DB.put("files", `${meta.id}/${name}`, blob);
  meta.files = Object.fromEntries(Object.entries(files).map(([n, b]) => [n, b.size]));
  meta.video = files["mv.mp4"] ? "mv.mp4" : files["mv.webm"] ? "mv.webm" : null;
  await DB.put("meta", meta.id, meta);
}
async function deleteSong(id) {
  const m = await DB.get("meta", id);
  if (m) for (const n of Object.keys(m.files || {})) await DB.del("files", `${id}/${n}`);
  await DB.del("meta", id);
}
const getFile = (id, name) => DB.get("files", `${id}/${name}`);

/* ====================================================== profile */
const DEFAULT_AV = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  const gr = x.createLinearGradient(0, 0, 128, 128); gr.addColorStop(0, "#3a2a7a"); gr.addColorStop(1, "#1a1240");
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  x.fillStyle = "rgba(255,255,255,.75)";
  x.beginPath(); x.arc(64, 50, 22, 0, 7); x.fill();
  x.beginPath(); x.ellipse(64, 118, 40, 34, 0, Math.PI, 0); x.fill();
  return c.toDataURL("image/png");
})();
let profile = JSON.parse(localStorage.getItem("ks_profile") || "null") ||
  { name: "", avatar: "", color: COLORS[Math.floor(Math.random() * COLORS.length)] };
const avOf = p => (p && p.avatar) || DEFAULT_AV;
function saveProfile() { localStorage.setItem("ks_profile", JSON.stringify(profile)); }

function renderMe() {
  for (const b of $$("[data-profile]")) {
    b.querySelector(".av").src = avOf(profile);
    b.querySelector(".nm").textContent = profile.name || "設定名牌";
    b.style.setProperty("--pc", profile.color);
  }
}
let profileDone = null;
function openProfile() {
  $("pfName").value = profile.name;
  $("pfAv").src = avOf(profile);
  $("profile").style.setProperty("--pc", profile.color);
  const used = new Set((roomState?.players || []).filter(p => p.id !== myId).map(p => p.color));
  $("pfColors").innerHTML = "";
  for (const c of COLORS) {
    const b = document.createElement("button");
    b.type = "button"; b.style.background = c; b.style.color = c;
    b.className = c === profile.color ? "on" : "";
    b.disabled = used.has(c);
    b.onclick = () => {
      profile.color = c; $("profile").style.setProperty("--pc", c);
      for (const x of $("pfColors").children) x.classList.toggle("on", x === b);
    };
    $("pfColors").appendChild(b);
  }
  $("profile").classList.add("on");
  setTimeout(() => $("pfName").focus(), 50);
  return new Promise(r => profileDone = r);
}
function readAvatar(f, done) {
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = c.height = 160;
    const s = Math.min(img.width, img.height);
    c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
    URL.revokeObjectURL(img.src);
    done(c.toDataURL("image/jpeg", 0.85));
  };
  img.src = URL.createObjectURL(f);
}
$("pfFile").onchange = e => readAvatar(e.target.files[0], d => { profile.avatar = d; $("pfAv").src = d; });
$("profForm").onsubmit = e => {
  e.preventDefault();
  profile.name = $("pfName").value.trim() || "玩家";
  saveProfile();
  $("profile").classList.remove("on");
  renderMe();
  Net.updateProfile();
  if (profileDone) { profileDone(); profileDone = null; }
};
for (const b of $$("[data-profile]")) b.onclick = openProfile;

/* ====================================================== library (this browser) */
let songs = [];
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
async function loadSongs() {
  songs = (await DB.all("meta")).sort((a, b) => (b.imported || 0) - (a.imported || 0));
  const grid = $("grid");
  grid.innerHTML = "";
  $("empty").style.display = songs.length ? "none" : "block";
  const bests = JSON.parse(localStorage.getItem("ks_best") || "{}");
  for (const s of songs) {
    const c = document.createElement("div");
    c.className = "card";
    c.innerHTML = `<div class="th" style="background-image:url('${esc(s.thumbnail || "")}')"></div>
      <div class="play"><svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg></div>
      ${bests[s.id] ? `<div class="best">${bests[s.id].toFixed(3)}</div>` : ""}
      <button class="del" title="從這個瀏覽器刪除"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg></button>
      <div class="meta"><b></b><small></small></div>`;
    c.querySelector(".meta b").textContent = s.title;
    c.querySelector(".meta small").textContent = (s.artist || "") + (s.duration ? " · " + fmtTime(s.duration) : "");
    c.onclick = () => startSolo(s);
    c.querySelector(".del").onclick = async e => {
      e.stopPropagation(); c.style.opacity = .3;
      await deleteSong(s.id); loadSongs();
    };
    grid.appendChild(c);
  }
  renderPick();
}

// import a "songs" folder (many song subfolders) or a single song folder
$("importDir").onchange = async e => {
  const files = [...e.target.files];
  e.target.value = "";
  const groups = new Map();
  for (const f of files) {
    const parts = (f.webkitRelativePath || f.name).split("/");
    if (parts.length < 2) continue;
    const folder = parts.slice(0, -1).join("/");
    if (!groups.has(folder)) groups.set(folder, {});
    groups.get(folder)[parts[parts.length - 1]] = f;
  }
  const have = new Set(songs.map(s => s.id));
  let added = 0, skipped = 0, bad = 0;
  for (const g of groups.values()) {
    if (!g["meta.json"] || !g["chart.json"] || !g["inst.m4a"]) { if (g["meta.json"]) bad++; continue; }
    let meta;
    try { meta = JSON.parse(await g["meta.json"].text()); } catch (err) { bad++; continue; }
    if (!meta.id) { bad++; continue; }
    if (have.has(meta.id)) { skipped++; continue; }
    $("importMsg").textContent = `匯入中：${meta.title}…`;
    const blobs = {};
    for (const n of SONG_FILES) if (g[n]) blobs[n] = new Blob([g[n]], { type: MIME[n] });
    meta.imported = Date.now();
    await saveSong(meta, blobs);
    added++;
  }
  $("importMsg").textContent = `匯入完成：新增 ${added} 首` + (skipped ? `，${skipped} 首已經有了` : "") + (bad ? `，${bad} 個資料夾不完整` : "") +
    (!added && !skipped && !bad ? "（沒找到歌，請選 KaraokeStage 裡的 songs 資料夾）" : "");
  loadSongs();
};

/* ====================================================== add-song engine (start.bat on this PC) */
const ENGINE = "http://127.0.0.1:8790";
let engineOn = false, engineJobsT = 0, engineSyncing = false;
async function engineFetch(path, opt = {}) {
  const r = await fetch(ENGINE + path, { ...opt, signal: AbortSignal.timeout(opt.timeout || 4000) });
  if (!r.ok) throw new Error(r.status);
  return r;
}
async function engineProbe() {
  try {
    const list = await (await engineFetch("/api/songs", { timeout: 1500 })).json();
    if (!engineOn) { engineOn = true; document.body.classList.add("engine"); }
    engineSync(list);
    engineJobs();
  } catch (e) {
    if (engineOn) { engineOn = false; document.body.classList.remove("engine"); }
  }
}
async function engineSync(list) {
  if (engineSyncing) return;
  engineSyncing = true;
  try {
    const have = new Set((await DB.all("meta")).map(m => m.id));
    const todo = list.filter(m => !have.has(m.id));
    for (const [k, meta] of todo.entries()) {
      $("importMsg").textContent = `從電腦同步歌曲（${k + 1}/${todo.length}）：${meta.title}…`;
      const blobs = {};
      for (const n of ["chart.json", "inst.m4a", "vocals.m4a", meta.video].filter(Boolean)) {
        try { blobs[n] = new Blob([await (await engineFetch(`/songs/${meta.id}/${n}`, { timeout: 120000 })).blob()], { type: MIME[n] }); }
        catch (e) { if (n !== meta.video && n !== "vocals.m4a") throw e; }
      }
      const m = { ...meta, imported: Date.now() };
      delete m.best;
      await saveSong(m, blobs);
    }
    if (todo.length) { $("importMsg").textContent = `已從電腦同步 ${todo.length} 首歌`; loadSongs(); }
  } catch (e) { $("importMsg").textContent = "同步歌曲失敗，稍後會再試"; }
  engineSyncing = false;
}
const ESTEPS = [["download", "下載"], ["separate", "去人聲"], ["pitch", "扒音程"], ["lyrics", "歌詞"]];
async function engineJobs() {
  clearTimeout(engineJobsT);
  let jobs = [];
  try { jobs = await (await engineFetch("/api/jobs")).json(); } catch (e) { return; }
  let active = false, html = "", finished = false;
  for (const j of jobs) {
    if (j.done && !j.error) { finished = true; engineFetch("/api/dismiss", { method: "POST", body: JSON.stringify({ id: j.id }) }).catch(() => {}); continue; }
    if (!j.done) active = true;
    const idx = ESTEPS.findIndex(x => x[0] === j.stage);
    html += `<div class="job${j.error ? " err" : ""}"><div class="jt"><b>${esc(j.q)}</b><small>${j.error ? "失敗：" + esc(j.error) :
      j.stage === "queue" ? "排隊中…" : esc(j.msg || "") + (j.stage === "download" ? ` ${j.pct}%` : "")}</small></div>
      <div class="steps">${ESTEPS.map((x, i) => `<i class="${i < idx ? "ok" : i === idx ? "now" : ""}">${x[1]}</i>`).join("")}</div>
      ${j.error ? `<button data-edis="${j.id}">關閉</button>` : ""}</div>`;
  }
  $("jobs").innerHTML = html;
  for (const b of $$("[data-edis]")) b.onclick = () => engineFetch("/api/dismiss", { method: "POST", body: JSON.stringify({ id: b.dataset.edis }) }).then(engineJobs);
  if (finished) engineProbe();
  if (active) engineJobsT = setTimeout(engineJobs, 1500);
}
$("engineBar").onsubmit = async e => {
  e.preventDefault();
  const inp = $("engineBar").querySelector("input"), q = inp.value.trim();
  if (!q) return;
  inp.value = "";
  try { await engineFetch("/api/add", { method: "POST", body: JSON.stringify({ q }) }); engineJobs(); }
  catch (err) { toast("連不到電腦上的加歌程式，確認 start.bat 有開著"); engineProbe(); }
};

/* ====================================================== networking (PeerJS star: host relays) */
let myId = null, roomState = null, clockOff = 0, bestRtt = 1e9;
const hostNow = () => Date.now() + clockOff;
const others = new Map();   // id -> {name, color, avatar, img, trail:[{t,p,ok}], acc}
const imgCache = new Map();
function imgFor(src) {
  if (!imgCache.has(src)) { const i = new Image(); i.src = src; imgCache.set(src, i); }
  return imgCache.get(src);
}

const Net = {
  peer: null, isHost: false, code: null, conn: null,    // guest: conn to host
  room: null,                                            // host: authoritative room
  hello() { return { type: "hello", name: profile.name || "玩家", avatar: profile.avatar, color: profile.color }; },

  /* ---------- host ---------- */
  async host() {
    this.leave();
    this.isHost = true;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      try { await this._openPeer(PEER_PREFIX + code); this.code = code; break; }
      catch (e) { if (e.type !== "unavailable-id") throw e; }
    }
    if (!this.code) throw new Error("開房失敗，請再試一次");
    myId = "host"; clockOff = 0;
    this.room = { players: new Map(), song: null, phase: "lobby", startAt: 0, requests: [], results: [], reqId: 0 };
    this.room.players.set("host", { id: "host", host: true, ...this._me(), ready: null, dl: null, acc: null, result: null });
    this.peer.on("connection", conn => this._onGuest(conn));
    this.peer.on("disconnected", () => { $("netStatus").textContent = "連線不穩，重新連線中…"; this.peer.reconnect(); });
    this._broadcastState();
  },
  _me() { return { name: profile.name || "玩家", avatar: profile.avatar, color: profile.color }; },
  _openPeer(id) {
    return new Promise((res, rej) => {
      const p = id ? new Peer(id, { debug: 1 }) : new Peer({ debug: 1 });
      const fail = e => { p.destroy(); rej(e); };
      p.once("open", () => { p.off("error", fail); this.peer = p; p.on("error", e => this._onPeerError(e)); res(p); });
      p.once("error", fail);
    });
  },
  _onPeerError(e) {
    console.warn("peer error", e.type, e);
    if (e.type === "peer-unavailable") { toast("找不到這個房間，代碼對嗎？"); this.leave(); show("lib"); }
    else if (e.type === "network" || e.type === "server-error") $("netStatus").textContent = "連線伺服器有問題，稍後再試";
  },
  _onGuest(conn) {
    const R = this.room;
    conn.on("data", m => this._hostHandle(conn, m));
    conn.on("close", () => {
      R.players.delete(conn.peer);
      if (R.phase === "playing") this._maybeFinalize();
      this._broadcastState();
    });
    conn.on("error", () => {});
  },
  _send(conn, obj) { try { if (conn && conn.open) conn.send(obj); } catch (e) {} },
  _guests() { return [...this.room.players.values()].filter(p => p.conn); },
  _broadcast(obj, skipId) {
    for (const p of this._guests()) if (p.id !== skipId) this._send(p.conn, obj);
  },
  _publicState() {
    const R = this.room;
    return {
      type: "state", code: this.code,
      players: [...R.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, host: !!p.host,
        ready: p.ready, dl: p.dl, done: !!p.result })),
      song: R.song, phase: R.phase, startAt: R.startAt, requests: R.requests, results: R.results,
    };
  },
  _broadcastState() {
    const st = this._publicState();
    this._broadcast(st);
    onState(st);
  },
  _freeColor(want) {
    const used = new Set([...this.room.players.values()].map(p => p.color));
    return want && !used.has(want) ? want : COLORS.find(c => !used.has(c)) || COLORS[0];
  },
  _hostHandle(conn, m) {
    const R = this.room;
    let p = R.players.get(conn.peer);
    switch (m.type) {
      case "ping": this._send(conn, { type: "pong", c: m.c, s: Date.now() }); break;
      case "peek": {
        const h = R.players.get("host");
        this._send(conn, { type: "preview", name: h.name, avatar: h.avatar, color: h.color,
          song: R.song ? R.song.title : null, count: R.players.size, full: R.players.size >= MAX_PLAYERS });
        break;
      }
      case "hello": {
        if (!p && R.players.size >= MAX_PLAYERS) { this._send(conn, { type: "full" }); setTimeout(() => conn.close(), 500); return; }
        const av = String(m.avatar || "");
        const info = { name: String(m.name || "玩家").slice(0, 16), avatar: av.startsWith("data:image/") && av.length < 200000 ? av : "" };
        if (!p) { p = { id: conn.peer, conn, host: false, ready: null, dl: null, acc: null, result: null, color: this._freeColor(m.color) }; R.players.set(conn.peer, p); }
        Object.assign(p, info);
        this._send(conn, { type: "welcome", id: conn.peer });
        this._broadcastState();
        break;
      }
      case "pitch":
        if (!p) return;
        p.acc = m.acc;
        this._broadcast({ type: "pitch", id: p.id, pts: (m.pts || []).slice(0, 40), acc: m.acc }, p.id);
        onPitch({ id: p.id, pts: m.pts || [], acc: m.acc });
        break;
      case "need": if (p) this._sendSong(p, m.id); break;
      case "dl": if (p) { p.dl = m.pct; this._throttledState(); } break;
      case "ready": if (p) { p.ready = m.id; p.dl = null; this._broadcastState(); } break;
      case "result":
        if (!p || R.phase !== "playing") return;
        p.result = { score: +m.score || 0, acc: +m.acc || 0, stab: +m.stab || 0, long: +m.long || 0 };
        this._maybeFinalize(); this._broadcastState();
        break;
      case "request": {
        const q = String(m.q || "").trim().slice(0, 100);
        if (p && q) { R.requests.push({ id: ++R.reqId, q, by: p.name }); this._broadcastState(); }
        break;
      }
    }
  },
  _stT: 0,
  _throttledState() { if (this._stT) return; this._stT = setTimeout(() => { this._stT = 0; this._broadcastState(); }, 400); },
  async _sendSong(p, id) {
    const meta = await DB.get("meta", id);
    if (!meta) return;
    const total = Object.values(meta.files).reduce((a, b) => a + b, 0);
    this._send(p.conn, { type: "fmeta", meta, total });
    const CH = 192 * 1024;
    for (const name of Object.keys(meta.files)) {
      const blob = await getFile(id, name);
      if (!blob) continue;
      this._send(p.conn, { type: "fbegin", id, name, size: blob.size });
      for (let off = 0; off < blob.size; off += CH) {
        if (!p.conn.open) return;
        const dc = p.conn.dataChannel;
        while (dc && dc.bufferedAmount > 2 * 1024 * 1024) await new Promise(r => setTimeout(r, 30));
        const buf = await blob.slice(off, off + CH).arrayBuffer();
        this._send(p.conn, { type: "fchunk", id, name, data: buf });
      }
      this._send(p.conn, { type: "fend", id, name });
    }
  },
  _maybeFinalize() {
    const R = this.room;
    const ps = [...R.players.values()];
    if (R.phase !== "playing" || !ps.length || !ps.every(p => p.result)) return;
    this._finalize();
  },
  _finalize() {
    const R = this.room;
    const rs = [...R.players.values()].filter(p => p.result).sort((a, b) => b.result.score - a.result.score);
    R.results = rs.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, ...p.result }));
    R.phase = "results";
  },
  // host actions
  async select(id) {
    const meta = await DB.get("meta", id);
    if (!meta) return;
    const R = this.room;
    R.song = { id: meta.id, title: meta.title, artist: meta.artist, thumbnail: meta.thumbnail, duration: meta.duration, video: meta.video, files: meta.files };
    R.phase = "lobby"; R.results = [];
    for (const p of R.players.values()) if (!p.host) { if (p.ready !== id) p.ready = null; }
    R.players.get("host").ready = id;
    this._broadcastState();
  },
  start() {
    const R = this.room;
    if (!R.song) return;
    for (const p of R.players.values()) { p.result = null; p.acc = null; }
    R.phase = "playing"; R.startAt = Date.now() + 5000; R.results = [];
    const key = R.startAt, dur = (R.song.duration || 300) * 1000;
    setTimeout(() => { if (R.phase === "playing" && R.startAt === key) { this._finalize(); this._broadcastState(); } }, 5000 + dur + 25000);
    this._broadcastState();
  },
  stop() { const R = this.room; R.phase = "lobby"; R.startAt = 0; this._broadcastState(); },
  answerRequest(id) { const R = this.room; R.requests = R.requests.filter(r => r.id !== id); this._broadcastState(); },

  /* ---------- guest ---------- */
  async join(code, enter = true) {
    this.leave();
    this.isHost = false; this.code = code;
    await this._openPeer(null);
    const conn = this.peer.connect(PEER_PREFIX + code, { reliable: true, serialization: "binary" });
    this.conn = conn;
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("連不到房間（代碼錯誤，或房主已關閉）")), 15000);
      conn.on("open", () => { clearTimeout(t); res(); });
      conn.on("error", e => { clearTimeout(t); rej(e); });
    });
    conn.on("data", m => this._guestHandle(m));
    conn.on("close", () => {
      if (this.conn === conn) { toast("房主離開了，房間已關閉"); this.leave(); stopPlay(); document.body.classList.remove("online"); show("lib"); loadSongs(); }
    });
    if (enter) this.enter(); else this._send(conn, { type: "peek" });
  },
  enter() {
    const conn = this.conn;
    this._send(conn, this.hello());
    let n = 0;
    const ping = () => { if (conn.open && n++ < 10) { this._send(conn, { type: "ping", c: Date.now() }); setTimeout(ping, 300); } };
    ping();
    this._pingTimer = setInterval(() => this._send(conn, { type: "ping", c: Date.now() }), 8000);
  },
  _rx: null,
  async _guestHandle(m) {
    switch (m.type) {
      case "pong": {
        const rtt = Date.now() - m.c;
        if (rtt < bestRtt) { bestRtt = rtt; clockOff = m.s - (m.c + rtt / 2); }
        break;
      }
      case "welcome": myId = m.id; break;
      case "preview": onPreview(m); break;
      case "full": toast("房間滿了（最多 6 人）"); this.leave(); show("lib"); break;
      case "state": onState(m); this._checkSong(m); break;
      case "pitch": onPitch(m); break;
      case "fmeta": this._rx = { meta: m.meta, total: m.total, got: 0, files: {}, cur: null, lastPct: -1 }; break;
      case "fbegin": if (this._rx) this._rx.cur = { name: m.name, parts: [] }; break;
      case "fchunk": {
        const rx = this._rx; if (!rx || !rx.cur) return;
        rx.cur.parts.push(m.data); rx.got += m.data.byteLength;
        const pct = Math.floor(100 * rx.got / rx.total);
        if (pct !== rx.lastPct && pct % 5 === 0) { rx.lastPct = pct; this._send(this.conn, { type: "dl", pct }); $("nsReady").textContent = `下載歌曲中 ${pct}%`; }
        break;
      }
      case "fend": {
        const rx = this._rx; if (!rx || !rx.cur) return;
        rx.files[rx.cur.name] = new Blob(rx.cur.parts, { type: MIME[rx.cur.name] || "" });
        rx.cur = null;
        if (Object.keys(rx.files).length === Object.keys(rx.meta.files).length) {
          const meta = { ...rx.meta, imported: Date.now() };
          delete meta.files;
          await saveSong(meta, rx.files);
          this._rx = null; this._asking = null;
          this._send(this.conn, { type: "ready", id: meta.id });
          loadSongs();
        }
        break;
      }
    }
  },
  _asking: null,
  async _checkSong(st) {
    if (!st.song || this._asking === st.song.id) return;
    const me = st.players.find(p => p.id === myId);
    if (me && me.ready === st.song.id) return;
    this._asking = st.song.id;
    const have = await DB.get("meta", st.song.id);
    if (have) { this._send(this.conn, { type: "ready", id: st.song.id }); }
    else { this._send(this.conn, { type: "need", id: st.song.id }); }
  },

  /* ---------- shared ---------- */
  sendPitch(pts, acc) {
    if (this.isHost) { if (this.room) { this.room.players.get("host").acc = acc; this._broadcast({ type: "pitch", id: "host", pts, acc }); } }
    else this._send(this.conn, { type: "pitch", pts, acc });
  },
  sendResult(r) {
    if (this.isHost) {
      const R = this.room; if (!R || R.phase !== "playing") return;
      R.players.get("host").result = r; this._maybeFinalize(); this._broadcastState();
    } else this._send(this.conn, { type: "result", ...r });
  },
  request(q) { this._send(this.conn, { type: "request", q }); },
  updateProfile() {
    if (this.isHost && this.room) { Object.assign(this.room.players.get("host"), this._me()); this._broadcastState(); }
    else if (this.conn) this._send(this.conn, this.hello());
  },
  leave() {
    clearInterval(this._pingTimer);
    try { this.conn && this.conn.close(); } catch (e) {}
    try { this.peer && this.peer.destroy(); } catch (e) {}
    this.peer = this.conn = this.room = null; this.code = null; this._asking = null; this._rx = null;
    myId = null; roomState = null; clockOff = 0; bestRtt = 1e9; roundKey = 0;
    others.clear();
  },
};

function onPitch(m) {
  const o = others.get(m.id); if (!o) return;
  for (const [t, p, ok] of m.pts) o.trail.push({ t, p, ok: !!ok });
  while (o.trail.length > 400) o.trail.shift();
  o.acc = m.acc;
}

/* ====================================================== room UI */
let roundKey = 0;
function onState(st) {
  const prevPhase = roomState?.phase;
  roomState = st;
  const me = st.players.find(p => p.id === myId);
  if (me && me.color !== profile.color) { profile.color = me.color; saveProfile(); renderMe(); }
  for (const p of st.players) {
    if (p.id === myId) continue;
    const o = others.get(p.id) || { trail: [] };
    Object.assign(o, { name: p.name, color: p.color, avatar: avOf(p), img: imgFor(avOf(p)) });
    others.set(p.id, o);
  }
  for (const id of [...others.keys()]) if (!st.players.some(p => p.id === id)) others.delete(id);
  renderRoom();
  if (st.phase === "playing" && st.song && st.startAt !== roundKey) {
    roundKey = st.startAt;
    startOnline(st.song, st.startAt);
  } else if (st.phase === "lobby" && $("stage").classList.contains("on")) {
    stopPlay(); show("room");
  } else if (st.phase === "results" && prevPhase !== "results") {
    stopPlay(); showPodium(st);
  }
}

function renderRoom() {
  const st = roomState; if (!st) return;
  $("roomCode").textContent = st.code || Net.code || "------";
  const sid = st.song?.id;
  $("roomPlayers").innerHTML = st.players.map(p => {
    const status = !sid ? "" : p.ready === sid ? '<span class="st8 ok">✓ 有歌</span>' : p.dl != null ? `<span class="st8">下載 ${p.dl}%</span>` : '<span class="st8">準備中</span>';
    return `<div class="pl" style="--pc:${p.color}"><img src="${esc(avOf(p))}"><div><b>${p.host ? '<span class="crown">♛</span> ' : ""}${esc(p.name)}${p.id === myId ? "（你）" : ""}</b>
      <small>${p.host ? "房主" : "玩家"}</small></div>${status}</div>`;
  }).join("");
  const s = st.song;
  $("nsThumb").style.backgroundImage = s ? `url('${esc(s.thumbnail || "")}')` : "";
  $("nsTitle").textContent = s ? s.title : "房主還沒選歌";
  $("nsArtist").textContent = s ? s.artist || "" : "";
  const allReady = s && st.players.every(p => p.ready === s.id);
  const waiting = s ? st.players.filter(p => p.ready !== s.id).length : 0;
  $("nsReady").textContent = !s ? "" : allReady ? "大家都準備好了" : `等 ${waiting} 人下載歌曲…`;
  $("startBtn").disabled = !s || !allReady || st.phase === "playing";
  $("waitTxt").textContent = st.phase === "playing" ? "唱歌中…" : s ? "等房主開始…" : "等房主選歌…";
  $("reqs").innerHTML = (st.requests || []).map(r => `<div class="req"><span>${esc(r.q)} <small>— ${esc(r.by)} 想唱（用 start.bat 加歌後再匯入）</small></span>
    <button data-rq="${r.id}" title="知道了">✓</button></div>`).join("");
  for (const b of $$("[data-rq]")) b.onclick = () => Net.answerRequest(+b.dataset.rq);
  renderPick();
}
function renderPick() {
  if (!Net.isHost) return;
  const cur = roomState?.song?.id;
  $("pickList").innerHTML = songs.length ? songs.map(s => `<div class="pk${s.id === cur ? " on" : ""}" data-pick="${esc(s.id)}">
    <div style="background-image:url('${esc(s.thumbnail || "")}')"></div><b>${esc(s.title)}</b></div>`).join("")
    : '<p class="empty" style="display:block">你的歌單是空的，先回首頁匯入歌曲。</p>';
  for (const b of $$("[data-pick]")) b.onclick = () => Net.select(b.dataset.pick);
}
$("startBtn").onclick = () => Net.start();
$("reqForm").onsubmit = e => {
  e.preventDefault();
  const inp = $("reqForm").querySelector("input"), q = inp.value.trim(); if (!q) return;
  inp.value = ""; Net.request(q);
  inp.placeholder = "已送出給房主～";
};
const inviteUrl = () => location.origin + location.pathname + "?join=" + Net.code;
$("copyLink").onclick = async () => {
  const url = inviteUrl();
  if (navigator.share && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({ title: "來唱歌！", url }); return; } catch (e) {} }
  navigator.clipboard.writeText(url).then(() => { $("copyLink").textContent = "已複製 ✓ 貼給朋友就好"; setTimeout(() => $("copyLink").textContent = "複製邀請連結", 2500); });
};

/* ---------- invite link landing: connect first, one tap to enter ---------- */
let joinAvatar = null;
async function showJoinScreen(code) {
  show("joinScr");
  $("jName").value = profile.name || "";
  $("jAv").src = avOf(profile);
  $("joinScr").style.setProperty("--pc", profile.color);
  $("jGo").disabled = true;
  try { await Net.join(code, false); }
  catch (e) { $("jHostName").textContent = "找不到這個房間"; $("jSong").textContent = "房主可能已經關掉了，請他再傳一次連結"; return; }
}
function onPreview(m) {
  if (!$("joinScr").classList.contains("on")) return;
  $("jHostAv").src = avOf(m);
  $("jHostAv").parentElement.style.setProperty("--hc", m.color);
  $("jHostName").textContent = `${m.name} 的房間`;
  $("jSong").textContent = m.full ? "房間滿了（最多 6 人）" : (m.song ? `現在這首：${m.song}` : "房主還在選歌") + `・房裡 ${m.count} 人`;
  $("jGo").disabled = !!m.full;
  if (!$("jName").value) $("jName").focus();
}
$("jFile").onchange = e => readAvatar(e.target.files[0], d => { profile.avatar = d; $("jAv").src = d; });
$("jGo").onclick = async () => {
  profile.name = $("jName").value.trim() || "玩家" + Math.floor(Math.random() * 90 + 10);
  saveProfile(); renderMe();
  $("jGo").disabled = true; $("jGo").textContent = "進房中…";
  await ensureAudio().catch(e => toast("麥克風沒開，你還是可以看大家唱"));
  document.body.classList.add("online", "guest");
  $("roomCode").textContent = Net.code;
  $("netStatus").textContent = "已連線";
  show("room");
  Net.enter();
  history.replaceState(null, "", location.pathname);
};
$("jName").onkeydown = e => { if (e.key === "Enter" && !$("jGo").disabled) $("jGo").click(); };

async function prepRoom() {
  if (!profile.name) await openProfile();
  await ensureAudio().catch(e => toast("麥克風沒開：" + e.message));
  document.body.classList.add("online");
}
$("btnHost").onclick = async () => {
  await prepRoom();
  document.body.classList.remove("guest");
  $("netStatus").textContent = "開房中…";
  show("room");
  try { await Net.host(); $("netStatus").textContent = "房間開好了，把代碼給朋友"; }
  catch (e) { toast(e.message || "開房失敗"); document.body.classList.remove("online"); show("lib"); }
};
$("joinForm").onsubmit = async e => {
  e.preventDefault();
  const code = $("joinCode").value.replace(/\D/g, "");
  if (code.length !== 6) { toast("代碼是 6 位數字"); return; }
  await prepRoom();
  document.body.classList.add("guest");
  $("roomCode").textContent = code;
  $("netStatus").textContent = "連線中…";
  show("room");
  try { await Net.join(code); $("netStatus").textContent = "已連線"; }
  catch (err) { toast(err.message || "連不到房間"); Net.leave(); document.body.classList.remove("online", "guest"); show("lib"); }
};
$("roomBack").onclick = () => {
  Net.leave(); stopPlay();
  document.body.classList.remove("online", "guest");
  show("lib"); loadSongs();
};
addEventListener("beforeunload", e => { if (Net.isHost && Net.room && Net.room.players.size > 1) { e.preventDefault(); e.returnValue = ""; } });

/* ====================================================== pitch detection (YIN) */
function yin(buf, sr) {
  const n = buf.length, half = n >> 1;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.008) return { f: 0, rms };
  const d = yin.d && yin.d.length === half ? yin.d : (yin.d = new Float32Array(half));
  const minTau = Math.floor(sr / 1100), maxTau = Math.min(half - 2, Math.floor(sr / 70));
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    for (let i = 0; i < half; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    d[tau] = s;
  }
  let run = 0; d[0] = 1;
  for (let tau = 1; tau <= maxTau; tau++) { run += d[tau]; d[tau] = d[tau] * tau / (run || 1); }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (d[t] < 0.2) { while (t + 1 <= maxTau && d[t + 1] < d[t]) t++; tau = t; break; }
  }
  if (tau < 0) return { f: 0, rms };
  const a = d[tau - 1], b = d[tau], c = d[tau + 1];
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
  return { f: sr / (tau + (isFinite(shift) ? shift : 0)), rms };
}
const toMidi = f => 69 + 12 * Math.log2(f / 440);

/* ====================================================== audio + game state */
let ac = null, micStream = null, analyser = null, timeBuf = null;
let song = null, chart = null, instBuf = null, vocBuf = null, mvUrl = null;
let srcInst = null, srcVoc = null, gainVoc = null, testSrc = null;
let startCtxTime = 0, offset = 0, playing = false, paused = false, ended = false, online = false;
let stats = null, trail = [], lastTarget = 60, outBuf = [], lastSend = 0;
let lineIdx = -1;

async function ensureAudio() {
  if (!ac) ac = new AudioContext({ latencyHint: "interactive" });
  if (ac.state === "suspended") await ac.resume();
  if (analyser) return;
  analyser = ac.createAnalyser();
  analyser.fftSize = 2048;
  timeBuf = new Float32Array(analyser.fftSize);
  const mute = ac.createGain(); mute.gain.value = 0;
  analyser.connect(mute).connect(ac.destination);
  if (!TEST) {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    ac.createMediaStreamSource(micStream).connect(analyser);
  }
}
async function blobBuf(id, name) {
  const b = await getFile(id, name);
  if (!b) throw new Error("歌曲檔案不見了：" + name);
  return await ac.decodeAudioData(await b.arrayBuffer());
}

async function loadSong(s) {
  song = s;
  $("bgimg").style.backgroundImage = s.thumbnail ? `url('${s.thumbnail}')` : "";
  $("sTitle").textContent = s.title;
  $("sArtist").textContent = s.artist || "";
  show("stage");
  $("countdown").textContent = "…";
  $("waitAll").classList.remove("on");
  $("stagePlayers").innerHTML = "";
  await ensureAudio();
  const meta = await DB.get("meta", s.id);
  [chart, instBuf, vocBuf] = await Promise.all([
    getFile(s.id, "chart.json").then(b => b.text()).then(JSON.parse),
    blobBuf(s.id, "inst.m4a"),
    meta.files["vocals.m4a"] ? blobBuf(s.id, "vocals.m4a") : Promise.resolve(null),
  ]);
  chart.notes = chart.notes.map(([t, d, p]) => ({ t, d, p, hits: new Uint8Array(Math.ceil(d / 0.02) + 1) }));
  const ps = chart.notes.map(n => n.p);
  chart.lo = Math.min(...ps) - 2; chart.hi = Math.max(...ps) + 2;
  if (chart.hi - chart.lo < 14) { const m = (chart.hi + chart.lo) / 2; chart.lo = m - 7; chart.hi = m + 7; }
  document.body.classList.toggle("ja", chart.lang === "ja");
  lineIdx = -1;
  await mvLoad(meta);
}

async function startSolo(s) {
  online = false;
  document.body.classList.remove("online");
  try { await loadSong(s); }
  catch (e) { $("countdown").textContent = ""; toast(e.message.includes("Permission") ? "需要麥克風權限才能唱歌" : e.message); return quit(); }
  begin(parseFloat(Q.get("from") || "0"));
}

async function startOnline(s, startAt) {
  online = true;
  stopPlay();
  try { await loadSong(s); }
  catch (e) { $("countdown").textContent = ""; toast(e.message); show("room"); return; }
  resetStats();
  ended = false;
  for (const o of others.values()) o.trail = [];
  const from = parseFloat(Q.get("from") || "0");
  const wait = (startAt - hostNow()) / 1000;
  if (wait > 0) {
    const cd = setInterval(() => {
      const left = (startAt - hostNow()) / 1000;
      $("countdown").textContent = left > 0 ? Math.ceil(left) : "";
      if (left <= 0) clearInterval(cd);
    }, 100);
    playFrom(from, wait);
  } else {
    $("countdown").textContent = "";
    playFrom(from - wait);
  }
}

function resetStats() {
  stats = { total: 0, hit: 0, longs: new Map(), stab: [] };
  trail = []; outBuf = []; lineIdx = -1;
  for (const n of chart.notes) n.hits.fill(0);
}

function begin(from) {
  resetStats();
  ended = false;
  let c = TEST ? 0 : 3;
  $("countdown").textContent = c || "";
  const tick = () => {
    if (c > 0) { $("countdown").textContent = c--; setTimeout(tick, 700); }
    else { $("countdown").textContent = ""; playFrom(from); }
  };
  tick();
}

function playFrom(t, delay = 0.05) {
  stopSources();
  srcInst = ac.createBufferSource(); srcInst.buffer = instBuf; srcInst.connect(ac.destination);
  const at = ac.currentTime + delay;
  srcInst.start(at, t);
  if (vocBuf) {
    srcVoc = ac.createBufferSource(); srcVoc.buffer = vocBuf;
    gainVoc = ac.createGain(); gainVoc.gain.value = TEST ? 0 : $("guideVol").value / 100;
    srcVoc.connect(gainVoc).connect(ac.destination);
    srcVoc.start(at, t);
    if (TEST) { testSrc = ac.createBufferSource(); testSrc.buffer = vocBuf; testSrc.connect(analyser); testSrc.start(at, t); }
  }
  startCtxTime = at; offset = t; playing = true; paused = false;
  srcInst.onended = () => { if (playing && !paused) finish(); };
  mvPlay(delay);
}
function stopSources() {
  for (const s of [srcInst, srcVoc, testSrc]) { if (s) s.onended = null; try { s && s.stop(); } catch (e) {} }
  srcInst = srcVoc = testSrc = null;
}
function stopPlay() { playing = false; paused = false; stopSources(); mvPause(); $("pauseBox").classList.remove("on"); }
const songTime = () => playing ? offset + (ac.currentTime - startCtxTime) : offset;

$("guideVol").oninput = e => { if (gainVoc) gainVoc.gain.value = e.target.value / 100; };
function pause() {
  if (online || !playing || ended) return;
  offset = songTime(); playing = false; paused = true; stopSources(); mvPause();
  $("pauseBox").classList.add("on");
}
function resume() { $("pauseBox").classList.remove("on"); playFrom(offset); }
function quit() {
  stopPlay();
  $("bgimg").style.backgroundImage = "";
  if (online) {
    if (Net.isHost) Net.stop();
    show("room");
  } else { show("lib"); loadSongs(); }
}
$("btnPause").onclick = pause;
$("btnResume").onclick = resume;
$("btnRestart").onclick = () => { $("pauseBox").classList.remove("on"); stopPlay(); begin(0); };
$("btnQuit").onclick = $("btnExit").onclick = quit;
addEventListener("keydown", e => {
  if (!$("stage").classList.contains("on") || online) return;
  if (e.code === "Space") { e.preventDefault(); paused ? resume() : pause(); }
  if (e.code === "Escape") paused ? quit() : pause();
});

/* ====================================================== MV (local blob, muted, synced to the audio clock) */
let mvMode = localStorage.getItem("ks_mv") || "big", mvBlocked = true;
const mvEl = $("mvVideo");
function applyMvMode() {
  const el = $("mv");
  el.classList.toggle("pip", mvMode === "small");
  el.classList.toggle("off", mvMode === "off");
  el.classList.toggle("blocked", mvBlocked);
  $("togMv").classList.toggle("on", mvMode !== "off");
}
$("togMv").onclick = () => {
  mvMode = { big: "small", small: "off", off: "big" }[mvMode];
  localStorage.setItem("ks_mv", mvMode); applyMvMode();
};
mvEl.onerror = () => { mvBlocked = true; applyMvMode(); };
async function mvLoad(meta) {
  if (mvUrl) { URL.revokeObjectURL(mvUrl); mvUrl = null; }
  const blob = meta.video ? await getFile(meta.id, meta.video) : null;
  mvBlocked = !blob;
  if (blob) { mvUrl = URL.createObjectURL(blob); mvEl.src = mvUrl; mvEl.load(); }
  else mvEl.removeAttribute("src");
  applyMvMode();
}
function mvPlay(delay) {
  if (mvBlocked) return;
  setTimeout(() => { if (!playing) return; mvEl.currentTime = Math.max(0, songTime()); mvEl.play().catch(() => {}); }, Math.max(0, delay) * 1000);
}
function mvPause() { try { mvEl.pause(); } catch (e) {} }
let lastMvSync = 0;
function mvSync(now) {
  if (mvBlocked || !playing || now < 0 || performance.now() - lastMvSync < 500) return;
  lastMvSync = performance.now();
  if (mvEl.paused && mvEl.readyState >= 2) mvEl.play().catch(() => {});
  if (now < mvEl.duration && Math.abs(mvEl.currentTime - now) > 0.12) mvEl.currentTime = now + 0.03;
}

/* ====================================================== lyrics: furigana / romaji */
let showFuri = localStorage.getItem("ks_furi") !== "0", showRoma = localStorage.getItem("ks_roma") === "1";
function applyLyricToggles() {
  $("togFuri").classList.toggle("on", showFuri);
  $("togRoma").classList.toggle("on", showRoma);
  lineIdx = -1;
}
$("togFuri").onclick = () => { showFuri = !showFuri; localStorage.setItem("ks_furi", showFuri ? 1 : 0); applyLyricToggles(); };
$("togRoma").onclick = () => { showRoma = !showRoma; localStorage.setItem("ks_roma", showRoma ? 1 : 0); applyLyricToggles(); };
applyLyricToggles();

const kata2hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const hasKanji = s => /[㐀-鿿々]/.test(s);
function segRuby(orig, hira) {
  if (!hasKanji(orig) || !hira || kata2hira(orig) === hira) return esc(orig);
  const o = kata2hira(orig);
  let a = 0, b = 0;
  while (a < o.length - 1 && a < hira.length - 1 && o[a] === hira[a] && !hasKanji(orig[a])) a++;
  while (b < o.length - a - 1 && b < hira.length - a - 1 && o[o.length - 1 - b] === hira[hira.length - 1 - b] && !hasKanji(orig[orig.length - 1 - b])) b++;
  const core = orig.slice(a, orig.length - b), rd = hira.slice(a, hira.length - b);
  return esc(orig.slice(0, a)) + `<ruby>${esc(core)}<rt>${esc(rd)}</rt></ruby>` + esc(orig.slice(orig.length - b));
}
function lineHTML(l) {
  if (!l) return "";
  if (showFuri && l.k) return l.k.map(([o, h]) => segRuby(o, h)).join("");
  return esc(l.t);
}
const romaOf = l => l && l.k ? l.k.map(s => s[2]).filter(x => x && x.trim()).join(" ") : "";

/* ====================================================== judging */
const LAT = () => TEST ? 0.045 : 0.09 + (ac.outputLatency || 0) + (ac.baseLatency || 0);
function noteAt(t) {
  const ns = chart.notes;
  let lo = 0, hi = ns.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (ns[m].t + ns[m].d < t) lo = m + 1; else if (ns[m].t > t) hi = m - 1; else return ns[m];
  }
  return null;
}
const fold = (u, ref) => ref + ((((u - ref + 6) % 12) + 12) % 12) - 6;

let lastFrame = 0, silentFor = 0;
function judge(now, dt) {
  analyser.getFloatTimeDomainData(timeBuf);
  const { f, rms } = yin(timeBuf, ac.sampleRate);
  const te = now - LAT();
  const note = noteAt(te);
  if (note) lastTarget = note.p;
  let shown = null, ok = false;
  if (f > 0) { shown = fold(toMidi(f) + TEST_SHIFT, note ? note.p : lastTarget); silentFor = 0; }
  else silentFor += dt;
  if (note && te - note.t >= 0.06) {
    stats.total += dt;
    if (shown !== null) {
      const diff = Math.abs(shown - note.p);
      if (diff <= 0.6) { stats.hit += dt; ok = true; note.hits[Math.floor((te - note.t) / 0.02)] = 1; }
      else if (diff <= 1.0) stats.hit += dt * 0.35;
      if (note.d >= 0.6 && diff <= 1.5) stats.stab.push(shown - note.p);
    }
    if (note.d >= 0.8) {
      const L = stats.longs.get(note) || { tot: 0, hit: 0 };
      L.tot += dt; if (ok) L.hit += dt;
      stats.longs.set(note, L);
    }
  } else if (note && shown !== null && Math.abs(shown - note.p) <= 0.6) ok = true;
  trail.push({ t: te, p: shown, ok });
  while (trail.length && trail[0].t < te - 2) trail.shift();
  if (online) {
    outBuf.push([+te.toFixed(3), shown === null ? null : +shown.toFixed(2), ok ? 1 : 0]);
    if (performance.now() - lastSend > 100) {
      lastSend = performance.now();
      Net.sendPitch(outBuf, stats.total ? +(100 * stats.hit / stats.total).toFixed(1) : null);
      outBuf = [];
    }
  }
  $("micWarn").style.display = !TEST && silentFor > 8 && rms < 0.003 ? "block" : "none";
}

function computeScore() {
  const acc = stats.total ? stats.hit / stats.total : 0;
  let sd = 0.5;
  if (stats.stab.length > 10) {
    const m = stats.stab.reduce((a, b) => a + b, 0) / stats.stab.length;
    sd = Math.sqrt(stats.stab.reduce((a, b) => a + (b - m) ** 2, 0) / stats.stab.length);
  }
  const stab = Math.max(0, Math.min(1, 1 - (sd - 0.12) / 0.45));
  let lt = 0, lh = 0;
  for (const L of stats.longs.values()) { lt += L.tot; lh += L.hit; }
  const longR = lt ? lh / lt : acc;
  const score = Math.min(100, 52 + 42 * Math.min(1, acc / 0.9) + 3.5 * stab + 2.5 * Math.min(1, longR / 0.95));
  return { acc, stab, longR, score };
}

/* ====================================================== render */
const cv = $("lane"), g = cv.getContext("2d");
function resize() {
  const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize);
function rr(x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function drawTrail(tr, color, xOf, yOf, width, mine) {
  g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round";
  for (let i = 1; i < tr.length; i++) {
    const a = tr[i - 1], b = tr[i];
    if (a.p === null || b.p === null || Math.abs(a.p - b.p) > 3 || b.t - a.t > 0.25) continue;
    g.globalAlpha = b.ok ? 1 : (mine ? 0.5 : 0.4);
    g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = b.ok ? 12 : 0;
    g.beginPath(); g.moveTo(xOf(a.t), yOf(a.p)); g.lineTo(xOf(b.t), yOf(b.p)); g.stroke();
  }
  g.globalAlpha = 1; g.shadowBlur = 0;
}
function drawAvatar(img, color, x, y, r, ok) {
  g.save();
  g.shadowColor = color; g.shadowBlur = ok ? 22 : 8;
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.fill();
  g.shadowBlur = 0;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
  if (img && img.complete && img.naturalWidth) g.drawImage(img, x - r, y - r, r * 2, r * 2);
  else { g.fillStyle = "#2a2050"; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.restore();
}
const myImg = () => imgFor(avOf(profile));

function drawLane(now) {
  const W = cv.clientWidth, H = cv.clientHeight;
  g.clearRect(0, 0, W, H);
  const top = 30, bot = H - 26, px = W * 0.22, pps = (W - px) / 4.2;
  const rows = chart.hi - chart.lo, rowH = (bot - top) / rows;
  const yOf = p => bot - (Math.max(chart.lo, Math.min(chart.hi, p)) - chart.lo) * rowH;
  const te = now - LAT();
  const xOf = t => px + (t - te) * pps;
  for (let p = Math.ceil(chart.lo); p <= chart.hi; p++) {
    g.fillStyle = p % 12 === 0 ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.035)";
    g.fillRect(0, yOf(p) - 0.5, W, 1);
  }
  g.fillStyle = "rgba(255,255,255,.04)";
  for (let s = Math.ceil(te - 2); s < te + 5; s++) g.fillRect(xOf(s), top, 1, bot - top);

  const bh = Math.max(10, Math.min(26, rowH * 0.92));
  for (const n of chart.notes) {
    const x0 = xOf(n.t), x1 = xOf(n.t + n.d);
    if (x1 < -10) continue;
    if (x0 > W + 10) break;
    const y = yOf(n.p) - bh / 2, past = n.t + n.d < te;
    rr(x0, y, x1 - x0, bh, bh / 2);
    g.fillStyle = past ? "rgba(120,110,170,.28)" : "rgba(160,190,255,.22)"; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = past ? "rgba(255,255,255,.18)" : "rgba(200,220,255,.75)"; g.stroke();
    g.save(); rr(x0, y, x1 - x0, bh, bh / 2); g.clip();
    g.fillStyle = "#ffc94a"; g.shadowColor = "#ff9d2e"; g.shadowBlur = 14;
    let i = 0;
    while (i < n.hits.length) {
      if (!n.hits[i]) { i++; continue; }
      let j = i; while (j < n.hits.length && n.hits[j]) j++;
      g.fillRect(xOf(n.t + i * 0.02), y, (j - i) * 0.02 * pps + 1, bh);
      i = j;
    }
    g.restore();
  }
  for (const o of others.values()) drawTrail(o.trail, o.color, xOf, yOf, 3, false);
  drawTrail(trail, profile.color, xOf, yOf, 4.5, true);

  const grd = g.createLinearGradient(0, top, 0, bot);
  grd.addColorStop(0, "rgba(255,255,255,0)"); grd.addColorStop(.5, "rgba(255,255,255,.75)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(px - 1, top - 10, 2, bot - top + 20);
  for (const o of others.values()) {
    const l = o.trail[o.trail.length - 1];
    if (l && l.p !== null && te - l.t < 0.6) drawAvatar(o.img, o.color, xOf(l.t), yOf(l.p), 14, l.ok);
  }
  const last = trail[trail.length - 1];
  if (last && last.p !== null) {
    drawAvatar(myImg(), profile.color, px, yOf(last.p), 18, last.ok);
    if (last.ok) { g.fillStyle = "rgba(255,201,74,.3)"; g.beginPath(); g.arc(px, yOf(last.p), 26 + Math.random() * 6, 0, 7); g.fill(); }
  }
}

function drawLyrics(now) {
  const L = chart.lyrics;
  if (!L || !L.length) return;
  const t = now - LAT() + 0.25;
  let i = L.findIndex(l => t < l.e);
  if (i < 0) i = L.length;
  if (i !== lineIdx) {
    lineIdx = i;
    const cur = L[i], nxt = L[i + 1], h = lineHTML(cur);
    for (const el of $("lyCur").children) el.innerHTML = h;
    $("lyNext").innerHTML = lineHTML(nxt);
    $("lyRoma").textContent = showRoma ? romaOf(cur) : "";
  }
  const cur = L[i];
  let frac = 0;
  if (cur) {
    const tt = now - LAT();
    if (cur.w && cur.w.length) {
      let chars = 0;
      for (const w of cur.w) {
        const wl = w.w.trim().length;
        if (tt >= w.e) chars += wl;
        else if (tt > w.s) { chars += wl * (tt - w.s) / Math.max(0.05, w.e - w.s); break; }
        else break;
      }
      frac = Math.min(1, chars / Math.max(1, cur.w.reduce((a, w) => a + w.w.trim().length, 0)));
    } else frac = Math.max(0, Math.min(1, (tt - cur.s) / (cur.e - cur.s)));
  }
  $("lyCur").querySelector(".fill").style.clipPath = `inset(-1em ${100 - frac * 100}% -1em 0)`;
}

let lastPlayersDraw = 0;
function drawStagePlayers(ts) {
  if (!online || ts - lastPlayersDraw < 250) return;
  lastPlayersDraw = ts;
  const myAcc = stats.total ? (100 * stats.hit / stats.total).toFixed(1) : "--";
  const list = [{ name: profile.name, color: profile.color, av: avOf(profile), acc: myAcc }];
  for (const o of others.values()) list.push({ name: o.name, color: o.color, av: o.avatar, acc: o.acc == null ? "--" : o.acc.toFixed(1) });
  $("stagePlayers").innerHTML = list.map(p => `<div class="sp" style="--pc:${p.color}"><img src="${esc(p.av)}"><b>${esc(p.name)}</b><i>${p.acc}</i></div>`).join("");
}

function loop(ts) {
  requestAnimationFrame(loop);
  if (!$("stage").classList.contains("on") || !chart || !stats || !instBuf) return;
  const dt = Math.min(0.05, (ts - lastFrame) / 1000 || 0.016);
  lastFrame = ts;
  const now = songTime();
  if (playing && ac.currentTime >= startCtxTime) {
    judge(now, dt);
    const to = parseFloat(Q.get("to") || "0");
    if (to && now >= to) finish();
  }
  if (cv.width !== Math.round(cv.clientWidth * (devicePixelRatio || 1))) resize();
  drawLane(now);
  drawLyrics(now);
  mvSync(now);
  drawStagePlayers(ts);
  $("prog").style.width = (100 * Math.max(0, now) / instBuf.duration) + "%";
  const acc = stats.total ? 100 * stats.hit / stats.total : null;
  $("liveAcc").innerHTML = (acc === null ? "--.-" : acc.toFixed(1)) + "<i>%</i>";
}
requestAnimationFrame(loop);

/* ====================================================== results */
function finish() {
  if (ended) return;
  ended = true; playing = false; stopSources(); mvPause();
  const r = computeScore();
  const res = { score: +r.score.toFixed(3), acc: +r.acc.toFixed(4), stab: +r.stab.toFixed(4), long: +r.longR.toFixed(4) };
  console.log("RESULT", JSON.stringify({ id: song.id, ...res, test: TEST, shift: TEST_SHIFT }));
  let best = false;
  if (!TEST) {
    const bests = JSON.parse(localStorage.getItem("ks_best") || "{}");
    if (res.score > (bests[song.id] || 0)) { bests[song.id] = res.score; localStorage.setItem("ks_best", JSON.stringify(bests)); best = true; }
  }
  if (online) {
    Net.sendResult(res);
    if (roomState?.phase !== "results") $("waitAll").classList.add("on");
    return;
  }
  showResult(r, best);
}

function showResult(r, best) {
  show("result");
  $("rTitle").textContent = song.title;
  $("rBest").style.display = best ? "block" : "none";
  for (const [k, v] of [["Acc", r.acc], ["Stab", r.stab], ["Long", r.longR]]) {
    $("b" + k).style.width = "0";
    $("v" + k).textContent = (v * 100).toFixed(1) + "%";
    setTimeout(() => $("b" + k).style.width = (v * 100) + "%", 80);
  }
  const s = r.score;
  $("rComment").textContent = s >= 95 ? "完美！可以去上節目了" : s >= 90 ? "很穩，幾乎都在音上" : s >= 85 ? "不錯！長音再撐住一點" :
    s >= 75 ? "有幾段跑掉了，看金色條對準看看" : "先開導唱跟著唱，抓抓音準";
  countUp($("rScore"), s);
}
function countUp(el, s) {
  const t0 = performance.now();
  const anim = now => {
    const k = Math.min(1, (now - t0) / 1800), e = 1 - Math.pow(1 - k, 3);
    el.textContent = (s * e).toFixed(3);
    if (k < 1) requestAnimationFrame(anim);
  };
  requestAnimationFrame(anim);
}
$("rAgain").onclick = () => { show("stage"); begin(0); };
$("rBack").onclick = quit;

const CROWN = `<svg class="crown" viewBox="0 0 40 28"><path d="M3 24L1 6l11 8 8-12 8 12 11-8-2 18z" fill="#ffc94a" stroke="#fff3c4" stroke-width="1.5"/></svg>`;
function showPodium(st) {
  $("waitAll").classList.remove("on");
  show("podium");
  $("podTitle").textContent = st.song ? st.song.title : "";
  const R = st.results || [];
  $("podSteps").innerHTML = [1, 0, 2].filter(i => R[i]).map(i => {
    const p = R[i];
    return `<div class="st r${i + 1}" style="--pc:${p.color}">${i === 0 ? CROWN : ""}<img src="${esc(avOf(p))}">
      <b>${esc(p.name)}</b><div class="sc" data-sc="${p.score}">0.000</div><div class="ped">${i + 1}</div></div>`;
  }).join("");
  $("podRest").innerHTML = R.slice(3).map((p, k) => `<div style="--pc:${p.color}"><img src="${esc(avOf(p))}"><span>${k + 4}. ${esc(p.name)}</span><b>${p.score.toFixed(3)}</b></div>`).join("");
  const els = [...$$(".st")];
  ["r3", "r2", "r1"].map(c => els.find(e => e.classList.contains(c))).filter(Boolean)
    .forEach((e, k) => setTimeout(() => { e.classList.add("in"); countUp(e.querySelector(".sc"), +e.querySelector(".sc").dataset.sc); }, 300 + k * 900));
}
$("podBack").onclick = () => show("room");

/* ====================================================== boot */
(async function boot() {
  if (Q.get("name")) { profile.name = Q.get("name"); if (Q.get("color")) profile.color = Q.get("color"); }
  renderMe();
  show("lib");
  await loadSongs();
  const jc = (Q.get("join") || "").replace(/\D/g, "").slice(0, 6);
  if (jc.length === 6) showJoinScreen(jc);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  engineProbe();
  setInterval(() => { if ($("lib").classList.contains("on")) engineProbe(); }, 8000);
  if (TEST && Q.get("id") && !Q.get("join") && !Q.get("hosttest")) {
    const s = songs.find(x => x.id === Q.get("id")) || songs[0];
    if (s) startSolo(s);
  }
})();
