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
    const matching = { ...kana, title: `${alias} 라이브` };
    const others = [oyui, ...memberCases.filter((row) => row[2] !== alias)
      .map((row, index) => ({ ...oyui, _id: `othersession0000${index}`, title: `${row[2]} 라이브` }))];
    // Other live sessions must never replace a missing match, even if saved.
    assert.equal(core.chooseSessionForBroadcast(others, info, oyui._id), null);
    assert.equal(core.chooseSessionForBroadcast([...others, matching], info)?._id, matching._id);
    assert.equal(core.chooseSessionForBroadcast([matching, ...others], info)?._id, matching._id);
    assert.equal(core.chooseSessionForBroadcast([
      ...others, { ...matching, live: false }
    ], info), null, "An archived translation must not fill a missing live match");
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

function section(first, last) {
  const from = source.indexOf(first);
  const to = source.indexOf(last, from + first.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}

function harness() {
  const calls = { requested: [], presence: [], stoppedMessages: 0, renders: 0 };
  const state = {
    privacyConsent: true, routeGeneration: 1, manualSessionPath: null,
    settings: { visible: true, selectedSessionId: oyui._id },
    selectedSession: oyui, messages: [{ text: "오유이의 이전 자막" }],
    seenMessageIds: new Set(["old"]), messageApplyRevision: 0
  };
  const liveSync = { sessionsRevision: 0 };
  const location = { pathname: "/kawaii_lab/live/1-123456" };
  function element() {
    return {
      children: [], classList: { add() {}, toggle() {} },
      replaceChildren() { this.children = []; },
      appendChild(child) { this.children.push(child); }
    };
  }
  const dom = Object.fromEntries(["sessionSelect", "sessionTitle", "liveLabel", "sourceLink"]
    .map((name) => [name, element()]));
  let info = kanaInfo;
  const ctx = vm.createContext({
    core, state, liveSync, location, dom, document: { createElement: element },
    TRANSLATOR_HOME: "https://cutiestreet-live-translator.vercel.app/",
    PRIVACY_POLICY_URL: "https://example.invalid/privacy",
    renderLiveDelayControls() {}, renderReplaySyncControls() {},
    renderReactionControls() {}, setConnectionState() {},
    currentBroadcastInfo() { return info; },
    broadcastInfoKey(value) { return JSON.stringify(value); },
    isLiveRoute() { return true; }, markLiveSyncHealthy() {},
    migrateReplayClockToOnAir() {},
    syncLivePresence() { calls.presence.push(state.selectedSession?._id || null); },
    isLiveTranslationMode() { return state.selectedSession?.live === true; },
    stopReactionsSubscription() {}, clearLiveReleaseTimer() {},
    stopMessagesSubscription() { calls.stoppedMessages++; },
    resetMessageViewportState() {}, renderMessages() { calls.renders++; },
    updateSettings(patch) { Object.assign(state.settings, patch); },
    setStatus(text) { calls.status = text; },
    async requestMessagesForSelection() { calls.requested.push(state.selectedSession._id); },
    syncMessagesSubscription() {}
  });
  vm.runInContext(section("  function sessionActivityRevision(", "  async function refreshSessions("), ctx);
  vm.runInContext(section("  async function handleSessionsPush(", "  function subscribeSessions("), ctx);
  vm.runInContext(section("  function renderSessions(", "  const LIVE_SYNC_INITIAL_RETRY_MS"), ctx);
  vm.runInContext(section("  function updateMessageStatus(", "  function cancelPendingMessageRender("), ctx);
  return { state, liveSync, location, calls, ctx, dom, setInfo(value) { info = value; } };
}

(async () => {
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
  assert.equal(h.state.settings.selectedSessionId, kana._id);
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
  h.state.manualSessionPath = h.location.pathname;
  h.state.settings.selectedSessionId = oyui._id;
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
  console.log("session matching: 8-member isolation, waiting/auto-connect, cleanup and manual selection passed");
})().catch((error) => { console.error(error); process.exitCode = 1; });
