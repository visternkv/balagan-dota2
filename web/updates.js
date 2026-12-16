'use strict';
const snapshot=JSON.parse(JSON.stringify(DB));
const cacheKey='balagan.catalog.14';
let checkState='idle',checkedAt=0,checking=false,seq=0;
const requests=new Map();
function sourceReply(r){
 const q=requests.get(r?.id);if(!q)return;
 clearTimeout(q.timeout);requests.delete(r.id);
 if(typeof r.html==='string'&&r.html.length)q.resolve(r.html);else q.reject(Object.assign(Error(r.error==='size'?'format':'offline'),{http:/^HTTP [0-9]{3}$/.test(r.error)?r.error:''}));
}
function downloadPage(page){
 return new Promise((resolve,reject)=>{
  const id=++seq;
  const timeout=setTimeout(()=>sourceReply({id}),25000);
  requests.set(id,{resolve,reject,timeout});
  tell('source',{page,id});
 });
}
function applyCatalog(cache){
 const {summary,relics,pages}=cache;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(summary.date)||!Number.isSafeInteger(summary.stamp)||!Number.isSafeInteger(summary.runs))throw Error('format');
 const changed=SiteData.make(snapshot,summary,relics,pages);
 const data=SiteData.apply(snapshot,changed);
 const selected=DB.heroes[st.hero].builds[st.build]?.name;
 for(const [n,patch] of Object.entries(valveUpdates))Object.assign(data.items[n],patch);
 addGuides(data);
 Object.assign(DB,data);
 st.build=buildIndex(st.hero,DB.heroes[st.hero].builds.findIndex(b=>b.name===selected));
 checkedAt=cache.checkedAt;
}
function startupCheck(){
 try{
  const saved=savedPart('bp')||savedPartLegacy();
  if(saved)applyCatalog(saved);
 }catch{}
 if(native)restoreExternal();
 if(native&&st.updates)checkSite(false);
}
function compactPage(p){
 const {hero,metaView:m}=p, out={hero:{slug:hero.slug,nameEn:hero.nameEn},metaView:{asc:m.asc,generated:m.generated,
 builds:m.builds.map(b=>{
  const row={name:b.name,n:b.n,icon:b.icon,share:b.share,boots:b.boots?{name:b.boots.name}:null};
  for(const key of ['openers','items','souvenirs','start'])row[key]=b[key].map(({name,pct})=>({name,pct}));
  for(const key of ['core','secondary'])row[key]=b[key].map(({ability,label,value,pct})=>({ability,label,value,pct}));
  return row;
 })}};
 for(const k of ['items','shopBasic','shopUp','own','flex'])out[k]=p[k].map(({nameEn})=>({nameEn}));
 out.relics=p.relics.map(({nameEn,recipe})=>({nameEn,recipe:{options:recipe.options,cost:recipe.cost}}));
 return out;
}
const reportKey='balagan.online.18';
const lastGood={};
function savePart(k,v){
 try{localStorage.setItem(reportKey+k,JSON.stringify(v));return true}catch{return false}
}
function savedPart(k){try{return JSON.parse(localStorage.getItem(reportKey+k))}catch{return null}}
function installExternal(){
 const name=DB.heroes[st.hero].builds[st.build]?.name;
 for(const [n,patch] of Object.entries(valveUpdates))Object.assign(DB.items[n],patch);
 addGuides(DB);
 st.build=buildIndex(st.hero,DB.heroes[st.hero].builds.findIndex(b=>b.name===name));
}
function restoreExternal(){
 for(const k of Object.keys(guideKeys)){
  const cached=savedPart(k);
  if(!cached)continue;
  try{
   const data=cached.data;
   for(const [h,g] of Object.entries(data)){
    const base=eventGuides[h]?.find(x=>x.name===guideKeys[k]);
    valid(base&&g.name===base.name&&g.gear.length>=4&&g.gear.length<=6&&g.gear.every(n=>snapshot.heroes[h].pool.includes(n)));
    valid(g.favorites.every(n=>snapshot.items[n]?.s)&&(!g.rates||g.rates.every(x=>Number.isFinite(x)&&x>=0&&x<=100)));
    valid(g.ability===base.ability||Object.values(spells).some(([key,a])=>key===h&&a===g.ability));
   }
   guideUpdates[guideKeys[k]]=data;lastGood[k]=cached.at;
  }catch{}
 }
 for(const lang of ['english','russian']){
  const cache=savedPart(lang);
  if(!cache)continue;
  for(const [n,raw] of Object.entries(cache.data||{})){
   try{Object.assign(valveUpdates[n]??={},parseValve(n,lang,raw))}catch{}
  }
  lastGood.valve=Math.max(lastGood.valve||0,cache.at||0);
 }
 lastGood.bp=checkedAt;
 installExternal();
}
function statusLine(k){
 const s=sourceStatus[k]||{},time=lastGood[k];
 const labels={running:tr('Проверяю','Checking'),ok:tr('Проверено','Checked'),updated:tr('Обновлено','Updated'),old:tr('На сайте более ранняя версия','Older version on site'),offline:tr('Нет ответа','No response'),format:tr('Формат изменился','Format changed'),catalog:tr('Изменился каталог','Catalog changed'),mismatch:tr('Разные даты выборок','Snapshots differ'),partial:tr('Частично','Partial'),storage:tr('Применено до перезапуска','Applied for this session'),idle:time?tr('Сохранено','Saved'):tr('Встроено','Bundled')};
 const stamp=time?new Date(time).toLocaleString(st.lang==='en'?'en-GB':'ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
 const extra=[s.count,s.http,stamp].filter(Boolean).join(' · ');
 return '<div><b>'+sources[k]+'</b><span>'+e(labels[s.state]||labels.idle)+(extra?' · '+e(extra):'')+'</span></div>';
}
function sourceRows(){return Object.keys(sources).map(statusLine).join('')}
async function pool(list,size,task){
 let cursor=0,stop;
 async function worker(){
  while(!stop&&cursor<list.length){const entry=list[cursor++];try{await task(entry)}catch(err){stop=err}}
 }
 await Promise.all(Array.from({length:size},worker));
 if(stop)throw stop;
}
async function checkBattle(manual){
 const summary=SiteData.index(await downloadPage('geroi'));
 if(summary.stamp<DB.source.stamp)throw Error('old');
 const rel=SiteData.literal(await downloadPage('relikvii'));
 const relics={ach:{key:rel.ach.key,rows:rel.ach.rows.map(({name,cost,heroes})=>({name,cost,heroes}))}};
 const keys=Object.keys(snapshot.heroes),prev=savedPart('bp')||savedPartLegacy();
 const reuse=prev?.summary?.stamp===summary.stamp&&keys.every(k=>prev.pages?.[k]);
 const pages=reuse?prev.pages:{};
 const todo=manual||(!reuse&&summary.stamp!==snapshot.source.stamp)?keys:[st.hero];
 let done=0;
 await pool(todo,3,async key=>{
  const p=SiteData.literal(await downloadPage('geroi/'+key));
  valid(p.heroTotal===keys.length);
  if(p.metaView?.generated!==summary.stamp)throw Error('mismatch');
  pages[key]=compactPage(p);
  sourceStatus.bp.count=(++done)+'/'+todo.length;updateStatus();
 });
 const cache={summary,relics,pages,checkedAt:Date.now()};
 const changed=DB.source.stamp!==summary.stamp;
 applyCatalog(cache);
 lastGood.bp=checkedAt;
 return !savePart('bp',cache)?'storage':changed?'updated':'ok';
}
function savedPartLegacy(){try{return JSON.parse(localStorage.getItem(cacheKey))}catch{return null}}
async function checkGuide(k){
 const data=parseGuides(k,await downloadPage(k)),name=guideKeys[k];
 const different=Object.entries(data).some(([h,g])=>{
  const old=guideUpdates[name]?.[h]||eventGuides[h].find(b=>b.name===name);
  return ['gear','rates','ability','favorites'].some(k=>JSON.stringify(g[k]||[])!==JSON.stringify(old[k]||[]));
 });
 guideUpdates[name]=data;
 sourceStatus[k].count=String(Object.keys(data).length);
 lastGood[k]=Date.now();
 return !savePart(k,{data,at:lastGood[k]})?'storage':different?'updated':'ok';
}
async function checkItems(manual){
 const lang=st.lang==='en'?'english':'russian',hero=DB.heroes[st.hero];
 const order=[...new Set([...hero.builds[st.build].items.map(x=>x[0]),...Object.keys(snapshot.items)])]
  .filter(n=>snapshot.items[n].valveID&&!snapshot.items[n].eventKey);
 const list=manual?order:order.slice(0,6);
 const data=savedPart(lang)?.data||{};
 let passed=0,failed=0,changed=false,problem;
 await pool(list,3,async n=>{
  if(failed>=6&&!passed)return;
  try{
   const raw=await downloadPage('valve/'+lang+'/'+snapshot.items[n].valveID);
   const patch=parseValve(n,lang,raw);
   if(Object.keys(patch).some(k=>!k.startsWith('onlyStats')&&JSON.stringify(DB.items[n][k]??'')!==JSON.stringify(patch[k])))changed=true;
   Object.assign(valveUpdates[n]??={},patch);
   data[n]=raw;passed++;
  }catch(err){failed++;problem=err}
  sourceStatus.valve.count=lang.slice(0,2).toUpperCase()+' '+passed+'/'+list.length;updateStatus();
 });
 if(!passed)throw problem||Error('offline');
 lastGood.valve=Date.now();
 if(!savePart(lang,{data,at:lastGood.valve}))return 'storage';
 return failed?'partial':changed?'updated':'ok';
}
async function checkSite(manual=true){
 if(checking||!native)return;
 checking=true;checkState='running';
 for(const k of Object.keys(sources))sourceStatus[k]={state:'running'};
 updateStatus();
 try{
  await Promise.all(Object.keys(sources).map(async k=>{
   const status=sourceStatus[k];
   try{status.state=await (k==='bp'?checkBattle(manual):k==='valve'?checkItems(manual):checkGuide(k))}
   catch(err){
    status.state=['old','catalog','mismatch','offline'].includes(err.message)?err.message:'format';
    if(err.http)status.http=err.http;
   }
   updateStatus();
  }));
  installExternal();
  const states=Object.values(sourceStatus).map(x=>x.state);
  checkState=states.every(s=>s==='offline')?'offline':states.some(s=>!['updated','ok'].includes(s))?'partial':states.includes('updated')?'updated':'ok';
 }finally{
  checking=false;
  if(!popup.open&&!document.activeElement?.matches('input,select'))render();
  else {ranking=evaluation(observedState());refreshMini();updateStatus()}
 }
}
function checkLabel(){
 const date=DB.source.date.split('-').reverse().join('.');
 const runs=DB.source.runs.toLocaleString(st.lang==='en'?'en-US':'ru-RU');
 const label={partial:tr('Часть источников не обновилась','Some sources did not update'),idle:tr('Встроенная база','Bundled data'),running:tr('Проверяю обновления…','Checking for updates…'),updated:tr('Данные обновлены','Data updated'),ok:tr('Данные актуальны','Up to date'),offline:tr('Нет связи · сохранённые данные','Offline · saved data'),incompatible:tr('Данные не применены · локальная копия','Update unavailable · saved data')}[checkState];
 return label+' · '+date+' · '+runs+tr(' забегов',' runs');
}
function updateStatus(){
 for(const el of all('.sourceRows'))el.innerHTML=sourceRows();
 for(const el of all('.dataStatus'))el.textContent=checkLabel();
 for(const el of all('[data-act=checkSite]'))el.disabled=checking;
}
