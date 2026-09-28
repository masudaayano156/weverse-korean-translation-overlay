"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const fixtureFile = path.join(__dirname, "presence.test.cjs");
const fixture = fs.readFileSync(fixtureFile, "utf8");
const fixtureEnd = fixture.indexOf("async function main()");
assert.ok(fixtureEnd > 0);
// Reuse the existing mock transport/timers, running the real background.js.
const ctx = vm.createContext({
  require: require("node:module").createRequire(fixtureFile), __dirname,
  URL, AbortController, crypto: require("node:crypto").webcrypto, setImmediate, console
});
vm.runInContext(fixture.slice(0, fixtureEnd), ctx);
vm.runInContext(`(async () => {
  const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
  function section(a,b) {
    const from=content.indexOf(a),to=content.indexOf(b,from+a.length);
    assert.ok(from>=0 && to>from); return content.slice(from,to);
  }
  const room = "abcdefghijklmnop", surface = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const handlers = {}, contentTimers = new Map();
  let timerId=0;
  const page = vm.createContext({
    core: require(path.join(root,"core.js")),
    state: {privacyConsent:true,settings:{visible:true},selectedSession:{_id:room,live:true},
      routeGeneration:1,playerMenuSettleTimer:null,playerMenuObserver:null},
    livePresence:{key:null,roomId:null,surfaceId:surface,leaveSent:false,refreshTimer:null},
    PRESENCE_SURFACE_REFRESH_MS:30000,
    window:{addEventListener(name,fn){handlers[name]=fn}},
    document:{visibilityState:"visible",addEventListener(name,fn){handlers[name]=fn}},
    chrome:{runtime:{lastError:null,sendMessage(request,callback){
      listeners.message(request,{tab:{id:1,url:"https://weverse.io/kawaii_lab/live/1-1"}},callback);
    }}},
    setInterval(fn){contentTimers.set(++timerId,fn);return timerId},
    clearInterval(id){contentTimers.delete(id)}, clearTimeout(){},
    isLiveRoute:()=>true, isLiveTranslationMode:()=>true,
    stopLiveSync(){},clearLiveReleaseTimer(){},cancelPendingMessageRender(){},
    resetQualityAutomation(){},pauseHighestQualityAutomation(){},requestHookedTiming(){},
    resumeHighestQualityAutomation(){},refreshSessions(){}
  });
  vm.runInContext(section("  function sendPresenceSignal(","  function closeLiveSyncClient("),page);
  vm.runInContext(section('    document.addEventListener("visibilitychange"',
    '    document.addEventListener("fullscreenchange"'),page);
  page.syncLivePresence();await settle();
  assert.equal(intervalCallbacks.size,1);
  assert.equal(contentTimers.size,1);
  page.document.visibilityState="hidden";
  handlers.visibilitychange();await settle();
  assert.equal(intervalCallbacks.size,1,"Tab hiding/PIP must retain presence");
  assert.equal(mutationCalls.filter(c=>c.name==="presence:disconnect").length,0);

  handlers.pagehide({persisted:true});await settle();
  assert.equal(intervalCallbacks.size,0,"Cached departure must stop background heartbeats");
  assert.equal(contentTimers.size,0);
  assert.equal(mutationCalls.filter(c=>c.name==="presence:disconnect").length,1);
  handlers.pagehide({persisted:true});await settle();
  assert.equal(mutationCalls.filter(c=>c.name==="presence:disconnect").length,1,"Repeated cleanup is idempotent");
  page.document.visibilityState="visible";
  handlers.pageshow({persisted:true});await settle();
  assert.equal(intervalCallbacks.size,1);
  assert.equal(contentTimers.size,1);
  assert.equal(mutationCalls.filter(c=>c.name==="presence:heartbeat").length,2,"Returning registers presence again");

  handlers.pagehide({persisted:false});await settle();
  assert.equal(intervalCallbacks.size,0,"Normal departure also stops heartbeats");
  page.state.privacyConsent=false;
  const count=mutationCalls.length;
  handlers.pageshow({persisted:true});await settle();
  assert.equal(intervalCallbacks.size,0);
  assert.equal(mutationCalls.length,count,"Restoring without consent must not register");
  console.log("presence lifecycle: cached/normal departure, return, hidden-tab/PIP and consent guards passed");
})()`, ctx).catch(error => { console.error(error); process.exitCode = 1; });
