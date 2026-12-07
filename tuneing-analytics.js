/* 튠잉 이용 기록 (구글 애널리틱스 + 구글 시트)
 * 아래 두 줄만 채우면 모든 페이지에 적용돼요. 비워 두면 기록하지 않아요.
 */
var TUNEING_GA_ID = '';      // 구글 애널리틱스 측정 ID. 예: 'G-AB12CD34EF'
var TUNEING_SHEET_URL = 'https://script.google.com/macros/s/AKfycbzBRz1LNPRO9WH2DobzY4Ybt85FHrG6AP6goZqHVKZazq0b4c2Um2m3Lx2gE0X04-h_/exec';  // 구글 시트 Apps Script 웹 앱 주소

(function () {
  var GA = (TUNEING_GA_ID || '').trim(), SHEET = (TUNEING_SHEET_URL || '').trim();
  var page = (document.title || location.pathname).replace(/^튠잉\s*/, '') || '처음 화면';

  // 익명 방문자 ID (이 브라우저에만 저장, 이름·연락처 없음)
  var uid = 'na';
  try {
    uid = localStorage.getItem('tuneing_uid');
    if (!uid) { uid = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 12); localStorage.setItem('tuneing_uid', uid); }
  } catch (e) { uid = 'na'; }
  var sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? '모바일' : 'PC';
  var ref = '';
  try { ref = document.referrer ? new URL(document.referrer).hostname : '직접 방문'; } catch (e) { ref = ''; }

  // 구글 애널리틱스
  if (GA) {
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA); document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA);
  }

  function toSheet(action, value, extra) {
    if (!SHEET) return;
    var body = JSON.stringify({ t: new Date().toISOString(), uid: uid, sid: sid, page: page, action: action, value: value == null ? '' : value, extra: extra || '', ref: ref, device: device });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(SHEET, new Blob([body], { type: 'text/plain;charset=utf-8' }))) return;
      fetch(SHEET, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body });
    } catch (e) {}
  }

  // 페이지에서 부르는 함수: tuneingLog('분석 완료', 82, '녹음 · 80BPM')
  window.tuneingLog = function (action, value, extra) {
    try {
      if (GA && window.gtag) window.gtag('event', String(action).replace(/\s+/g, '_'), { tuneing_value: value == null ? '' : String(value), tuneing_detail: extra || '', page_title: page });
      toSheet(action, value, extra);
    } catch (e) {}
  };

  // 체류 시간: 화면을 실제로 보고 있던 시간만 셈
  var active = 0, since = document.visibilityState === 'visible' ? Date.now() : null, lastSent = -1;
  function flush() {
    if (since != null) { active += Date.now() - since; since = null; }
    var sec = Math.round(active / 1000);
    if (sec !== lastSent) { lastSent = sec; toSheet('체류', sec, ''); }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(); else since = Date.now();
  });
  window.addEventListener('pagehide', flush);

  toSheet('방문', '', '');

  // 안내 문구
  function note() {
    if (!GA && !SHEET) return;
    var p = document.createElement('p');
    p.textContent = '서비스 개선을 위해 익명 이용 기록(방문, 체류 시간, 버튼 사용, 점수)을 모아요. 이름·연락처·녹음 소리는 모으지 않아요.';
    p.style.cssText = 'font-size:12px;color:#7a828e;max-width:70ch;margin:24px max(5vw,16px) 24px;line-height:1.5';
    document.body.appendChild(p);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note); else note();
})();
