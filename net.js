// ===== Friends co-op (since 2026-12-08) =====
// 2-4 friends dig the same shaft together. One player HOSTS: their browser runs the real game (their own save is the shared game,
// and only they save it). GUESTS join with a 5-letter room code; their own solo save is never touched.
// Connection: PeerJS (vendor/peerjs.min.js, MIT) over WebRTC. The free PeerJS matchmaking server (0.peerjs.com) only introduces
// the players, so co-op needs internet; after that the game data goes straight between the browsers. Solo play never loads it.
//
// How it stays in step:
// - Every action that changes the shared game (dig, sell, buy, bank, rewards, requests, finds...) is a core.js function. On a guest,
//   net.js wraps those functions: the guest runs the action at once on its own copy (so it feels instant) and sends it to the host,
//   with the dice rolls it used, so the host replays it exactly. The host sends the whole game state about 8 times a second;
//   a guest takes it and re-applies its own actions the host has not seen yet.
// - Each player has their own bag (the host keeps the guests' bags); money, tools, upgrades, crew, town and depth are shared.
// - Shaft floor: every scoop (x, z, size) is sent to the others; the host also sends the whole floor every 2 s to fix any drift.
// - Positions: 15 times a second. Other players are Digby with a coloured helmet and shirt and a name tag, holding the team's tool.
// - Build cutscenes, new-layer banners and the ending play for everyone (net.js watches the shared state for them).
// index.html talks to this file through window.GAME (a block near the end of its script) and a few `window.NET` lines.
(function(){
'use strict';
const PREFIX='dig2core-coop-', MAXP=4, COLORS=['#e8352a','#2f7bff','#2fbf4f','#b04fff'], CNAMES=['red','blue','green','purple'];
const LOCAL_KEYS=['p','fo','intro','pouchSeen','fmig','trA']; // parts of the save that belong to each player's own browser
const NET=window.NET={on:false,host:false,guest:false,id:0,name:'',code:'',seq:0,pending:[],bannered:-1,players:{},avatars:{},
  noSave(){ return NET.guest; }, dupBanner(i){ if(!NET.on) return false; if(i<=NET.bannered) return true; NET.bannered=i; return false; }};
// prices go up with more players, so a co-op game still takes about 1.5 hours (factors from tools/sim.js, extra players counted as extra clicks).
// All shop prices (PRICE) and the town buildings (CITY_F) are multiplied; the host decides and sends the factor with the state.
const PRICE_K=[1,1,1.3,1.5,1.85], BASE_PRICE=PRICE, BASE_CITYF=CITY_F;
function priceK(){ return NET.on?PRICE_K[Math.min(MAXP,Object.keys(NET.players).length)]||1:1; }
function setK(k){ if(NET.k===k) return; const was=NET.k||1; NET.k=k; setPrice(BASE_PRICE*k); setCityF(BASE_CITYF*k);
  if(G&&k!==was&&NET.on) G.toast(k>1?`${Object.keys(NET.players).length} players: prices are now ×${fmtK(k)}, so the dig stays a good long adventure`:'Prices are back to normal'); renderHud(); }
function fmtK(k){ return (Math.round(k*100)/100).toString(); }
let G=null, peer=null, hostConn=null; const conns={}; // host: peer id -> {conn, id, name, color, bag:{kg,val}, ack, pos}

// ---------- the shared actions: core.js functions, wrapped ----------
const OPS=['dig','sell','buyTool','buyBag','buyAuto','buyCity','buyMus','buyInn','sellGems','bankIn','bankOut','wsReward','critReward','evReward',
  'reqClaim','reqMake','reqEvent','addFind','findCheck','trainLap'];
const BUYS={buyTool:(k)=>k==='tier'?'a new tool':TOOL_UPS[k].name, buyBag:(k)=>BAG_UPS[k].name, buyAuto:(k)=>AUTO_UPS[k].name, buyInn:()=>'a hearty meal at the Inn'};
const ORIG={}; let depth=0;
OPS.forEach(n=>{ const f=window[n]; if(typeof f!=='function') return; ORIG[n]=f;
  window[n]=function(s,...a){
    if(!NET.on||depth>0||!G||s!==G.S) return f.apply(this,arguments); // solo, nested calls (dig -> sell) and anything not on the live game
    const rolls=[], args=a.map(x=>typeof x==='function'?()=>{ const v=x(); rolls.push(v); return v; }:x);
    depth++; let r; try{ r=f.call(this,s,...args); } finally{ depth--; }
    if(BUYS[n]&&r) news(`${NET.name} bought ${BUYS[n](a[0],s)}`, NET.guest?null:'all');
    if(n==='findCheck'&&r>=0&&window.FINDS) news(`${NET.name} found a ${FINDS.list[r].name}!`, NET.guest?null:'all');
    if(NET.guest){ const op={seq:++NET.seq,fn:n,a:a.map(x=>typeof x==='function'?'#rng':x),rolls}; NET.pending.push(op); send(hostConn,{t:'op',op}); }
    return r; };
});
function runOp(op,s){ const f=ORIG[op.fn]; if(!f) return; let k=0; const rr=()=>k<op.rolls.length?op.rolls[k++]:Math.random();
  depth++; try{ return f(s,...op.a.map(x=>x==='#rng'?rr:x)); } catch(e){ console.warn('co-op action failed',op,e); } finally{ depth--; } }

// ---------- sending ----------
function send(c,m){ try{ if(c&&c.open) c.send(m); }catch(e){} }
function toGuests(m,except){ for(const k in conns) if(conns[k]!==except&&conns[k].ok) send(conns[k].conn,m); }
function news(txt,to){ if(NET.host) toGuests({t:'news',txt},to==='all'?null:to); else if(NET.guest) send(hostConn,{t:'news',txt}); }
function strip(s){ const o={}; for(const k in s) if(LOCAL_KEYS.indexOf(k)<0) o[k]=s[k]; return o; }
function foPack(){ return Array.from(G.fo,v=>Math.round(v*1000)); }
function foUnpack(a){ if(!a||a.length!==G.fo.length) return; for(let i=0;i<a.length;i++) G.fo[i]=a[i]/1000; G.floorDirty(); }

// scoops (index.html calls NET.onScoop from scoop()): a local one goes out; one received from the host is not sent back
let applying=null, lastLocalScoop=0;
NET.onScoop=a=>{ if(!NET.on) return; a=a.map(v=>Math.round(v*1e5)/1e5);
  if(NET.host) toGuests({t:'sc',a},applying);
  else if(!applying){ lastLocalScoop=performance.now(); send(hostConn,{t:'sc',a}); } };
function applyScoop(a,from){ applying=from||true; try{ G.scoop(...a); } finally{ applying=null; } }

// ---------- host ----------
function hostStart(fixed){
  if(NET.on) return; status('Opening a room…');
  const code=typeof fixed==='string'&&/^[A-Z0-9]{5}$/.test(fixed)?fixed:randCode(); peer=newPeer(PREFIX+code);
  peer.on('open',()=>{ NET.on=true; NET.host=true; NET.code=code; NET.id=0; NET.name=myName(true); NET.bannered=G.S.layer; NET.players={0:{id:0,name:NET.name,color:COLORS[0]}}; seen();
    status(`Your room code is <b class="netCode">${code}</b><br>Tell your friends to press <i>Play with friends</i> and type it in. Up to ${MAXP-1} can join.`,true); renderHud(); });
  peer.on('connection',c=>{
    c.on('data',m=>hostData(c,m));
    c.on('close',()=>{ dropAsk(c); dropGuest(c); }); c.on('error',()=>{ dropAsk(c); dropGuest(c); }); });
  peer.on('error',e=>{ if(e.type==='unavailable-id'&&!NET.on){ peer.destroy(); peer=null; return hostStart(); } status(errText(e)); if(!NET.on){ try{peer.destroy();}catch(x){} peer=null; } });
  peer.on('disconnected',()=>{ if(NET.on) try{ peer.reconnect(); }catch(e){} }); // lost the matchmaking server: players already in keep playing
}
// ---- Accept / Decline: nobody joins until the host clicks Accept ----
const asks=[]; let asking=null, resumeAfter=false;
function askNext(){ if(asking||!asks.length) return; asking=asks[0]; const {c,m}=asking, name=clean(m.name)||'A digger'; resumeAfter=resumeAfter||!!document.pointerLockElement;
  const done=ok=>{ asks.shift(); asking=null; G.hideMsg(); if(c.open){ if(ok){ c.okd=true; hostData(c,m); } else { send(c,{t:'full',why:'The host said no this time.'}); setTimeout(()=>c.close(),500); } }
    if(asks.length) askNext(); else if(resumeAfter){ resumeAfter=false; G.startPlaying(); } };
  asking.done=done; G.showMsg(`${name} wants to join`,`${name} typed your room code and wants to play in your game. Only let in people you know.`,[['Accept',()=>done(true)],['Decline',()=>done(false),'ghost']]); }
function dropAsk(c){ const i=asks.findIndex(a=>a.c===c); if(i<0) return; if(i===0&&asking){ asking=null; asks.shift(); G.hideMsg(); askNext(); } else asks.splice(i,1); }
function freeSlot(){ for(let i=1;i<MAXP;i++) if(!Object.values(conns).some(g=>g.id===i)) return i; return -1; }
function hostData(c,m){
  let g=conns[c.peer];
  if(m.t==='hello'){
    const slot=freeSlot(); if(slot<0||G.S.won){ send(c,{t:'full',why:G.S.won?'This game is already finished.':'This game is full (4 players).'}); setTimeout(()=>c.close(),500); return; }
    if((m.v|0)!==G.S.v){ send(c,{t:'full',why:'Your game is a different version from the host\'s. Both of you: reload the newest version.'}); setTimeout(()=>c.close(),500); return; }
    if(!c.okd){ if(!asks.some(a=>a.c===c)){ asks.push({c,m}); send(c,{t:'wait'}); askNext(); } return; } // the host must Accept each player first (the designer 2026-12-15)
    g=conns[c.peer]={conn:c,id:slot,name:clean(m.name)||('Digger '+(slot+1)),color:COLORS[slot],bag:{kg:0,val:0},ack:0,pos:null,ok:true};
    NET.players[slot]={id:slot,name:g.name,color:g.color};
    send(c,{t:'welcome',id:slot,color:g.color,s:stripFor(g),fo:foPack(),roster:NET.players});
    toGuests({t:'roster',roster:NET.players},c); G.toast(`${g.name} joined the game!`); setTimeout(()=>setK(priceK()),2700); renderHud(); return; }
  if(!g) return;
  if(m.t==='op'){ const S=G.S, hb=[S.bagKg,S.bagVal]; S.bagKg=g.bag.kg; S.bagVal=g.bag.val;
    try{ runOp(m.op,S); } finally{ g.bag.kg=S.bagKg; g.bag.val=S.bagVal; S.bagKg=hb[0]; S.bagVal=hb[1]; g.ack=Math.max(g.ack,m.op.seq); } return; }
  if(m.t==='sc'){ applyScoop(m.a,c); return; }
  if(m.t==='pos'){ g.pos=m.p; return; }
  if(m.t==='news'){ G.toast(m.txt); toGuests({t:'news',txt:m.txt},c); return; }
}
function stripFor(g){ const o=strip(G.S); o.bagKg=g.bag.kg; o.bagVal=g.bag.val; return o; }
function dropGuest(c){ const g=conns[c.peer]; if(!g) return; delete conns[c.peer]; delete NET.players[g.id]; removeAvatar(g.id);
  if(g.bag.val>0){ G.S.coins+=Math.round(g.bag.val); G.S.earned+=Math.round(g.bag.val); } // what was in their bag goes to the team
  toGuests({t:'roster',roster:NET.players}); G.toast(`${g.name} left the game`); setTimeout(()=>setK(priceK()),2700); renderHud(); }

// ---------- guest ----------
function guestJoin(code){
  code=(code||'').toUpperCase().replace(/[^A-Z0-9]/g,''); if(code.length!==5){ status('A room code has 5 letters.'); return; }
  if(NET.on) return; status('Connecting…'); peer=newPeer();
  const fail=setTimeout(()=>{ if(!NET.on){ status('Could not reach that game. Check the code, and that both of you are online.'); leaveQuiet(); } },15000);
  peer.on('open',()=>{ hostConn=peer.connect(PREFIX+code,{reliable:true,serialization:'json'});
    hostConn.on('open',()=>send(hostConn,{t:'hello',name:myName(false),v:G.S.v}));
    hostConn.on('data',m=>guestData(m,code,fail));
    hostConn.on('close',hostGone); hostConn.on('error',hostGone); });
  peer.on('error',e=>{ clearTimeout(fail); status(e.type==='peer-unavailable'?`No game found with the code ${code}. Check the letters, and that your friend is still hosting.`:errText(e)); if(!NET.on) leaveQuiet(); });
}
function guestData(m,code,fail){
  if(m.t==='full'){ clearTimeout(fail); status(m.why); leaveQuiet(); return; }
  if(m.t==='wait'){ clearTimeout(fail); status('Waiting for the host to let you in…'); return; }
  if(m.t==='welcome'){ clearTimeout(fail); status('');
    NET.on=true; NET.guest=true; NET.id=m.id; NET.code=code; NET.name=myName(false); NET.players=m.roster;
    const S=Object.assign(newState(),m.s,{intro:1}); G.setS(S); foUnpack(m.fo); NET.bannered=S.layer; G.joinReset(); seen();
    G.P.x=-3+m.id*1.5; G.P.z=8; G.P.y=0; G.P.yaw=0; G.P.pitch=-.15;
    closePanel(); document.getElementById('startOv').classList.remove('show'); G.startPlaying();
    G.toast(`You joined ${m.roster[0]?m.roster[0].name:'your friend'}'s game! Your helmet is ${CNAMES[m.id]}.`); renderHud(); return; }
  if(!NET.on) return;
  if(m.t==='st'){ if(m.k) setK(m.k); const keep={}, cur=G.S; LOCAL_KEYS.forEach(k=>{ if(k in cur) keep[k]=cur[k]; });
    const n=Object.assign(newState(),m.s,keep); NET.pending=NET.pending.filter(o=>o.seq>m.ack); NET.pending.forEach(o=>runOp(o,n)); G.setS(n); return; }
  if(m.t==='pl'){ for(const p of m.list) if(p.id!==NET.id&&NET.players[p.id]) NET.players[p.id].pos=p.p; return; }
  if(m.t==='sc'){ applyScoop(m.a,true); return; }
  if(m.t==='fo'){ if(!NET.pending.some(o=>o.fn==='dig')&&performance.now()-lastLocalScoop>800) foUnpack(m.f); return; }
  if(m.t==='roster'){ for(const k in NET.players) if(!m.roster[k]) removeAvatar(+k); const pos={}; for(const k in NET.players) pos[k]=NET.players[k].pos; NET.players=m.roster; for(const k in pos) if(NET.players[k]) NET.players[k].pos=pos[k]; renderHud(); return; }
  if(m.t==='news'){ G.toast(m.txt); return; }
}
function hostGone(){ if(!NET.guest||NET.leaving) return; NET.leaving=true;
  G.showMsg('The game has ended','The host stopped the game or lost the connection. You go back to your own game, just as you left it.',[['OK',()=>location.reload()]]); }
function leaveQuiet(){ try{ peer&&peer.destroy(); }catch(e){} peer=null; hostConn=null; }
function leave(){ if(NET.guest){ NET.leaving=true; leaveQuiet(); location.reload(); return; }
  if(NET.host){ for(const k in conns) dropGuest(conns[k].conn); leaveQuiet(); for(const k in NET.avatars) removeAvatar(+k); Object.assign(NET,{on:false,host:false,code:'',players:{}}); setK(1); renderHud(); closePanel(); G.toast('You stopped hosting. Back to playing alone.'); } }

// ---------- every frame (called from index.html's frame()) ----------
let posT=0, stT=0, foT=0;
NET.frame=(dt,now)=>{
  if(!G) return;
  if(NET.on){
    const me=myPos();
    if((posT+=dt)>1/15){ posT=0;
      if(NET.guest) send(hostConn,{t:'pos',p:me});
      else { const list=[{id:0,p:me}]; for(const k in conns){ const g=conns[k]; if(g.pos) list.push({id:g.id,p:g.pos}); NET.players[g.id]&&(NET.players[g.id].pos=g.pos); } toGuests({t:'pl',list}); } }
    if(NET.host){
      if((stT+=dt)>.125){ stT=0; for(const k in conns){ const g=conns[k]; send(g.conn,{t:'st',s:stripFor(g),ack:g.ack,k:NET.k||1}); } }
      if((foT+=dt)>2){ foT=0; toGuests({t:'fo',f:foPack()}); } }
    watch();
  }
  for(const k in NET.players){ const p=NET.players[k]; if(+k===NET.id||!p.pos) continue; avatar(+k,p).update(p.pos,dt,now); }
  for(const k in NET.avatars) if(NET.avatars[k].fake) NET.avatars[k].update(NET.avatars[k].fake,dt,now);
};
// a hidden window gets no animation frames: keep the game (host) and the messages going a few times a second
let bgLast=performance.now();
setInterval(()=>{ const now=performance.now(), dt=Math.min(2,(now-bgLast)/1000); bgLast=now; if(!document.hidden||!NET.on||!G) return; if(NET.host) G.bgTick(); NET.frame(dt,now); },250);
function myPos(){ const P=G.P; return {x:r2(P.x),y:r2(P.y),z:r2(P.z),yaw:r2(P.yaw),pitch:r2(P.pitch),d:G.toolAct()>.05||performance.now()-G.lastDigT()<400?1:0,l:P.onLadder?1:0,c:r2(G.crouchK())}; }
function r2(v){ return Math.round((v||0)*1000)/1000; }

// the shared game changed (an action from another player, or the host's state): show it here too
let seenCity=0, seenMus=0, seenWon=false, seenFinds=0;
function seen(){ const S=G.S; seenCity=S.city||0; seenMus=S.mus||0; seenWon=!!S.won; seenFinds=(S.finds||[]).length; }
function watch(){ const S=G.S, town=G.town, city=Math.min(S.city||0,10);
  if(S.layer<NET.bannered) NET.bannered=S.layer; if(!S.won) seenWon=false; // the host started a new game
  for(let i=city;i<10;i++) if(town[i]){ G.clearTown(); G.syncTown(); break; } // an action the host turned down (two players bought the same building)
  for(let i=0;i<city;i++) if(!town[i]) built(i);
  if(S.mus&&!town[10]) built(10);
  if(S.layer>NET.bannered&&!S.won) G.layerBanner(S.layer);
  const nf=(S.finds||[]).length; if(nf!==seenFinds){ if(nf>seenFinds) G.museumSync(); seenFinds=nf; }
  if(S.won&&!seenWon){ seenWon=true; if(!G.CUT.on) G.win(); } }
function built(i){
  if(G.canCut()){ G.placeTown(i,true); G.updateTownMarker(); G.BCUT.remote=true; G.startBuildCut(i); }
  else { G.placeTown(i,false); G.updateTownMarker(); G.toast((i===10?'Museum':CITY[i].name)+' built!'); } }

// ---------- other players: Digby with a coloured helmet and shirt, and a name tag ----------
function avatar(id,p){ let a=NET.avatars[id]; if(a) return a;
  const T=G.makeDigby(); tint(T,p.color||COLORS[id%4]);
  T.g.traverse(o=>{ if(o.isMesh){ o.castShadow=true; } }); G.scene.add(T.g);
  const tag=document.createElement('div'); tag.className='netTag'; tag.innerHTML=`<i style="background:${p.color||COLORS[id%4]}"></i>${esc(p.name||'Digger')}`; document.body.appendChild(tag);
  const tool=new THREE.Group(); let tier=-1, walk=0, act=0, cur=null;
  a=NET.avatars[id]={T,tag,id,update(q,dt,now){
    if(!cur){ cur=Object.assign({},q); T.g.position.set(q.x,q.y,q.z); }
    const k=1-Math.exp(-dt*14), px=cur.x, pz=cur.z, py=cur.y;
    cur.x+=(q.x-cur.x)*k; cur.y+=(q.y-cur.y)*k; cur.z+=(q.z-cur.z)*k; cur.pitch=q.pitch; cur.d=q.d; cur.l=q.l; cur.c=q.c||0;
    let dy=q.yaw-cur.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy)); cur.yaw+=dy*k;
    const vt0=G.VT(G.S.t.tier), ph0=cur.ph||0; cur.ph=q.d||act>0?(ph0+dt*5/G.STROKE[vt0])%1:0; // the swing runs here in the tool's own rhythm (5 scoops a second, STROKE per stroke)
    if(q.d&&G.sfxDigAt){ const im=G.IMPACT[vt0]; if((ph0<im&&cur.ph>=im)||(cur.ph<ph0&&(ph0<im||cur.ph>=im))) G.sfxDigAt(vt0,cur.x,cur.y,cur.z); } // their dig sound, quieter with distance
    const sp=Math.hypot(cur.x-px,cur.z-pz)/Math.max(dt,1e-3), vy=(cur.y-py)/Math.max(dt,1e-3);
    T.g.visible=!G.INTRO.on;
    // the team's tool, copied from your own Digby's
    const vt=G.VT(G.S.t.tier), two=vt===5, drill=vt===6;
    if(tier!==G.S.t.tier){ tier=G.S.t.tier; G.buildMeTool(); while(tool.children.length) tool.remove(tool.children[0]);
      const src=G.meTool, c=src.clone(true); c.visible=true; tool.add(c); c.position.set(0,0,0); c.rotation.set(0,0,0); c.scale.set(1,1,1);
      tool.position.copy(src.position); tool.rotation.copy(src.rotation); tool.scale.copy(src.scale);
      (two||drill?T.g:T.la.userData.hand).add(tool); T.la.userData.hand.userData.curl(vt?1:0); T.ra.userData.hand.userData.curl(two||drill?1:0); }
    // pose: as animateMe in index.html, from what the other player sends
    const ca=1.05*cur.c, drop=.48*(1-Math.cos(ca*.9)); T.g.position.set(cur.x,cur.y-drop,cur.z);
    T.g.rotation.y=cur.l?Math.atan2(Math.cos(G.TL),Math.sin(G.TL)):cur.yaw+Math.PI;
    const walking=sp>.5&&!cur.l; walk+=dt*(walking?Math.min(14,sp*1.6):0); const sw=walking?Math.sin(walk):0, climb=cur.l&&Math.abs(vy)>.2?1:0;
    act=Math.max(0,Math.min(1,act+(cur.d?dt*10:-dt*5)));
    T.ll.rotation.x=cur.l?Math.sin(now/120)*.6*climb-.3:sw*.7; T.rl.rotation.x=cur.l?-Math.sin(now/120)*.6*climb-.3:-sw*.7;
    const kw=walking?Math.max(0,Math.sin(walk))*.4:0, kw2=walking?Math.max(0,-Math.sin(walk))*.4:0;
    T.ll.rotation.x-=ca*.9; T.rl.rotation.x-=ca*.9; T.ll.userData.knee.rotation.x=ca*1.8+kw; T.rl.userData.knee.rotation.x=ca*1.8+kw2;
    let rx=sw*.6, lx=-sw*.6, rz=0, lz=0; const F=T.fit;
    if(cur.l){ const c=climb?Math.sin(now/120):0; rx=-2.6+c*.4; lx=-2.6-c*.4; }
    else if(two&&F){ const j=act>0?Math.sin(now/14)*.05*act:0; rx=F.jack.rx+j; lx=F.jack.lx+j; rz=F.jack.rz; lz=F.jack.lz; }
    else if(drill&&F){ rx=F.drill.rx; lx=F.drill.lx; rz=F.drill.rz; lz=F.drill.lz; }
    else if(act>0){ const o=G.sampleKF(G.KF[vt],cur.ph); rx=-1.05-o[3]*.85*act; lx=-.9-o[3]*.5*act; }
    else if(!walking){ rx=-.55; lx=0; }
    T.la.rotation.set(rx,0,-rz); T.ra.rotation.set(lx,0,-lz);
    T.head.rotation.x=-cur.pitch*.35; T.apply();
    // name tag: a label on the screen above the head (seen through walls, so you can always find your friends)
    tagV.set(cur.x,cur.y+1.97-drop,cur.z).project(G.camera); const vis=T.g.visible&&tagV.z<1&&Math.abs(tagV.x)<1.2&&Math.abs(tagV.y)<1.2&&!document.body.classList.contains('cine');
    tag.style.display=vis?'':'none'; if(vis){ const d=G.camera.position.distanceTo(T.g.position); tag.style.transform=`translate(${(tagV.x+1)/2*innerWidth}px,${(1-tagV.y)/2*innerHeight}px) translate(-50%,-100%) scale(${Math.max(.7,Math.min(1,6/d+.4)).toFixed(2)})`; tag.style.opacity=d>40?.6:1; }
  }};
  return a; }
const tagV=new THREE.Vector3();
function removeAvatar(id){ const a=NET.avatars[id]; if(!a) return; G.scene.remove(a.T.g); a.tag.remove(); delete NET.avatars[id]; }
// paint the red helmet and shirt of this copy of Digby in the player's colour (its own texture, after the skin repaint has run)
function tint(T,hex){ const map=T.skinned.material.map, img=map.image; // each makeDigby() has its own texture
  const go=()=>{ if(T.recolorSkin) T.recolorSkin(G.DIGBY_SKIN); if(hex===COLORS[0]) return; // the skin repaint runs at once on a loaded picture and swaps it for a canvas
    const src=map.image, W=src.width, H=src.height, cv=document.createElement('canvas'); cv.width=W; cv.height=H; const cx=cv.getContext('2d'); cx.drawImage(src,0,0);
    const id=cx.getImageData(0,0,W,H), D=id.data, C=new THREE.Color(hex);
    for(let o=0;o<D.length;o+=4){ const r=D[o], g=D[o+1], b=D[o+2]; if(r<110||g>r*.45||b>r*.45) continue; // Digby's red parts
      const k=r/230, w=Math.min(1,(r-110)/40); D[o]+=(Math.min(255,C.r*255*k)-r)*w; D[o+1]+=(Math.min(255,C.g*255*k)-g)*w; D[o+2]+=(Math.min(255,C.b*255*k)-b)*w; }
    cx.putImageData(id,0,0); map.image=cv; map.needsUpdate=true; };
  if(img.complete&&img.naturalWidth) go(); else img.addEventListener('load',go,{once:true}); }

// ---------- the "Play with friends" panel and the room box ----------
function css(){ const s=document.createElement('style'); s.textContent=`
#netOv .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}
#netOv input{font:700 18px Nunito,system-ui,sans-serif;background:#140c07;color:var(--ink);border:2px solid var(--line);border-radius:10px;padding:8px 10px;width:12em}
#netOv input#netCodeIn{width:6.2em;text-transform:uppercase;letter-spacing:.15em;font-family:'Lilita One',sans-serif}
#netOv .st{min-height:1.4em;color:var(--mute)} #netOv .st b.netCode{font:400 34px 'Lilita One',sans-serif;color:var(--gem);letter-spacing:.12em}
#netOv .small{font-size:13px;color:var(--mute)}
#netHud{position:fixed;right:10px;top:112px;z-index:2;pointer-events:none;background:var(--panel);border:2px solid var(--line);border-radius:12px;padding:6px 10px;font-size:13px;display:none}
#netHud b{font:400 15px 'Lilita One',sans-serif;color:var(--gem);letter-spacing:.08em} #netHud div{display:flex;align-items:center;gap:6px;white-space:nowrap}
#netHud i{display:inline-block;width:10px;height:10px;border-radius:50%}
body.cine #netHud{display:none!important}
.netTag{position:fixed;left:0;top:0;z-index:1;pointer-events:none;white-space:nowrap;background:rgba(32,21,13,.8);border:2px solid var(--line);border-radius:10px;padding:1px 8px;font:800 14px Nunito,system-ui,sans-serif;color:var(--ink);display:flex;align-items:center;gap:5px;transform-origin:50% 100%}
.netTag i{display:inline-block;width:9px;height:9px;border-radius:50%}`; document.head.appendChild(s); }
function ui(){
  css(); const $=id=>document.getElementById(id);
  const ov=document.createElement('div'); ov.className='overlay'; ov.id='netOv'; ov.innerHTML=`<div class="card">
  <h2>Play with friends</h2>
  <p>Dig the same shaft together, 2 to 4 players. One of you hosts: the host's saved game is the one you all play, and only the host saves it. Joining never changes your own saved game.</p>
  <div class="row"><label>Your name <input id="netName" maxlength="14" placeholder="Digger"></label></div>
  <div class="row"><button class="big" id="netHost">Host a game</button><span class="small">You get a code to give your friends.</span></div>
  <div class="row"><span>Join a friend:</span><input id="netCodeIn" maxlength="5" placeholder="CODE"><button class="big" id="netJoin">Join</button></div>
  <p class="st" id="netSt"></p>
  <p class="small">Needs an internet connection: a free matchmaking service (PeerJS) puts you in touch, then the game runs straight between your computers. Keep the host's game window open and in front, or the game pauses for everyone.</p>
  <div class="btns"><button class="big" id="netPlay" style="display:none">Start digging</button><button class="ghost" id="netLeave" style="display:none">Leave</button><button class="ghost" id="netBack">Back</button></div></div>`;
  document.body.appendChild(ov);
  const hud=document.createElement('div'); hud.id='netHud'; document.body.appendChild(hud);
  const btn=document.createElement('button'); btn.className='ghost'; btn.id='netBtn'; btn.textContent='Play with friends';
  const bt=document.querySelector('#startOv .btns'); bt.insertBefore(btn,bt.children[1]);
  try{ $('netName').value=localStorage.getItem('dig2core-name')||''; }catch(e){}
  $('netName').addEventListener('input',()=>{ try{ localStorage.setItem('dig2core-name',$('netName').value); }catch(e){} });
  btn.onclick=()=>{ $('startOv').classList.remove('show'); ov.classList.add('show'); refreshPanel(); };
  $('netBack').onclick=()=>{ closePanel(); $('startOv').classList.add('show'); };
  $('netHost').onclick=()=>{ if(!window.Peer){ status('The co-op file vendor/peerjs.min.js is missing.'); return; } hostStart(); refreshPanel(); };
  $('netJoin').onclick=()=>{ if(!window.Peer){ status('The co-op file vendor/peerjs.min.js is missing.'); return; } guestJoin($('netCodeIn').value); };
  $('netCodeIn').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') $('netJoin').click(); }); $('netName').addEventListener('keydown',e=>e.stopPropagation());
  $('netPlay').onclick=()=>{ closePanel(); $('playBtn').click(); };
  $('netLeave').onclick=()=>leave();
}
function refreshPanel(){ const $=id=>document.getElementById(id); if(!$('netOv')) return;
  $('netBtn').textContent=NET.on?(NET.host?`Room ${NET.code}`:'Co-op game'):'Play with friends';
  $('netHost').disabled=NET.on||!!peer; $('netJoin').disabled=NET.on; $('netCodeIn').disabled=NET.on;
  $('netPlay').style.display=NET.host?'':'none'; $('netLeave').style.display=NET.on?'':'none'; $('netLeave').textContent=NET.host?'Stop hosting':'Leave game';
  const rb=$('resetBtn'); if(rb) rb.style.display=NET.guest?'none':''; }
function closePanel(){ const o=document.getElementById('netOv'); if(o) o.classList.remove('show'); refreshPanel(); }
function status(h,keep){ const e=document.getElementById('netSt'); if(e) e.innerHTML=h; if(!keep) refreshPanel(); else refreshPanel(); }
function renderHud(force){ const h=document.getElementById('netHud'); if(!h) return; refreshPanel();
  if(!NET.on&&!force){ h.style.display='none'; return; } h.style.display='block';
  h.innerHTML=`<div>Room <b>${NET.code}</b></div>`+((NET.k||1)>1?`<div>Prices ×${fmtK(NET.k)}</div>`:'')+Object.values(NET.players).sort((a,b)=>a.id-b.id).map(p=>`<div><i style="background:${p.color}"></i>${esc(p.name)}${p.id===NET.id?' (you)':p.id===0?' (host)':''}</div>`).join(''); }

// ---------- small helpers ----------
function newPeer(id){ return new Peer(id,{host:'0.peerjs.com',port:443,path:'/',secure:true,debug:1}); }
function randCode(){ const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<5;i++) s+=A[Math.floor(Math.random()*A.length)]; return s; }
function myName(host){ const e=document.getElementById('netName'); return clean(e&&e.value)||(host?'Host':'Digger'); }
function clean(s){ return String(s||'').replace(/[<>&"]/g,'').trim().slice(0,14); }
function esc(s){ return String(s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]); }
function errText(e){ const t=e&&e.type;
  if(t==='network'||t==='server-error'||t==='socket-error'||t==='socket-closed') return 'Could not reach the matchmaking server. Check your internet connection and try again.';
  if(t==='browser-incompatible') return 'This browser cannot do co-op (no WebRTC). Try Chrome, Edge or Firefox.';
  return 'Connection problem: '+(e&&e.message||t||'unknown'); }

// index.html calls this once its window.GAME hook is ready
NET.G=()=>G; // for testing in the console
NET.init=g=>{ G=g; ui();
  // screenshot mode: #debug&shot&mp=2-4 puts fake friends digging next to you (no network)
  const q=new URLSearchParams(location.hash.slice(1));
  if(/shot/.test(location.hash)&&q.has('mp')) setTimeout(()=>NET.fake(+q.get('mp')),400);
  if(q.has('host')) setTimeout(()=>hostStart(q.get('host')),500); if(q.has('join')) setTimeout(()=>guestJoin(q.get('join')),500); // testing: #host (or #host=CODE) / #join=CODE
};
NET.fake=n=>{ const P=G.P, names=['Freja','Malik','Ida'];
  for(let i=1;i<Math.min(MAXP,n);i++){ const ang=P.yaw+Math.PI+[0,-1,1][i-1]*.75, x=P.x-Math.sin(P.yaw)*2.2+Math.cos(P.yaw)*[0,-1.6,1.6][i-1], z=P.z-Math.cos(P.yaw)*2.2-Math.sin(P.yaw)*[0,-1.6,1.6][i-1];
    const p={id:i,name:names[i-1],color:COLORS[i]}, inShaft=Math.hypot(x,z)<3.4, y=inShaft?G.floorH(x,z):0;
    const a=avatar(i,p); a.fake={x,y,z,yaw:ang+[0,.5,-.5][i-1],pitch:-.4,d:1,ph:i*.33,l:0,c:0}; }
  NET.players=Object.assign({0:{id:0,name:'Digby',color:COLORS[0]}},...Object.values(NET.avatars).map(a=>({[a.id]:{id:a.id,name:names[a.id-1],color:COLORS[a.id]}})));
  NET.code='DEMO1'; renderHud(true); };
})();
