/* 튠잉 연습 도우미 채팅 (오른쪽 아래 고정)
   - TUNEING_CHAT_URL 이 있으면 그 주소(구글 Apps Script 등)로 질문을 보내 AI 답변을 받음
   - 없으면 내장 도우미: 자주 묻는 질문 + 내 최근 결과 설명 */
(function(){
const CHAT_URL = window.TUNEING_CHAT_URL || '';
const PAGE = (location.pathname.split('/').pop()||'index.html').replace('.html','');
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);

const FAQ = [
 [/펜타|즉흥|애드리브|코드톤|블루노트|포지션/, '펜타토닉 연습실\n· 스케일 연습: 키·포지션(1~5번) 골라 상행·하행을 음마다 채점\n· 즉흥 연습: 코드 진행(블루스·록·발라드·랜덤·직접 입력) 반주 위에서 자유롭게 → 스케일 음·코드톤 착지·리듬·음정·프레이징·다양성 6가지 피드백\n· 코드톤 = 지금 코드의 음 (Am = A·C·E) · 1·3박에 코드톤을 두면 안정적\n· 블루노트 = 마이너 펜타토닉에 넣는 ♭5 음 (A 마이너면 Eb), 스케일 밖으로 치지 않음'],
 [/바이브|믹싱|믹스|스튜디오/, '바이브 믹싱 = 원하는 느낌을 말로 쓰면 믹스가 자동으로 바뀌는 기능 (튠잉 스튜디오)\n· 예: 보컬 앞으로 / 드럼 펀치감 있게 / 전체적으로 공간감 넓게 / 따뜻하게 / 로파이 감성\n· 살짝·많이로 정도 조절\n· 바뀐 값은 기록에 표시, 되돌리기 가능'],
 [/스템|분리/, '튠잉 스템 = 곡 하나를 보컬·드럼·베이스·기타·피아노·그 밖의 악기 6트랙으로 나누는 기능\n· 내 컴퓨터에서 분리 도우미(tuneing_sep.py)를 켜야 사용 가능\n· 이미 나뉜 스템 파일은 스튜디오에서 바로 불러오기 가능'],
 [/버징|지글|잡음.*프렛/, '버징 = 줄이 프렛에 부딪혀 지글거리는 소리\n· 손가락 끝을 세워 프렛 바로 뒤를 꽉 누르기\n· 피킹 순간 손가락 힘이 빠지지 않게 유지\n· 모든 줄에서 계속 나면 기타 줄 높이(액션)가 너무 낮을 수 있음 → 악기점 점검'],
 [/서스테인|끊[겨기]|일찍 죽|소리.*짧/, '서스테인 = 음이 끝까지 울리는 정도\n· 다음 음을 누를 때까지 앞 손가락 힘 유지\n· 다른 손가락·손바닥이 줄에 닿지 않게\n· 피킹 직후 손을 줄에 대지 않기'],
 [/뮤트|울림|잡음|줄 넘/, '뮤트 = 안 치는 줄 소리 막기\n· 줄을 넘어갈 때 앞 줄이 계속 울리는지 확인\n· 왼손 검지 배로 주변 줄 살짝 덮기\n· 오른손 손날로 굵은 줄 덮기'],
 [/피킹 세기|세기|들쭉날쭉|업피킹/, '피킹 세기 = 음마다 소리 크기가 고른 정도\n· 업피킹이 약해지기 쉬움 → 다운·업 같은 깊이로\n· 피크는 줄에 조금만 걸치기\n· 느린 BPM에서 소리 크기만 듣고 연습'],
 [/박자|빠름|늦음|ms|흔들림|메트로놈/, '박자 = 메트로놈 클릭과 친 순간의 차이(ms)\n· 판정 기준: 넉넉 ±40ms · 보통 ±25ms · 엄격 ±15ms\n· 파랑 = 빨랐음 · 주황 = 늦었음\n· 흔들림이 크면 BPM을 10~20 낮춰서 먼저 고르게'],
 [/음정|반음|높게|낮게|센트|조율|튜닝/, '음정 = 맞는 음을 정확한 높이로 쳤는지\n· "반음의 12%" = 반음 간격의 12%만큼 어긋남\n· 높게 눌림: 줄을 너무 세게 누르거나 옆으로 밀었을 때\n· 녹음 전 튜너로 조율 필수'],
 [/보류/, '채점 보류 = 맞은 음이 절반 미만이라 점수를 매기지 않은 상태\n· 멀티이펙터라면 이펙트 끄고 클린 톤\n· 조율 확인\n· 시작 프렛·패턴이 화면 타브와 같은지 확인'],
 [/레벨|게인|작아|소리가 안|안 들/, '입력 레벨 맞추기\n· 가장 세게 칠 때 초록 구간(-18 ~ -6dB)\n· 오디오 인터페이스나 멀티이펙터의 GAIN(입력) 노브로 조절\n· 빨간색까지 올라가면 너무 큼 → 줄이기'],
 [/인터페이스|멀티|이펙터|연결|usb|USB|입력 장치|스칼렛/, '연결 순서\n1. 기타 → 오디오 인터페이스 또는 멀티이펙터(USB)\n2. USB를 컴퓨터에 연결\n3. "입력 장치 연결" → 목록에서 장치 선택\n4. 이펙트 끄고 클린 톤\n· 메트로놈은 이어폰·헤드폰으로'],
 [/마이크|권한|허용|막/, '마이크 권한\n· 주소창 왼쪽 자물쇠 아이콘 → 마이크 → 허용 → 새로고침\n· 윈도우: 설정 → 개인 정보 → 마이크 → 앱 접근 켜기\n· 크롬 사용 권장'],
 [/이어폰|스피커|헤드폰/, '메트로놈은 이어폰·헤드폰으로\n· 스피커로 틀면 클릭이 녹음에 섞여 박자 판정이 틀어짐\n· 오디오 인터페이스의 헤드폰 단자 사용 권장'],
 [/bpm|BPM|템포|속도|얼마나 빠르/, 'BPM 정하는 법\n· 처음엔 60~80에서 시작\n· 박자 점수가 꾸준히 80점 넘으면 5씩 올리기\n· 점수가 떨어지면 다시 5~10 내리기'],
 [/크로매틱|1-2-3-4/, '크로매틱 = 한 줄에서 1·2·3·4번 손가락으로 한 프렛씩 차례로 치는 연습\n· 손가락 독립·박자·뮤트를 한 번에 연습\n· 손가락은 프렛 바로 뒤에, 쓰지 않는 손가락도 지판 가까이'],
 [/벤딩|밴딩/, '온음 벤딩 = 줄을 밀어 두 프렛 위 음까지 올리기\n· 약지 뒤에 중지·검지를 붙여 같이 밀기\n· 손가락보다 손목을 돌려서 밀기\n· 목표음을 먼저 들어 보고 같은 높이까지'],
 [/슬라이드/, '슬라이드 = 줄을 누른 채 미끄러져 다른 프렛으로 이동\n· 누르는 힘을 조금 빼고 미끄러지기\n· 도착 프렛에서 다시 힘 주기\n· 박에 맞춰 도착'],
 [/비브라토/, '비브라토 = 음을 일정하게 올렸다 내렸다 흔들기\n· 원래 음 아래로 내려가지 않게\n· 폭과 속도를 일정하게\n· 박(8분·16분)에 맞춰 흔들기'],
 [/해머링|풀링|해머|풀오프/, '해머링·풀링\n· 해머링: 손가락을 프렛 바로 뒤에 빠르게 내려치기\n· 풀링: 줄을 아래로 살짝 튕기며 떼기\n· 풀링 때 줄이 옆으로 끌려 음이 높아지지 않게'],
 [/타브|유튜브|분리|곡/, '곡 연습 순서\n1. 유튜브 주소 또는 음원 파일 불러오기\n2. 솔로 구간 시작·끝 지정\n3. "이 구간 타브 만들기"\n4. "타브 소리로 듣기"로 원곡과 비교 후 틀린 음 수정\n5. 느린 속도부터 녹음'],
 [/요금|가격|유료|무료/, '현재 MVP는 무료 체험 중'],
 [/기록|저장|개인정보/, '기록\n· 녹음 소리는 이 브라우저 안에서만 분석, 서버로 보내지 않음\n· 점수 기록은 이 브라우저에만 저장\n· 서비스 개선용 익명 이용 기록(방문·버튼·점수)만 수집'],
];

function lastResult(){
  const r = window.__last; if(!r || r.error) return null; return r;
}
function explainResult(){
  const r = lastResult();
  if(!r) return '아직 이 페이지에서 분석한 결과가 없음\n· "예시 연주로 체험" 또는 녹음 후 다시 질문';
  if(((document.getElementById('cScore')||{}).textContent||'').trim()==='보류') return '최근 결과: 채점 보류\n· 맞은 음이 너무 적어 점수를 매기지 않음\n· 멀티이펙터라면 이펙트 끄고 클린 톤\n· 조율과 시작 프렛·패턴 확인 후 다시 녹음';
  const coach = [...document.querySelectorAll('#coach li b')].map(b=>b.textContent.trim()).slice(0,3);
  let parts = [];
  if(r.cards){ parts = r.cards.map(c=>[c[0], c[1]]); }
  else { [['박자',r.sTime],['음정',r.sPitch],['뮤트',r.sMute],['피킹 세기',r.sDyn],['버징',r.sBuzz],['서스테인',r.sSus]].forEach(x=>{ if(x[1]!=null) parts.push(x); }); }
  const sc = (document.getElementById('cScore')||{}).textContent || r.score;
  const low = parts.slice().sort((a,b)=>a[1]-b[1])[0];
  let t = `최근 결과: 종합 ${sc}\n` + parts.map(p=>`· ${p[0]} ${p[1]}`).join('\n');
  if(low) t += `\n\n가장 낮은 항목: ${low[0]} (${low[1]}점)`;
  if(coach.length) t += `\n가장 먼저 고칠 것:\n` + coach.map((c,i)=>`${i+1}. ${c}`).join('\n');
  return t;
}
function localAnswer(q){
  if(/점수|결과|왜|낮|내 연주|어디가|뭐가 문제/.test(q) && !/버징|서스테인|뮤트|세기/.test(q)) return explainResult();
  for(const [re, a] of FAQ){ if(re.test(q)) return a; }
  return '이 질문은 아직 답을 준비하지 못함\n· 아래 버튼에서 골라 보기\n· 또는 "버징", "입력 레벨", "BPM", "내 결과"처럼 짧게 질문';
}
function context(){
  const v = id => { const e=document.getElementById(id); return e ? (e.selectedOptions ? e.selectedOptions[0].text : e.value) : undefined; };
  return { page: PAGE, title: document.title, bpm: v('bpm'), strict: v('strict'), result: lastResult() ? explainResult() : null };
}
async function aiAnswer(q, hist){
  const r = await fetch(CHAT_URL, { method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({ type:'chat', q, hist: hist.slice(-6), ctx: context() }) });
  const j = await r.json(); if(!j || !j.answer) throw new Error('no answer'); return j.answer;
}

function build(){
  if(document.getElementById('tchat')) return;
  const w = document.createElement('div'); w.id='tchat';
  w.innerHTML = `
  <button type="button" class="tc-fab" aria-label="연습 도우미에게 질문" aria-expanded="false"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 9.5h8M8 12.5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
  <section class="tc-panel" role="dialog" aria-label="튠잉 연습 도우미" hidden>
    <header><b>연습 도우미</b><span class="tc-mode">${CHAT_URL?'AI 답변':'기본 도우미'}</span><button type="button" class="tc-x" aria-label="닫기">✕</button></header>
    <div class="tc-log" aria-live="polite"></div>
    <div class="tc-chips"></div>
    <form class="tc-form"><input type="text" class="tc-in" placeholder="예: 버징이 뭐야? 내 결과 설명해 줘" aria-label="질문 입력" autocomplete="off"><button type="submit" class="tc-send">전송</button></form>
  </section>`;
  document.body.appendChild(w);
  const fab=w.querySelector('.tc-fab'), panel=w.querySelector('.tc-panel'), log=w.querySelector('.tc-log'), inp=w.querySelector('.tc-in'), chips=w.querySelector('.tc-chips');
  const hist=[];
  const add=(who,t)=>{ const d=document.createElement('div'); d.className='tc-m '+who; d.innerHTML=esc(t).replace(/\n/g,'<br>'); log.appendChild(d); log.scrollTop=log.scrollHeight; return d; };
  const CH=['내 결과 설명','버징이 뭐야?','입력 레벨 맞추기','멀티이펙터 연결','BPM 얼마로?','채점 보류가 뭐야?'];
  chips.innerHTML=CH.map(c=>`<button type="button">${c}</button>`).join('');
  chips.querySelectorAll('button').forEach(b=>b.onclick=()=>ask(b.textContent));
  async function ask(q){
    q=q.trim(); if(!q) return; add('me',q); hist.push({role:'user',text:q}); inp.value='';
    try{ if(window.tuneingLog) window.tuneingLog('도우미 질문', q.slice(0,60), PAGE); }catch(e){}
    let a;
    if(CHAT_URL){ const wait=add('bot','답변 작성 중…'); try{ a=await aiAnswer(q,hist); wait.remove(); }catch(e){ wait.remove(); a=localAnswer(q)+'\n\n(AI 연결이 안 돼 기본 도우미가 답함)'; } }
    else a=localAnswer(q);
    add('bot',a); hist.push({role:'bot',text:a});
  }
  const open=v=>{ panel.hidden=!v; fab.setAttribute('aria-expanded',String(v)); w.classList.toggle('open',v); if(v){ if(!log.children.length) add('bot','연습하다 모르는 게 생기면 질문\n· 용어(버징·서스테인·뮤트…)\n· 장비 연결·입력 레벨\n· 내 최근 결과 설명'); setTimeout(()=>inp.focus(),50);} };
  fab.onclick=()=>open(panel.hidden);
  w.querySelector('.tc-x').onclick=()=>{ open(false); fab.focus(); };
  panel.addEventListener('keydown',e=>{ if(e.key==='Escape'){ open(false); fab.focus(); } });
  w.querySelector('.tc-form').onsubmit=e=>{ e.preventDefault(); ask(inp.value); };
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
