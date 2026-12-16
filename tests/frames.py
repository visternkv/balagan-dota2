"""Generate reproducible detector test frames, without a game client."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import base64, json, shutil, subprocess
root=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as work, sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    page=browser.new_page()
    page.route('http://local.test/',lambda route:route.fulfill(path=str(root.parent/'Balagan.html'),content_type='text/html'))
    page.goto('http://local.test/')
    arena='data:image/jpeg;base64,'+base64.b64encode((root/'web/arena.jpg').read_bytes()).decode()
    page.evaluate('async u=>{window.bg=await loadPic(u)}',arena)
    rows=[]
    for i,(hero,w,h,square,size) in enumerate([
        ('sniper',1920,1080,True,60),('sniper',1920,1080,False,44),
        ('lina',1600,900,True,55),('axe',1600,900,False,49),
        ('lina',2560,1440,False,90),('sniper',1366,768,True,78),
        ('sniper',1280,720,False,35),('sniper',3440,1440,True,124),
        ('sniper',1920,1080,False,0)]):
        sample=page.evaluate('''async ([hero,w,h,sq,size])=>{
        const c=document.createElement('canvas'); c.width=w; c.height=h;
        const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(bg,0,0,w,h);
        const b=DB.heroes[hero].builds[0];
        const options=size?(sq?[...new Set([...b.start,...b.souvenirs].map(t=>t[0]))]:b.items.map(t=>t[0])).slice(0,3):[];
        async function add(icon,px,py,sz,ratio=1,round=false){
            const img=await loadPic(asset('icons/'+icon+'.webp'));
            const x=Math.round(w/2+px*h), y=Math.round(py*h), a=Math.round(sz*ratio);
            g.save();g.fillStyle='#272135';g.fillRect(x-6,y-6,a+12,sz+12);
            if(round){g.beginPath();g.arc(x+a/2,y+sz/2,sz*.47,0,Math.PI*2);g.clip()}
            g.drawImage(img,x,y,a,sz);g.restore();
        }
        for(const [i,n] of options.entries())await add(DB.items[n].i,(i-1)*.32-.04,.305,size,sq?1:88/64,sq);
        const inv=size?b.openers.slice(0,2).map(t=>t[0]):[];
        if(size)await add(b.icon,-.117,.913,Math.round(.054*h));
        for(const [i,n] of inv.entries())await add(DB.items[n].i,.185+.074*i,.89,Math.round(.035*h),88/64);
        return {options,inv,hero:size?hero:'',src:c.toDataURL('image/jpeg',.95).split(',')[1]};
        }''',[hero,w,h,square,size])
        (Path(work)/f'{i}.jpg').write_bytes(base64.b64decode(sample.pop('src')))
        rows.append(sample)
    browser.close()
    (Path(work)/'cases.json').write_text(json.dumps(rows))
    subprocess.run(['go','test','-count=1','-v','./live','-args','-frames',work],cwd=root,check=True)
