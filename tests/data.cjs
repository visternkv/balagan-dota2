const vm=require('node:vm'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
process.chdir(path.join(__dirname,'../web'));
const {DB,evaluation,ingredients,recipeProgress}=vm.runInNewContext(['data.js','rank.js'].map(p=>fs.readFileSync(p,'utf8')).join('\n')+'\n;({DB,evaluation,ingredients,recipeProgress})');
const base={owned:[],claimed:[],goal:'',build:0,hero:'sniper'};
assert.equal(Object.keys(DB.heroes).length,31);
assert.equal(DB.relics.length,26);
assert.equal(Object.values(DB.items).filter(t=>t.s).length,184);
const tiers=['S','A','B','C'];
let builds=0;
for(const [n,t] of Object.entries(DB.items)){
 assert(fs.existsSync('icons/'+t.i+(['starforge','soul-ring','meteor-hammer'].includes(t.i)?'.png':'.webp')),n);
 for(const option of (t.rec||[])) for(const p of option)assert(DB.items[p],p);
 if(t.relic)assert(t.cost>0&&t.rec.length&&DB.relics.includes(n),n);
}
for(const [key,h] of Object.entries(DB.heroes)){
 assert(fs.existsSync('art/'+key+'.png'));
 assert(h.builds.length);
 assert(h.relics.includes('Vambrace')&&h.relics.includes('Apex')&&h.relics.includes('Spell Prism'));
 assert.equal(h.own.length,16);
 h.builds.forEach((b,i)=>{
   const st={...base,hero:key,build:i};
   const rank=evaluation(st);
   assert(fs.existsSync('icons/'+b.icon+'.webp'));
   assert(b.items.length>=4&&b.items.length<=6&&b.core.length>=1);
   const candidates=[...h.pool,...h.own,...h.extra,...b.start.map(x=>x[0]),...b.souvenirs.map(x=>x[0])];
   for(const n of candidates)assert(tiers.includes(rank[n].tier));
   for(const [n] of b.items){assert(rank[n].score>=75);assert(DB.items[n].rec?.length>0,n)}
   const picked=b.items[0][0];
   const next=evaluation({...st,owned:[picked]});
   assert.equal(next[picked].score,1);
   assert.equal(evaluation({...st,goal:'Apex'}).Apex.score,120);
   builds++;
 })
}
assert.equal(builds,106);
assert.equal(DB.source.date,'2026-12-16');
assert.equal(DB.source.runs,90096);
assert(ingredients('Apex').has('Bracer'));
assert(evaluation({...base,goal:'Apex'}).Vambrace.score>evaluation(base).Vambrace.score);
assert(evaluation({...base,hunt:true}).Apex.score>evaluation({...base,hunt:true,claimed:['Apex']}).Apex.score);
assert(evaluation(base)['Training Scope'].score>evaluation(base)['Drum Magazine'].score);
console.log('Passed all data, ranking and recipe checks for',builds,'builds.');

const visible=['Voodoo Staff','Squirrel Scope','Nightsilver Glaive','Desolator','Wraith Band','Crystalys'];
const hood={...base,hero:'hoodwink',visible,owned:['Power Treads']};
const best=(st,start)=>{const r=evaluation(st);return visible.slice(start,start+3).sort((a,b)=>r[b].score-r[a].score)[0]};
assert.equal(best(hood,0),'Nightsilver Glaive');
assert.equal(best({...hood,build:3},0),'Squirrel Scope');
assert.equal(best(hood,3),'Crystalys');
assert.equal(best({...hood,owned:['Power Treads','Slippers of Agility','Circlet']},3),'Wraith Band');
assert.equal(recipeProgress('Desolator',['Mithril Hammer']).count,1);
assert.equal(recipeProgress('Desolator',['Mithril Hammer','Mithril Hammer']).count,2);
assert.equal(recipeProgress('Vambrace',['Bracer','Wraith Band'],['Bracer']).count,1);
console.log('Passed event choices and inventory counts.');
assert(!Object.hasOwn(DB.items,'Dc Tranquil Boots'));
assert(ingredients('Boots of Bearing').has('Tranquil Boots'));
assert(ingredients('Tranquil Boots').has('Ring of Regen'));
assert(ingredients('Starforge').has('Meteor Hammer'));
assert.equal(recipeProgress('Desolator',['Mithril Hammer'],[],['Mithril Hammer']).count,1);
assert.equal(recipeProgress('Desolator',['Mithril Hammer'],[],['Mithril Hammer','Mithril Hammer']).count,2);
assert.equal(recipeProgress('Tranquil Boots',[],['Boots of Speed','Wind Lace'],['Boots of Speed']).count,1);
assert.equal(recipeProgress('Power Treads',[],['Robe of the Magi']).recipe[2],'Robe of the Magi');
console.log('Passed checked components, alternate boots, and equipment recipes.');

// Rebuilding guides during a catalog refresh must not reuse old recipes.
assert(ingredients('Desolator').has('Mithril Hammer'));
const changedItems={...DB.items,Desolator:{rec:[['Wind Lace']]}};
assert(ingredients('Desolator',changedItems).has('Wind Lace'));
assert(!ingredients('Desolator',changedItems).has('Mithril Hammer'));
assert(!ingredients('Desolator').has('Wind Lace'));
console.log('Passed independent recipe indexes across catalog refreshes.');
for(const [name,item] of Object.entries(DB.items)){
 for(const lang of ['RU','EN']){
  const lines=item['stats'+lang]||item.stats||[];
  const effect=lang==='RU'?item.text:item.en;
  assert(item.onlyStats?lines.length:effect?.trim(),name+' '+lang);
  if(item.valveID)assert(!/%[a-zA-Z_]+%|\$[a-z_]+|undefined|NaN/.test([effect,...lines].join(' ')),name);
 }
}
assert.deepEqual(Array.from(DB.items['Octarine Core'].statsRU),['+450 к здоровью','+450 к мане','+20% к сокращению перезарядки','+6 к восстановлению маны']);
assert(DB.items['Mask of Madness'].statsRU.includes('+22% к вампиризму'));
assert(DB.items['Tranquil Boots'].text.includes('400'));
console.log('Verified game tooltips and event values.');
