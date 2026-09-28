"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("../core.js");
const source = fs.readFileSync(path.join(__dirname, "../content.js"), "utf8");
function section(a, b) {
  const from = source.indexOf(a), to = source.indexOf(b, from + a.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
function element(fragment = false) {
  return {
    fragment, children: [], value: "", rebuilds: 0,
    replaceChildren() { this.children = []; this.value = ""; this.rebuilds++; },
    appendChild(child) { this.children.push(...(child.fragment ? child.children : [child])); }
  };
}
const dom = Object.fromEntries([
  "timingNotice", "replaySyncSection", "replayAnchorSelect", "saveReplayAnchorButton",
  "resetReplayAnchorButton", "replaySyncValue", "replaySyncHelp"
].map(key => [key, element()]));
const state = {
  messages: [], seenMessageIds: new Set(), hasLoadedMessages: false, messageApplyRevision: 0,
  selectedSession: { _id: "kanasession000001", live: false },
  broadcastInfo: { onAirStartAt: null, exactOnAirStart: false }, anchorOptionsKey: null
};
let anchor = null;
const context = vm.createContext({
  dom, state, core,
  document: { createElement: () => element(), createDocumentFragment: () => element(true) },
  needsTimingReload: () => true, isReplayTranslationMode: () => true,
  isLiveTranslationMode: () => false, currentReplayAnchor: () => anchor,
  formatPlaybackTime: value => String(value), renderReplayOffsetControls() {},
  scheduleLiveRelease() {}, renderLiveDelayControls() {}, renderMessages() {},
  setConnectionState() {}, updateMessageStatus() {}
});
vm.runInContext(section("  function renderReplaySyncControls(", "  function applySettingsToUi("), context);
vm.runInContext(section("  function isValidTranslatorMessage(", "  async function pollMessages("), context);
const timestamp = Date.now() - 60000;
const original = [
  { _id: "first", text: "첫 문장", _creationTime: timestamp },
  { _id: "middle", text: "수정 전 문장", _creationTime: timestamp + 1000 },
  { _id: "last", text: "마지막 문장", _creationTime: timestamp + 10000 }
];
context.applyMessages(original, { authoritative: true });
dom.replayAnchorSelect.value = "middle";
anchor = { messageId: "first", messageText: "첫 문장", videoTime: 1 };
const edited = original.map(m => m._id === "middle" ? { ...m, text: "수정 완료 문장" } : m);
context.applyMessages(edited, { authoritative: true });
assert.match(dom.replayAnchorSelect.children[1].textContent, /수정 완료 문장/);
assert.equal(dom.replayAnchorSelect.value, "middle", "Do not replace the user's current choice with a saved anchor");
const rebuilds = dom.replayAnchorSelect.rebuilds;
context.applyMessages(edited, { authoritative: true });
context.renderReplaySyncControls();
assert.equal(dom.replayAnchorSelect.rebuilds, rebuilds, "Unchanged updates must not rebuild options");
assert.equal(dom.replayAnchorSelect.value, "middle");

const correctedTime = { ...edited[1], _creationTime: timestamp + 3000 };
context.applyMessages([correctedTime], { source: "http" });
assert.equal(dom.replayAnchorSelect.children.length, 3, "Incremental HTTP edits retain other messages");
assert.equal(dom.replayAnchorSelect.children[1].textContent,
  `${core.formatKoreanTime(correctedTime._creationTime)} · 수정 완료 문장`);
assert.equal(dom.replayAnchorSelect.value, "middle");
context.applyMessages([original[0], { ...correctedTime, _id: "replacement" }, original[2]], { authoritative: true });
assert.equal(dom.replayAnchorSelect.children[1].value, "replacement", "Same-count middle replacements refresh the list");
assert.equal(dom.replayAnchorSelect.value, "first", "Removed choice falls back to a valid saved anchor");
dom.replayAnchorSelect.value = "last";
context.applyMessages([original[2]], { authoritative: true });
context.renderReplaySyncControls();
assert.equal(dom.replayAnchorSelect.value, "last", "A removed anchor does not erase a valid current choice");
context.applyMessages([], { authoritative: true });
assert.equal(dom.replayAnchorSelect.disabled, true);

anchor = null;
for (const value of [null, undefined, NaN, Infinity, "invalid"]) {
  state.broadcastInfo = { onAirStartAt: value, exactOnAirStart: true };
  context.renderReplaySyncControls();
  assert.equal(dom.replaySyncValue.textContent, "자동 · 번역 세션 시각");
  assert.doesNotMatch(dom.replaySyncHelp.textContent, /09:00:00/);
}
for (const exact of [false, true]) {
  state.broadcastInfo = { onAirStartAt: timestamp, exactOnAirStart: exact };
  context.renderReplaySyncControls();
  assert.equal(dom.replaySyncValue.textContent, exact ? "자동 · 라이브 시작 시각" : "자동 · 화면 시작 시각");
  assert.ok(dom.replaySyncHelp.textContent.includes(core.formatKoreanTime(timestamp)));
}
console.log("replay controls: edited text/time, stable selection/cache, deletion and missing-start labels passed");
