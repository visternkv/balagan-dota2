// Pass the directory of saved public pages as the optional first argument.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../web',f),'utf8');
const db=JSON.parse(read('data.js').slice(9,-2));
const feed=vm.runInNewContext(read('feed.js')+';SiteData');
const page=obj=>'const data = [{"type":"data","data":'+obj+',"uses":{}}];\n';
assert.equal(feed.literal(page('{n:52.8,a:.7}')).n,52.8);
assert.equal(feed.literal(page('{n:52.8,a:.7}').replaceAll('\n','\r\n')).n,52.8);
assert.equal(feed.literal(page('{n:52.8,a:.7}')).a,.7);
assert.throws(()=>feed.literal(page('{n:(()=>42)()}')));
assert.throws(()=>feed.index('<html>Maintenance</html>'));
assert.throws(()=>feed.make(db,{stamp:0},null,null));
const rows=db.relics.map(name=>({name,cost:db.items[name].cost,heroes:Object.keys(db.heroes).filter(k=>db.heroes[k].relics.includes(name))}));
const list={ach:{key:'discover_all_antiques',rows}};
const data=feed.apply(db,feed.make(db,db.source,list,{}));
assert.equal(data.items.Apex.cost,db.items.Apex.cost);
rows[0].cost=-1;
assert.throws(()=>feed.make(db,db.source,list,{}));
assert.equal(db.items.Apex.cost,7800);
if(process.argv[2]){
 const file=k=>fs.readFileSync(path.join(process.argv[2],k+'.html'),'utf8');
 const summary=feed.index(file('geroi')),relics=feed.literal(file('relikvii'));
 const pages=Object.fromEntries(Object.keys(db.heroes).map(k=>[k,feed.literal(file('geroi_'+k))]));
 const patch=feed.make(db,summary,relics,pages);
 const current=feed.apply(db,patch);
 assert.deepEqual(JSON.parse(JSON.stringify(current)),db);
 pages.hoodwink.metaView.builds[0].items[0].pct=101;
 assert.throws(()=>feed.make(db,summary,relics,pages));
 console.log('Verified 31 pages, relic catalog and statistics',summary);
}
console.log('Feed validation passed.');
