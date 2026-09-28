"use strict";

// Local, silent browser fixture. No external media, accounts or network APIs.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const source = fs.readFileSync(path.join(__dirname, "../content.js"), "utf8");
const from = source.indexOf("  function guardArtistNavigation(");
const to = source.indexOf("  const HOOK_MESSAGE_SOURCE", from);
assert.ok(from >= 0 && to > from);
const guard = source.slice(from, to).replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="ko"><meta charset="utf-8">
<title>아티스트 이동 방지 테스트</title>
<style>body{font:18px sans-serif;padding:32px;background:#171717;color:white}
button,[role=button]{cursor:pointer;padding:16px}section{margin:18px 0}
.DivAsButton-_-div_as_button{border:2px solid #b53e43;padding:24px;max-width:640px}
button{margin:8px}#result{padding:20px;background:#263e40}</style>
<h1>아티스트 이동 방지 테스트</h1><p>실제 방송·음성·외부 전송이 없는 로컬 시험 화면입니다.</p>
<section class="live-post-detail-layout-_-post_profiles">
  <div role="button" tabindex="0" class="DivAsButton-_-div_as_button" id="artist">
    <span class="media-post-profile-_-profile">시험 아티스트</span>
    <button id="community">시험 커뮤니티</button>
  </div>
</section>
<button id="player">영상 조작 시험</button><button id="comment">댓글 작성자 시험</button>
<div id="overlay-host"><button id="overlay">오버레이 버튼 시험</button></div>
<p id="result" role="status">방송 화면 유지 · 이동 0회</p>
<script>
const state={privacyConsent:true,settings:{visible:true}};
const host=document.getElementById('overlay-host');
const isWeversePage=()=>true, isLiveRoute=()=>true;
const isTrustedUiEvent=event=>event?.isTrusted===true;
${guard}
window.addEventListener('click',guardArtistNavigation,true);
let moves=0;
document.addEventListener('click',event=>{
  const target=event.target;
  const result=document.getElementById('result');
  if(target.closest('#artist')){
    moves++;
    result.textContent=(target.closest('#community')?'커뮤니티':'아티스트')+' 이동 허용 · 이동 '+moves+'회';
  } else if(target.closest('button')) {
    result.textContent=target.closest('button').textContent+' 정상 동작 · 이동 '+moves+'회';
  }
});
</script></html>`;
const server = http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  response.end(html);
});
server.listen(0, "127.0.0.1", () => {
  console.log(`Silent test fixture: http://127.0.0.1:${server.address().port}/`);
});
setTimeout(() => server.close(), 5 * 60 * 1000).unref();
