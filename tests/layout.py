"""Exercise the two event layouts using isolated icons (no game or user frames)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import base64,json,shutil,subprocess,sys
root=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as tmp, sync_playwright() as p:
    work=Path(sys.argv[1] if len(sys.argv)>1 else tmp)
    work.mkdir(exist_ok=True)
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    page=browser.new_page()
    page.route('http://local.test/',lambda route:route.fulfill(path=str(root.parent/'Balagan.html'),content_type='text/html'))
    page.goto('http://local.test/')
    for mode in ('agi','int'):
        data='data:image/png;base64,'+base64.b64encode((root/'web/icons'/f'treads-{mode}.png').read_bytes()).decode()
        page.evaluate('([k,data])=>window.FILES[k]=data',[mode,data])
    rows=[]
    for i,(w,h,shop,variant) in enumerate([
      (2048,1152,False,0),(2048,1105,True,0),(1920,1080,True,1),
      (1280,720,False,1),(2560,1440,True,2),(3440,1440,False,2),
      (1366,768,True,3),(2048,1152,True,4),(1600,900,True,5),(1920,1080,False,6),
      # Right column of the 1440p shop. A second line of augment text
      # shifts the limited offer, and owned rows are darkened.
      (2560,1440,True,7),(1920,1080,True,8),(1280,720,True,9),
      (3440,1440,True,10),(2560,1440,True,11),(1600,900,True,12),
      (1920,1080,True,13),(2560,1440,True,14),(1920,1080,True,15),(1280,720,True,16),
      (2560,1440,True,17),(1920,1080,True,18),(1280,720,True,19),
      (3440,1440,True,20),(2048,1152,True,21),(1920,1080,True,22),(2560,1440,True,23),(1920,1080,True,23),(1280,720,True,23),(2560,1440,True,24),(1920,1080,True,24),(1280,720,True,24)]):
        sample=page.evaluate('''async ([w,h,shop,test])=>{
        const c=document.createElement('canvas'); c.width=w;c.height=h;
        const g=c.getContext('2d');g.imageSmoothingQuality='high';
        g.fillStyle='#181121';g.fillRect(0,0,w,h);
        const f=h===1105?1:h/1152;
        g.translate(w/2-1024*f,0);g.scale(f,f);
        async function put(k,x,y,b,a,round=false,filter='none'){
           const src=k==='agi'||k==='int'?FILES[k]:iconSrc(DB.items[k]?.i||k);
           const img=await loadPic(src);
           g.save();g.translate(x,y);
           if(round){g.beginPath();g.arc(0,0,a*.49,0,Math.PI*2);g.clip()}
           g.filter=filter;
           g.drawImage(img,-b/2,-a/2,b,a);g.restore()
        }
        let options=shop?['Desolator','Wraith Band','Crystalys']:['Voodoo Staff','Squirrel Scope','Nightsilver Glaive'];
        let parts=shop?[['Mithril Hammer','Mithril Hammer','Orb of Blight'],['Circlet','Slippers of Agility'],['Claymore','Blades of Attack']]:[[],[],[]];
        if(test===6)options[1]='';
        let extra=shop?"Aghanim's Shard":'';
        const done=[[],[],[]];
        if(test>=7){
          options[2]='Tranquil Boots';
          parts[2]=['Boots of Speed','Wind Lace','Ring of Regen'];
          extra='Soul Ring';done[2]=['Boots of Speed'];
          if(test===10){options[0]='Power Treads';parts[0]=['Boots of Speed','Gloves of Haste','Robe of the Magi']}
          if(test===11){options[0]=options[1]='';parts[0]=parts[1]=[]}
          if(test===12){options[2]='';parts[2]=done[2]=[];extra=''}
          if(test===13){options=[];parts=[];extra=''}
          if(test>=15){
            options=['Dagon 3','Dagon 4','Dagon 5'];
            parts=[['Dagon 2'],['Dagon 3'],['Dagon 4']];done[2]=[];extra='Dagon 5';
          }
          if(test===14){
            options=['Starforge','Pipe of Insight','Boots of Bearing'];
            parts=options.map(n=>DB.items[n].rec[0]);done[2]=[];extra='Meteor Hammer';
          }
        }
        let start=538.5,gap=322.5;
        if(test>=17&&test!==24){
          options=['Desolator','Wraith Band','Crystalys','Tranquil Boots'];
          done[2]=[];done.push(['Boots of Speed']);
          parts=options.map(n=>DB.items[n].rec[0]);extra='';
          if(test===18||test===20||test===23)start=377.25;
          if(test===19){gap=241.875;start=861-1.5*gap}
          if(test===20){options[1]='';parts[1]=[]}
          if(test===21){gap=305;start=470}
          if(test===22){options[1]='Crystalys';parts[1]=parts[2]}
        }
        if(test===24){
          options=['Armlet of Mordiggian','Vanguard',"Eul's Scepter of Divinity"];
          parts=options.map(n=>DB.items[n].rec[0]);done[2]=[];extra='';
        }
        const columns=options.length;
        for(const [i,n] of options.entries()){
         if(!n)continue;
         if(shop){
           const x=start+i*gap;
           await put(n,x+(test===8?5:0),226.5+(test===8?4:0),84,61);
           for(const [j,p] of parts[i].entries()){
             const shifted=i===2&&test>=7;
             const cx=x-gap/2+62.25+(shifted?1.3:0),cy=337+j*76+(i===2&&j?(shifted?1.5:99):0);
             const checked=done[i].includes(p);
             await put(p,cx,cy,66,48,false,checked?'brightness(.32)':'none');
             if(shifted){
               g.fillStyle=checked?'#393332':'#32afef';g.beginPath();g.arc(cx-27,cy+18,4,0,Math.PI*2);g.fill();
             }
             if(checked){
               g.save();g.translate(gap-322.5,0);g.strokeStyle='#073413';g.lineWidth=4;g.beginPath();
               g.moveTo(cx+206,cy);g.lineTo(cx+213,cy+6);g.lineTo(cx+225,cy-8);g.stroke();g.restore();
             }
           }
         }else{
           const x=857+i*338;
           g.fillStyle='#123731';g.fillRect(x-160,322,320,465);
           if(n)await put(n,x+(test?1:0),382,test?60:64,test?60:64,true);
           if(i<2){g.fillStyle='#fae5bc';g.fillRect(x+18,343,24,18)}
         }
        }
        let augment='';
        if(test===21){
          g.fillStyle='#b1936f';g.fillRect(360,97,1320,3);
          g.fillStyle='#992132';g.fillRect(13,62,30,28);g.fillRect(205,51,166,13);
        }
        if(test===23){
          augment='mars_arena_of_blood';
          await put(augment,1770,198,42,42,true);
          for(const [y,n] of [[458,"Rizzrak's Saw"],[581,"Circlet of the Omniscience"]]){
             await put(n,1570,y,45,45,true);
             g.fillStyle='#fed358';g.fillRect(1578,y-26,18,18);
          }
        }
        if(extra){
           augment=test===7?'bex_eldritch_grasp':'hoodwink_scurry';
           const size=[36,41,48,43][test%4],mid=[197,206,198,214][test%4];
           g.fillStyle='#4ac622';g.beginPath();g.arc(1608,mid,size*.65,0,Math.PI*2);g.fill();
           await put(augment,1608,mid,size,size,true,'brightness(.77)');
           g.fillStyle='#15572e';g.fillRect(1590,mid-18,8,7);
           const y=test<7?393:[411.6,432,412,453,411.6,393,393,410,411,393][test-7];
           await put(extra,1417.5,y,66,48);
           if(test>=7){
             g.fillStyle='#646361';g.fillRect(1386,y+8,12,13);
             g.fillStyle='#095220';g.fillRect(1560,y-50,80,17);
           }
        }
        if(test===24){
          extra='Falcon Blade';augment='hoodwink_scurry';
          await put(augment,1608,198,42,42,true);
          for(const [y,n] of [[389,extra],[498,'Bracer']]){
            await put(n,1409.5,y,52,38);
            g.fillStyle='#60646a';g.fillRect(1384,y+5,14,9);
          }
        }
        for(const [j,idx] of [0,2,1,3].entries()){
           const x=871+j*69.5;
           await put(DB.heroes.hoodwink.builds[idx].icon,x,1037,54,54,false,shop&&j<2?'brightness(.65)':'grayscale(1) brightness(.45)');
           if(shop&&j<2){g.fillStyle='white';g.font='20px Arial';g.fillText(j===0?'13':'9',x-9,1045)}
        }
        let slots=shop?['','','','','','Power Treads']:['Boots of Speed','','','','',''];
        if(shop&&test===1)slots=['Mithril Hammer','Mithril Hammer','Orb of Blight','Claymore','Blades of Attack','Power Treads'];
        if(shop&&test===2)slots=['','Daedalus','Wraith Band','Crystalys','','Power Treads'];
        if(shop&&test===3)slots=['','','','','',''];
        if(test===4)slots=['Slippers of Agility','','Circlet','','','Power Treads'];
        if(test===5)slots=['Mithril Hammer','','','','','Power Treads'];
        if(test>=7)slots=['Boots of Speed','Tranquil Boots','Soul Ring','Wind Lace','Ring of Regen','Power Treads'];
        if(test===11)slots=['','','','','',''];
        if(test===12)slots=['Mithril Hammer','Mithril Hammer','Meteor Hammer','','',''];
        if(test===13)slots=['Soul Ring','Tranquil Boots','Boots of Speed','Mithril Hammer','Mithril Hammer','Blink Dagger'];
        if(test===14)slots=['Meteor Hammer','Boots of Bearing','Starforge','Blink Dagger','Soul Ring','Power Treads'];
        if(test>=15)slots=['Dagon','Dagon 2','Dagon 3','Dagon 4','Dagon 5','Power Treads'];
        for(const [j,k] of slots.entries()){
            const x=1215+(j%3)*69.5,y=1030+Math.floor(j/3)*51;
            g.fillStyle='#473d3a';g.fillRect(x-32,y-23,64,46);
            if(!k)continue;
            await put(k==='Power Treads'?(test===1?'int':'agi'):k,x,y,64,47,false,test>=7?'brightness(.67)':'none');
            if((test===8||test===13||test===14)&&j!==4){
               g.fillStyle='white';g.font='bold 16px Arial';g.fillText('12',x-9,y+5);
            }
            if(test>=7){g.fillStyle='#f952f4';g.fillRect(x-31,y+16,6,6)}
            if(j===5){g.fillStyle='white';g.font='bold 11px Arial';g.fillText('SPACE',x-30,y-15)}
        }
        return {augment,columns,options:options.filter(Boolean),slots,parts,done,extra,layout:test===13?'':shop?'shop':'souvenir',inv:slots.filter(Boolean),hero:'hoodwink',src:c.toDataURL('image/jpeg',.94).split(',')[1]};
        }''',[w,h,shop,variant])
        (work/f'{i}.jpg').write_bytes(base64.b64decode(sample.pop('src')))
        rows.append(sample)
    browser.close()
    (work/'cases.json').write_text(json.dumps(rows))
    subprocess.run(['go','test','-count=1','-v','./live','-args','-frames',str(work)],cwd=root,check=True)
