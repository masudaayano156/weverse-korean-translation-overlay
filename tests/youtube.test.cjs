"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const core = require(path.join(root, "core.js"));
const contentSource = fs
  .readFileSync(path.join(root, "content.js"), "utf8")
  .replace(/\r\n?/g, "\n");
const youtubeHookSource = fs
  .readFileSync(path.join(root, "youtube-page-hook.js"), "utf8")
  .replace(/\r\n?/g, "\n");

function section(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `section not found: ${start} -> ${end}`);
  return source.slice(from, to);
}

// 1. Core settings & YouTube session matching
{
  assert.equal(core.DEFAULT_SETTINGS.youtubeEnabled, true);
  assert.equal(core.normalizeSettings().youtubeEnabled, true);
  assert.equal(core.normalizeSettings({ youtubeEnabled: false }).youtubeEnabled, false);
  assert.equal(core.normalizeSettings({ youtubeEnabled: "no" }).youtubeEnabled, true);

  const start = Date.UTC(2026, 11, 26, 11, 0);
  const groupInfo = {
    platform: "youtube",
    live: true,
    startedAt: start,
    author: "CUTIE STREET",
    title: "CUTIE STREET クリスマス生配信！"
  };
  const ytGroup = {
    _id: "ytgroup0000000001",
    title: "261226 큐티스트리트 유튜브 라이브",
    live: true,
    startedAt: start + 2 * 60000,
    messageCount: 10
  };
  const ytShort = {
    _id: "ytshort0000000001",
    title: "261226 유튜브 라이브",
    live: true,
    startedAt: start + 1 * 60000,
    messageCount: 0
  };
  const unlabelledGroup = {
    _id: "unlabelgrp0000001",
    title: "261226 단체 라이브",
    live: true,
    startedAt: start,
    messageCount: 5
  };
  const unlabelledSoloMiyu = {
    _id: "miyusolo000000001",
    title: "261226_미유 라이브",
    live: true,
    startedAt: start,
    messageCount: 9999
  };
  const weverseGroup = {
    _id: "wvgroup0000000001",
    title: "261226 위버스 단체 라이브",
    live: true,
    startedAt: start,
    messageCount: 9999
  };
  const igSolo = {
    _id: "igsolo00000000001",
    title: "261226 에미루 인스타 라이브",
    live: true,
    startedAt: start,
    messageCount: 9999
  };

  assert.equal(
    core.chooseSessionForBroadcast([weverseGroup, igSolo, unlabelledSoloMiyu], groupInfo),
    null,
    "위버스·인스타 방이나 타 멤버 개인 라이브는 YouTube 단체 라이브에 자동 연결되면 안 됩니다."
  );
  assert.equal(
    core.chooseSessionForBroadcast([unlabelledSoloMiyu], {
      ...groupInfo,
      title: "CUTIE STREET 生配信 佐野愛花 真鍋凪咲 増田彩乃 板倉可奈 川本笑瑠 梅田みゆ 桜庭遥花 古澤里紗"
    }),
    null,
    "전원 이름이 들어간 YouTube 단체 방송 제목도 미표기 개인 라이브와 연결되면 안 됩니다."
  );
  assert.equal(
    core.chooseSessionForBroadcast([weverseGroup, unlabelledSoloMiyu, ytGroup], groupInfo)?._id,
    ytGroup._id
  );
  assert.equal(
    core.chooseSessionForBroadcast([weverseGroup, unlabelledSoloMiyu, ytShort], {
      ...groupInfo,
      title: "2026年12月26日 クリスマス生配信",
      startedAt: null
    })?._id,
    ytShort._id,
    "시작 시각이 아직 없어도 명시적 YouTube 라이브 방은 자동 연결되어야 합니다."
  );
  assert.equal(
    core.chooseSessionForBroadcast([weverseGroup, unlabelledSoloMiyu, unlabelledGroup], groupInfo)?._id,
    unlabelledGroup._id,
    "유튜브 표기가 없어도 단체 단일 후보는 자동 연결되어야 합니다."
  );
  assert.equal(
    core.chooseSessionForBroadcast([unlabelledGroup, ytGroup], groupInfo)?._id,
    ytGroup._id,
    "명시적 유튜브 표기 방이 미표기 방보다 우선해야 합니다."
  );
  assert.equal(
    core.chooseSessionForBroadcast(
      [unlabelledGroup, { ...unlabelledGroup, _id: "unlabelgrp0000002", title: "261226 큐스 라이브" }],
      groupInfo
    ),
    null,
    "플랫폼 표기 없는 단체 후보가 여러 개면 임의로 추측하지 않아야 합니다."
  );

  // Solo member YouTube live/replay on @CUTIE_STREET
  const kanaYtReplay = {
    platform: "youtube",
    live: false,
    startedAt: Date.UTC(2026, 11, 15, 11),
    author: "CUTIE STREET",
    title: "2026年12月15日 板倉可奈 生誕オンライン特典会"
  };
  const kanaYtSession = {
    _id: "kanayt00000000001",
    title: "261215 카나 유튜브 특전회",
    live: false,
    startedAt: kanaYtReplay.startedAt + 60000,
    messageCount: 100
  };
  const aikaYtSession = {
    _id: "aikayt00000000001",
    title: "261215 아이카 유튜브 특전회",
    live: false,
    startedAt: kanaYtReplay.startedAt,
    messageCount: 999
  };
  const kanaWeverse = {
    _id: "kanawv00000000001",
    title: "261215 카나 위버스 라이브",
    live: false,
    startedAt: kanaYtReplay.startedAt,
    messageCount: 999
  };
  assert.equal(
    core.chooseSessionForBroadcast([aikaYtSession, kanaWeverse], kanaYtReplay),
    null
  );
  assert.equal(
    core.chooseSessionForBroadcast([aikaYtSession, kanaWeverse, kanaYtSession], kanaYtReplay)?._id,
    kanaYtSession._id
  );

  // Weverse/Instagram must reject explicit YouTube sessions
  const miyuYt = {
    _id: "miyuyt00000000001",
    title: "261226 미유 유튜브 라이브",
    live: true,
    startedAt: start,
    messageCount: 500
  };
  assert.equal(
    core.chooseSessionForBroadcast([miyuYt], {
      platform: "weverse",
      live: true,
      startedAt: start,
      author: "CS Miyu Umeda"
    }),
    null,
    "유튜브 명시 번역방은 위버스 라이브에 연결되면 안 됩니다."
  );
  assert.equal(
    core.chooseSessionForBroadcast([miyuYt], {
      platform: "instagram",
      live: true,
      startedAt: null,
      author: "miyu_.0913"
    }),
    null,
    "유튜브 명시 번역방은 인스타 라이브에 연결되면 안 됩니다."
  );

  for (const label of ["유튜브", "유튭", "YouTube", "YT", "ユーチューブ"]) {
    assert.equal(
      core.chooseSessionForBroadcast(
        [{ ...ytShort, title: `261226_${label}_라이브` }],
        groupInfo
      )?._id,
      ytShort._id,
      `YouTube label ${label} should match`
    );
  }
}

// 2. youtube-page-hook.js consent gate, channel isolation, SPA & fetch/XHR observation
class FakeXMLHttpRequest {
  constructor() {
    this.responseType = "";
    this.responseText = "";
    this.listeners = new Map();
  }
  open(method, url) {
    this.method = method;
    this.url = url;
  }
  addEventListener(type, cb) {
    const list = this.listeners.get(type) || [];
    list.push(cb);
    this.listeners.set(type, list);
  }
  removeEventListener(type, cb) {
    const list = this.listeners.get(type) || [];
    this.listeners.set(type, list.filter((fn) => fn !== cb));
  }
  send() {}
  emit(type) {
    for (const cb of [...(this.listeners.get(type) || [])]) {
      cb.call(this);
    }
  }
}

async function testYouTubePageHook() {
  const messages = [];
  const listeners = new Map();
  let currentPlayerResponse = null;
  const startIso = "2026-12-26T10:00:00+00:00";
  const endIso = "2026-12-26T11:30:00+00:00";

  const csLivePayload = {
    videoDetails: {
      videoId: "csLive12345",
      title: "CUTIE STREET 生配信",
      channelId: "UCEz-AFAg3EUKsxraad1puQA",
      author: "CUTIE STREET",
      isLiveContent: true,
      isLive: true
    },
    microformat: {
      playerMicroformatRenderer: {
        externalChannelId: "UCEz-AFAg3EUKsxraad1puQA",
        ownerChannelName: "CUTIE STREET",
        ownerProfileUrl: "http://www.youtube.com/@CUTIE_STREET",
        liveBroadcastDetails: {
          isLiveNow: true,
          startTimestamp: startIso
        }
      }
    }
  };
  const csReplayPayload = {
    videoDetails: {
      videoId: "csVod012345",
      title: "2026年12月15日 板倉可奈 生誕オンライン特典会",
      channelId: "UCEz-AFAg3EUKsxraad1puQA",
      author: "CUTIE STREET",
      isLiveContent: true
    },
    microformat: {
      playerMicroformatRenderer: {
        externalChannelId: "UCEz-AFAg3EUKsxraad1puQA",
        ownerChannelName: "CUTIE STREET",
        ownerProfileUrl: "http://www.youtube.com/@CUTIE_STREET",
        liveBroadcastDetails: {
          isLiveNow: false,
          startTimestamp: startIso,
          endTimestamp: endIso
        }
      }
    }
  };
  const otherChannelPayload = {
    videoDetails: {
      videoId: "otherVid123",
      title: "SECRET OTHER CHANNEL TITLE",
      channelId: "UCotherChannel1234567890",
      author: "Other Creator",
      isLiveContent: true,
      isLive: true
    }
  };

  let nextFetchPayload = csLivePayload;
  let delayedResolve = null;
  const fakeWindow = {
    location: {
      origin: "https://www.youtube.com",
      href: "https://www.youtube.com/watch?v=csLive12345",
      pathname: "/watch"
    },
    ytInitialPlayerResponse: csLivePayload,
    fetch(input) {
      const url = typeof input === "string" ? input : input?.url;
      const payload = nextFetchPayload;
      const delay = String(url).includes("delayed=1");
      return Promise.resolve({
        clone() {
          return {
            text() {
              if (delay) {
                return new Promise((resolve) => {
                  delayedResolve = () => resolve(JSON.stringify(payload));
                });
              }
              return Promise.resolve(JSON.stringify(payload));
            }
          };
        }
      });
    },
    postMessage(value, targetOrigin) {
      messages.push({ value, targetOrigin });
    },
    addEventListener(type, cb) {
      const list = listeners.get(type) || [];
      list.push(cb);
      listeners.set(type, list);
    },
    dispatch(type, event) {
      for (const cb of listeners.get(type) || []) {
        cb(event);
      }
    }
  };
  fakeWindow.top = fakeWindow;

  const fakeDocument = {
    getElementById(id) {
      if (id === "movie_player" && currentPlayerResponse) {
        return { getPlayerResponse: () => currentPlayerResponse };
      }
      return null;
    },
    querySelector() {
      return null;
    }
  };

  vm.runInNewContext(youtubeHookSource, {
    window: fakeWindow,
    document: fakeDocument,
    XMLHttpRequest: FakeXMLHttpRequest,
    Date,
    JSON,
    Number,
    Promise,
    Reflect,
    String,
    Symbol,
    URL
  });

  // Pre-consent: must not inspect or post anything
  await fakeWindow.fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false");
  await new Promise((r) => setImmediate(r));
  assert.equal(messages.length, 0, "동의 전에는 YouTube 응답을 읽거나 게시하면 안 됩니다.");

  // Grant consent -> immediately reads initial player response for current videoId
  fakeWindow.dispatch("message", {
    source: fakeWindow,
    origin: "https://www.youtube.com",
    data: {
      source: "weverse-korean-overlay-content",
      type: "privacy-consent",
      granted: true
    }
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].value.videoId, "csLive12345");
  assert.equal(messages[0].value.isCutieStreet, true);
  assert.equal(messages[0].value.isLiveContent, true);
  assert.equal(messages[0].value.isLive, true);
  assert.equal(messages[0].value.startTimestamp, Date.parse(startIso));

  // Other channel response must NEVER leak title/author/channelId
  nextFetchPayload = otherChannelPayload;
  await fakeWindow.fetch("https://www.youtube.com/youtubei/v1/player");
  await new Promise((r) => setImmediate(r));
  const otherMsg = messages.at(-1).value;
  assert.equal(otherMsg.videoId, "otherVid123");
  assert.equal(otherMsg.isCutieStreet, false);
  assert.equal("title" in otherMsg, false);
  assert.equal("author" in otherMsg, false);
  assert.equal("channelId" in otherMsg, false);

  // A matching prefix, or even an exact handle, cannot override a different ID.
  for (const handle of ["@CUTIE_STREET", "@CUTIE_STREET_fan"]) {
    nextFetchPayload = { ...otherChannelPayload, microformat: {
      playerMicroformatRenderer: { ownerProfileUrl: "https://www.youtube.com/" + handle }
    } };
    await fakeWindow.fetch("/youtubei/v1/player");
    await new Promise(r => setImmediate(r));
    assert.equal(messages.at(-1).value.isCutieStreet, false);
    assert.equal("title" in messages.at(-1).value, false);
  }
  nextFetchPayload = { videoDetails: { ...csLivePayload.videoDetails, videoId: "csMV0123456",
    title: "Official MV", isLiveContent: false, isLive: false, isUpcoming: true } };
  await fakeWindow.fetch("/youtubei/v1/player");
  await new Promise(r => setImmediate(r));
  assert.equal(messages.at(-1).value.isLiveContent, false);
  assert.equal("title" in messages.at(-1).value, false);

  // Untrusted origin must be ignored
  const beforeUntrusted = messages.length;
  nextFetchPayload = csReplayPayload;
  await fakeWindow.fetch("https://untrusted.example/youtubei/v1/player");
  await new Promise((r) => setImmediate(r));
  assert.equal(messages.length, beforeUntrusted);

  // XHR replay capture
  const xhr = new FakeXMLHttpRequest();
  xhr.open("POST", "/youtubei/v1/player");
  xhr.responseText = JSON.stringify(csReplayPayload);
  xhr.send();
  xhr.emit("load");
  xhr.emit("loadend");
  const replayMsg = messages.at(-1).value;
  assert.equal(replayMsg.videoId, "csVod012345");
  assert.equal(replayMsg.isCutieStreet, true);
  assert.equal(replayMsg.isLiveContent, true);
  assert.equal(replayMsg.isLive, false);
  assert.equal(replayMsg.endTimestamp, Date.parse(endIso));

  // SPA navigation via movie_player.getPlayerResponse() without microformat must preserve startTimestamp
  fakeWindow.location.href = "https://www.youtube.com/watch?v=csVod012345";
  currentPlayerResponse = {
    videoDetails: csReplayPayload.videoDetails
  };
  const beforeNav = messages.length;
  fakeWindow.dispatch("yt-navigate-finish", {});
  assert.equal(messages.length, beforeNav + 1);
  assert.equal(messages.at(-1).value.videoId, "csVod012345");
  assert.equal(
    messages.at(-1).value.startTimestamp,
    Date.parse(startIso),
    "microformat이 빠진 후속 playerResponse가 기존 startTimestamp를 덮어쓰면 안 됩니다."
  );
  assert.equal(messages.at(-1).value.endTimestamp, Date.parse(endIso));

  // Revocation blocks in-flight fetch responses and clears cache
  nextFetchPayload = csLivePayload;
  await fakeWindow.fetch("https://www.youtube.com/youtubei/v1/player?delayed=1");
  await new Promise((r) => setImmediate(r));
  assert.equal(typeof delayedResolve, "function");
  fakeWindow.dispatch("message", {
    source: fakeWindow,
    origin: "https://www.youtube.com",
    data: {
      source: "weverse-korean-overlay-content",
      type: "privacy-consent",
      granted: false
    }
  });
  const beforeDelayed = messages.length;
  delayedResolve();
  await new Promise((r) => setImmediate(r));
  assert.equal(messages.length, beforeDelayed, "동의 철회 후 지연 응답은 무시해야 합니다.");
}

// 3. content.js YouTube routing, disable toggle, SPA selection key, replay anchor, ad & menu avoidance
function testContentYouTubeBehavior() {
  const location = {
    origin: "https://www.youtube.com",
    pathname: "/watch",
    search: "?v=csLive12345&t=30s"
  };
  const state = {
    privacyConsent: true,
    settingsReady: true,
    settings: core.normalizeSettings({ visible: true, youtubeEnabled: true }),
    recognizedLiveReplayPostIds: new Set(),
    broadcastInfo: null
  };
  const hookedYouTubeVideos = new Map();
  let domOwnerHref = "/@CUTIE_STREET";
  let domFlexyVideoId = "csLive12345";
  let domPlayerClasses = new Set(["ytp-live"]);
  let domHasChat = true;
  let domTitle = "CUTIE STREET クリスマス生配信";
  let domSettingsMenuVisible = false;
  let runtimeMessageListener = null;
  let metadataListener = null;
  let pendingProbe = null;
  let refreshed = 0;
  let requestedTiming = 0;
  let statusText = "";

  const fakePlayer = {
    classList: { contains: (cls) => domPlayerClasses.has(cls) },
    matches(sel) {
      return sel.split(",").some((s) => {
        const trimmed = s.trim();
        if (trimmed === "#movie_player") return true;
        if (trimmed.startsWith(".")) return domPlayerClasses.has(trimmed.slice(1));
        return false;
      });
    },
    querySelectorAll(sel) {
      if (sel.includes(".ytp-settings-menu")) {
        return domSettingsMenuVisible ? [{ id: "yt-settings" }] : [];
      }
      return [];
    }
  };
  const fakeVideo = {
    currentSrc: "https://rr1---sn-example.googlevideo.com/videoplayback?id=1",
    duration: Infinity,
    closest(sel) {
      return sel.includes("#movie_player") ? fakePlayer : null;
    }
  };

  const ctx = vm.createContext({
    core,
    state,
    location,
    URL, crypto: require("node:crypto").webcrypto,
    window: {
      addEventListener(name, fn) { if (name === "message") metadataListener = fn; },
      postMessage(value) { pendingProbe = value; }
    },
    HOOK_REQUEST_SOURCE: "weverse-korean-overlay-content",
    YOUTUBE_HOOK_REQUEST_TYPE: "request-youtube-info",
    YOUTUBE_HOOK_MESSAGE_SOURCE: "weverse-korean-overlay-youtube-hook",
    URLSearchParams,
    WEVERSE_ORIGIN: "https://weverse.io",
    INSTAGRAM_ORIGIN: "https://www.instagram.com",
    YOUTUBE_ORIGIN: "https://www.youtube.com",
    YOUTUBE_CHANNEL_ID: "UCEz-AFAg3EUKsxraad1puQA",
    YOUTUBE_CHANNEL_HANDLE: "@cutie_street",
    YOUTUBE_VIDEO_ID_PATTERN: /^[a-zA-Z0-9_-]{11}$/,
    INSTAGRAM_MEMBER_HANDLES: new Set(),
    hookedTimings: new Map(),
    hookedYouTubeVideos,
    document: {
      getElementById(id) {
        return id === "movie_player" ? fakePlayer : null;
      },
      querySelector(sel) {
        if (sel === "ytd-watch-flexy:not([hidden])[video-id]") {
          return domFlexyVideoId ? {
            getAttribute: (name) => (name === "video-id" ? domFlexyVideoId : null),
            querySelectorAll: this.querySelectorAll,
            querySelector: this.querySelector
          } : null;
        }
        if (sel === "ytd-live-chat-frame") {
          return domHasChat
            ? { hidden: false, getAttribute: () => null, getBoundingClientRect: () => ({ height: 400 }) }
            : null;
        }
        if (sel.includes("ytd-watch-metadata h1")) {
          return { textContent: domTitle };
        }
        return null;
      },
      querySelectorAll(sel) {
        if (sel.includes("a[href]")) {
          return domOwnerHref ? [{ getAttribute: () => domOwnerHref }] : [];
        }
        return [];
      }
    },
    chrome: {
      runtime: {
        onMessage: {
          addListener(fn) {
            runtimeMessageListener = fn;
          }
        }
      }
    },
    isVisiblePlayerControl: () => true,
    findVideoElement: () => fakeVideo,
    updateSettings(patch) {
      state.settings = core.normalizeSettings({ ...state.settings, ...patch });
      if (patch.youtubeEnabled) ctx.requestHookedTiming();
    },
    openPrivacyOptions() {},
    requestHookedTiming() {
      requestedTiming += 1;
    },
    refreshSessions() {
      refreshed += 1;
    },
    setStatus(text) {
      statusText = text;
    },
    resumeHighestQualityAutomation() {},
    pauseHighestQualityAutomation() {},
    stopLivePresence() {},
    stopLiveSync() {}
  });

  vm.runInContext(section(contentSource, "  function broadcastRouteMatch(", "  function waitForInitialPageContent("), ctx);
  vm.runInContext(section(contentSource, "  function readBroadcastInfo(", "  function guardArtistNavigation("), ctx);
  vm.runInContext(section(contentSource, "  function postIdFromRoute(", "  function requestHookedTiming("), ctx);
  vm.runInContext(section(contentSource, "  function currentBroadcastInfo(", "  window.addEventListener(\"message\""), ctx);
  vm.runInContext(section(contentSource, "  function replayAnchorKey(", "  function normalizeReplayAnchors("), ctx);
  vm.runInContext(section(contentSource, "  function isAdVideo(", "  function visibleVideos("), ctx);
  vm.runInContext(section(contentSource, "  function videoPlayerRoot(", "  function rememberBoundRouteVideos("), ctx);
  vm.runInContext(section(contentSource, "  function hasVisibleAdIndicator(", "  function mainVideoScore("), ctx);
  vm.runInContext(section(contentSource, "  function visiblePlayerMenus(", "  function qualityCandidates("), ctx);
  vm.runInContext(section(contentSource, "  chrome.runtime.onMessage.addListener", "  chrome.storage.onChanged.addListener"), ctx);
  vm.runInContext(section(contentSource, '  window.addEventListener("message"', '  function ensureHostParent('), ctx);
  requestedTiming = 0;
  function answerProbe(eligible) {
    metadataListener({ source: ctx.window, origin: location.origin,
      data: { source: ctx.YOUTUBE_HOOK_MESSAGE_SOURCE, videoId: pendingProbe.videoId,
        probeId: pendingProbe.probeId, eligible } });
  }

  // Tracking query params ignored, different videoId changes selection key
  assert.equal(ctx.broadcastSelectionKey(), "https://www.youtube.com/watch|csLive12345");
  location.search = "?v=csLive12345&pp=ygU=";
  assert.equal(ctx.broadcastSelectionKey(), "https://www.youtube.com/watch|csLive12345");
  location.search = "?v=otherVid123";
  assert.equal(ctx.broadcastSelectionKey(), "https://www.youtube.com/watch|otherVid123");

  // Stale DOM (flexy video-id mismatch) rejected before hooked info arrives
  assert.equal(ctx.isLiveRoute(), false, "SPA 전환 중 이전 영상 DOM을 오인하면 안 됩니다.");

  // @CUTIE_STREET live via DOM (pre-hook)
  location.search = "?v=csLive12345";
  assert.equal(ctx.isLiveRoute(), true);

  // Fake lookalike channel rejected
  domOwnerHref = "/@CUTIE_STREET_FAN";
  assert.equal(ctx.isLiveRoute(), false, "유사 핸들 채널은 제외해야 합니다.");
  domOwnerHref = "/@CUTIE_STREET";

  // Authoritative hooked metadata: normal MV on @CUTIE_STREET rejected even if DOM looks noisy
  hookedYouTubeVideos.set("csLive12345", {
    videoId: "csLive12345",
    isCutieStreet: true,
    isLiveContent: false
  });
  assert.equal(ctx.isLiveRoute(), false, "공식 채널의 일반 업로드 영상/MV에는 표시하면 안 됩니다.");

  // Authoritative hooked metadata: other channel rejected
  hookedYouTubeVideos.set("csLive12345", {
    videoId: "csLive12345",
    isCutieStreet: false
  });
  assert.equal(ctx.isLiveRoute(), false, "다른 채널 영상에는 표시하면 안 됩니다.");

  // Authoritative hooked metadata: @CUTIE_STREET upcoming live allowed as live
  const startTs = Date.UTC(2026, 11, 26, 11, 0);
  hookedYouTubeVideos.set("csLive12345", {
    videoId: "csLive12345",
    isCutieStreet: true,
    isLiveContent: true,
    isLive: false,
    isLiveNow: false,
    isUpcoming: true,
    startTimestamp: startTs,
    endTimestamp: null,
    title: "CUTIE STREET 生配信",
    author: "CUTIE STREET"
  });
  assert.equal(ctx.isLiveRoute(), true, "시작 대기 화면에서도 표시되어야 합니다.");
  assert.equal(ctx.currentBroadcastInfo().live, true);
  assert.equal(ctx.currentBroadcastInfo().platform, "youtube");
  assert.equal(ctx.currentBroadcastInfo().startedAt, startTs);
  const missingTiming = hookedYouTubeVideos.get("csLive12345");
  missingTiming.startTimestamp = null;
  missingTiming.isUpcoming = false;
  assert.equal(ctx.currentBroadcastInfo().startedAt, null);
  assert.equal(ctx.currentBroadcastInfo().onAirStartAt, null);
  assert.equal(ctx.currentBroadcastInfo().exactOnAirStart, false);
  assert.equal(ctx.currentBroadcastInfo().live, true);
  assert.equal(ctx.currentBroadcastInfo().liveToVod, false);

  // Authoritative hooked metadata: @CUTIE_STREET live archive/replay allowed as VOD
  hookedYouTubeVideos.set("csLive12345", {
    videoId: "csLive12345",
    isCutieStreet: true,
    isLiveContent: true,
    isLive: false,
    isLiveNow: false,
    isUpcoming: false,
    startTimestamp: startTs,
    endTimestamp: startTs + 3600000,
    title: "2026年12月15日 板倉可奈 生誕オンライン特典会",
    author: "CUTIE STREET"
  });
  domPlayerClasses.delete("ytp-live");
  fakeVideo.duration = 3600;
  assert.equal(ctx.isLiveRoute(), true, "공식 채널 라이브 다시보기에서도 표시되어야 합니다.");
  const replayInfo = ctx.currentBroadcastInfo();
  assert.equal(replayInfo.live, false);
  assert.equal(replayInfo.liveToVod, true);
  assert.equal(replayInfo.exactOnAirStart, true);

  // Replay anchor key for YouTube
  assert.equal(ctx.currentReplayAnchorKey(), "youtube:video:csLive12345");
  assert.equal(ctx.replayAnchorKey("youtube:video:csLive12345"), "youtube:video:csLive12345");
  assert.equal(ctx.replayAnchorKey("youtube:video:bad"), null);

  // /live/{id} and /@CUTIE_STREET/live shortcut
  location.pathname = "/live/csLive12345";
  location.search = "";
  assert.equal(ctx.isLiveRoute(), true);
  location.pathname = "/@CUTIE_STREET/live";
  assert.equal(ctx.isLiveRoute(), true);
  domFlexyVideoId = "";
  assert.equal(ctx.isLiveRoute(), false, "An offline shortcut cannot use a trailer or cached watch ID");
  domFlexyVideoId = "csLive12345";
  location.pathname = "/";
  assert.equal(ctx.isLiveRoute(), false);
  location.pathname = "/shorts/csLive12345";
  assert.equal(ctx.isLiveRoute(), false);

  // youtubeEnabled=false completely disables YouTube overlay (including restore button via isLiveRoute()===false)
  location.pathname = "/watch";
  location.search = "?v=csLive12345";
  state.settings.youtubeEnabled = false;
  assert.equal(ctx.isLiveRoute(), false, "youtubeEnabled=false면 YouTube에서 완전히 숨겨야 합니다.");
  assert.equal(ctx.isYouTubeLiveRoute(), true);

  // Clicking toolbar icon / Alt+Shift+K on @CUTIE_STREET live re-enables YouTube overlay
  runtimeMessageListener({ type: "toggle-cutiestreet-overlay" });
  assert.equal(state.settings.youtubeEnabled, false);
  answerProbe(true);
  assert.equal(state.settings.youtubeEnabled, true);
  assert.equal(state.settings.visible, true);
  assert.equal(refreshed, 0, "Wait for fresh metadata before opening a translation connection");
  assert.equal(requestedTiming, 1);
  assert.match(statusText, /YouTube 번역창을 다시 켰습니다/);

  // Clicking toolbar icon on another channel must NOT enable YouTube or hide Weverse/IG visible state
  state.settings.youtubeEnabled = false;
  state.settings.visible = true;
  hookedYouTubeVideos.set("otherVid123", { videoId: "otherVid123", isCutieStreet: false });
  location.search = "?v=otherVid123";
  domFlexyVideoId = "otherVid123";
  runtimeMessageListener({ type: "toggle-cutiestreet-overlay" });
  answerProbe(false);
  assert.equal(
    state.settings.youtubeEnabled,
    false,
    "다른 채널에서 툴바 아이콘을 눌러도 YouTube 번역창이 켜지면 안 됩니다."
  );
  assert.equal(state.settings.visible, true);

  state.settings.youtubeEnabled = true;
  state.settings.visible = true;
  runtimeMessageListener({ type: "toggle-cutiestreet-overlay" });
  assert.equal(
    state.settings.visible,
    true,
    "다른 YouTube 채널에서 툴바 아이콘을 눌러도 전역 visible 설정을 끄면 안 됩니다."
  );

  // YouTube ad detection uses .ad-showing, not googlevideo.com URL
  assert.equal(ctx.isAdVideo(fakeVideo), false);
  assert.equal(ctx.hasVisibleAdIndicator(fakePlayer), false);
  domPlayerClasses.add("ad-showing");
  assert.equal(ctx.isAdVideo(fakeVideo), true);
  assert.equal(ctx.hasVisibleAdIndicator(fakePlayer), true);
  domPlayerClasses.delete("ad-showing");

  // YouTube settings menu avoidance
  assert.equal(ctx.visiblePlayerMenus(fakePlayer).length, 0);
  domSettingsMenuVisible = true;
  assert.equal(ctx.visiblePlayerMenus(fakePlayer).length, 1);
}

(async () => {
  await testYouTubePageHook();
  testContentYouTubeBehavior();
  console.log("youtube tests: all assertions passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
