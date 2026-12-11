/* 튠잉 공통 UI: 3D 지판(실시간), 연습 기록 저장 */
(function(){
const TUNE = window.TUNE = window.TUNE || {};

/* ---------------- 3D 지판 ---------------- */
const DOTS = [3,5,7,9,15,17,19,21];
function fretPos(f, F){ return (1 - Math.pow(2, -f/12)) / (1 - Math.pow(2, -F/12)); }

const fb = {
  el:null, cam:null, board:null, ns:6, F:17, notes:[], els:[], ring:null,
  raf:0, run0:null, cur:-1, W:0, BW:0, tx:0, lead:0.6,
  mount(){
    if(this.el) return true;
    const el = document.getElementById('fb3d'); if(!el) return false;
    this.el = el;
    el.innerHTML = '<div class="fbleg"><span><i class="c-cur"></i>지금 칠 음</span><span><i class="c-next"></i>다음 음</span><span><i style="background:var(--ok)"></i>정확</span><span><i style="background:var(--early)"></i>빠름</span><span><i style="background:var(--late)"></i>늦음</span></div><div class="fbcam"><div class="fbb"></div></div><div class="fbinfo" id="fbinfo"></div>';
    this.cam = el.querySelector('.fbcam'); this.board = el.querySelector('.fbb'); this.leg = el.querySelector('.fbleg'); this.leg0 = this.leg.innerHTML;
    new ResizeObserver(()=>this.layout()).observe(el);
    return true;
  },
  build(ns, maxFret){
    this.ns = ns; this.F = Math.min(24, Math.max(15, (maxFret||12) + 3));
    const b = this.board; b.innerHTML = '';
    const F = this.F;
    for(let f=1; f<=F; f++){ const d=document.createElement('i'); d.className='fbfret'; d.dataset.f=f; b.appendChild(d); }
    DOTS.filter(f=>f<=F).forEach(f=>{ const d=document.createElement('i'); d.className='fbdot'; d.dataset.f=f; b.appendChild(d); });
    if(F>=12){ ['a','b'].forEach(k=>{ const d=document.createElement('i'); d.className='fbdot fbdot12'+k; d.dataset.f=12; b.appendChild(d); }); }
    for(let s=0; s<ns; s++){ const d=document.createElement('i'); d.className='fbstr'; d.dataset.s=s; d.style.height=(1+ (s/(ns-1||1))*2.6).toFixed(1)+'px'; b.appendChild(d); }
    for(let f=0; f<=F; f++){ if(f%2===0||f===3||f===5||f===7||f===9){ const d=document.createElement('span'); d.className='fbnum'; d.dataset.f=f; d.textContent=f; b.appendChild(d); } }
    this.ring = document.createElement('i'); this.ring.className='fbring'; b.appendChild(this.ring);
  },
  xOf(f){ const F=this.F; if(f<=0) return -18; const a=fretPos(f-1,F), c=fretPos(f,F); return ((a+c)/2)*this.BW; },
  yOf(s){ return ((s+0.5)/this.ns)*100; },
  layout(){
    if(!this.el) return;
    this.W = this.el.clientWidth; this.BW = Math.max(this.W*1.15, this.F*(this.W<700?62:70));
    this.board.style.width = this.BW+'px';
    this.board.querySelectorAll('.fbfret').forEach(d=>{ d.style.left = (fretPos(+d.dataset.f,this.F)*this.BW)+'px'; });
    this.board.querySelectorAll('.fbdot').forEach(d=>{ const x=this.xOf(+d.dataset.f); d.style.left=x+'px'; d.style.top = d.classList.contains('fbdot12a')?'30%':d.classList.contains('fbdot12b')?'70%':'50%'; });
    this.board.querySelectorAll('.fbstr').forEach(d=>{ d.style.top = this.yOf(+d.dataset.s)+'%'; });
    this.board.querySelectorAll('.fbnum').forEach(d=>{ d.style.left = (+d.dataset.f===0? -18 : this.xOf(+d.dataset.f))+'px'; });
    this.els.forEach((e,i)=>{ const n=this.notes[i]; e.style.left=this.xOf(n.fret)+'px'; e.style.top=this.yOf(n.s)+'%'; });
    this.focus(Math.max(0,this.cur), true);
  },
  focus(i, instant){
    const n = this.notes[i]; if(!n || !this.W) return;
    const lo = this.notes.slice(i, i+8).reduce((m,x)=>Math.min(m,this.xOf(x.fret)), 1e9);
    const hi = this.notes.slice(i, i+8).reduce((m,x)=>Math.max(m,this.xOf(x.fret)), -1e9);
    let tx = this.W*0.5 - (lo+hi)/2;
    tx = Math.min(60, Math.max(this.W - this.BW - 40, tx));
    if(Math.abs(tx-this.tx) < 2) return;
    this.tx = tx;
    this.cam.style.transition = instant ? 'none' : 'transform .55s cubic-bezier(.2,.8,.2,1)';
    this.cam.style.setProperty('--tx', tx+'px');
  },
  set(notes, ns, force){
    if(!this.mount()) return;
    if(this.raf && !force) return;
    this.stopLoop();
    this.all = false; if(this.leg && this.leg.innerHTML!==this.leg0) this.leg.innerHTML=this.leg0;
    this.notes = (notes||[]).map(n=>({s:n.s, fret:Math.max(0,n.fret|0), finger:n.finger, t:n.t||0, col:null, root:!!n.root, dim:!!n.dim}));
    const maxF = this.notes.reduce((m,n)=>Math.max(m,n.fret), 0);
    this.build(ns||this.ns, maxF);
    this.els = this.notes.map(n=>{ const e=document.createElement('b'); e.className='fbn'; e.textContent = n.finger ? n.finger : n.fret; this.board.appendChild(e); return e; });
    this.cur = -1; this.tx = 1e9;
    this.el.style.display = this.notes.length ? '' : 'none';
    this.layout(); this.paint(-1, null);
    this.info(this.notes.length ? '▶를 누르면 칠 음이 순서대로 켜짐' : '');
  },
  info(t){ const e=document.getElementById('fbinfo'); if(e) e.textContent=t; },
  paint(cur, now){
    const N=this.notes;
    if(this.all){ this.els.forEach((e,i)=>{ const n=N[i]; let cls='fbn next'+(n.root?' root':'')+(n.dim?' dim':''); if(n.col) cls+=' played'; e.style.background=n.col||''; e.style.borderColor=n.col||''; if(e.className!==cls) e.className=cls; }); return; }
    this.els.forEach((e,i)=>{
      const n=N[i]; let cls='fbn';
      if(n.col){ cls+=' done'; e.style.background=n.col; e.style.borderColor=n.col; }
      else { e.style.background=''; e.style.borderColor=''; }
      if(i===cur) cls+=' cur';
      else if(i>cur && i<=cur+(cur<0?8:6)) cls+=' next';
      else if(n.col && i<cur && i>=cur-4) cls+=' past';
      else cls+=' off';
      if(e.className!==cls) e.className=cls;
    });
  },
  run(ctx, start, notes){
    if(!this.mount()) return;
    if(notes) this.set(notes, this.ns, true);
    this.ctx = ctx; this.run0 = start; this.cur = -1;
    this.info('카운트인 중… 첫 음을 준비');
    const N=this.notes, last = N.length ? N[N.length-1].t : 0;
    const step = ()=>{
      const now = this.ctx.currentTime - this.run0;
      let c = -1; while(c+1<N.length && N[c+1].t <= now + 0.02) c++;
      if(c!==this.cur){ this.cur=c; this.paint(c, now); this.focus(Math.max(0,c+ (c<0?1:0))); const n=N[c]; if(n) this.info(`${c+1} / ${N.length} · ${n.fret}프렛${n.finger?` · ${n.finger}번 손가락`:''}`); else this.info(now<0?'카운트인 중… 첫 음을 준비':''); }
      const nx = N[c+1];
      if(nx && this.ring){
        const dt = nx.t - now, k = Math.max(0, Math.min(1, dt/this.lead));
        this.ring.style.left = this.xOf(nx.fret)+'px'; this.ring.style.top = this.yOf(nx.s)+'%';
        this.ring.style.opacity = dt < this.lead ? (0.25+0.75*(1-k)).toFixed(2) : '0';
        this.ring.style.transform = `translate(-50%,-50%) scale(${(1+k*1.6).toFixed(3)})`;
      } else if(this.ring) this.ring.style.opacity='0';
      if(now > last + 1.5){ this.raf=0; if(this.ring) this.ring.style.opacity='0'; this.paint(-1); this.info('끝! 결과를 확인'); return; }
      this.raf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(step);
  },
  scaleMap(list, ns, focusFret){
    if(!this.mount()) return;
    this.set(list, ns, true); this.all = true;
    if(this.leg) this.leg.innerHTML='<span><i class="c-cur"></i>근음</span><span><i class="c-next"></i>스케일 음(밝은 쪽 = 지금 포지션)</span><span><i style="background:var(--ok)"></i>친 음</span><span><i style="background:var(--bad)"></i>스케일 밖</span>';
    this.el.style.display = '';
    this.info('');
    this.paint(-1);
    if(focusFret!=null) this.focusFret(focusFret, true);
  },
  focusFret(f, instant){
    if(!this.W) return; let tx = this.W*0.5 - this.xOf(Math.max(1,f));
    tx = Math.min(60, Math.max(this.W - this.BW - 40, tx)); if(Math.abs(tx-this.tx)<2) return; this.tx=tx;
    this.cam.style.transition = instant ? 'none' : 'transform .45s cubic-bezier(.2,.8,.2,1)';
    this.cam.style.setProperty('--tx', tx+'px');
  },
  hit(s, fret, col, label){
    if(!this.board) return;
    let i = this.notes.findIndex(n=>n.s===s && n.fret===fret);
    let e;
    if(i>=0){ e=this.els[i]; e.classList.add('hit'); e.style.setProperty('--hc', col||'var(--ok)'); clearTimeout(e._t); e._t=setTimeout(()=>{ e.classList.remove('hit'); }, 380); }
    else {
      e=document.createElement('b'); e.className='fbn fbx'; e.textContent=label||fret; e.style.left=this.xOf(fret)+'px'; e.style.top=this.yOf(s)+'%'; e.style.setProperty('--hc', col||'var(--bad)');
      this.board.appendChild(e); setTimeout(()=>e.remove(), 520);
    }
    const x=this.xOf(fret)+this.tx; if(x<40 || x>this.W-40) this.focusFret(fret);
  },
  mark(k, col){ const n=this.notes[k]; if(!n) return; n.col=col; if(!this.raf) this.paint(this.cur); },
  stopLoop(){ cancelAnimationFrame(this.raf); this.raf=0; if(this.ring) this.ring.style.opacity='0'; },
  stop(){ this.stopLoop(); this.paint(-1); }
};
TUNE.fb = fb;

/* ---------------- 화면 정리: 고급 설정 접기 · 첫 안내 · 결과 위치 ---------------- */
const BASIC=['bpm','sub','strict','speed','pkey','ptype','ppos'];
const PAGE=(location.pathname.split('/').pop()||'index.html').replace('.html','');
function tidy(){
  const main=document.querySelector('main .wrap'); if(!main) return;
  // 1) 연습 설정 줄: 기본 3개만 보이고 나머지는 "고급 설정"으로 접기
  const anchor=document.getElementById('bpm')||document.getElementById('speed');
  const bar=anchor&&anchor.closest('.bar');
  if(bar && !bar.querySelector('details.adv')){
    const labels=[...bar.querySelectorAll(':scope > label.f')];
    const adv=labels.filter(l=>{const c=l.querySelector('input,select');return c&&!BASIC.includes(c.id);});
    if(adv.length){
      const d=document.createElement('details'); d.className='adv';
      d.innerHTML='<summary>고급 설정 <span class="note">메트로놈 쪼개기 · 들을 소리 · 볼륨 · 카운트 목소리 · 패턴</span></summary><div class="advin"></div>';
      const box=d.querySelector('.advin'); adv.forEach(l=>box.appendChild(l)); bar.appendChild(d);
    }
  }
  // 2) 녹음·체험 버튼 줄을 설정 바로 아래로, 입력 장치 줄은 그 아래로
  const rec=document.getElementById('rec'), recBar=rec&&rec.closest('.bar');
  const con=document.getElementById('connect'), conBar=con&&con.closest('.bar');
  if(bar && recBar && recBar.previousElementSibling!==bar && bar.parentNode===recBar.parentNode) bar.after(recBar);
  if(recBar && conBar && conBar.parentNode===recBar.parentNode && recBar.nextElementSibling!==conBar) recBar.after(conBar);
  // 3) 처음 온 사람 안내를 맨 위에
  if(rec && !document.getElementById('firstGuide')){
    const g=document.createElement('div'); g.id='firstGuide'; g.className='guide1';
    g.innerHTML='<b>처음이라면</b><ol><li><b>예시 연주로 체험</b>을 눌러 결과 화면을 먼저 보기</li><li>기타·베이스를 오디오 인터페이스나 멀티이펙터(USB)에 꽂고 <b>입력 장치 연결</b></li><li>메트로놈은 이어폰으로 들으면서 <b>● 녹음</b></li></ol><button type="button" class="x" aria-label="안내 닫기">닫기</button>';
    const first=(document.querySelector('.drills')||bar||recBar);
    if(!first) return;
    try{ if(localStorage.getItem('tuneing_guide_off')!=='1') first.parentNode.insertBefore(g, first); }catch(e){ first.parentNode.insertBefore(g, first); }
    const st=document.getElementById('status'); if(st && /^처음이라면/.test(st.textContent.trim()) && g.isConnected) st.textContent='';
    g.querySelector('.x').onclick=()=>{g.remove();try{localStorage.setItem('tuneing_guide_off','1')}catch(e){}};
  }
  // 4) 결과(점수)를 녹음 다시 듣기보다 위에
  const out=document.getElementById('out'), take=document.getElementById('take');
  if(out && take && take.parentNode===out.parentNode && out.compareDocumentPosition(take)&Node.DOCUMENT_POSITION_PRECEDING) take.before(out);
}

/* ---------------- 설정 기억 ---------------- */
const KEEP=['bpm','sub','csub','strict','fret','guide','cv','voice','pat','speed','lrate','pkey','ptype','ppos','iprog','irep','imix','ivol','icustom'];
function keepSettings(){
  const key='tuneing_set_'+PAGE; let saved={};
  try{ saved=JSON.parse(localStorage.getItem(key)||'{}'); }catch(e){}
  KEEP.forEach(id=>{
    const e=document.getElementById(id); if(!e) return;
    if(saved[id]!=null && saved[id]!==e.value && (e.tagName!=='SELECT' || [...e.options].some(o=>o.value===saved[id]))){
      e.value=saved[id]; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));
    }
    const save=()=>{ saved[id]=e.value; try{ localStorage.setItem(key, JSON.stringify(saved)); }catch(err){} };
    e.addEventListener('change', save); e.addEventListener('input', save);
  });
}

/* ---------------- 녹음 전 확인 ---------------- */
function recCheck(){
  const rec=document.getElementById('rec'); if(!rec) return;
  const dlg=document.createElement('dialog'); dlg.id='recDlg'; dlg.className='recdlg';
  dlg.innerHTML='<h2>녹음 전에 확인 필요</h2><ul><li><b>클린 톤</b> · 멀티이펙터라면 디스토션·딜레이 같은 이펙트를 끄기 · 이펙트가 걸리면 음정·버징 판정이 흔들림</li><li><b>메트로놈은 이어폰·헤드폰으로</b> · 스피커로 틀면 클릭 소리가 녹음에 섞임</li><li><b>조율</b> · 튜너로 맞춘 뒤 녹음</li><li><b>입력 레벨</b> · 지금 <span id="dlgLv">-</span> · 가장 세게 칠 때 초록 구간이면 좋음</li></ul><label class="nomore"><input type="checkbox" id="dlgNo"> 다음부터 보지 않기</label><div class="row2"><button type="button" id="dlgCancel">취소</button><button type="button" id="dlgGo" class="rec">확인 완료, 녹음 시작</button></div>';
  document.body.appendChild(dlg);
  let pass=false;
  rec.addEventListener('click', e=>{
    if(pass){ pass=false; return; }
    let off=false; try{ off=localStorage.getItem('tuneing_reccheck_off')==='1'; }catch(err){}
    if(off || typeof dlg.showModal!=='function') return;
    e.stopImmediatePropagation(); e.preventDefault();
    const lv=document.getElementById('lvlTxt'); document.getElementById('dlgLv').textContent=lv&&lv.textContent.trim()&&lv.textContent.trim()!=='-'?lv.textContent.trim():'아직 연결 전 (녹음을 누르면 연결됨)';
    dlg.showModal();
  }, true);
  dlg.querySelector('#dlgCancel').onclick=()=>dlg.close();
  dlg.querySelector('#dlgGo').onclick=()=>{ if(dlg.querySelector('#dlgNo').checked){ try{localStorage.setItem('tuneing_reccheck_off','1')}catch(e){} } dlg.close(); pass=true; rec.click(); };
}

/* ---------------- 결과가 나오면 점수로 이동 ---------------- */
function scrollOnResult(){
  const sc=document.getElementById('cScore'); if(!sc) return; let lastT=sc.textContent;
  new MutationObserver(()=>{ const t=sc.textContent.trim(); if(t===lastT||t==='-') return; lastT=t;
    const out=document.getElementById('out'); if(out) setTimeout(()=>out.scrollIntoView({behavior:'smooth',block:'start'}),120); }).observe(sc,{childList:true,characterData:true,subtree:true});
}

document.addEventListener('DOMContentLoaded', ()=>{ try{tidy();}catch(e){console.error(e)} try{keepSettings();}catch(e){console.error(e)} try{recCheck();}catch(e){console.error(e)} try{scrollOnResult();}catch(e){console.error(e)} });

/* ---------------- 연습 기록 ---------------- */
const KEY='tuneing_runs';
TUNE.runs = ()=>{ try{ return JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){ return []; } };
TUNE.saveRun = r=>{ try{ const a=TUNE.runs(); a.push(r); while(a.length>60) a.shift(); localStorage.setItem(KEY, JSON.stringify(a)); }catch(e){} };

document.addEventListener('DOMContentLoaded', ()=>{
  const sc = document.getElementById('cScore'); if(!sc) return;
  let demo = false;
  const dm = document.getElementById('demo'); if(dm) dm.addEventListener('click', ()=>{ demo = true; }, true);
  ['rec','upload'].forEach(id=>{ const e=document.getElementById(id); if(e) e.addEventListener(id==='upload'?'change':'click', ()=>{ demo=false; }, true); });
  let lastTxt = sc.textContent;
  new MutationObserver(()=>{
    const t = sc.textContent.trim(); if(t===lastTxt) return; lastTxt=t;
    const v = parseInt(t,10); if(!isFinite(v)) return;
    if(demo){ demo=false; return; }
    setTimeout(()=>{
      const fixes=[...document.querySelectorAll('#coach li b')].slice(0,3).map(b=>b.textContent.trim()).filter(Boolean);
      const bpm=document.getElementById('bpm'), sp=document.getElementById('speed'), dr=document.getElementById('drill');
      const name=(document.title||'').replace(/^튠잉\s*/,'') + (dr&&dr.selectedOptions[0]?' · '+dr.selectedOptions[0].text:'');
      const meta = bpm ? `${bpm.value} BPM` : sp ? `${sp.value}% 속도` : '';
      TUNE.saveRun({page:location.pathname.split('/').pop()||'index.html', name, meta, score:v, fixes, at:Date.now()});
    }, 60);
  }).observe(sc, {childList:true, characterData:true, subtree:true});
});
})();
