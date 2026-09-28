"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("../core.js");
const source = fs.readFileSync(path.join(__dirname, "../content.js"), "utf8")
  .replace(/\r\n?/g, "\n");

const start = Date.UTC(2026, 8, 19, 12);
const oyui = {
  _id: "oyuisession0000001", title: "오유이 라이브", live: true,
  startedAt: start, lastActivityAt: start, messageCount: 90000
};
const kana = {
  _id: "kanasession0000001", title: "카나 라이브", live: true,
  startedAt: start + 10 * 60000, lastActivityAt: start, messageCount: 0
};
const memberCases = [
  ["aika.sano_official", "CS Aika Sano", "아이카"],
  ["nagisa_manabe", "CS Nagisa Manabe", "나기사"],
  ["m_ayano26", "CS Ayano Masuda", "아야노"],
  ["kana.sii.i", "CS Kana Itakura", "카나"],
  ["_emiru._", "CS Emiru Kawamoto", "에미루"],
  ["miyu_.0913", "CS Miyu Umeda", "미유"],
  ["pa___.ru", "CS Haruka Sakuraba", "파루땅"],
  ["fuuuuu_ri", "CS Risa Furusawa", "후리"]
];

for (const [handle, author, alias] of memberCases) {
  for (const platform of ["weverse", "instagram"]) {
    const info = {
      platform, live: true, title: "라이브",
      author: platform === "instagram" ? handle : author,
      startedAt: platform === "instagram" ? null : start
    };
    const matching = { ...kana, title: `${alias} ${platform === "instagram" ? "인스타" : "위버스"} 라이브` };
    const others = [oyui, ...memberCases.filter((row) => row[2] !== alias)
      .map((row, index) => ({ ...oyui, _id: `othersession0000${index}`, title: `${row[2]} 라이브` }))];
    // Other live sessions must never replace a missing match, even if saved.
    assert.equal(core.chooseSessionForBroadcast(others, info, oyui._id), null);
    assert.equal(core.chooseSessionForBroadcast([...others, matching], info)?._id, matching._id);
    assert.equal(core.chooseSessionForBroadcast([matching, ...others], info)?._id, matching._id);
    assert.equal(core.chooseSessionForBroadcast([
      ...others, { ...matching, live: false }
    ], info), null, "An archived translation must not fill a missing live match");
    const archives = others.map((session) => ({ ...session, live: false }));
    const replayInfo = { ...info, live: false, startedAt: start };
    assert.equal(core.chooseSessionForBroadcast(archives, replayInfo), null);
    assert.equal(core.chooseSessionForBroadcast([
      ...archives, { ...matching, live: false }
    ], replayInfo)?._id, matching._id, "Replay matching also requires the correct member");
  }
}

const kanaInfo = { live: true, startedAt: start, author: "CS Kana Itakura" };
assert.equal(core.chooseSessionForBroadcast([oyui], kanaInfo), null);
assert.equal(core.chooseSessionForBroadcast([oyui, kana], kanaInfo)?._id, kana._id);
assert.equal(core.chooseSessionForBroadcast([oyui, kana], {
  ...kanaInfo, title: "미유와 함께", author: "CS Kana Itakura"
})?._id, kana._id, "Author identity takes priority over names mentioned in the title");
assert.equal(core.chooseSessionForBroadcast([oyui], {
  ...kanaInfo, author: "모르는 멤버", title: "라이브"
}), null);
assert.equal(core.chooseSessionForBroadcast([oyui, kana], {
  ...kanaInfo, author: "카나 미유"
}), null, "An ambiguous author needs manual selection");
assert.equal(core.chooseSessionForBroadcast([oyui, kana], {
  live: true, startedAt: start, title: "카나 라이브"
})?._id, kana._id, "A clear title can identify a member when author data is missing");
for (const info of [null, {}, { ...kanaInfo, live: null }]) {
  assert.equal(core.chooseSessionForBroadcast([oyui, kana], info, oyui._id), null);
}
assert.equal(core.chooseSessionForBroadcast([
  { ...kana, startedAt: start - 10 * 86400000 }
], kanaInfo, kana._id), null, "Low-score matches must not bypass checks via the old fallback");
assert.equal(core.chooseSessionForBroadcast([
  { ...kana, startedAt: start, live: false }
], { ...kanaInfo, live: false })?._id, kana._id, "Normal replay matching is preserved");

// Date/time eligibility is a hard gate, not something member/count points can
// outweigh. Test both directions, same-day long gaps and overnight continuity.
for (const live of [true, false]) {
  for (const minutes of [-365 * 1440, -1440, -720, -180 - 1 / 60000, 180 + 1 / 60000, 720, 1440]) {
    for (const messageCount of [0, 400, 90000]) {
      assert.equal(core.chooseSessionForBroadcast([{
        ...kana, live, startedAt: start + minutes * 60000, messageCount
      }], { ...kanaInfo, live }), null, `${minutes} minute gap / ${messageCount} messages`);
    }
  }
  for (const minutes of [-180, 180]) {
    assert.equal(core.chooseSessionForBroadcast([{ ...kana, live, startedAt: start + minutes * 60000 }],
      { ...kanaInfo, live })?._id, kana._id);
  }
}
const beforeMidnightKst = Date.UTC(2026, 8, 22, 14, 58);
assert.equal(core.chooseSessionForBroadcast([{
  ...kana, live: false, startedAt: beforeMidnightKst + 5 * 60000
}], { ...kanaInfo, live: false, startedAt: beforeMidnightKst })?._id, kana._id);
for (const timestamp of [null, undefined, "invalid", Infinity]) {
  assert.equal(core.chooseSessionForBroadcast([{ ...kana, live: false }], {
    ...kanaInfo, live: false, startedAt: timestamp
  }), null, "Undated replay needs manual selection");
}
assert.equal(core.chooseSessionForBroadcast([{
  ...kana, startedAt: undefined, _creationTime: undefined
}], kanaInfo), null, "A missing session timestamp cannot bypass a known broadcast time");
assert.equal(core.chooseSessionForBroadcast([{
  ...kana, startedAt: undefined, _creationTime: start
}], kanaInfo)?._id, kana._id);

const weverseSession = { ...kana, title: "에미루 위버스 라이브", messageCount: 3000 };
const instagramSession = { ...kana, _id: "emiruinstagram001", title: "에미루 인스타 라이브", messageCount: 0 };
const instagramInfo = { platform: "instagram", live: true, author: "_emiru._", startedAt: null };
assert.equal(core.chooseSessionForBroadcast([weverseSession, instagramSession], instagramInfo)?._id,
  instagramSession._id, "Message count cannot override platform identity");
assert.equal(core.chooseSessionForBroadcast([weverseSession], instagramInfo), null);
assert.equal(core.chooseSessionForBroadcast([instagramSession], { ...instagramInfo, platform: "weverse" }), null);
const unlabelledEmiru = { ...kana, title: "에미루 라이브" };
assert.equal(core.chooseSessionForBroadcast([unlabelledEmiru], instagramInfo)?._id, kana._id,
  "A unique matching live room need not name its platform");
assert.equal(core.chooseSessionForBroadcast([
  { ...kana, title: "에미루 위버스 인스타 라이브" }
], instagramInfo), null, "A title explicitly naming both platforms remains ambiguous");
assert.equal(core.chooseSessionForBroadcast([
  unlabelledEmiru, { ...unlabelledEmiru, _id: "emiruunknown00002", messageCount: 99999 }
], instagramInfo), null, "Multiple unlabelled rooms cannot be guessed by message count");
assert.equal(core.chooseSessionForBroadcast([unlabelledEmiru, instagramSession], instagramInfo)?._id,
  instagramSession._id, "An explicit platform match takes priority over an unlabelled fallback");
assert.equal(core.chooseSessionForBroadcast([unlabelledEmiru, unlabelledEmiru], instagramInfo)?._id,
  unlabelledEmiru._id, "Duplicate rows of the same room are not separate candidates");

const miyuLive = { _id: "miyulive20260928", title: "260928_미유 라이브", live: true,
  startedAt: start, messageCount: 100, lastActivityAt: start };
const miyuInfo = { platform: "weverse", author: "CS Miyu Umeda", title: "안녕~♡", live: true, startedAt: start };
for (const startedAt of [start, null]) {
  assert.equal(core.chooseSessionForBroadcast([oyui, miyuLive], { ...miyuInfo, startedAt })?._id,
    miyuLive._id, "Reported Miyu title must auto-connect without a Weverse word");
}
assert.equal(core.chooseSessionForBroadcast([oyui], miyuInfo), null, "Still never use another member as fallback");
assert.equal(core.chooseSessionForBroadcast([{ ...miyuLive, title: "260928_미유 인스타 라이브" }], miyuInfo), null);
assert.equal(core.chooseSessionForBroadcast([{ ...miyuLive, live: false }], miyuInfo), null);
assert.equal(core.chooseSessionForBroadcast([{ ...miyuLive, startedAt: start - 86400000 }], miyuInfo), null);
assert.equal(core.chooseSessionForBroadcast([{ ...miyuLive, live: false }], { ...miyuInfo, live: false })?._id,
  miyuLive._id, "Dated replay also supports a unique unlabelled match");
for (const [handle, author, alias] of memberCases) {
  for (const platform of ["weverse", "instagram"]) {
    assert.equal(core.chooseSessionForBroadcast([{ ...kana, title: `260928_${alias} 라이브` }], {
      platform, author: platform === "weverse" ? author : handle, live: true, startedAt: start
    })?._id, kana._id, `Unlabelled ${alias}/${platform}`);
  }
}
for (const [platform, labels] of [
  ["instagram", ["인스타", "Instagram", "IG", "インスタ"]],
  ["weverse", ["위버스", "Weverse", "ウィバース"]]
]) {
  for (const label of labels) {
    assert.equal(core.chooseSessionForBroadcast([{ ...kana, title: `에미루_${label}_라이브` }], {
      ...instagramInfo, platform
    })?._id, kana._id);
  }
}

function section(first, last) {
  const from = source.indexOf(first);
  const to = source.indexOf(last, from + first.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}

function harness() {
  const calls = { requested: [], requestOptions: [], presence: [], stoppedMessages: 0, renders: 0 };
  const state = {
    privacyConsent: true, routeGeneration: 1, manualSessionKey: null,
    manualSessionId: null, selectedSessionKey: null,
    settings: { visible: true, selectedSessionId: oyui._id },
    selectedSession: oyui, messages: [{ text: "오유이의 이전 자막" }],
    seenMessageIds: new Set(["old"]), messageApplyRevision: 0
  };
  const liveSync = { sessionsRevision: 0 };
  const location = { origin: "https://weverse.io", pathname: "/kawaii_lab/live/1-123456", search: "" };
  function element() {
    return {
      children: [], classList: { add() {}, toggle() {} },
      replaceChildren() { this.children = []; },
      appendChild(child) { this.children.push(child); }
    };
  }
  const dom = Object.fromEntries(["sessionSelect", "sessionTitle", "liveLabel", "sourceLink", "panel"]
    .map((name) => [name, element()]));
  let info = kanaInfo;
  const ctx = vm.createContext({
    core, state, liveSync, location, dom, URLSearchParams,
    document: { createElement: element, visibilityState: "visible" },
    isInstagramPage: () => location.origin === "https://www.instagram.com",
    TRANSLATOR_HOME: "https://cutiestreet-live-translator.vercel.app/",
    PRIVACY_POLICY_URL: "https://example.invalid/privacy",
    renderLiveDelayControls() {}, renderReplaySyncControls() {},
    renderReactionControls() {}, setConnectionState() {},
    currentBroadcastInfo() { return info; },
    broadcastInfoKey(value) { return JSON.stringify(value); },
    isLiveRoute() { return true; }, markLiveSyncHealthy() {},
    migrateReplayClockToOnAir() {},
    startLivePresence(id) { calls.presence.push(id); },
    stopLivePresence() { calls.presence.push(null); },
    stopReactionsSubscription() {}, clearLiveReleaseTimer() {},
    stopMessagesSubscription() { calls.stoppedMessages++; },
    resetMessageViewportState() {}, renderMessages() { calls.renders++; },
    updateSettings(patch) { Object.assign(state.settings, patch); },
    setStatus(text) { calls.status = text; },
    async requestMessagesForSelection(options) {
      calls.requested.push(state.selectedSession._id);
      calls.requestOptions.push(options);
    },
    syncMessagesSubscription() {}
  });
  vm.runInContext(section("  function broadcastSelectionKey(", "  function instagramLiveRouteMatch("), ctx);
  vm.runInContext(section("  function isLiveTranslationMode(", "  function isReplayTranslationMode("), ctx);
  vm.runInContext(section("  function liveReactionsEnabled(", "  function renderReactionControls("), ctx);
  vm.runInContext(section("  function syncLivePresence(", "  function closeLiveSyncClient("), ctx);
  vm.runInContext(section("  function sessionActivityRevision(", "  async function refreshSessions("), ctx);
  vm.runInContext(section("  async function handleSessionsPush(", "  function subscribeSessions("), ctx);
  vm.runInContext(section("  function renderSessions(", "  const LIVE_SYNC_INITIAL_RETRY_MS"), ctx);
  vm.runInContext(section("  function updateMessageStatus(", "  function cancelPendingMessageRender("), ctx);
  return { state, liveSync, location, calls, ctx, dom, setInfo(value) { info = value; } };
}

(async () => {
  const miyu = harness();
  miyu.setInfo(miyuInfo);
  await miyu.ctx.handleSessionsPush([oyui]);
  assert.equal(miyu.state.selectedSession, null);
  await miyu.ctx.handleSessionsPush([oyui, miyuLive]);
  assert.equal(miyu.state.selectedSession._id, miyuLive._id);
  assert.equal(miyu.dom.sessionTitle.textContent, "260928_미유 라이브");
  assert.equal(miyu.calls.requested.at(-1), miyuLive._id);
  assert.equal(miyu.calls.presence.at(-1), miyuLive._id);
  assert.equal(miyu.ctx.liveReactionsEnabled(), true);

  const h = harness();
  await h.ctx.handleSessionsPush([oyui], { fromSubscription: true });
  assert.equal(h.state.selectedSession, null);
  assert.equal(h.state.messages.length, 0);
  assert.equal(h.state.seenMessageIds.size, 0);
  assert.ok(h.calls.stoppedMessages > 0);
  assert.deepEqual(h.calls.requested, []);
  assert.equal(h.calls.presence.at(-1), null);
  assert.match(h.calls.status, /이 방송의 번역을 기다리는 중/);
  assert.equal(h.dom.sessionTitle.textContent, "이 방송의 번역을 기다리는 중");
  assert.equal(h.dom.liveLabel.textContent, "대기");
  assert.equal(h.dom.sessionSelect.disabled, false, "Manual choice remains available while waiting");
  assert.equal(h.dom.sessionSelect.value, "");
  h.ctx.updateMessageStatus();
  assert.match(h.calls.status, /이 방송의 번역을 기다리는 중/, "Subsequent renders preserve the waiting status");
  assert.equal(h.liveSync.sessionsRevision, 1);

  await h.ctx.handleSessionsPush([oyui, kana], { fromSubscription: true });
  assert.equal(h.state.selectedSession._id, kana._id);
  assert.deepEqual(h.calls.requested, [kana._id]);
  assert.equal(h.calls.presence.at(-1), kana._id);
  assert.equal(h.state.settings.selectedSessionId, oyui._id, "Automatic selection must not write a synced session ID");
  assert.equal(h.dom.liveLabel.textContent, "LIVE");
  assert.equal(h.dom.sessionTitle.textContent, kana.title);

  await h.ctx.handleSessionsPush([{ ...oyui, lastActivityAt: start + 86400000 }, kana], {
    fromSubscription: true
  });
  assert.equal(h.state.selectedSession._id, kana._id);
  assert.deepEqual(h.calls.requested, [kana._id], "Other members' updates do not reload subtitles");

  h.state.messages = [{ text: "카나 자막" }];
  await h.ctx.applySessions([oyui], { forceHttpMessages: true });
  assert.equal(h.state.selectedSession, null);
  assert.equal(h.state.messages.length, 0);
  assert.equal(h.calls.presence.at(-1), null);
  assert.deepEqual(h.calls.requested, [kana._id]);

  // Explicit manual selection remains local to this broadcast path.
  h.state.manualSessionKey = h.ctx.broadcastSelectionKey();
  h.state.manualSessionId = oyui._id;
  await h.ctx.applySessions([oyui]);
  assert.equal(h.state.selectedSession._id, oyui._id);
  h.location.pathname = "/kawaii_lab/live/1-654321";
  await h.ctx.applySessions([oyui]);
  assert.equal(h.state.selectedSession, null);

  // Metadata becoming available re-evaluates the cached session list.
  h.setInfo({ ...kanaInfo, live: null });
  await h.ctx.handleSessionsPush([oyui, kana]);
  assert.equal(h.state.selectedSession, null);
  h.setInfo(kanaInfo);
  await h.ctx.handleSessionsPush(h.liveSync.lastSessions);
  assert.equal(h.state.selectedSession._id, kana._id);

  // Use the real storage-change listener: a different tab's saved choice must
  // not become a manual override for this broadcast.
  const multi = harness();
  await multi.ctx.handleSessionsPush([oyui, kana]);
  multi.state.manualSessionKey = multi.ctx.broadcastSelectionKey();
  multi.state.manualSessionId = kana._id;
  multi.state.settings = core.normalizeSettings(multi.state.settings);
  Object.assign(multi.ctx, {
    STORAGE_KEY: "settings", REPLAY_ANCHORS_KEY: "anchors",
    REACTION_CLIENT_ID_KEY: "identity", PRIVACY_CONSENT_KEY: "consent",
    chrome: { storage: { onChanged: { addListener(fn) { multi.storageChanged = fn; } } } },
    applySettingsToUi() {}, scheduleLiveRelease() {}, resetQualityAutomation() {}
  });
  vm.runInContext(section("  chrome.storage.onChanged.addListener", "  async function initialize("), multi.ctx);
  multi.storageChanged({ settings: { newValue: core.normalizeSettings({
    ...multi.state.settings, selectedSessionId: oyui._id, fontSize: 22
  }) } }, "sync");
  await multi.ctx.handleSessionsPush([oyui, kana]);
  assert.equal(multi.state.settings.fontSize, 22, "Display preferences still synchronize");
  assert.equal(multi.state.selectedSession._id, kana._id);
  assert.equal(multi.state.manualSessionId, kana._id);

  const ended = harness();
  await ended.ctx.handleSessionsPush([kana]);
  ended.state.messages = [{ _id: "old", text: "마지막 번역 전", _creationTime: start }];
  ended.state.hasLoadedMessages = true;
  const finished = { ...kana, live: false, messageCount: 1 };
  await ended.ctx.handleSessionsPush([oyui, finished]);
  assert.equal(ended.state.selectedSession._id, kana._id);
  assert.equal(ended.state.messages[0].text, "마지막 번역 전", "Do not blank captions at translation end");
  assert.equal(ended.calls.requestOptions.at(-1).forceHttp, true);
  assert.equal(ended.calls.presence.at(-1), null);
  assert.equal(ended.ctx.liveReactionsEnabled(), false);
  assert.equal(ended.dom.liveLabel.textContent, "번역 종료");
  const finalRequestCount = ended.calls.requested.length;
  await ended.ctx.handleSessionsPush([oyui, finished]);
  assert.equal(ended.calls.requested.length, finalRequestCount, "Unchanged metadata does not repeatedly force full fetches");

  // Exercise actual HTTP/application code, including a ready but unchanged WS
  // snapshot. A forced final fetch must apply; a newer WS revision must still win.
  const finalMessage = { _id: "final", text: "최종 번역", _creationTime: start + 1000 };
  Object.assign(ended.ctx, {
    isLiveSyncConnected: () => false, hasReadyMessagesSubscription: () => true,
    ARCHIVE_REFRESH_MS: 30000, currentSubtitleCutoff: () => null,
    scheduleLiveRelease() {}, renderMessages() {},
    queryTranslator: async (name, args) => {
      assert.equal(name, "messages:list"); assert.equal(args.sessionId, kana._id);
      return [finalMessage];
    }
  });
  vm.runInContext(section("  function isValidTranslatorMessage(", "  function isVisibleVideo("), ended.ctx);
  await ended.ctx.pollMessages({ force: true });
  assert.equal(ended.state.messages[0].text, "최종 번역");
  ended.ctx.queryTranslator = async () => {
    ended.ctx.applyMessages([{ ...finalMessage, text: "더 최신 WS 번역" }], { authoritative: true });
    return [{ ...finalMessage, text: "오래된 HTTP 번역" }];
  };
  await ended.ctx.pollMessages({ force: true });
  assert.equal(ended.state.messages[0].text, "더 최신 WS 번역");
  let repeatedEndQueries = 0;
  ended.ctx.queryTranslator = async () => { repeatedEndQueries++; return [finalMessage]; };
  await ended.ctx.pollMessages();
  assert.equal(repeatedEndQueries, 0, "Finished sessions must not poll full history at live frequency");
  assert.equal(ended.state.messages[0].text, "더 최신 WS 번역");
  ended.setInfo({ ...kanaInfo, live: false });
  await ended.ctx.handleSessionsPush([oyui, finished]);
  assert.equal(ended.state.selectedSession._id, kana._id, "The retained session survives the player's VOD transition");

  // Player LIVE -> VOD and translator LIVE -> archived are independent events.
  // Keep the known room even when its translator started later than the video.
  for (const translationDelay of [0, 10 * 60000]) {
    for (const olderMinutes of [1, 30, 60]) {
      const transition = harness();
      const currentRoom = { ...kana, title: "카나 위버스 라이브", startedAt: start + translationDelay, messageCount: 0 };
      const olderRoom = { ...currentRoom, _id: "kanaprevious00001", live: false,
        startedAt: start - olderMinutes * 60000, messageCount: 90000 };
      const liveInfo = { ...kanaInfo, startedAt: start, platform: "weverse" };
      transition.setInfo(liveInfo);
      await transition.ctx.handleSessionsPush([olderRoom, currentRoom]);
      assert.equal(transition.state.selectedSession._id, currentRoom._id);
      transition.state.messages = [{ text: "현재 방송 자막" }];
      transition.setInfo({ ...liveInfo, live: false, liveToVod: true });
      await transition.ctx.handleSessionsPush([olderRoom, currentRoom]);
      assert.equal(transition.state.selectedSession._id, currentRoom._id);
      assert.equal(transition.state.messages[0].text, "현재 방송 자막");
      assert.equal(transition.calls.presence.at(-1), null);
      assert.equal(transition.ctx.liveReactionsEnabled(), false);
      assert.equal(transition.dom.liveLabel.textContent, "다시보기");
      await transition.ctx.handleSessionsPush([olderRoom, { ...currentRoom, live: false }]);
      assert.equal(transition.state.selectedSession._id, currentRoom._id);
      assert.equal(transition.calls.requested.at(-1), currentRoom._id);
    }
  }
  // First-open VOD selection also favors the actual start, regardless of state,
  // input order or a previous broadcast's much larger message count.
  for (const currentLive of [true, false]) {
    for (const previousLive of [true, false]) {
      const currentRoom = { ...kana, title: "카나 위버스 라이브", startedAt: start, live: currentLive, messageCount: 0 };
      const olderRoom = { ...currentRoom, _id: "kanaprevious00001", live: previousLive,
        startedAt: start - 60000, messageCount: 90000 };
      const info = { ...kanaInfo, live: false, platform: "weverse" };
      for (const rooms of [[currentRoom, olderRoom], [olderRoom, currentRoom]]) {
        assert.equal(core.chooseSessionForBroadcast(rooms, info)?._id, currentRoom._id);
      }
    }
  }
  const corrected = harness();
  const initiallyMatched = { ...kana, title: "카나 위버스 라이브", startedAt: start };
  const otherRoom = { ...initiallyMatched, _id: "kanaprevious00001", live: false, startedAt: start - 30 * 60000 };
  corrected.setInfo({ ...kanaInfo, platform: "weverse" });
  await corrected.ctx.handleSessionsPush([initiallyMatched, otherRoom]);
  corrected.setInfo({ ...kanaInfo, platform: "weverse", live: false });
  await corrected.ctx.handleSessionsPush([{ ...initiallyMatched, startedAt: start + 60 * 60000 }, otherRoom]);
  assert.equal(corrected.state.selectedSession._id, otherRoom._id, "Corrected session time must be reevaluated");
  corrected.setInfo({ ...kanaInfo, platform: "weverse", live: false, startedAt: start + 60 * 60000 });
  await corrected.ctx.handleSessionsPush([{ ...initiallyMatched, startedAt: start + 60 * 60000 }, otherRoom]);
  assert.equal(corrected.state.selectedSession._id, initiallyMatched._id, "Corrected broadcast time must be reevaluated");
  corrected.state.manualSessionKey = corrected.ctx.broadcastSelectionKey();
  corrected.state.manualSessionId = otherRoom._id;
  await corrected.ctx.handleSessionsPush([initiallyMatched, otherRoom]);
  assert.equal(corrected.state.selectedSession._id, otherRoom._id, "Manual selection remains authoritative");

  const resumed = harness();
  const firstRoom = { ...kana, title: "카나 위버스 라이브" };
  const roomInfo = { ...kanaInfo, platform: "weverse" };
  resumed.setInfo(roomInfo);
  await resumed.ctx.handleSessionsPush([firstRoom]);
  const closedRoom = { ...firstRoom, live: false };
  resumed.state.messages = [{ text: "기존 마지막 자막" }];
  await resumed.ctx.handleSessionsPush([closedRoom]);
  assert.equal(resumed.state.messages[0].text, "기존 마지막 자막");
  const nextRoom = { ...firstRoom, _id: "kanarenewed000001", messageCount: 0 };
  // An unrelated member/platform/date must not displace the retained room.
  for (const mismatch of [
    { ...nextRoom, title: "미유 위버스 라이브" },
    { ...nextRoom, title: "카나 인스타 라이브" },
    { ...nextRoom, startedAt: start - 86400000 }
  ]) {
    await resumed.ctx.handleSessionsPush([closedRoom, mismatch]);
    assert.equal(resumed.state.selectedSession._id, closedRoom._id);
    assert.equal(resumed.state.messages[0].text, "기존 마지막 자막");
  }
  await resumed.ctx.handleSessionsPush([closedRoom, nextRoom]);
  assert.equal(resumed.state.selectedSession._id, nextRoom._id);
  assert.equal(resumed.state.messages.length, 0, "New-room captions must not mix with the old room");
  assert.equal(resumed.calls.requested.at(-1), nextRoom._id);
  assert.equal(resumed.calls.presence.at(-1), nextRoom._id);
  assert.equal(resumed.ctx.liveReactionsEnabled(), true);
  assert.equal(resumed.dom.liveLabel.textContent, "LIVE");
  // The user can still explicitly keep the old room or choose a distant archive.
  resumed.state.manualSessionKey = resumed.ctx.broadcastSelectionKey();
  resumed.state.manualSessionId = closedRoom._id;
  await resumed.ctx.handleSessionsPush([closedRoom, nextRoom]);
  assert.equal(resumed.state.selectedSession._id, closedRoom._id);
  const distantArchive = { ...closedRoom, startedAt: start - 365 * 86400000 };
  await resumed.ctx.handleSessionsPush([distantArchive, nextRoom]);
  assert.equal(resumed.state.selectedSession._id, distantArchive._id);

  const ig = harness();
  ig.location.origin = "https://www.instagram.com";
  ig.location.pathname = "/_emiru._/live/";
  ig.location.search = "?broadcast_id=100&utm_source=first";
  ig.setInfo(instagramInfo);
  await ig.ctx.handleSessionsPush([instagramSession]);
  const firstScope = ig.ctx.broadcastSelectionKey();
  ig.location.search = "?broadcast_id=100&utm_source=second";
  assert.equal(ig.ctx.broadcastSelectionKey(), firstScope);
  await ig.ctx.handleSessionsPush([{ ...instagramSession, live: false }]);
  assert.equal(ig.state.selectedSession._id, instagramSession._id);
  ig.state.manualSessionKey = firstScope;
  ig.state.manualSessionId = instagramSession._id;
  ig.location.search = "?broadcast_id=101";
  await ig.ctx.handleSessionsPush([{ ...instagramSession, live: false }]);
  assert.equal(ig.state.selectedSession, null, "A new broadcast ID cannot retain the prior broadcast's ended/manual session");
  console.log("session matching: 8-member isolation, waiting/auto-connect, cleanup and manual selection passed");
})().catch((error) => { console.error(error); process.exitCode = 1; });
