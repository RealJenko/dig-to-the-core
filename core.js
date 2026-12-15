// ===== CORE GAME LOGIC (no DOM) =====
const LAYERS = [
  {name:'Topsoil',        km:0.002,  hard:1,     value:1, units:1670,       c1:'#7a5230', c2:'#5e3d22'},
  {name:'Clay',           km:0.01,   hard:2,     value:4, units:15400,      c1:'#a8603a', c2:'#874a2b'},
  {name:'Gravel',         km:0.05,   hard:5,     value:15, units:64100,     c1:'#8d8476', c2:'#6c655a'},
  {name:'Limestone',      km:0.25,   hard:12,    value:60, units:308000,     c1:'#c9bb95', c2:'#a89a74'},
  {name:'Granite',        km:1,      hard:30,    value:240, units:2640000,    c1:'#b08a8a', c2:'#8a6666'},
  {name:'Basalt crust',   km:35,     hard:80,    value:1000, units:21300000,    c1:'#3f3f46', c2:'#2a2a30'},
  {name:'Upper mantle',   km:410,    hard:220,   value:4000, units:58900000,   c1:'#b4472b', c2:'#8c331d'},
  {name:'Lower mantle',   km:2890,   hard:600,   value:16000, units:329000000,  c1:'#d9622b', c2:'#a9461b'},
  {name:'Outer core',     km:5150,   hard:1600,  value:64000, units:1710000000,  c1:'#f2a33a', c2:'#cf7d1c'},
  {name:'Inner core',     km:6371,   hard:4200,  value:256000, units:3500000000, c1:'#ffe27a', c2:'#f5b93a'},
];

const TIERS = [
  {name:'Bare hands',      power:1,       cost:0},
  {name:'Teaspoon',        power:3,       cost:50},
  {name:'Garden trowel',   power:10,      cost:5000},
  {name:'Spade',           power:35,      cost:140000},
  {name:'Pickaxe',         power:130,     cost:2.4e+06},
  {name:'Power drill',     power:500,     cost:3.7e+07},
  {name:'Jackhammer',      power:2000,    cost:5.8e+08},
  {name:'Plasma bore',     power:8500,    cost:2.5e10},
  {name:'Core breaker',    power:38000,   cost:7e11},
];

// Six tool upgrades
const TOOL_UPS = {
  tier:   {name:'Tool',            max:TIERS.length-1},
  hold:   {name:'Tireless arms',   max:1,  base:100,  g:1,    desc:l=>l?'Hold click or F to keep digging':'Hold click or F to keep digging, instead of clicking for every scoop'},
  sharp:  {name:'Sharpened edge',  max:30, base:25,   g:2.5, desc:l=>`+30% dirt per dig (now +${l*30}%)`},
  grip:   {name:'Steady grip',     max:25, base:80,   g:3.0,  desc:l=>`${l*2}% chance of a 5× power dig`},
  tip:    {name:'Hardened tip',    max:20, base:400,  g:4.0, desc:l=>`Rock feels softer (hardness ^${(1-l*0.025).toFixed(3)})`},
  mole:   {name:'Helper moles',    max:30, base:200,  g:2.5, desc:l=>`${l} mole${l==1?'':'s'}, each digs once a second at half power, sold instantly`},
  master: {name:'Masterwork',      max:8,  base:3e11, g:1.5, req:l=>8, desc:l=>`Your own digs take ×${fmt(masterMult(l))} more dirt (manual digging only, the crew is unaffected)`},
  ore:    {name:'Ore sense',       max:20, base:800,  g:4.0, desc:l=>`${(l*0.5).toFixed(1)}% chance per dig of a gem (paid to your wallet, or to your gem pouch once the Market hall is built)`},
};
// Bag upgrades
const BAG_UPS = {
  size:   {name:'Bigger bag',      max:40, base:15,   g:2.0, desc:l=>`Holds ${fmt(bagCap(l))} kg`},
  lift:   {name:'Climbing gloves', max:10, base:250,  g:4.5,  desc:l=>`Climb the ladder ${Math.round((1/Math.pow(0.75,l)-1)*100)}% faster`},
  elev:   {name:'Lift',            max:1,  base:4000, g:1,    desc:l=>l?'Press E in the shaft to ride up to your nearest deep camp (or the surface), and at the shaft edge to ride down':'A lift that carries you between the surface and the bottom of your shaft'},
  camp:   {name:'Deep camps',      max:9,  costs:[150,2000,30000,4e5,6e6,9e7,1.5e9,2.5e10,4e11], req:l=>l+1,
           desc:l=>l?`Shop + workbench in the shaft wall at the top of ${l} layer${l==1?'':'s'} (deepest: ${LAYERS[l].name})`:'Build a shop and workbench in the shaft wall, so you can sell and upgrade underground'},
  hauler: {name:'Auto-hauler',     max:1,  base:3e7,g:1,    desc:l=>'Sells your bag automatically when it is full, no walk to the shop'},
};

// Auto-diggers: each level adds `rate` digs per second at `pow` × your tool power
const AUTO_UPS = {
  spoon:  {name:'Wind-up spoon',   max:15, base:40,     g:2.3,  rate:1,   pow:0.25, desc:l=>`${l} spring-loaded spoon${l==1?'':'s'}, 1 dig/s each at 25% power`},
  robot:  {name:'Mining robot',    max:15, base:6e4,    g:2.6,  rate:2,   pow:0.5,  desc:l=>`${l} robot${l==1?'':'s'}, 2 digs/s each at 50% power`},
  excav:  {name:'Excavator',       max:15, base:8e7,    g:2.6,  rate:3,   pow:1,    desc:l=>`${l} excavator${l==1?'':'s'}, 3 digs/s each at full power`},
  borer:  {name:'Tunnel borer',    max:15, base:1.2e11, g:2.6,  rate:5,   pow:2,    desc:l=>`${l} borer${l==1?'':'s'}, 5 digs/s each at double power`},
};
// The town around the hole: one building per layer, built in order, each makes dirt worth more or the crew faster
const CITY = [
  {name:'Camp tents', worth:0.05, crew:0,   f:.25, desc:'A few tents for the first workers'},
  {name:'Water well', worth:0, crew:0.05, f:.25, desc:'Fresh water keeps the crew going'},
  {name:'Cottages', worth:0.06, crew:0,   f:.25, desc:'Homes for the families moving in'},
  {name:'Inn', worth:0, crew:0.06, f:.25, desc:'A warm meal and a bed for tired diggers'},
  {name:'Market hall', worth:0.08, crew:0,   f:.25, desc:'Traders come from far away to buy your dirt'},
  {name:'Bank', worth:0, crew:0.08, f:.25, desc:'Loans buy the crew better gear'},
  {name:'Train station', worth:0.1, crew:0,   f:.25, desc:'Ship your dirt all over the country'},
  {name:'Town hall', worth:0, crew:0.1, f:.25, desc:'A clock tower and a proper council'},
  {name:'Grand hotel', worth:0.12, crew:0,   f:.25, desc:'Rich tourists pay to see the famous hole'},
  {name:'Golden statue', worth:0, crew:0, power:3, f:.25, desc:'A golden statue of Digby, the hero of the town'}, // 3x digging power: by now every tool upgrade is bought
];
let CITY_F=1, CITY_B=1; function setCityF(f,b){CITY_F=f; if(b!=null) CITY_B=b;}
function cityCost(i){ const L=LAYERS[i]; return CITY[i]?Math.round(CITY[i].f*CITY_F*L.units*L.value):Infinity; }
function cityLocked(s){ return (s.city||0)>=CITY.length || s.layer<(s.city||0); }
function buyCity(s){ const i=s.city||0, c=cityCost(i); if(i>=CITY.length||cityLocked(s)||s.coins<c) return false; s.coins-=c; s.city=i+1; return true; }
function cityWorth(s){ let m=1+FIND_SET*(s.fsets||0); for(let i=0;i<(s.city||0);i++) m+=CITY[i].worth*CITY_B; return m; } // also counts complete sets of finds
function cityCrew(s){ let m=1; for(let i=0;i<(s.city||0);i++) m+=CITY[i].crew*CITY_B; return m; }
function autoRate(s){ let r=s.t.mole*0.5; for(const k in AUTO_UPS) r+=(s.a[k]||0)*AUTO_UPS[k].rate*AUTO_UPS[k].pow; return r; }
function autoCost(key,l){ return upCost(AUTO_UPS[key],l); }
function buyAuto(s,key){ const c=autoCost(key,s.a[key]); if(s.a[key]>=AUTO_UPS[key].max||s.coins<c) return false; s.coins-=c; s.a[key]++; return true; }
function bagCap(l){ return Math.round(12*Math.pow(1.55,l)); }
let PRICE=1.2; function setPrice(p){PRICE=p;} // all shop prices scale with this (balances the town's bonuses)
function upCost(def,l){ return Math.round(def.base*Math.pow(def.g,l)*PRICE); }
function toolCost(key,l){ return key==='tier' ? (TIERS[l+1]?Math.round(TIERS[l+1].cost*PRICE):Infinity) : upCost(TOOL_UPS[key],l); }
function bagCost(key,l){ const d=BAG_UPS[key]; return d.costs?(d.costs[l]!=null?Math.round(d.costs[l]*PRICE):Infinity):upCost(d,l); }
function bagLocked(s,key){ const d=BAG_UPS[key]; return d.req && s.layer < d.req(s.b[key]); }

function newState(){
  return {v:6, coins:0, bagKg:0, bagVal:0, layer:0, prog:0, won:false, time:0, digs:0, earned:0, gems:0,
    t:{tier:0,hold:0,sharp:0,grip:0,tip:0,mole:0,ore:0,master:0}, b:{size:0,lift:0,elev:0,camp:0,hauler:0}, a:{spoon:0,robot:0,excav:0,borer:0}, trip:0, tripMax:0, moleAcc:0, city:0, wsHits:0, wsBest:0, finds:[], fsets:0, fseed:1+Math.floor(Math.random()*1e6), mus:0, reqs:[], reqCd:{}, reqDone:0, innT:0, gemPouch:0, bank:0, bankEarned:0, trainT:0};
}

function masterMult(l){ l=Math.min(8,l||0); return Math.pow(2,l)*(l>=8?2:1); } // the last level doubles twice
function manualMult(s){ return masterMult(s.t.master)*(innOn(s)?INN_BOOST:1); }
function cityPower(s){ let m=1; for(let i=0;i<(s.city||0);i++) m*=CITY[i].power||1; return m; }
function power(s){ return TIERS[s.t.tier].power*(1+0.3*s.t.sharp)*cityPower(s); }
function effHard(s){ return Math.pow(LAYERS[s.layer].hard, 1-0.025*s.t.tip); }
function perDig(s){ return power(s)/effHard(s); }
function cap(s){ return bagCap(s.b.size); }
function tripTime(s){ return (2+1.6*s.layer)*Math.pow(0.75,s.b.lift); }
// overall progress 0..1, weighted by how long each layer takes to dig (from balance sims)
const LAYER_WEIGHT=[2.4,6,8.4,10.8,13.2,14.4,15.6,16.8,4.5,3.5];
function progress(s){
  if(s.won) return 1;
  const tot=LAYER_WEIGHT.reduce((a,b)=>a+b,0);
  let done=0; for(let i=0;i<s.layer;i++) done+=LAYER_WEIGHT[i];
  done+=LAYER_WEIGHT[s.layer]*Math.min(1,s.prog/LAYERS[s.layer].units);
  return done/tot;
}
function depthKm(s){
  const prevKm = s.layer? LAYERS[s.layer-1].km : 0;
  return prevKm + (LAYERS[s.layer].km-prevKm)*Math.min(1,s.prog/LAYERS[s.layer].units);
}

// one dig; mult = 1 for player, 0.5 for mole. rng injectable.
// auto=true: automatic digging, sold instantly (never uses the bag, runs during trips)
function dig(s, mult, rng, auto){
  if(s.won || (!auto && s.trip>0)) return null;
  if(!auto && cap(s)-s.bagKg<=1e-9){ if(s.b.hauler){ sell(s,true); } else return {full:true}; }
  let amt = perDig(s)*mult*(auto?1:manualMult(s));
  const crit = rng() < s.t.grip*0.02;
  if(crit) amt*=5;
  if(!auto) amt = Math.min(amt, cap(s)-s.bagKg);
  // dig through layers
  let left = amt, val=0;
  while(left>1e-12 && !s.won){
    const L = LAYERS[s.layer];
    const need = L.units - s.prog;
    const take = Math.min(left, need);
    s.prog += take; val += take*L.value*cityWorth(s); left -= take;
    if(s.prog >= L.units-1e-9){
      if(s.layer===LAYERS.length-1){ s.won=true; break; }
      s.layer++; s.prog=0;
      // harder layer: remaining power converts at new hardness ratio
      left = left*LAYERS[s.layer-1].hard/LAYERS[s.layer].hard;
    }
  }
  if(auto){ const v=val*cityCrew(s); s.coins+=v; s.earned+=v; s.autoEarned=(s.autoEarned||0)+v; }
  else { s.bagKg += amt-left; s.bagVal += val; }
  s.digs++;
  let gem=0;
  if(rng() < s.t.ore*0.005){ gem = Math.round(LAYERS[s.layer].value*Math.max(5,perDig(s)*12)); s.gems++; if(s.city>4){ s.gemPouch=(s.gemPouch||0)+gem; } else { s.coins+=gem; s.earned+=gem; } } // with the Market hall built, gems go in your pouch to sell there
  if(!auto && s.bagKg>=cap(s)-1e-9 && s.b.hauler) sell(s,true);
  return {amt, crit, gem, pouch:gem>0&&s.city>4};
}

// weak spots (glowing cracks in the shaft floor, index.html): each hit pays half a normal scoop's worth, growing with the combo
// (up to 2 scoops), and breaking the spot pays 3 scoops; coins go straight to the wallet. Kept small: about +5% on manual digging.
function wsScoop(s){ return perDig(s)*manualMult(s)*LAYERS[s.layer].value*cityWorth(s); }
function wsReward(s,combo,brk){ const v=Math.max(1,Math.round(wsScoop(s)*(brk?3:0.5*Math.min(4,1+0.25*combo)))); s.coins+=v; s.earned+=v;
  if(!brk){ s.wsHits=(s.wsHits||0)+1; s.wsBest=Math.max(s.wsBest||0,combo); } return v; }

// finds (names and models in finds.js): FIND_PER per layer, each hidden at its own depth in its layer (findFrac, from the save's seed).
// The first manual dig after you pass a find's depth turns it up (or, for a layer you have already left, your next dig at all,
// so no find is ever lost); Ore sense can also turn up the layer's next find early. A complete layer set: +2% value for all dirt.
const FIND_PER=3, FIND_SET=0.02;
function findFrac(s,i){ const x=Math.sin((s.fseed||1)*12.9898+i*78.233)*43758.5453; return .1+.8*(x-Math.floor(x)); }
function hasFind(s,i){ return !!s.finds&&s.finds.indexOf(i)>=0; }
function findSets(s){ let n=0; for(let L=0;L<LAYERS.length;L++){ let k=0; for(let j=0;j<FIND_PER;j++) if(hasFind(s,L*FIND_PER+j)) k++; if(k===FIND_PER) n++; } return n; }
function addFind(s,i){ if(!hasFind(s,i)) s.finds=(s.finds||[]).concat([i]); s.fsets=findSets(s); return i; }
function findCheck(s,rng){ // after one of your own digs: the index of a find turned up, or -1
  for(let i=0;i<LAYERS.length*FIND_PER;i++){ const L=Math.floor(i/FIND_PER); if(L>s.layer) break; if(hasFind(s,i)) continue;
    if(L<s.layer||s.prog/LAYERS[L].units>=findFrac(s,i)) return addFind(s,i); }
  if(rng()<s.t.ore*0.0002) for(let j=0;j<FIND_PER;j++){ const i=s.layer*FIND_PER+j; if(!hasFind(s,i)) return addFind(s,i); }
  return -1; }

const CRIT_PAY={worm:3,mole:5,beetle:6};
function critReward(s,kind){ const v=Math.max(1,Math.round(wsScoop(s)*(CRIT_PAY[kind]||3))); s.coins+=v; s.earned+=v; s.crit=Object.assign({},s.crit); s.crit[kind]=(s.crit[kind]||0)+1; return v; } // a creature caught in the shaft
function evReward(s,k){ const v=Math.max(1,Math.round(wsScoop(s)*k)); s.coins+=v; s.earned+=v; return v; } // things that happen in the shaft (boulder, cave-in, leak, gas): k scoops' worth

// town buildings that do something (each once built; you open them with E):
// Inn (CITY 3): a hearty meal, +25% dirt from your own digs for 2 minutes. Market hall (4): gems go in a pouch; sell them there at a price
// that drifts between about half and one and a half times their worth. Bank (5): savings earn 0.5% a minute, at most half a scoop a second.
// Station (6): drive a whole lap round the town and the train brings a delivery (coins, gems or a free meal), at most every 4 minutes
const INN_BOOST=1.25, INN_TIME=120;
function innOn(s){ return (s.innT||0)>s.time; }
function innCost(s){ return Math.max(10,Math.round(perDig(s)*masterMult(s.t.master)*LAYERS[s.layer].value*cityWorth(s)*40)); } // 40 scoops (counted without the meal itself)
function buyInn(s){ if(s.city<=3||innOn(s)) return false; const c=innCost(s); if(s.coins<c) return false; s.coins-=c; s.innT=s.time+INN_TIME; return true; }
function gemPrice(s,t){ t=t==null?s.time:t; return Math.max(.4,1+.38*Math.sin(t/47)+.2*Math.sin(t/19+1)); } // drifts up and down over a few minutes
function sellGems(s){ if(s.city<=4||!(s.gemPouch>0)) return 0; const v=Math.round(s.gemPouch*gemPrice(s)); s.coins+=v; s.earned+=v; s.gemPouch=0; return v; }
function bankCap(s){ return Math.max(.2,wsScoop(s)*.5); } // most interest a second
function bankTick(s,dt){ if(s.city<=5||!(s.bank>0)) return; const i=Math.min(s.bank*.005/60*dt,bankCap(s)*dt); s.bank+=i; s.bankEarned=(s.bankEarned||0)+i; s.earned+=i; }
function bankIn(s,v){ if(s.city<=5) return 0; v=Math.min(Math.floor(v),Math.floor(s.coins)); if(v<=0) return 0; s.coins-=v; s.bank=(s.bank||0)+v; return v; }
function bankOut(s){ const v=Math.floor(s.bank||0); s.coins+=v; s.bank=(s.bank||0)-v; return v; }
const TRAIN_CD=240;
function trainLap(s,rng){ // a whole lap done: what the delivery brought, or null if the last one was too recent
  if(s.city<=6||s.time<(s.trainT||0)) return null; s.trainT=s.time+TRAIN_CD; const sc=wsScoop(s), x=rng();
  if(x<.15){ s.innT=Math.max(s.innT||0,s.time)+INN_TIME; return {kind:'meal'}; }
  if(x<.4){ const g=Math.round(LAYERS[s.layer].value*Math.max(5,perDig(s)*12))*2; s.gems+=2; if(s.city>4) s.gemPouch=(s.gemPouch||0)+g; else { s.coins+=g; s.earned+=g; } return {kind:'gems',v:g}; }
  const v=Math.max(20,Math.round(sc*(15+rng()*25))); s.coins+=v; s.earned+=v; return {kind:'coins',v}; }

// requests from the townsfolk: Otto wants dirt, Bjørn wants weak spot combos, the Mayor wants finds for the museum. At most 2 at a time, one per person;
// done ones are paid when you next walk up to whoever asked. Rewards are counted from your digging when the request is made, so they grow with depth
const REQ_MAX=3, REQ_WHO=['otto','hilda','mayor'];
function reqNice(n){ const p=Math.pow(10,Math.floor(Math.log10(Math.max(1,n)))-1); return Math.max(5,Math.round(n/(p*5))*p*5); } // 37 -> 35, 1234 -> 1200
function reqCan(s,who){ if(s.won||(s.reqs||[]).length>=REQ_MAX||(s.reqs||[]).some(r=>r.who===who)) return false;
  if(s.time<((s.reqCd||{})[who]||0)) return false;
  if(who==='mayor'){ for(let j=0;j<FIND_PER;j++) if(!hasFind(s,s.layer*FIND_PER+j)) return true; return false; } // only while this layer still hides a find
  return true; }
function reqMake(s,who,rng){ // a new request from who ('otto', 'hilda' or 'mayor'), or null
  if(!reqCan(s,who)) return null; const sc=wsScoop(s), L=s.layer; let r;
  if(who==='otto'){ const need=reqNice(Math.max(10,cap(s)*(2+rng()*1.5))), kgV=manualMult(s)*LAYERS[L].value*cityWorth(s);
    r={who,type:'kg',layer:L,need,have:0,reward:Math.max(20,Math.round(need*kgV*0.6))}; }
  else if(who==='hilda'){ const need=5+Math.floor(rng()*4); r={who,type:'combo',layer:L,need,have:0,reward:Math.max(20,Math.round(sc*need*3))}; }
  else { r={who,type:'find',layer:L,need:1,have:0,reward:Math.max(50,Math.round(sc*30))}; }
  r.done=false; s.reqs=(s.reqs||[]).concat([r]); return r; }
function reqEvent(s,type,n){ // something happened: 'kg' sold to Otto (n kg), a weak spot 'combo' reached n, a 'find'. Returns the requests that just got done
  const out=[]; for(const r of s.reqs||[]){ if(r.done||r.type!==type) continue;
    if(type==='kg'){ if(s.layer<r.layer) continue; r.have=Math.min(r.need,r.have+n); } // dirt from this layer or deeper
    else if(type==='combo') r.have=Math.max(r.have,Math.min(r.need,n));
    else r.have=Math.min(r.need,r.have+1);
    if(r.have>=r.need){ r.done=true; out.push(r); } }
  return out; }
function reqClaim(s,who){ // pay a done request of who's; returns the coins, or 0
  const i=(s.reqs||[]).findIndex(r=>r.who===who&&r.done); if(i<0) return 0; const r=s.reqs[i];
  s.coins+=r.reward; s.earned+=r.reward; s.reqs=s.reqs.filter((_,k)=>k!==i); s.reqDone=(s.reqDone||0)+1;
  s.reqCd=Object.assign({},s.reqCd); s.reqCd[who]=s.time+90; return r.reward; } // 1.5 min before they ask again

function buyMus(s,c){ if(s.mus||s.coins<c) return false; s.coins-=c; s.mus=1; return true; } // the museum (index.html: MUS_COST)

function startTrip(s){ if(s.trip>0||s.bagKg<=0) return false; s.tripMax=s.trip=tripTime(s); return true; }
function sell(s){ const v=Math.round(s.bagVal); s.coins+=v; s.earned+=v; s.bagKg=0; s.bagVal=0; return v; }

function tick(s, dt, rng){
  s.time += dt;
  bankTick(s,dt);
  if(s.trip>0){ s.trip-=dt; if(s.trip<=0){ s.trip=0; sell(s); } }
  const ar=autoRate(s);
  if(ar>0){
    s.moleAcc += ar*dt;
    let n = Math.floor(s.moleAcc); s.moleAcc-=n;
    // batch auto-digs into chunks for performance
    const chunk = Math.max(1, Math.ceil(n/20));
    while(n>0 && !s.won){ const k=Math.min(chunk,n); const r=dig(s,k,rng,true); n-=k; if(!r) break; }
  }
}

function toolLocked(s,key){ const d=TOOL_UPS[key]; return !!(d.req && s.layer < d.req(s.t[key])); }
function buyTool(s,key){ const c=toolCost(key,s.t[key]); if(s.t[key]>=TOOL_UPS[key].max||s.coins<c||toolLocked(s,key)) return false; s.coins-=c; s.t[key]++; return true; }
function buyBag(s,key){ const c=bagCost(key,s.b[key]); if(s.b[key]>=BAG_UPS[key].max||s.coins<c||bagLocked(s,key)) return false; s.coins-=c; s.b[key]++; return true; }

function fmt(n){
  if(n<1000) return (Math.round(n*10)/10).toLocaleString('en-US');
  const u=['','k','M','B','T','Qa','Qi'];let i=0; while(n>=1000&&i<u.length-1){n/=1000;i++;}
  return (n<10?n.toFixed(2):n<100?n.toFixed(1):Math.round(n))+u[i];
}

function setMaster(base,g){TOOL_UPS.master.base=base;TOOL_UPS.master.g=g;}
function setUnits(a){a.forEach((u,i)=>LAYERS[i].units=u);}
if(typeof module!=='undefined') module.exports={buyMus,CRIT_PAY,critReward,INN_BOOST,INN_TIME,innOn,innCost,buyInn,gemPrice,sellGems,bankCap,bankTick,bankIn,bankOut,TRAIN_CD,trainLap,evReward,REQ_MAX,REQ_WHO,reqNice,reqCan,reqMake,reqEvent,reqClaim,FIND_PER,FIND_SET,findFrac,hasFind,findSets,addFind,findCheck,wsReward,wsScoop,setPrice,CITY,cityCost,cityPower,cityLocked,buyCity,cityWorth,cityCrew,setCityF,setMaster,setUnits,toolLocked,manualMult,bagLocked,progress,AUTO_UPS,autoRate,autoCost,buyAuto,LAYERS,TIERS,TOOL_UPS,BAG_UPS,newState,dig,tick,startTrip,sell,buyTool,buyBag,toolCost,bagCost,perDig,cap,tripTime,depthKm,fmt,power};
