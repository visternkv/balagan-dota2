'use strict';
// A missing observation is different from a 0% pick rate.
function context(st) {
 const h = DB.heroes[st.hero], b = h.builds[st.build] || h.builds[0];
 return {h,b,owned:new Set(st.owned),claimed:new Set(st.claimed)};
}
// Catalog updates replace items and heroes atomically. A new catalog
// automatically gets its own index, including during guide validation.
const recipeIndexes=new WeakMap(), ownerIndexes=new WeakMap();
function ingredients(name,items=DB.items) {
 let index=recipeIndexes.get(items);
 if(!index){index=new Map();recipeIndexes.set(items,index)}
 if(index.has(name))return index.get(name);
 const out=new Map();
 function visit(item,depth){
  if(!depth)return;
  for(const option of items[item]?.rec||[])for(const part of option){
   if((out.get(part)||0)>=depth)continue;
   out.set(part,depth);
   visit(part,depth-1);
  }
 }
 visit(name,3);
 index.set(name,out);
 return out;
}
function souvenirOwners(n){
 let index=ownerIndexes.get(DB.heroes);
 if(!index){
  index=new Map();
  for(const [key,h] of Object.entries(DB.heroes)){
   for(const name of new Set([...h.own,...h.extra])){
    if(!index.has(name))index.set(name,{main:0,all:[]});
    const row=index.get(name);
    row.all.push(key);
    if(h.own.includes(name))row.main++;
   }
  }
  ownerIndexes.set(DB.heroes,index);
 }
 return index.get(n);
}
// Match each copy to just one slot in the recipe (e.g. two Mithril Hammers).
function recipeProgress(n,bag,visible=[],checked=[]){
 const options=DB.items[n]?.rec||[];
 const match=(recipe,items)=>{
   const pool=[...items];
   return recipe.map(part=>{
     const i=pool.indexOf(part);
     if(i<0)return false;
     pool.splice(i,1);return true;
   })
 };
 const rows=options.map(recipe=>{
   // The shop and the HUD can show the very same copy. Take the larger
   // count per component and keep shop checkmarks local to this recipe.
   const ticks=match(recipe,checked);
   const have=match(recipe,bag).map((got,i)=>got||ticks[i]),seen=match(recipe,visible);
   return {recipe,have,seen,count:have.filter(Boolean).length,shown:seen.filter(Boolean).length}
 });
 return rows.sort((a,b)=>b.shown-a.shown||b.count/b.recipe.length-a.count/a.recipe.length)[0];
}
function evaluation(st) {
 const {h,b,owned,claimed} = context(st);
 const result={}, targets=b.items.map(x=>x[0]);
 if(b.boots&&!targets.includes(b.boots))targets.push(b.boots);
 if(st.goal&&!targets.includes(st.goal))targets.push(st.goal);
 const hasCore=targets.some(x=>owned.has(x));
 const recipes=targets.filter(n=>!owned.has(n)).map(n=>[n,ingredients(n)]);
 const late=h.own.concat(h.extra).some(n=>owned.has(n))||b.items.some(([n])=>owned.has(n));
 // Infer priorities from the actual equipment in this build. These are
 // deliberately below direct build recommendations.
 const physical=targets.filter(n=>['Daedalus','Mjollnir','Battle Fury','Butterfly','Satanic','Moon Shard','Desolator','Monkey King Bar',"Hydra's Breath",'Ballista','Hurricane Pike'].includes(n)).length>=2;
 const support=['dazzle','oracle','keeper-of-the-light','largo'].includes(st.hero);
 const sturdy=['axe','mars','legion-commander','dawnbreaker','timbersaw','spirit-breaker','marci','ursa','kunkka','dark-seer'].includes(st.hero);
 const preference=physical?
  ['Gatling Core','Nightsilver Glaive','Flightless Tachi','Olympian Gauntlets','Side Gunner',"Yurnero's Katana","Paragon's Hammer","Azwraith's Spear","Slyrak's Heart",'Jaw of the Vile']:
  ["Aggron's Lucky Tibia",'Grand Magus Staff','Frostburn Skull','Keen Beacon','Ultimyr Hellchains',"King's Pincer",'Nishai Totem','Bright Feather'];
 const equipment=physical?
  ['Paladin Sword','Ballista',"Vindicator's Axe","Watcher's Gaze",'Trident','Apex','Elven Tunic','Slippers of the Abyss','Butterfly','Black King Bar']:
  ['Spell Prism','Octarine Core','Timeless Relic','Wand of the Brine','Bloodstone','Apex','Trident','Telescope','Force Boots','Wind Waker'];

 for (const n of new Set([...h.own,...h.extra,...h.pool,...(st.visible||[]),...targets,...recipes.flatMap(r=>[...r[1].keys()])])) {
   const item=DB.items[n];
   let score=0,why='',freq=null,kind='';
   const consider=(points,reason,stat=null,label='')=>{
     if(points>score){score=points;why=reason;freq=stat;kind=label}
   };
   if(item.s){
     const unique=souvenirOwners(n)?.main===1;
     consider(h.own.includes(n)?(unique?62:48):39,unique?'Сувенир героя':h.own.includes(n)?'Основной пул':'Дополнительный пул');
     if((item.text||'').toLowerCase().includes((b.ability||b.name).toLowerCase()))consider(76,'Усиливает '+(b.ability||b.name));
     if(preference.includes(n))consider(68-preference.indexOf(n),physical?'Для атак':'Для заклинаний');
     if(support&&['Fundamental Threads','Frogling Bell','Circlet of the Omniscience'].includes(n))consider(70,'Для поддержки');
     if(sturdy&&['Axe',"Rigwarl's Backplate","Xin's Flame",'Trample Claws',"Stormcrafter's Armor"].includes(n))consider(64,'Для ближнего боя');
     if(n==='Phoenix Ash')consider(58,'Страховка от гибели');
     if(!late && ["Shopkeeper's Favor","Razzil's Midas Tonic"].includes(n))consider(67,'Экономика на старте');
     b.start.forEach(([k,p],i)=>{if(k===n)consider((late?71:100)-i*5,'На старте',p,'брали первым')});
     b.souvenirs.forEach(([k,p],i)=>{if(k===n)consider((late?100:89)-i*5,'К финалу',p,'к финалу')});
   } else {
     consider(h.main.includes(n)?54:item.relic?50:35,item.relic?'Реликвия героя':h.main.includes(n)?'Предмет героя':'Компонент');
     if(equipment.includes(n))consider(69-equipment.indexOf(n),physical?'Для атак':'Для заклинаний');
     if(sturdy&&['Vermillion Robe',"Giant's Ring","Arcanist's Armor"].includes(n))consider(67,'Выживаемость');
     b.items.forEach(([k,p],i)=>{if(k===n)consider(99-i*4,'Основная сборка',p,b.source==='Svit'?'у победителей':'к финалу')});
     if(n===b.boots)consider(84,'Обувь для билда');
     b.openers.forEach(([k,p],i)=>{if(k===n)consider((hasCore?57:90)-i*4,'Первая покупка',p,'в первых лавках')});
     for(const [idx,[target,parts]] of recipes.entries())if(parts.has(n)){
       const relevant=(DB.items[target].rec||[]).filter(a=>a.some(x=>x===n||ingredients(x).has(n)));
       const progress=Math.max(0,...relevant.map(a=>{
         const bag=st.owned.slice();
         return a.filter(part=>{
           const i=bag.indexOf(part);
           if(i<0||part===n)return false;
           bag.splice(i,1);return true
         }).length;
       }));
       consider((st.goal===target?106:81)+progress*5-(3-parts.get(n))*4-idx,'Для '+target);
     }
     const progress=recipeProgress(n,st.owned,st.scannedParts?.[n],st.scannedDone?.[n]);
     if(progress?.count){
       const fraction=progress.count/progress.recipe.length;
       const label=progress.count===progress.recipe.length?'Все части есть':'Есть '+progress.count+' из '+progress.recipe.length;
       consider(Math.min(103,Math.max(50,score)+Math.round(fraction*16)),label);
     }
     if(st.hunt&&item.relic&&!claimed.has(n)&&claimed.size<22)consider(104+score/20,'Для достижения');
     if(n===st.goal)consider(120,'Ваша цель');
   }
   if(owned.has(n)){score=1;why='Уже взято';freq=null}
   result[n]={n,score,why,freq,kind,tier:score>=92?'S':score>=75?'A':score>=50?'B':'C'};
 }
 return result;
}
function sortRank(list,rank) {return [...new Set(list)].filter(n=>rank[n]).sort((a,b)=>rank[b].score-rank[a].score||a.localeCompare(b))}
function orderScreen(hits) {
 if(hits.length<2)return hits;
 const row=Math.max(...hits.map(o=>o.y))-Math.min(...hits.map(o=>o.y))<Math.max(...hits.map(o=>o.size));
 return hits.sort((a,b)=>row?a.x-b.x:a.y-b.y);
}
