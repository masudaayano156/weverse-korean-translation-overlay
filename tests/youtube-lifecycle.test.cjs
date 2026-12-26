"use strict";

// Exercise the complete content script + page hook with a shared event bus,
// stubbed extension APIs and local data. No actual media or network requests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("../core.js");
const read = (file) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const official = "UCEz-AFAg3EUKsxraad1puQA";
const id = "csLive12345", second = "csVod012345";
const start = Date.parse("2026-12-26T20:00:00+09:00");
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise(resolve => setImmediate(resolve)); };
const settingsKey = "weverseKoreanOverlaySettingsV1";
const consentKey = "weverseOverlayPrivacyConsentV1";
function response(videoId, mode = "live", channelId = official) {
  return {
    videoDetails: { videoId, title: "CUTIE STREET クリスマス特番", channelId,
      isLiveContent: mode !== "mv", isLive: mode === "live", isUpcoming: mode === "waiting" },
    microformat: { playerMicroformatRenderer: {
      ownerProfileUrl: "https://www.youtube.com/@CUTIE_STREET_fan",
      liveBroadcastDetails: mode === "mv" ? undefined : {
        isLiveNow: mode === "live", startTimestamp: new Date(start).toISOString(),
        endTimestamp: mode === "vod" ? new Date(start + 3600000).toISOString() : undefined
      }
    } }
  };
}
function boot({ route = "/@CUTIE_STREET/live", enabled = true, granted = true, socket = false } = {}) {
  const location = new URL(route, "https://www.youtube.com");
  const nodes = new Map(), calls = [], posts = [], timers = new Map(), captions = [];
  let storage, toggle, payload = null, current = null, pending, reads = 0, seq = 0;
  class Target {
    constructor() { this.events = new Map(); }
    addEventListener(name, fn) {
      if (!this.events.has(name)) this.events.set(name, new Set());
      this.events.get(name).add(fn);
    }
    removeEventListener(name, fn) { this.events.get(name)?.delete(fn); }
    emit(name, e = {}) { for (const fn of this.events.get(name) || []) fn(e); }
  }
  class Element extends Target {
    constructor() {
      super();
      this.style = { setProperty(k,v) { this[k] = v; } };
      this.children = [];
      this.classList = new Set();
      this.classList.toggle = (name,on) => on ? this.classList.add(name) : this.classList.delete(name);
      this.classList.remove = this.classList.delete.bind(this.classList);
      this.classList.contains = this.classList.has.bind(this.classList);
      this.scrollHeight = this.scrollTop = this.clientHeight = 0;
      this.isConnected = true;
      this.dataset = {};
    }
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
    prepend(child) { this.children.unshift(child); }
    remove() {
      const list = this.parentNode?.children;
      if (list && list.includes(this)) list.splice(list.indexOf(this), 1);
      this.parentNode = null;
    }
    insertBefore(child, next) {
      child.remove();
      child.parentNode = this;
      this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, child);
    }
    setAttribute(k, v) { this[k] = v; }
    getAttribute(k) { return this[k] || null; }
    replaceChildren() { this.children = []; }
    getBoundingClientRect() { return { left: 32, top: 12, width: 900, height: 500, right: 932, bottom: 512 }; }
    attachShadow() { return { querySelectorAll: () => [], getElementById(key) {
      if (!nodes.has(key)) nodes.set(key, new Element());
      return nodes.get(key);
    } }; }
    matches(sel) { return sel.includes("ad-showing") && this.classList.has("ad-showing"); }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    focus() {}
  }
  const window = new Target(), document = new Target();
  const player = new Element(), watch = new Element(), video = new Element();
  Object.assign(video, { currentTime: 1, duration: 3600, paused: false, readyState: 4, closest: () => player });
  player.getPlayerResponse = () => { reads++; return payload; };
  player.querySelectorAll = sel => sel === "video" && current && !payload?.videoDetails?.isUpcoming ? [video] : [];
  Object.assign(document, {
    documentElement: new Element(), readyState: "complete", visibilityState: "visible",
    createElement: () => new Element(), createDocumentFragment: () => new Element(),
    querySelector: sel => sel.includes("ytd-watch-flexy") && current ? watch : null,
    querySelectorAll: sel => sel === "video" && current && payload?.videoDetails?.isUpcoming !== true ? [video] : [],
    getElementById: key => key === "movie_player" ? player : null
  });
  Object.assign(window, { top: window, location, innerWidth: 1400, innerHeight: 800,
    getComputedStyle: () => ({ display: "block", opacity: "1", visibility: "visible" }),
    postMessage(data) {
      posts.push(data);
      queueMicrotask(() => window.emit("message", { source: window, origin: location.origin, data }));
    }
  });
  const rooms = [{ _id: "ytgroup0000000001", live: true, title: "261226_유튜브 크리스마스", startedAt: start }];
  const subscriptions = new Map();
  class Client {
    connectionState() { return { isWebSocketConnected: true }; }
    onUpdate(name, args, receive) {
      subscriptions.set(name, receive);
      queueMicrotask(() => {
        if (subscriptions.get(name) === receive) receive(name === "sessions:list" ? rooms : []);
      });
      return () => subscriptions.delete(name);
    }
    close() { subscriptions.clear(); }
  }
  const local = { [consentKey]: granted ? 1 : 0 };
  const sync = { [settingsKey]: core.normalizeSettings({ youtubeEnabled: enabled }) };
  function area(record) {
    return {
      get(keys, done) { done(Object.fromEntries(keys.filter(k => k in record).map(k => [k, record[k]]))); },
      set(patch, done) { Object.assign(record, structuredClone(patch)); done?.(); }
    };
  }
  const chrome = {
    runtime: {
      getURL: p => p, onMessage: { addListener(fn) { toggle = fn; } },
      sendMessage(request, done) {
        calls.push(request);
        if (request.path === "sessions:list" && pending) { pending.push(done); return; }
        done({ok: true, value: request.path === "sessions:list" ? rooms : captions});
      }
    },
    storage: { local: area(local), sync: area(sync), onChanged: { addListener(fn) { storage = fn; } } }
  };
  class XMLHttpRequest extends Target { open() {} send() {} }
  const globals = { window, document, location, URL, URLSearchParams, XMLHttpRequest, Element, chrome,
    convex: socket ? { ConvexClient: Client } : undefined,
    crypto: require("node:crypto").webcrypto, console, WeverseTranslationOverlayCore: core,
    setInterval(fn, ms) { timers.set(ms, fn); return ++seq; },
    clearInterval() {}, clearTimeout() {}, setTimeout() { return ++seq; },
    requestAnimationFrame() { return ++seq; }, cancelAnimationFrame() {}
  };
  vm.runInNewContext(read("youtube-page-hook.js"), { ...globals });
  vm.runInNewContext(read("content.js"), { ...globals });
  const navigate = (url, next) => {
    location.href = new URL(url, location.origin).href;
    payload = next;
    current = payload?.videoDetails?.videoId;
    watch["video-id"] = current;
    window.emit("yt-navigate-finish");
  };
  return {
    nodes, calls, posts, navigate, rooms, player, video, sync, location, captions, local, subscriptions,
    tick() { timers.get(1300)(); },
    update(value) { payload = value; window.emit("yt-player-updated"); },
    toolbar() { toggle({ type: "toggle-cutiestreet-overlay" }); },
    enable(value) {
      sync[settingsKey] = { ...sync[settingsKey], youtubeEnabled: value };
      storage({ [settingsKey]: { newValue: sync[settingsKey] } }, "sync");
    },
    revoke() { storage({ [consentKey]: { newValue: undefined } }, "local"); },
    hold() { pending = []; },
    release() { const saved = pending; pending = null; for (const done of saved) done({ ok: true, value: rooms }); },
    reads() { return reads; }
  };
}

(async () => {
  const p = boot();
  await settle();
  assert.equal(p.nodes.get("panel").hidden, true);
  assert.equal(p.calls.length, 0);
  p.navigate("/@CUTIE_STREET/live", response(id, "waiting"));
  await settle();
  assert.equal(p.nodes.get("panel").hidden, false);
  assert.equal(p.nodes.get("session-title").textContent, p.rooms[0].title);
  const departures = () => p.calls.filter(c => c.type === "cutiestreet-presence-stop").length;
  const starts = () => p.calls.filter(c => c.type === "cutiestreet-presence-start").length;
  const first = starts();
  assert.equal(first, 0, "A scheduled broadcast cannot contribute live presence yet");
  assert.equal(p.nodes.get("live-label").textContent, "대기");
  assert.equal(p.nodes.get("reaction-bar").hidden, true);
  for (let i = 0; i < 5; i++) p.tick();
  await settle();
  assert.equal(starts(), first);
  assert.equal(departures(), 0);
  p.update(response(id));
  await settle();
  assert.equal(p.nodes.get("live-label").textContent, "LIVE");
  assert.equal(p.nodes.get("reaction-bar").hidden, false);
  assert.equal(starts(), 1);
  p.enable(false);
  await settle();
  assert.equal(p.nodes.get("panel").hidden, true);
  assert.equal(p.nodes.get("restore-button").hidden, true);
  assert.equal(departures(), 1);
  const before = p.reads(), previousCalls = p.calls.length;
  p.tick();
  p.update(response(id));
  await settle();
  assert.equal(p.reads(), before);
  assert.equal(p.calls.length, previousCalls);
  p.navigate("/watch?v=" + second, response(second, "live", "non-target"));
  p.toolbar();
  await settle();
  assert.equal(p.sync[settingsKey].youtubeEnabled, false);
  assert.equal(p.nodes.get("panel").hidden, true);
  p.navigate("/watch?v=" + id, response(id));
  p.toolbar();
  await settle();
  assert.equal(p.sync[settingsKey].youtubeEnabled, true);
  assert.equal(p.nodes.get("panel").hidden, false);
  assert.equal(starts(), 2);
  p.navigate("/watch?v=" + second, response(second, "mv"));
  await settle();
  assert.equal(p.nodes.get("panel").hidden, true);
  assert.equal(departures(), 2);
  p.rooms[0].live = false;
  p.captions.push(
    { _id: "first", text: "첫 자막", _creationTime: start + 9000 },
    { _id: "later", text: "다음 자막", _creationTime: start + 12000 }
  );
  p.navigate("/watch?v=" + id, response(id, "vod"));
  await settle();
  assert.equal(p.nodes.get("live-label").textContent, "다시보기");
  assert.equal(p.nodes.get("reaction-bar").hidden, true);
  assert.equal(starts(), 2);
  assert.equal(p.nodes.get("messages").children.length, 1);
  p.video.currentTime = 4;
  p.video.emit("timeupdate");
  assert.equal(p.nodes.get("messages").children.length, 2);
  p.player.classList.add("ad-showing");
  p.tick();
  await settle();
  assert.equal(p.nodes.get("messages").hidden, true);
  p.player.classList.remove("ad-showing");
  p.tick();
  await settle();
  assert.equal(p.nodes.get("messages").children.length, 2);
  p.nodes.get("sync-one-slower-button").emit("click");
  assert.equal(p.local.weverseReplaySyncAnchorsV3["youtube:video:" + id]?.offsetMs, -1000);
  p.navigate("/live/" + second, response(second, "vod"));
  await settle();
  assert.equal(p.nodes.get("subtitle-offset-value").textContent, "0.0초");
  p.navigate("/live/" + id, response(id, "vod"));
  await settle();
  assert.match(p.nodes.get("subtitle-offset-value").textContent, /-1.0초/);
  p.revoke();
  await settle();
  assert.equal(p.nodes.get("panel").hidden, true);
  const a = boot({ enabled: false });
  await settle();
  a.navigate("/watch?v=" + id, response(id));
  a.tick();
  await settle();
  assert.equal(a.reads(), 0);
  assert.equal(a.calls.length, 0);
  a.hold();
  a.enable(true);
  await settle();
  assert.ok(a.calls.some(c => c.path === "sessions:list"));
  a.enable(false);
  a.release();
  await settle();
  assert.equal(a.calls.filter(c => c.type === "cutiestreet-presence-start").length, 0);
  assert.equal(a.nodes.get("panel").hidden, true);
  const b = boot({ granted: false });
  await settle();
  b.navigate("/watch?v=" + id, response(id));
  b.tick();
  await settle();
  assert.equal(b.calls.length, 0);
  assert.equal(b.reads(), 0);
  const other = boot({route:"/watch?v=" + second});
  await settle();
  other.navigate("/watch?v=" + second, response(second, "live", "another-channel"));
  await settle();
  assert.equal(other.calls.length, 0);
  assert.equal(other.nodes.get("panel").hidden, true);
  assert.equal(other.posts.some(item => item.title), false);
  const noTime = boot();
  await settle();
  const partial = response(id);
  partial.videoDetails.title = "2026.12.26 단체 생방송";
  delete partial.microformat;
  noTime.navigate("/watch?v=" + id, partial);
  await settle();
  assert.equal(noTime.nodes.get("session-title").textContent, noTime.rooms[0].title);
  noTime.update({videoDetails:{videoId:id, isLiveContent:true}});
  await settle();
  assert.equal(noTime.nodes.get("live-label").textContent, "LIVE");
  const check = noTime.nodes.get("youtube-enabled");
  check.checked = false;
  check.emit("change", { isTrusted: true });
  await settle();
  assert.equal(noTime.sync[settingsKey].youtubeEnabled, false);
  assert.equal(noTime.nodes.get("panel").hidden, true);
  assert.equal(noTime.nodes.get("restore-button").hidden, true);
  const ws = boot({ socket: true });
  await settle();
  ws.navigate("/watch?v=" + id, response(id));
  await settle();
  assert.equal(ws.subscriptions.size, 3);
  const oldMessages = ws.subscriptions.get("messages:list");
  const late = [{ _id: "late", text: "이전 영상 자막", _creationTime: start }];
  ws.location.search = "?v=" + second;
  oldMessages(late);
  assert.equal(ws.nodes.get("messages").children.length, 0, "Stale WS before the next navigation tick");
  ws.navigate("/watch?v=" + second, response(second, "mv"));
  await settle();
  assert.equal(ws.subscriptions.size, 0);
  ws.navigate("/watch?v=" + id, response(id));
  await settle();
  assert.equal(ws.subscriptions.size, 3);
  const pending = ws.subscriptions.get("sessions:list");
  ws.enable(false);
  pending(ws.rooms);
  await settle();
  assert.equal(ws.subscriptions.size, 0);
  assert.equal(ws.nodes.get("panel").hidden, true);
  assert.equal(ws.calls.at(-1).type, "cutiestreet-presence-stop");
  console.log("YouTube lifecycle: full startup, waiting/live/replay, SPA, opt-out, late response and consent passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
