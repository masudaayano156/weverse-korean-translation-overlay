// YouTube 페이지가 원래 받아오는 공개 플레이어 응답에서 CUTIE STREET 공식 채널의
// 라이브 여부·시각·제목을 확인합니다. 다른 채널은 영상 ID와 제외 여부만 알립니다.
(function hookYouTubePlayerResponses() {
  "use strict";

  const HOOK_MARKER = Symbol.for("weverse-korean-overlay-youtube-hooked");
  if (window.top !== window || window[HOOK_MARKER]) {
    return;
  }
  Object.defineProperty(window, HOOK_MARKER, {
    value: true,
    enumerable: false,
    configurable: false,
    writable: false
  });

  const MESSAGE_SOURCE = "weverse-korean-overlay-youtube-hook";
  const REQUEST_SOURCE = "weverse-korean-overlay-content";
  const REQUEST_TYPE = "request-youtube-info";
  const PRIVACY_TYPE = "privacy-consent";
  const TARGET_CHANNEL_ID = "UCEz-AFAg3EUKsxraad1puQA";
  const TARGET_CHANNEL_HANDLE = "@cutie_street";
  const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;
  const PLAYER_API_PATH_PATTERN = /^\/youtubei\/v1\/player(?:[/?#]|$)/;
  const MAX_RECENT_VIDEOS = 20;
  const xhrIsPlayerApi = Symbol("weverseKoreanOverlayYouTubePlayerApi");
  const xhrObservation = Symbol("weverseKoreanOverlayYouTubeObservation");
  const recentVideos = new Map();
  let privacyConsent = false;
  let allowToolbarProbe = false;
  let consentRevision = 0;

  function isPlayerApiUrl(url) {
    let parsedUrl;
    try {
      parsedUrl = new URL(String(url || ""), window.location.href);
    } catch (_error) {
      return false;
    }
    return (
      parsedUrl.origin === window.location.origin &&
      PLAYER_API_PATH_PATTERN.test(parsedUrl.pathname)
    );
  }

  function parseReasonableTimestamp(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }
    const timestamp = typeof value === "number" ? value : Date.parse(String(value));
    const earliest = Date.UTC(2018, 0, 1);
    const latest = Date.now() + 365 * 24 * 60 * 60 * 1000;
    return Number.isFinite(timestamp) && timestamp >= earliest && timestamp <= latest
      ? timestamp
      : null;
  }

  function extractVideoMetadata(payload) {
    if (!payload || typeof payload !== "object") {
      return null;
    }
    const details = payload.videoDetails;
    const videoId = String(details?.videoId || "");
    if (!VIDEO_ID_PATTERN.test(videoId)) {
      return null;
    }
    const microformat = payload.microformat?.playerMicroformatRenderer;
    const channelId = details.channelId || microformat?.externalChannelId;
    const previous = recentVideos.get(videoId);
    // 채널 ID가 있으면 핸들이나 설명의 링크로 이 판정을 뒤집지 않습니다.
    if ((channelId && channelId !== TARGET_CHANNEL_ID) ||
        (microformat?.externalChannelId && microformat.externalChannelId !== TARGET_CHANNEL_ID)) {
      return { videoId, isCutieStreet: false };
    }
    if (!channelId && !previous?.isCutieStreet) return null;
    const broadcast = microformat?.liveBroadcastDetails;
    const startTimestamp = parseReasonableTimestamp(broadcast?.startTimestamp);
    const endTimestamp = parseReasonableTimestamp(broadcast?.endTimestamp);
    const wasBroadcast = previous?.isCutieStreet && previous.isLiveContent;
    const isLiveContent = details.isLiveContent !== false && Boolean(
      details.isLiveContent || broadcast || details.isLive || details.isUpcoming || wasBroadcast
    );
    if (!isLiveContent) {
      if (details.isLiveContent === false) return { videoId, isCutieStreet: true, isLiveContent: false };
      return null;
    }

    const ended = endTimestamp ?? previous?.endTimestamp ?? null;
    const liveFlag = broadcast?.isLiveNow ?? details.isLive;
    const live = !ended && (liveFlag === true ||
      (liveFlag == null && details.isUpcoming !== true && previous?.isLive === true));
    const upcoming = !live && !ended && (details.isUpcoming ?? previous?.isUpcoming) === true;
    return {
      videoId, isCutieStreet: true, isLiveContent: true,
      isLive: live, isLiveNow: live, isUpcoming: upcoming,
      startTimestamp: startTimestamp ?? previous?.startTimestamp ?? null,
      endTimestamp: ended,
      title: String(details.title || previous?.title || "").slice(0, 300),
      author: "CUTIE STREET"
    };
  }

  function postVideoMetadata(metadata) {
    if (!metadata || !VIDEO_ID_PATTERN.test(String(metadata.videoId || ""))) {
      return;
    }
    window.postMessage(
      {
        source: MESSAGE_SOURCE,
        ...metadata
      },
      window.location.origin
    );
  }

  function publish(payload, extraTiming = null) {
    const metadata = extractVideoMetadata(payload);
    if (!metadata) return null;
    if (metadata.isLiveContent && extraTiming) {
      metadata.startTimestamp ??= parseReasonableTimestamp(extraTiming.startTimestamp);
      if (!metadata.isLive && !metadata.isUpcoming) {
        metadata.endTimestamp ??= parseReasonableTimestamp(extraTiming.endTimestamp);
      }
    }
    recentVideos.delete(metadata.videoId);
    recentVideos.set(metadata.videoId, metadata);
    while (recentVideos.size > MAX_RECENT_VIDEOS) {
      recentVideos.delete(recentVideos.keys().next().value);
    }
    postVideoMetadata(metadata);
    return metadata;
  }

  function inspectText(text) {
    try {
      publish(JSON.parse(text));
    } catch (_error) {
      // 형식이 다른 응답은 무시합니다.
    }
  }

  function currentPageVideoId() {
    try {
      const url = new URL(window.location.href);
      if (url.pathname === "/watch") {
        const videoId = url.searchParams.get("v") || "";
        return VIDEO_ID_PATTERN.test(videoId) ? videoId : "";
      }
      const liveMatch = /^\/live\/([a-zA-Z0-9_-]{11})(?:\/|$)/.exec(url.pathname);
      if (liveMatch) {
        return liveMatch[1];
      }
    } catch (_error) {
      // 잘못된 URL은 무시합니다.
    }
    return "";
  }

  function isTargetChannelLiveShortcut() {
    const path = String(window.location.pathname || "").replace(/\/$/, "");
    return path.toLowerCase() === "/" + TARGET_CHANNEL_HANDLE + "/live" ||
      path === "/channel/" + TARGET_CHANNEL_ID + "/live";
  }

  function readLivePlayerResponse(requestedVideoId, probeId = "") {
    const watch = document.querySelector("ytd-watch-flexy:not([hidden])[video-id]");
    const activeId = watch?.getAttribute("video-id");
    const targetId = currentPageVideoId() || (isTargetChannelLiveShortcut() && activeId);
    if (!targetId || !VIDEO_ID_PATTERN.test(targetId) ||
        (requestedVideoId && targetId !== requestedVideoId)) return null;
    const candidates = [];
    try {
      const player = document.getElementById("movie_player");
      if (typeof player?.getPlayerResponse === "function") {
        candidates.push(player.getPlayerResponse());
      }
    } catch (_error) {}
    try {
      const flexyResponse =
        watch?.playerData?.playerResponse ||
        watch?.playerData ||
        watch?.data?.playerResponse;
      if (flexyResponse) {
        candidates.push(flexyResponse);
      }
    } catch (_error) {}
    try {
      if (window.ytInitialPlayerResponse) {
        candidates.push(window.ytInitialPlayerResponse);
      }
    } catch (_error) {}

    for (const candidate of candidates) {
      const candidateId = String(candidate?.videoDetails?.videoId || "");
      if (!VIDEO_ID_PATTERN.test(candidateId)) {
        continue;
      }
      if (targetId && candidateId !== targetId) {
        continue;
      }
      if (probeId) {
        const probe = extractVideoMetadata(candidate);
        if (!probe) continue;
        postVideoMetadata({ videoId: targetId, probeId,
          eligible: probe.isCutieStreet === true && probe.isLiveContent === true });
        return probe;
      }
      // 첫 응답에 시각이 빠져 있어도 같은 영상의 초기 데이터에서 보완합니다.
      // 플레이어의 현재 상태를 과거 대기/라이브 플래그로 되돌리지 않습니다.
      const timingSource = candidates.find(other =>
        other?.videoDetails?.videoId === targetId &&
        other.videoDetails.channelId === TARGET_CHANNEL_ID &&
        other.microformat?.playerMicroformatRenderer?.liveBroadcastDetails?.startTimestamp
      );
      const extra = timingSource?.microformat.playerMicroformatRenderer.liveBroadcastDetails;
      const published = publish(candidate, extra);
      if (published) return published;
    }
    if (probeId) return null;
    const cached = recentVideos.get(targetId);
    if (cached) {
      postVideoMetadata(cached);
      return cached;
    }
    return null;
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    const data = event.data;
    if (
      data?.source === REQUEST_SOURCE &&
      data?.type === PRIVACY_TYPE &&
      typeof data.granted === "boolean"
    ) {
      allowToolbarProbe = data.granted && data.youtubeEnabled === false;
      const enabled = data.granted && !allowToolbarProbe;
      if (privacyConsent !== enabled) {
        consentRevision += 1;
      }
      privacyConsent = enabled;
      if (!privacyConsent) {
        recentVideos.clear();
      } else {
        readLivePlayerResponse("");
      }
      return;
    }
    if (data?.source === REQUEST_SOURCE && data.type === REQUEST_TYPE &&
        typeof data.probeId === "string" && data.probeId && allowToolbarProbe) {
      // 완전히 꺼진 상태에서 툴바를 누른 경우에만 현재 영상의 지원 여부를 답합니다.
      readLivePlayerResponse(data.videoId, data.probeId);
      return;
    }
    if (
      !privacyConsent ||
      !data ||
      data.source !== REQUEST_SOURCE ||
      data.type !== REQUEST_TYPE
    ) {
      return;
    }
    readLivePlayerResponse(data.videoId);
  });

  function handleNavigationOrPlayerUpdate() {
    if (!privacyConsent) {
      return;
    }
    readLivePlayerResponse("");
  }

  window.addEventListener("yt-navigate-finish", handleNavigationOrPlayerUpdate);
  window.addEventListener("yt-player-updated", handleNavigationOrPlayerUpdate);
  document.addEventListener?.("DOMContentLoaded", handleNavigationOrPlayerUpdate, {
    once: true
  });

  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function patchedFetch(input) {
      const result = Reflect.apply(originalFetch, this, arguments);
      if (!privacyConsent) return result;
      const requestRevision = consentRevision;
      try {
        const requestUrl = typeof input === "string" || input instanceof URL
          ? String(input)
          : input?.url;
        if (isPlayerApiUrl(requestUrl)) {
          result.then(
            (response) => {
              if (
                !privacyConsent ||
                consentRevision !== requestRevision
              ) {
                return;
              }
              const responseRevision = consentRevision;
              try {
                response.clone().text().then(
                  (text) => {
                    if (privacyConsent && consentRevision === responseRevision) {
                      inspectText(text);
                    }
                  },
                  () => {}
                );
              } catch (_error) {
                // 응답 복제 실패 시 원래 요청만 유지합니다.
              }
            },
            () => {}
          );
        }
      } catch (_error) {
        // 관찰 실패가 YouTube 요청에 영향을 주지 않게 합니다.
      }
      return result;
    };
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  function clearXhrObservation(xhr, expectedObservation) {
    const observation = xhr[xhrObservation];
    if (
      !observation ||
      (expectedObservation && observation !== expectedObservation)
    ) {
      return;
    }
    xhr[xhrObservation] = null;
    try {
      xhr.removeEventListener("load", observation.onLoad);
      xhr.removeEventListener("abort", observation.onDone);
      xhr.removeEventListener("error", observation.onDone);
      xhr.removeEventListener("timeout", observation.onDone);
      xhr.removeEventListener("loadend", observation.onDone);
    } catch (_error) {
      // 이미 정리된 XHR은 무시합니다.
    }
  }

  XMLHttpRequest.prototype.open = function patchedOpen(method, url) {
    clearXhrObservation(this);
    try {
      this[xhrIsPlayerApi] = isPlayerApiUrl(url);
    } catch (_error) {
      this[xhrIsPlayerApi] = false;
    }
    return Reflect.apply(originalOpen, this, arguments);
  };

  XMLHttpRequest.prototype.send = function patchedSend() {
    clearXhrObservation(this);
    try {
      if (privacyConsent && this[xhrIsPlayerApi]) {
        const observation = {};
        const requestRevision = consentRevision;
        const onDone = () => clearXhrObservation(this, observation);
        const onLoad = () => {
          if (
            !privacyConsent ||
            consentRevision !== requestRevision ||
            this[xhrObservation] !== observation ||
            !this[xhrIsPlayerApi]
          ) {
            return;
          }
          try {
            try {
              if (this.responseType === "" || this.responseType === "text") {
                inspectText(this.responseText);
              } else if (this.responseType === "json") {
                publish(this.response);
              }
            } catch (_error) {
              // 읽을 수 없는 응답 형식은 무시합니다.
            }
          } finally {
            clearXhrObservation(this, observation);
          }
        };
        observation.onLoad = onLoad;
        observation.onDone = onDone;
        this[xhrObservation] = observation;
        this.addEventListener("load", onLoad);
        this.addEventListener("abort", onDone);
        this.addEventListener("error", onDone);
        this.addEventListener("timeout", onDone);
        this.addEventListener("loadend", onDone);
      }
    } catch (_error) {
      // 관찰 실패가 YouTube 요청에 영향을 주지 않게 합니다.
    }
    try {
      return Reflect.apply(originalSend, this, arguments);
    } catch (error) {
      clearXhrObservation(this);
      throw error;
    }
  };
})();
