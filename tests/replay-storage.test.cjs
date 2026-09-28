"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("../core.js");
const source = fs.readFileSync(path.join(__dirname, "../content.js"), "utf8");
const CURRENT = "weverseReplaySyncAnchorsV3", LEGACY = "weverseReplaySyncAnchorsV2";
const live = "/kawaii_lab/live/1-100", media = "/kawaii_lab/media/1-100";
const key = "weverse:post:1-100", otherKey = "weverse:post:3-100";
const start = Date.UTC(2026, 8, 26, 12);
const anchor = { clockVersion: 4, sessionId: "kanasession000001", messageId: "line1",
  messageText: "기준 번역", baseTimestamp: start, offsetMs: 5000, videoTime: 10, calibratedAt: 1000 };
function section(a, b) {
  const from = source.indexOf(a), to = source.indexOf(b, from + a.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
function harness(initial = {}) {
  const stored = structuredClone(initial), writes = [], pending = [];
  const location = { origin: "https://weverse.io", pathname: live };
  const state = { replayAnchors: {}, replayAnchorsRevision: 0, replayAnchorsReady: true, privacyConsentRevision: 0,
    selectedSession: { _id: anchor.sessionId, startedAt: start + 10000 },
    broadcastInfo: { onAirStartAt: start, exactOnAirStart: true }, messages: [] };
  let delayRead = false, storageListener;
  const ctx = vm.createContext({
    state, location, core, WEVERSE_ORIGIN: "https://weverse.io", REPLAY_CLOCK_VERSION: 4,
    REPLAY_OFFSET_LIMIT_MS: 600000, REPLAY_ANCHORS_KEY: CURRENT, LEGACY_REPLAY_ANCHORS_KEY: LEGACY,
    STORAGE_KEY: "settings", REACTION_CLIENT_ID_KEY: "identity", PRIVACY_CONSENT_KEY: "consent",
    POSITION_TICK_MS: 700, POLL_MS: 1300,
    chrome: { runtime: { lastError: null }, storage: {
      local: {
        get(keys, callback) {
          const result = Object.fromEntries(keys.filter(k => Object.hasOwn(stored, k)).map(k => [k, structuredClone(stored[k])]));
          if (delayRead) pending.push(() => callback(result)); else callback(result);
        },
        set(value) { writes.push(structuredClone(value)); Object.assign(stored, structuredClone(value)); }
      },
      onChanged: { addListener(listener) { storageListener = listener; } }
    } },
    isReplayTranslationMode: () => true, isAdPlaying: () => false,
    findVideoElement: () => ({ currentTime: 10 }),
    dom: { replayAnchorSelect: { value: "line1" } },
    renderReplaySyncControls() {}, syncMessagesToPlayback() {}, setStatus() {},
    subtitleOffsetLabel: String, formatPlaybackTime: String,
    ensureHostParent() {}, bindUiEvents() {},
    readStoredSettings: async () => core.DEFAULT_SETTINGS,
    readReactionClientId: async () => "", readPrivacyConsent: async () => false,
    notifyPageHookPrivacyConsent() {}, requestHookedTiming() {},
    persistSettingsNow() {}, applySettingsToUi() {}, renderSessions() {},
    requestPlacement() {}, handleRouteOrVisibilityTick() {},
    window: { addEventListener() {} }, document: { addEventListener() {} },
    setInterval() {}, isLiveRoute: () => false
  });
  vm.runInContext(section("  function broadcastRouteMatch(", "  function isInstagramPage("), ctx);
  vm.runInContext(section("  function replayAnchorsWritable(", "  function persistSettingsSoon("), ctx);
  vm.runInContext(section("  function currentReplaySyncRecord(", "  function renderReplayOffsetControls("), ctx);
  vm.runInContext(section("  function saveReplayAnchorFromSelection(", "  function setLiveDelayMs("), ctx);
  vm.runInContext(section("  chrome.storage.onChanged.addListener", "  async function initialize("), ctx);
  vm.runInContext(section("  async function initialize(", "  void initialize();"), ctx);
  return { ctx, state, stored, writes, location, pending,
    delayReads() { delayRead = true; },
    receive(value) { stored[CURRENT] = structuredClone(value); storageListener({ [CURRENT]: { newValue: value } }, "local"); }
  };
}

(async () => {
  const raw = { [live]: anchor, [media + "/"]: { ...anchor, offsetMs: 7000, calibratedAt: 2000 },
    "/kawaii_lab/live/3-100": { ...anchor, offsetMs: -3000 } };
  const h = harness({ [LEGACY]: raw });
  const backup = JSON.stringify(h.stored[LEGACY]);
  h.state.replayAnchors = await h.ctx.readReplayAnchors();
  h.ctx.persistReplayAnchors();
  assert.equal(JSON.stringify(h.stored[LEGACY]), backup, "Migration preserves the original V2 backup");
  assert.deepEqual(Object.keys(h.stored[CURRENT]).sort(), [key, otherKey].sort());
  for (const route of [live, live + "/", media, media + "/", "/community_alias/media/1-100"]) {
    h.location.pathname = route;
    assert.equal(h.ctx.currentReplayOffsetMs(), 7000);
    assert.equal(h.ctx.currentReplayAnchor().baseTimestamp, start);
  }
  h.location.pathname = "/kawaii_lab/live/3-100";
  assert.equal(h.ctx.currentReplayOffsetMs(), -3000, "The full broadcast ID stays isolated");
  h.location.pathname = live;
  h.state.selectedSession._id = "differenttranslation1";
  assert.equal(h.ctx.currentReplaySyncRecord(), null, "Never reuse calibration for a different translation room");
  h.state.selectedSession._id = anchor.sessionId;
  h.ctx.setReplayOffsetMs(5500);
  h.location.pathname = media + "/";
  assert.equal(h.ctx.currentReplayOffsetMs(), 5500);
  h.state.messages = [{ _id: "line1", text: "현재 기준 번역", _creationTime: start + 20000 }];
  h.ctx.saveReplayAnchorFromSelection();
  const expectedBase = start + 20000 - 10000 - 8000 - 5500;
  h.location.pathname = live;
  assert.equal(h.ctx.currentReplayAnchor().baseTimestamp, expectedBase);
  assert.equal(h.ctx.currentReplayAnchor().messageText, "현재 기준 번역");
  h.location.pathname = media;
  h.ctx.resetReplayAnchor();
  assert.equal(h.ctx.currentReplayOffsetMs(), 0);
  assert.equal(h.stored[CURRENT][key], undefined);
  assert.ok(h.stored[CURRENT][otherKey], "Reset affects only the current broadcast");
  h.state.replayAnchors = await h.ctx.readReplayAnchors();
  h.location.pathname = live + "/";
  assert.equal(h.ctx.currentReplayAnchor(), null, "A reset must not resurrect the legacy backup");
  assert.equal(JSON.stringify(h.stored[LEGACY]), backup);

  const empty = harness({ [CURRENT]: {}, [LEGACY]: raw });
  assert.equal(Object.keys(await empty.ctx.readReplayAnchors()).length, 0, "An empty current store is authoritative");
  const tieRecords = { [media]: { ...anchor, offsetMs: 1000 }, [live + "/"]: { ...anchor, offsetMs: 2000 },
    [key]: { ...anchor, offsetMs: 3000 } };
  for (const records of [tieRecords, Object.fromEntries(Object.entries(tieRecords).reverse())]) {
    assert.equal(h.ctx.normalizeReplayAnchors(records)[key].offsetMs, 3000, "Canonical record wins equal-time ties");
  }
  const aliases = { [media]: { ...anchor, offsetMs: 1000 }, [live]: { ...anchor, offsetMs: 2000 } };
  assert.equal(h.ctx.normalizeReplayAnchors(aliases)[key].offsetMs,
    h.ctx.normalizeReplayAnchors(Object.fromEntries(Object.entries(aliases).reverse()))[key].offsetMs);
  for (const invalid of ["/kawaii_lab/profile/1-100", "/_emiru._/live/", "1-100", "weverse:post:../bad", "https://weverse.io/kawaii_lab/live/1-100"]) {
    assert.equal(h.ctx.replayAnchorKey(invalid), null);
  }
  h.location.origin = "https://www.instagram.com";
  const beforeWrites = h.writes.length;
  h.ctx.setReplayOffsetMs(8000); h.ctx.resetReplayAnchor();
  assert.equal(h.writes.length, beforeWrites, "Other origins cannot write Weverse calibration");

  const clock = harness({ [LEGACY]: { [live]: { ...anchor, clockVersion: 2, messageId: "", baseTimestamp: null, offsetMs: 2000 } } });
  clock.state.replayAnchors = await clock.ctx.readReplayAnchors();
  clock.location.pathname = media;
  clock.ctx.migrateReplayClockToOnAir();
  assert.equal(clock.state.replayAnchors[key].clockVersion, 4);
  assert.equal(clock.ctx.currentReplayOffsetMs(), 12000, "Existing clock migration works through either URL");
  clock.location.pathname = live + "/";
  clock.ctx.migrateReplayClockToOnAir();
  assert.equal(clock.ctx.currentReplayOffsetMs(), 12000, "Clock migration must not apply twice");

  const capped = harness();
  capped.state.replayAnchors = Object.fromEntries(Array.from({ length: 105 }, (_, i) =>
    ["/kawaii_lab/media/1-" + i, { ...anchor, calibratedAt: i + 1 }]));
  capped.ctx.persistReplayAnchors();
  assert.equal(Object.keys(capped.stored[CURRENT]).length, 100);
  assert.ok(capped.stored[CURRENT]["weverse:post:1-104"]);
  assert.equal(capped.stored[CURRENT]["weverse:post:1-0"], undefined);

  // A reset/update in another tab must beat the delayed initialization snapshot.
  const race = harness({ [LEGACY]: raw });
  race.delayReads();
  const initializing = race.ctx.initialize();
  assert.equal(race.pending.length, 1);
  race.receive({});
  race.pending[0]();
  await initializing;
  assert.equal(Object.keys(race.state.replayAnchors).length, 0);
  assert.equal(Object.keys(race.stored[CURRENT]).length, 0);
  assert.deepEqual(race.stored[LEGACY], raw);

  const failed = harness({ [CURRENT]: { [key]: anchor }, [LEGACY]: raw });
  failed.state.replayAnchorsReady = false;
  failed.ctx.chrome.runtime.lastError = { message: "temporary storage failure" };
  await failed.ctx.initialize();
  assert.equal(failed.writes.length, 0, "A failed initial read must not write an empty store");
  failed.ctx.setReplayOffsetMs(8000);
  failed.ctx.resetReplayAnchor();
  failed.ctx.saveReplayAnchorFromSelection();
  assert.equal(failed.writes.length, 0, "Unknown saved data cannot be overwritten by a UI edit");
  assert.deepEqual(failed.stored[CURRENT], { [key]: anchor });
  failed.ctx.chrome.runtime.lastError = null;
  await failed.ctx.initialize();
  assert.equal(failed.state.replayAnchorsReady, true);
  assert.equal(failed.ctx.currentReplayOffsetMs(), anchor.offsetMs);
  console.log("replay storage: canonical URLs, legacy migration/backup, latest/tie selection, reset, session isolation, clock migration and init race passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
