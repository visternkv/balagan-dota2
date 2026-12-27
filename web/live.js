'use strict';
// The Windows worker sends small observations, never screen pixels, in automatic mode.
let inGame=false,liveOffers=false,muteBuild=false,liveScreen=-1;
let dismissed='',unavailable=false,seenHero='',heroFrames=0,confirmed='';
let equipped=[],candidateBag='',bagFrames=0;
let layoutFrame=null,layoutKey='',lastObservation;
let lastPanelSync=0;
const panelSyncInterval=900;
function guardCapture(){
 clearTimeout(lastObservation);
 // If the screen helper stalls, do not strand stale hints over another window.
 lastObservation=setTimeout(()=>handleLive({active:false,failed:true}),1600);
}
const runs=new Map();
function observedState(){
 const visible=liveOffers?offers.slice():[];
 if(liveOffers&&layoutFrame?.extra&&!visible.includes(layoutFrame.extra))visible.push(layoutFrame.extra);
 if(liveOffers)for(const n of layoutFrame?.limited||[])if(n&&Object.hasOwn(DB.items,n)&&!visible.includes(n))visible.push(n);
 const row=liveOffers&&layoutFrame?layoutFrame.offers:[];
 const scannedParts=Object.fromEntries(row.map(o=>[o.n,o.parts||[]]));
 const scannedDone=Object.fromEntries(row.map(o=>[o.n,o.done||[]]));
 return {...st,owned:[...equipped,...st.owned.filter(n=>!equipped.includes(n))],visible,scannedParts,scannedDone};
}
function autoPanel(){
 return native&&st.auto&&inGame&&st.showBuild&&!muteBuild;
}
function hotBuild(){return native?autoPanel():mini}
function requestScan(){
 if(!native||!bootReceived)return;
 stopLive();
 tell('watch',{enabled:st.auto,monitor:st.monitor});
}
function stopLive(){
 clearTimeout(lastObservation);
 arranging=false;
 seenRelics.clear();
 if(liveOffers)offers=[];
 inGame=liveOffers=muteBuild=unavailable=false;
 dismissed=seenHero=confirmed=candidateBag='';
 liveScreen=-1;lastPanelSync=0;
 heroFrames=bagFrames=0;
 equipped=[];layoutFrame=null;layoutKey='';
}
function chooseCurrent(hero){
 if(hero!==st.hero){
  relicPageNo=0;seenRelics.clear();
  runs.set(st.hero,{owned:st.owned,goal:st.goal,buildName:DB.heroes[st.hero].builds[st.build]?.name});
  Object.assign(st,{hero,owned:[],goal:'',build:0},runs.get(hero)||{});
  st.build=buildIndex(hero,DB.heroes[hero].builds.findIndex(b=>b.name===runs.get(hero)?.buildName));
  offers=[];draft=[];liveOffers=false;dismissed='';equipped=[];scanningSeq++;
  candidateBag='';bagFrames=0;layoutFrame=null;layoutKey='';
 }
}
function removePicks(){
 if(inGame&&offers.length)dismissed=offers.join('|');
 offers=[];scanningSeq++;liveOffers=false;render();
}
function autoStatus(){
 if(!native)return '';
 const msg=!st.auto?'Авто выключено':unavailable?'Нет кадра':inGame?'Сканирую игру':'Жду матч ивента';
 const tip=unavailable?'Не вижу окно игры. Проверьте монитор и включите режим без рамки.':st.auto?'Автосканирование включено. Нажмите, чтобы выключить.':'Включить подсказки поверх Dota 2';
 return btn('auto','<i></i><span>'+msg+'</span>','autostatus '+(!st.auto?'paused':unavailable?'failed':inGame?'active':''),'',tip)
}
// A hero-exclusive souvenir can resolve a grey or covered ability bar.
function souvenirHero(hits){
 const owners=new Set();
 for(const {n} of hits){
  const pool=souvenirOwners(n)?.all||[];
  if(pool.length===1)owners.add(pool[0]);
 }
 return owners.size===1?[...owners][0]:'';
}
function handleLive(data){
 if(!native||!st.auto||!bootReceived)return;
 const fixed=['shop','souvenir'].includes(data.layout)&&data.row&&data.slots?.length===6;
 if(!data.active||data.failed||data.event!==true){
   const dirty=inGame||arranging||liveOffers||unavailable!==!!data.failed;
   if(!dirty)return;
   stopLive();unavailable=!!data.failed;hiddenPicks=false;
   render();return;
 }
 guardCapture();
 let changed=!inGame||data.monitor!==liveScreen||unavailable;
 unavailable=false;inGame=true;liveScreen=data.monitor;
 if(fixed&&!data.hero&&data.layout==='shop'&&spells[data.augment])data={...data,hero:spells[data.augment][0]};
 if(fixed&&!data.hero&&data.layout==='souvenir')data={...data,hero:souvenirHero(data.offers||[])};
 // A transient selection of a different unit must not replace the build.
 if(st.autoHero&&data.hero&&Object.hasOwn(DB.heroes,data.hero)){
  heroFrames=data.hero===seenHero?heroFrames+1:1;seenHero=data.hero;
  if(heroFrames>=(fixed?1:2)&&(!confirmed||confirmed!==data.hero&&heroFrames>=6)&&confirmed!==data.hero){
    confirmed=data.hero;chooseCurrent(confirmed);changed=true;
  }
 }else {seenHero='';heroFrames=0}
 const otherUnit=confirmed&&st.autoHero&&data.hero&&data.hero!==confirmed;
 const bag=otherUnit?equipped:(fixed?data.slots:data.inventory||[]).filter(n=>Object.hasOwn(DB.items,n)&&!DB.items[n].s).sort();
 if(trackBag(bag,otherUnit?'':data.hero))changed=true;
 const key=bag.join('|');
 bagFrames=candidateBag===key?bagFrames+1:1;candidateBag=key;
 if((fixed||bagFrames>=(bag.length?2:5))&&key!==equipped.join('|')){
  equipped=bag;changed=true;
 }
 const hits=orderScreen((fixed?data.offers||[]:[]).filter(o=>Object.hasOwn(DB.items,o.n)&&
    !!DB.items[o.n].s===(data.layout==='souvenir')&&o.slot>=1&&o.slot<=(data.columns===4?4:3)));
 const found=hits.map(o=>o.n);
 const shop=fixed&&data.layout==='shop';
 const columns=shop&&(data.columns===4||hits.some(o=>o.slot===4))?4:3;
 const extra=shop&&Object.hasOwn(DB.items,data.extra)&&!DB.items[data.extra].s?data.extra:'';
 // Keep a side offer separate from the physical row. Include it in the
 // comparison without moving any of the three column badges.
 if(columns===3&&extra&&hits.length>=2&&!found.includes(extra))found.push(extra);
 const id=found.join('|');
 const only=hits[0];
 const supported=fixed&&data.layout==='shop'&&found.length===1&&
    (only.parts?.length>=2||only.parts?.length===1&&data.extra);
 if((found.length>=2&&(shop||new Set(found).size>=2))||supported){
  const frame={layout:data.layout,columns,row:data.row,slots:data.slots,offers:hits,extra,boots:data.boots,augment:data.augment,augmentBox:data.augmentBox,extraBox:data.extraBox,limited:data.limited,limitedBoxes:data.limitedBoxes};
  const signature=JSON.stringify(frame);
  if(signature!==layoutKey){layoutFrame=frame;layoutKey=signature;changed=true}
  if(id!==dismissed&&(!liveOffers||offers.join('|')!==id)){
    dismissed='';hiddenPicks=false;liveOffers=true;offers=found;
    mode=DB.items[offers[0]].s?'s':'i';changed=true;
  }
 }else{
  dismissed='';
  if(liveOffers||layoutFrame){if(liveOffers)offers=[];liveOffers=false;layoutFrame=null;layoutKey='';changed=true}
 }
 // Windows can hide or lower a non-activating overlay while an Alt+Tab
 // happens entirely between observations. Identical OCR frames must still
 // reconcile the requested windows (not recompute or change the build).
 const now=Date.now();
 if(changed){lastPanelSync=now;render()}
 else if(now-lastPanelSync>=panelSyncInterval){lastPanelSync=now;refreshMini()}
}
function nextPurchase(b,owned){
 const wanted=n=>n&&!owned.has(n);
 const gear=b.items.map(([n])=>n);
 const first=b.openers.map(([n])=>n);
 const started=gear.some(n=>owned.has(n));
 if(st.goal&&wanted(st.goal))return st.goal;
 const bag=observedState().owned;
 const progress=n=>recipeProgress(n,bag)?.count||0;
 const targets=gear.filter(wanted).sort((a,b)=>progress(b)-progress(a));
 if(!started&&(!targets[0]||progress(targets[0])<2)){
  const opener=first.find(n=>wanted(n)&&![...owned].some(k=>ingredients(k).has(n)));
  if(opener)return opener;
 }
 return targets[0]||'';
}
