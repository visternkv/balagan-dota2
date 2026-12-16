'use strict';
// Older snapshots used the internal name in recipes and the label in builds.
function canonicalItem(n){return n==='Dc Tranquil Boots'?'Tranquil Boots':n}
// Parse the public SvelteKit data literal, never run code from the page.
const SiteData=(()=>{
 function check(test,msg='format'){if(!test)throw new Error(msg)}
 function block(html){
  check(typeof html==='string'&&html.length<2400000);
  html=html.replaceAll('\r\n','\n');
  const begin=html.indexOf('const data = ');
  const end=html.indexOf(';\n',begin);
  check(begin>=0&&end>begin);
  return html.slice(begin,end).split(',"data":').at(-1).split(',"uses":')[0];
 }
 function literal(html){
  const json=block(html).replace(/"(?:[^"\\]|\\.)*"|([A-Za-z_$][\w$]*)\s*:(?!:)|(?<![0-9])(-?)\.(\d+)/g,
   (s,key,sign,num)=>key?'"'+key+'":':num?sign+'0.'+num:s);
  return JSON.parse(json);
 }
 function index(html){
  const data=block(html);
  const m=/generated:(\d+),matches:(\d+),runs:(\d+),replays:(\d+)/.exec(data);
  const date=/modified:"(\d{4}-\d{2}-\d{2})"/.exec(data);
  check(m&&date&&Number(m[1])>0&&Number(m[3])>0);
  return {stamp:+m[1],runs:+m[3],date:date[1]};
 }
 function make(db,summary,relicPage,pages){
  check(summary.stamp>=db.source.stamp&&summary.date>=db.source.date,'old');
  const known=(n,s=false)=>{n=canonicalItem(n);check(typeof n==='string'&&Object.hasOwn(db.items,n)&&!!db.items[n].s===s,'catalog');return n};
  const num=(x,max=10000000)=>{check(Number.isInteger(x)&&x>=0&&x<=max);return x};
  const percent=x=>{check(typeof x==='number'&&x>=0&&x<=100);return x};
  const str=x=>{check(typeof x==='string'&&x.length<=110&&!/[<>\x00-\x1f]/.test(x));return x};
  const heroes={},items={},rows=relicPage.ach.rows;
  check(relicPage.ach.key==='discover_all_antiques'&&rows.length===db.relics.length&&
   new Set(rows.map(x=>x.name)).size===rows.length,'catalog');
  for(const r of rows){
   check(db.relics.includes(r.name)&&r.heroes.length&&r.heroes.every(k=>Object.hasOwn(db.heroes,k)),'catalog');
   items[r.name]={cost:num(r.cost,100000)};
  }
  for(const [key,page] of Object.entries(pages)){
   const old=db.heroes[key],meta=page.metaView;
   check(old&&page.hero.slug===key&&old.name===page.hero.nameEn&&+meta.asc===5&&meta.generated===summary.stamp);
   const group=(field,s=false)=>page[field].map(v=>known(v.nameEn,s));
   const own=group('own',true),extra=group('flex',true),main=group('items');
   const relics=rows.filter(r=>r.heroes.includes(key)).map(r=>r.name);
   check(own.length>=5&&main.length&&relics.length);
   const pool=new Set([...main,...group('shopBasic'),...group('shopUp'),...relics]);
   for(const r of page.relics){
    const n=known(r.nameEn);
    check(items[n]&&r.recipe.options.length>0&&r.recipe.options.length<=8);
    const rec=r.recipe.options.map(a=>{
     check(a.length&&a.length<=6);
     return a.map(part=>{check(part!==n);return known(part)});
    });
    Object.assign(items[n],{rec,fee:num(r.recipe.cost,100000)});
   }
   const builds=meta.builds.map(b=>{
    const icon=b.icon.split('/').pop().replace(/-64\.webp$/,'');
    check(/^[a-z0-9_-]+$/.test(icon));
    const supported=old.builds.find(x=>x.icon===icon);
    const pack=(k,s=false)=>b[k].map(x=>{
     const n=known(x.name,s);
     if(!s)pool.add(n);
     return [n,percent(x.pct)];
    });
    const core=[...b.core,...b.secondary.slice(0,2)].map(x=>[str(x.ability),str(x.label),str(x.value),percent(x.pct)]);
    const out={name:str(b.name),icon:supported?icon:"newAbility",share:percent(b.share),n:num(b.n),
     items:pack('items'),openers:pack('openers'),start:pack('start',true),souvenirs:pack('souvenirs',true),core};
    if(!supported)out.newIcon=true;
    if(b.boots){out.boots=known(b.boots.name);pool.add(out.boots)}
    check(out.items.length>=1&&out.items.length<=6&&core.length>=1&&out.n>0);
    return out;
   });
   if(!builds.length){
    check(old.builds.every(b=>!b.n),'no stats');
    builds.push(...old.builds);
    for(const b of builds)for(const [n] of [...b.items,...b.openers])pool.add(n);
   }
   heroes[key]={own,extra,main,relics,pool:[...pool],builds};
  }
  for(const k of Object.keys(db.heroes)){
   if(!heroes[k])heroes[k]={relics:rows.filter(r=>r.heroes.includes(k)).map(r=>r.name)};
  }
  return {source:summary,heroes,items};
 }
 function apply(db,patch){
  const copy=JSON.parse(JSON.stringify(db));
  for(const [k,h] of Object.entries(patch.heroes))Object.assign(copy.heroes[k],h);
  for(const [n,i] of Object.entries(patch.items))Object.assign(copy.items[n],i);
  copy.source=patch.source;
  return copy;
 }
 return {index,literal,make,apply};
})();
