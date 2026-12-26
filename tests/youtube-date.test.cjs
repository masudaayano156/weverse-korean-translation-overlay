"use strict";

const assert = require("node:assert/strict");
const core = require("../core.js");
const start = Date.parse("2026-12-26T00:01:00+09:00");
const day = 86400000;
const info = { platform: "youtube", title: "CUTIE STREET Christmas Special",
  author: "CUTIE STREET", startedAt: start, live: true };
const room = { _id: "youtube000000001", title: "261226_유튜브 단체 방송", live: true, startedAt: start };
const pick = (rooms, fields = {}) => core.chooseSessionForBroadcast(rooms, { ...info, ...fields })?._id;
const near = { ...room, _id: "youtube000000002", startedAt: start + 60000 };
const actualStart = Date.parse("2026-12-22T09:50:22Z");
const earlier = { ...room, title: "261215_카나 유튜브", live: false, startedAt: actualStart - 7 * day };
const actual = { ...near, title: "261222_온라인 특전회", live: false, startedAt: actualStart };
const event = { title: "2026年12月15日 板倉可奈 生誕オンライン特典会", live: false, startedAt: actualStart };
assert.equal(pick([earlier, actual], event), actual._id, "Prefer actual start date over an event date in the video title");
assert.equal(pick([earlier, actual], { ...event, startedAt: null }), earlier._id);
for (const live of [true, false]) {
  for (const label of ["261226", "20261226", "26.12.26", "2026/12/26", "2026-12-26", "2026年12月26日", "2026년 12월 26일"]) {
    const translated = { ...room, title: label + "_팬들과 함께", startedAt: start + 6 * 3600000, live };
    assert.equal(pick([translated], { live }), room._id, label);
    assert.equal(pick([translated], { live, startedAt: null, title: "日本語 2026.12.26 配信" }), room._id);
    assert.equal(pick([translated], { live, startedAt: start - day }), undefined);
  }
  assert.equal(pick([{ ...room, title: "다른 제목 YT", live }], { live }), room._id);
  assert.equal(pick([{ ...room, title: "다른 제목 YT", startedAt: start - 120000, live }], { live }), undefined);
  assert.equal(pick([{ ...room, title: "261225_유튜브 단체", live }], { live }), undefined);
  assert.equal(pick([{ ...room, title: "261226_단체", startedAt: start - 120000, live }], { live }), room._id);
  assert.equal(pick([{ ...room, live, startedAt: null, _creationTime: null }], { live }), room._id);
}
for (const name of ["위버스", "인스타", "미유", "오유이", "미유 유튜브", "위버스 YT", "IG 유튜브", "큐스 미유"]) {
  assert.equal(pick([{ ...room, title: "261226_" + name + " 라이브" }]), undefined, name);
}
assert.equal(pick([near, room]), room._id);
assert.equal(pick([room, near]), room._id);
assert.equal(pick([near, { ...room, title: "261226 단체" }]), near._id);
assert.equal(pick([room, { ...near, startedAt: start }]), undefined);
assert.equal(pick([room, near], { startedAt: null, title: "261226" }), undefined);
const unnamed = [{ ...room, title: "261226_특별 방송" }, { ...near, title: "261226_특별 번역" }];
assert.equal(pick(unnamed), room._id);
assert.equal(pick(unnamed, { startedAt: null, title: "261226" }), undefined);
assert.equal(pick([unnamed[0], { ...unnamed[1], startedAt: start }]), undefined);
assert.equal(pick([room], { startedAt: null, title: "공식 방송", live: false }), undefined);
assert.equal(pick([room], { startedAt: null, title: "공식 방송", isUpcoming: true }), undefined);
assert.equal(pick([{ ...room, live: false }]), undefined);
assert.equal(pick([{ ...room, title: "261226 카나 YouTube 라이브" }], { title: "板倉可奈 生配信" }), room._id);
assert.equal(pick([room], { title: "板倉可奈 生配信" }), room._id);
assert.equal(pick([{ ...room, title: "261226_큐스 미유 라이브" }], { title: "可奈 みゆ えみる" }), undefined);
console.log("YouTube date matching: KST boundary, title and timestamp dates, conflicts, group/solo, ties passed");
