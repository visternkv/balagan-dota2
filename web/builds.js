'use strict';
// Source names double as stable identifiers. Reattach after every validated
// catalog update, keeping the imported suggestions out of the network cache.
function spellIcon(hero,ability){
 return Object.keys(spells).find(k=>spells[k][0]===hero&&spells[k][1]===ability);
}
function addGuides(db){
 for(const [hero,h] of Object.entries(db.heroes)){
  const local=h.builds.filter(b=>!b.source);
  const extras=[];
  for(const bundled of eventGuides[hero]||[]){
   const guide=guideUpdates[bundled.name]?.[hero]||bundled;
   const {ability,name,gear,rates,favorites}=guide;
   const items=gear.map((n,i)=>[n,rates?.[i]??null]).filter(([n])=>h.pool.includes(n)&&db.items[n]&&!db.items[n].s);
   if(items.length<4)continue;
   const base=local.find(b=>b.name===ability)||local[0];
   const icon=spellIcon(hero,ability)||base.icon;
   const picks=(favorites||[]).filter(n=>h.own.includes(n)||h.extra.includes(n)).map(n=>[n,null]);
   // The external item lists aren't measurements of this ability's upgrades.
   // Keep the matching BP skill hints separate from item pick rates.
   const core=base.core.filter(([a])=>a===ability);
   const starters=base.openers.filter(([n])=>items.some(([t])=>n===t||ingredients(t,db.items).has(n)));
   extras.push({name,alternative:guide.alternative,source:name,ability,icon,items,core:[...core,...base.core.filter(([a])=>a!==ability)],
    openers:starters,boots:items.find(([n])=>/Boots|Treads|Greaves|Sabatons/.test(n))?.[0],
    start:picks.length?picks.slice(0,2):base.start,souvenirs:picks.length?picks:base.souvenirs});
  }
  h.builds=[...local,...extras];
 }
}
function buildIndex(hero,fallback=0){
 const rows=DB.heroes[hero].builds;
 const saved=rows.findIndex(b=>b.name===st.pins?.[hero]);
 return saved>=0?saved:Number.isInteger(fallback)&&rows[fallback]?fallback:0;
}
function isPinned(b){return st.pins?.[st.hero]===b.name}
function sourceName(b){
 return b.source==='Svit'?tr('Свит','Svit'):b.source==='SHUM'?tr('ШУМ','SHUM'):b.source||'BattlePass';
}
function buildTitle(b){
 return b.source?sourceName(b)+' · '+b.ability:b.name;
}
function buildNote(b){
 if(b.source==='Svit')return tr('Предметы у победителей','Items in winning runs');
 if(b.source==='SHUM')return b.alternative?tr('Вариант из гайда','Guide alternative'):tr('Порядок покупок по актам','Item path by act');
 if(b.source==='Steam')return tr('Боссы · Арлекин и выше','Bosses · Harlequin+');
 return b.n?b.n.toLocaleString(st.lang==='en'?'en-US':'ru-RU')+tr(' забегов · Безумие',' runs · Madness'):tr('Стартовая рекомендация','Starter suggestion');
}
function selectBuild(i,star){
 const b=DB.heroes[st.hero].builds[i];
 if(!b)return;
 const pinned=isPinned(b);
 st.build=i;
 st.pins={...st.pins};
 if(star&&!pinned){
  st.pins[st.hero]=b.name;
  muteBuild=false;st.showBuild=true;
 }else if(!pinned||star)delete st.pins[st.hero];
 finish();
 if(star)toast(pinned?tr('Сборка откреплена','Build unpinned'):tr('Закреплено для ','Pinned for ')+DB.heroes[st.hero].name+' · '+buildTitle(b));
}
function buildRows(full=false){
 const h=DB.heroes[st.hero];
 return '<div class="buildRows'+(full?' allBuilds':'')+'">'+h.builds.map((b,i)=>({b,i})).sort((a,b)=>full?0:
  (a.i===st.build?-2:a.b.source?-1:0)-(b.i===st.build?-2:b.b.source?-1:0)).map(({b,i})=>{
  const pinned=isPinned(b),active=st.build===i;
  const hint=pinned?tr('Открепить','Unpin'):tr('Выбрать и закрепить в мини-окне','Select and pin to overlay');
  const preview=b.items.map(([n])=>pic(n)).join('');
  return '<div class="buildRow'+(active?' current':'')+'">'+
   btn('build',icon(b.icon)+'<span><strong>'+e(b.ability||b.name)+'</strong><small>'+e(sourceName(b))+(full?' · '+e(buildNote(b)):'')+'</small></span><span class="samples">'+preview+'</span>','version',i,buildTitle(b)+' · '+buildNote(b))+
   '<button class="pin" data-act="pin" data-v="'+i+'" aria-pressed="'+pinned+'" aria-label="'+e(hint+' · '+buildTitle(b))+'" title="'+e(hint)+'">'+ic('star',19)+'</button></div>';
 }).join('')+'</div>';
}
function augmentGrade(key){
 const entry=spells[key];
 if(!entry||entry[0]!==st.hero)return '';
 const ability=entry[1],{b}=context(st);
 const index=b.core.findIndex(([a])=>a===ability);
 return ability===(b.ability||b.name)?'S':index>=0?'A':'B';
}
addGuides(DB);
