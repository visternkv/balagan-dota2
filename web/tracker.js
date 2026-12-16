'use strict';
let relicPageNo=0;
const ignoredRelics=new Set(),seenRelics=new Map();
function trackerVisible(){return native&&inGame&&st.auto&&st.tracker}
function trackerToggle(){
 if(!native)return;
 st.tracker=!st.tracker;persist();
 render();
}
function trackBag(bag,observedHero){
 if(!st.autoClaim||observedHero!==st.hero){seenRelics.clear();return false}
 let dirty=false;
 const listed=DB.heroes[st.hero].relics;
 for(const n of DB.relics){
  if(!bag.includes(n)||!listed.includes(n)){seenRelics.delete(n);continue}
  const hits=(seenRelics.get(n)||0)+1;
  seenRelics.set(n,hits);
  if(hits>=3&&!st.claimed.includes(n)&&!ignoredRelics.has(n)){
   st.claimed.push(n);dirty=true;
  }
 }
 if(dirty)persist();
 return dirty;
}
function missingRecipes(){
 const state=observedState(),{h,claimed,owned}=context(state);
 const source=st.trackAll?DB.relics:h.relics;
 const result=[];
 for(const n of source){
  if(claimed.has(n))continue;
  const item=DB.items[n];
  const active=layoutFrame?.offers.find(o=>o.n===n);
  const progress=recipeProgress(n,state.owned,active?.parts);
  const fraction=progress.count/progress.recipe.length;
  const priority=(n===st.goal?20:0)+(h.relics.includes(n)?6:0)+(active?3:0)+fraction*2+Number(owned.has(n));
  const options=[progress.recipe,...item.rec.filter(rec=>rec!==progress.recipe)];
  result.push({n,item,priority,options,active:!!active,here:h.relics.includes(n)});
 }
 return result.sort((a,b)=>b.priority-a.priority||a.n.localeCompare(b.n));
}
function trackerPanel(){
 const rows=missingRecipes(),{h}=context(st),count=st.claimed.length;
 const pages=Math.max(1,Math.ceil(rows.length/3));
 relicPageNo=Math.max(0,relicPageNo)%pages;
 const list=rows.slice(relicPageNo*3,relicPageNo*3+3);
 const bag=observedState().owned;
 const cards=list.map(({n,item,options,here,active})=>{
  const fee=item.fee?' + '+item.fee:'';
  const price=here?'<i></i>'+item.cost:tr('Другой герой','Other hero');
  const badges=options.map(rec=>{
   const pool=bag.slice();
   return '<div class="recipeLine">'+rec.map(part=>{
    const j=pool.indexOf(part);if(j>=0)pool.splice(j,1);
    return '<span class="'+(j>=0?'acquired':'')+'">'+pic(part)+(j>=0?'<b>✓</b>':'')+'</span>';
   }).join('<em>+</em>')+(fee?'<small>'+fee+'</small>':'')+'</div>';
  });
  const alternatives=badges.length>1;
  const details=alternatives?'<div class="alternatives">'+badges.join('')+'</div>':
   '<div class="ingredients">'+badges[0]+'<small>'+options[0].map(e).join(' + ')+'</small></div>';
  return '<div class="relicEntry '+(n===st.goal?'tracked':active?'offered':'')+'">'+
   '<div class="relicTop">'+pic(n)+'<strong>'+e(n)+'</strong><small>'+price+'</small></div>'+details+'</div>';
 }).join('');
 const header='<header>'+ic('gem',17)+tr('Реликвии','Relics')+'<small>'+e(st.trackAll?tr('Все герои','All heroes'):h.name)+'</small><b>'+count+' / 22</b></header>';
 const bar='<div class="meter"><div style="width:'+Math.min(100,count/22*100)+'%"></div></div>';
 const label=count>=22?tr('Цель достигнута','Goal reached'):tr('Осталось','Missing')+' · '+rows.length;
 const next=pages>1?'<span>'+keys('N')+'  ›</span>':'';
 const foot='<footer>'+label+'<strong>'+(relicPageNo+1)+' / '+pages+'</strong>'+next+'</footer>';
 const empty='<div class="emptyRelics">'+tr('Все доступные реликвии собраны','All available relics collected')+'</div>';
 const size=list.reduce((sum,r)=>sum+(r.options.length===4?106:94),0);
 return {w:340,h:70+(size||62),content:'<section class="relicTracker">'+header+bar+(cards||empty)+foot+'</section>'};
}
function cycleRecipes(){
 if(!trackerVisible())return;
 relicPageNo++;refreshMini();
}
