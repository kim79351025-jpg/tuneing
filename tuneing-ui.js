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
    this.cam = el.querySelector('.fbcam'); this.board = el.querySelector('.fbb');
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
    this.W = this.el.clientWidth; this.BW = Math.max(this.W*1.15, this.F*70);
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
    this.notes = (notes||[]).map(n=>({s:n.s, fret:Math.max(0,n.fret|0), finger:n.finger, t:n.t||0, col:null}));
    const maxF = this.notes.reduce((m,n)=>Math.max(m,n.fret), 0);
    this.build(ns||this.ns, maxF);
    this.els = this.notes.map(n=>{ const e=document.createElement('b'); e.className='fbn'; e.textContent = n.finger ? n.finger : n.fret; this.board.appendChild(e); return e; });
    this.cur = -1; this.tx = 1e9;
    this.el.style.display = this.notes.length ? '' : 'none';
    this.layout(); this.paint(-1, null);
    this.info(this.notes.length ? '▶를 누르면 칠 음이 순서대로 켜져요' : '');
  },
  info(t){ const e=document.getElementById('fbinfo'); if(e) e.textContent=t; },
  paint(cur, now){
    const N=this.notes;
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
    this.info('');
    const N=this.notes, last = N.length ? N[N.length-1].t : 0;
    const step = ()=>{
      const now = this.ctx.currentTime - this.run0;
      let c = -1; while(c+1<N.length && N[c+1].t <= now + 0.02) c++;
      if(c!==this.cur){ this.cur=c; this.paint(c, now); this.focus(Math.max(0,c+ (c<0?1:0))); const n=N[c]; if(n) this.info(`${c+1} / ${N.length} · ${n.fret}프렛${n.finger?` · ${n.finger}번 손가락`:''}`); else this.info(now<0?'카운트인 중… 첫 음을 준비하세요':''); }
      const nx = N[c+1];
      if(nx && this.ring){
        const dt = nx.t - now, k = Math.max(0, Math.min(1, dt/this.lead));
        this.ring.style.left = this.xOf(nx.fret)+'px'; this.ring.style.top = this.yOf(nx.s)+'%';
        this.ring.style.opacity = dt < this.lead ? (0.25+0.75*(1-k)).toFixed(2) : '0';
        this.ring.style.transform = `translate(-50%,-50%) scale(${(1+k*1.6).toFixed(3)})`;
      } else if(this.ring) this.ring.style.opacity='0';
      if(now > last + 1.5){ this.raf=0; if(this.ring) this.ring.style.opacity='0'; this.paint(-1); this.info('끝! 결과를 확인해 보세요'); return; }
      this.raf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(step);
  },
  mark(k, col){ const n=this.notes[k]; if(!n) return; n.col=col; if(!this.raf) this.paint(this.cur); },
  stopLoop(){ cancelAnimationFrame(this.raf); this.raf=0; if(this.ring) this.ring.style.opacity='0'; },
  stop(){ this.stopLoop(); this.paint(-1); }
};
TUNE.fb = fb;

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
