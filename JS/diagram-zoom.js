/* V21.4 — view-only zoom. The live grid is never cloned or rebuilt by zoom. */
(() => {
  'use strict';
  const MIN = .1, MAX = 2.5, STEP = .15;
  const clamp = n => Math.max(MIN, Math.min(MAX, n));
  const dist = (a,b) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  const center = (a,b) => ({x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2});
  function setup(root, selector, kind) {
    let board, shell, viewport, size, controls, value, minus, plus, observer, pinch;
    let scale=1, mode='auto', baseWidth=0, baseHeight=0, savedX=0;
    function button(label, title, action) {
      const b=document.createElement('button'); b.type='button'; b.className='secondary';
      b.textContent=label; b.setAttribute('aria-label',title); b.title=title;
      b.addEventListener('click',action); return b;
    }
    function apply(next, anchor, point) {
      if(!board || !baseWidth || !baseHeight) return;
      const rect=viewport.getBoundingClientRect(), old=scale;
      const local=anchor? (viewport.scrollLeft+anchor.x-rect.left)/old : 0;
      const y=anchor? (anchor.y-rect.top)/old : 0;
      scale=clamp(next);
      board.style.transform='scale('+scale+')';
      size.style.width=Math.ceil(baseWidth*scale)+'px';
      size.style.height=Math.ceil(baseHeight*scale)+'px';
      value.textContent=Math.round(scale*100)+'%';
      minus.disabled=scale<=MIN+.001; plus.disabled=scale>=MAX-.001;
      if(anchor) {
        const target=point||anchor;
        viewport.scrollLeft=local*scale-(target.x-rect.left);
        if(point) window.scrollBy(0, rect.top+y*scale-target.y);
      }
      savedX=viewport.scrollLeft;
    }
    function fit() { if(baseWidth && viewport.clientWidth) apply(Math.min(1,viewport.clientWidth/baseWidth)); }
    function change(delta) {
      mode='manual';
      const r=viewport.getBoundingClientRect();
      apply(scale+delta,{x:r.left+r.width/2,y:r.top});
    }
    function measure() {
      if(!board || !viewport.clientWidth || !board.isConnected) return;
      const available=viewport.clientWidth;
      const lanes=board.querySelectorAll(kind==='staff'?'.lane':'.ghead').length;
      const rails=kind==='staff'?board.querySelectorAll('.extra-bars').length:0;
      // Keep names and input controls at a usable natural width, even in narrow viewports.
      const minimum=lanes*(kind==='staff'?122:112)+rails*110+(kind==='staff'?76:36);
      const width=Math.max(available,minimum);
      if(width!==baseWidth) {baseWidth=width; board.style.width=width+'px';}
      baseHeight=board.offsetHeight;
      if(!baseHeight) return;
      if(mode==='fit' || (mode==='auto' && available<700)) fit();
      else apply(mode==='auto'?1:scale);
    }
    function mount() {
      const next=root.querySelector(selector);
      if(next===board && next?.isConnected) return;
      observer?.disconnect();
      if(viewport?.isConnected) savedX=viewport.scrollLeft;
      pinch=undefined;
      board=next;
      if(!board) return;
      baseWidth=0; baseHeight=0;
      shell=document.createElement('div'); shell.className='diagram-zoom';
      controls=document.createElement('div'); controls.className='diagram-zoom-tools';
      controls.setAttribute('role','group'); controls.setAttribute('aria-label','Thu phóng sơ đồ');
      minus=button('−','Thu nhỏ sơ đồ',()=>change(-STEP));
      plus=button('+','Phóng to sơ đồ',()=>change(STEP));
      value=document.createElement('output'); value.className='diagram-zoom-value'; value.setAttribute('aria-live','polite');
      controls.append(minus,value,plus,button('Vừa màn hình','Vừa màn hình',()=>{mode='fit';fit();viewport.scrollLeft=0;}),button('100%','Kích thước thật 100%',()=>{mode='manual';apply(1);viewport.scrollLeft=0;}));
      viewport=document.createElement('div'); viewport.className='diagram-zoom-viewport';
      viewport.setAttribute('aria-label','Sơ đồ có thể cuộn ngang');
      size=document.createElement('div'); size.className='diagram-zoom-size';
      const previousX=savedX;
      board.before(shell); shell.append(controls,viewport); viewport.append(size); size.append(board);
      board.classList.add('diagram-zoom-board');
      viewport.addEventListener('scroll',()=>{savedX=viewport.scrollLeft;},{passive:true});
      viewport.addEventListener('touchstart',e=>{
        if(e.touches.length!==2)return;
        if(e.cancelable)e.preventDefault();
        pinch={distance:dist(e.touches[0],e.touches[1]),point:center(e.touches[0],e.touches[1]),scale};
        mode='manual';
      },{passive:false});
      viewport.addEventListener('touchmove',e=>{
        if(!pinch || e.touches.length!==2 || !pinch.distance)return;
        if(e.cancelable)e.preventDefault();
        const point=center(e.touches[0],e.touches[1]);
        apply(pinch.scale*dist(e.touches[0],e.touches[1])/pinch.distance,pinch.point,point);
        // Update the anchor incrementally to avoid cumulative scroll drift.
        pinch={distance:dist(e.touches[0],e.touches[1]),point,scale};
      },{passive:false});
      const finish=e=>{if(e.touches.length<2)pinch=undefined;};
      viewport.addEventListener('touchend',finish,{passive:true});
      viewport.addEventListener('touchcancel',()=>{pinch=undefined;},{passive:true});
      // Safari's native gesture event otherwise competes with the local two-finger gesture.
      for(const event of ['gesturestart','gesturechange'])viewport.addEventListener(event,e=>{if(e.cancelable)e.preventDefault();},{passive:false});
      measure();
      viewport.scrollLeft=previousX;
      if(typeof ResizeObserver==='function'){
        observer=new ResizeObserver(measure); observer.observe(board); observer.observe(viewport);
      }
    }
    new MutationObserver(mount).observe(root,{childList:true});
    // Detect tab visibility/rotation even when a board was rendered while hidden.
    window.addEventListener('resize',measure,{passive:true});
    mount();
  }
  const init=()=>{
    const staff=document.getElementById('result'),guest=document.getElementById('guestGrid');
    if(staff)setup(staff,'.hall.aligned','staff');
    if(guest)setup(guest,'.ggrid','guest');
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
