'use strict';
const statLabels={"health": ["к здоровью", "Health"], "mana": ["к мане", "Mana"], "armor": ["к броне", "Armor"], "attack": ["к скорости атаки", "Attack Speed"], "damage": ["к урону", "Damage"], "str": ["к силе", "Strength"], "agi": ["к ловкости", "Agility"], "int": ["к интеллекту", "Intelligence"], "mana_regen": ["к восстановлению маны", "Mana Regeneration"], "hp_regen": ["к восстановлению здоровья", "Health Regeneration"], "spell_resist": ["к сопротивлению магии", "Magic Resistance"], "aoe_bonus": ["к радиусу действия способностей", "Area of Effect"], "cast_range": ["к дальности применения", "Cast Range"], "attack_range": ["к дальности атаки", "Attack Range"], "attack_range_melee": ["к дальности атаки в ближнем бою", "Melee Attack Range"], "move_speed": ["к скорости передвижения", "Movement Speed"], "cooldown_reduction": ["к сокращению перезарядки", "Cooldown Reduction"], "all": ["ко всем атрибутам", "All Attributes"], "selected_attrib": ["к выбранному атрибуту", "Selected Attribute"], "evasion": ["к уклонению", "Evasion"], "restoration_amp": ["к усилению восстановления здоровья", "Health Restoration Amplification"], "lifesteal": ["к вампиризму", "Lifesteal"], "spell_lifesteal": ["к вампиризму заклинаниями", "Spell Lifesteal"], "projectile_speed": ["к скорости снарядов", "Projectile Speed"], "spell_amp": ["к урону от заклинаний", "Spell Amplification"], "mana_save": ["к уменьшению расхода маны", "Mana Cost Reduction"]};
const guideUpdates={},valveUpdates={},sourceStatus={};
const sources={bp:'BattlePass',shum:'SHUM',svit:'SweetDotaHub',steam:'Steam Community',valve:'Valve'};
const guideKeys={shum:'SHUM',svit:'Svit',steam:'Steam'};
function valid(x){if(!x)throw Error('format')}
const aliases=Object.fromEntries(Object.entries(DB.items).filter(([,v])=>!v.s).map(([n,v])=>[v.i.replaceAll('-','_'),n]));
function parseGuides(key,html){
 const result={},name=guideKeys[key];
 function add(slug,ability,gear,rates,favorites=[],alts=[]){
  const hero=slug.replace('bex-bogg','bex-and-bogg');
  valid(Object.hasOwn(snapshot.heroes,hero)&&!Object.hasOwn(result,hero));
  const h=snapshot.heroes[hero],base=eventGuides[hero].find(g=>g.name===name);
  valid(base);
  const indices=gear.map((_,i)=>i).filter(i=>h.pool.includes(gear[i])&&snapshot.items[gear[i]]);
  const row={name,ability:Object.values(spells).some(([k,a])=>k===hero&&a===ability)?ability:base.ability,gear:indices.map(i=>gear[i])};
  if(rates){
   row.rates=indices.map(i=>rates[i]);
   valid(row.rates.every(x=>Number.isFinite(x)&&x>=0&&x<=100));
  }
  for(const a of alts)if(row.gear.length<6&&h.pool.includes(a)&&!row.gear.includes(a)){row.gear.push(a);row.alternative=true}
  valid(row.gear.length>=4&&row.gear.length<=6);
  row.favorites=favorites.filter(n=>h.own.includes(n)||h.extra.includes(n)).slice(0,3);
  result[hero]=row;
 }
 if(key==='shum'){
  const raw=/const\s+RAW\s*=\s*(\[.*?\])\s*;\s*const\s+I\s*=/s.exec(html);
  valid(raw);
  for(const h of JSON.parse(raw[1])){
   const b=h.builds[0];
   add(h.id,h.abilities[b.order?.[0]],b.items.map(a=>aliases[a[0]]),null,(b.souv||[]).map(id=>h.souvenirs[id]?.n),b.items.flatMap(a=>(a[2]||[]).map(z=>aliases[z[0]])));
  }
 }else if(key==='svit'){
  const parts=html.split(/<li class="bz-b" id="bz-h-([^"]+)">/);
  for(let i=1;i<parts.length;i+=2){
   const hits=[...parts[i+1].matchAll(/class="bz-it"><img src="\/app\/assets\/items\/([\w-]+)\.png[^>]+><span>[^<]+<\/span><b>([\d,.]+)\s*%/g)].slice(0,6);
   const icon=/class="bz-ab" src="\/app\/assets\/abilities\/([\w-]+)\.png/.exec(parts[i+1]);
   add(parts[i],spells[icon?.[1]]?.[1],hits.map(x=>aliases[x[1]]),hits.map(x=>Number(x[2].replace(',','.'))));
  }
 }else if(key==='steam'){
  for(const [hero,title] of [['legion-commander','Legion Commander'],['marci','Marci']]){
   const section=html.split('class="subSectionTitle">').find(t=>t.trimStart().startsWith(title+' Build'));
   const table=section?.split('Items (in order)')[1]?.split('class="bb_table"')[1]?.split('</div></div></div>')[0];
   valid(table);
   const gear=[...table.matchAll(/<b>([^<]+)<\/b>/g)].map(x=>x[1].replaceAll('&#39;',"'").replaceAll('&#x27;',"'"));
   valid(gear.length===6);
   const base=eventGuides[hero].find(g=>g.name==='Steam');
   add(hero,base.ability,gear,null,base.favorites);
  }
 }
 valid(Object.keys(result).length===(key==='steam'?2:Object.keys(snapshot.heroes).length));
 return result;
}
function parseValve(n,lang,raw){
 const d=JSON.parse(raw).result.data.items[0],item=snapshot.items[n],en=lang==='english';
 valid(!item.eventKey&&d.is_item&&d.id===item.valveID&&d.name_loc.toLowerCase()===n.replace(/ [2-5]$/,'').toLowerCase());
 const stat=[],values=new Map();
 function value(v){
  valid(Array.isArray(v)&&v.length&&v.every(a=>Number.isFinite(a)&&Math.abs(a)<=1e8));
  if(/^(Dagon|Necronomicon)/.test(n)&&v.length>1)v=[v[(Number(n.at(-1))||1)-1]];
  valid(v[0]!=null);
  return v.map(a=>+Math.abs(a).toFixed(4)).join(' / ');
 }
 for(const a of d.special_values){
  const label=a.heading_loc.replace(/^\+/,'');
  if(!a.values_float.length&&!label)continue;
  const val=value(a.values_float);
  values.set(a.name.toLowerCase(),val);
  if(!label)continue;
  const term=label.startsWith('$')?statLabels[label.slice(1)]?.[+en]:label;
  valid(typeof term==='string'&&term.length>0&&term.length<120);
  const amount=val+(a.is_percentage?'%':'');
  stat.push(term.endsWith(':')?term+' '+amount:'+'+amount+' '+term);
 }
 for(const [field,label] of [['cooldowns',en?'Cooldown':'Перезарядка'],['mana_costs',en?'Mana cost':'Расход маны']]){
  if(d[field].some(Boolean))stat.push(label+': '+value(d[field])+(field==='cooldowns'?(en?' s':' с'):''));
 }
 const clean=t=>t.replace(/<(?:br\s*\/?|\/?h1)>/gi,'\n').replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('%%','%').split('\n').map(a=>a.trim()).filter(Boolean).join('\n');
 let text=d.desc_loc;
 if(!en&&n==='Gleipnir'&&text.includes('радиусом %duration%'))text=text.replace('%duration%','@rad@').replace('%radius_tooltip%','%duration%').replace('@rad@','%radius_tooltip%');
 text=clean(text.replace(/%(\w+)%/g,(_,k)=>{const v=values.get(k.toLowerCase());valid(v);return v}));
 valid((text||stat.length)&&text.length<8000&&stat.length<50&&d.lore_loc.length<4000);
 const suffix=en?'EN':'RU';
 return {['stats'+suffix]:stat,['lore'+suffix]:clean(d.lore_loc),[en?'en':'text']:text||stat.join('\n'),['onlyStats'+suffix]:!text};
}
