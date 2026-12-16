"""Offline UI, native message and icon recognition smoke tests. Requires Playwright."""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import shutil
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
@contextmanager
def server():
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=ROOT/'web')) as srv:
        t=Thread(target=srv.serve_forever,daemon=True);t.start()
        try:yield 'http://127.0.0.1:%s/' % srv.server_port
        finally:srv.shutdown()

def flows(page):
    page.set_default_timeout(20000)
    def click(act,v=''):
        selector='[data-act="'+act+'"]'+('[data-v="'+v+'"]' if v else '')
        scope=page.locator('dialog[open]') if page.locator('dialog[open]').count() else page
        scope.locator(selector).first.click()
    for category in ['s','i']:
        row=page.locator('[data-category='+category+']')
        assert row.locator('.card').count()==3 and row.locator('.winner').count()==1
    assert not page.locator('[data-act=switch]').count()
    assert page.locator('.compare .reward').evaluate_all('els=>els.every(el=>el.offsetHeight<=40)')
    shop_before=page.locator('[data-category=i] .card').all_inner_texts()
    click('choose')
    for index in [3,2,1]:page.locator('.options .pick:nth-child(%d)'%index).click()
    click('apply')
    assert page.locator('[data-category=i] .card').all_inner_texts()==shop_before
    assert page.locator('[data-category=s] .source').inner_text()=='Ваши варианты'
    assert 'Training Scope' in page.locator('[data-category=s] .winner').inner_text()
    click('mini')
    if page.evaluate('native'):
        msg=page.evaluate('window.messages.at(-1)')
        assert not msg['items'] and not msg['picks'] and not msg['tracker']
    else:
        assert page.evaluate('!!miniWin && !miniWin.closed')
    click('mini')
    page.locator('[data-category=s] .winner').click();click('take','Training Scope')
    assert 'Drum Magazine' in page.locator('[data-category=s] .winner').inner_text()
    page.locator('[data-category=i] .card[data-v=Daedalus]').click();click('goal','Daedalus')
    click('tab','relics');click('detail','Apex');click('detail','Vambrace')
    assert '990' in page.locator('#pop').inner_text()
    click('claim','Vambrace')
    if not page.evaluate('native'):page.reload()
    assert '1/22' in page.locator('.tally').inner_text()
    click('tab','main');click('reset');click('confirm')
    assert '1/22' in page.locator('.tally').inner_text()
    click('heroes');page.locator('#pop input').fill('lina');click('hero','lina')
    click('builds');click('build','1')
    assert page.evaluate("DB.heroes.lina.builds[1].name") in page.locator('.build').inner_text()
    click('tab','relics');click('missing');click('heroFilter')
    assert page.locator('.rgrid article').count()==25
    click('tab','settings')
    if page.evaluate('native'):
        page.locator('#monitor').select_option('1')
        assert page.evaluate("messages.filter(m=>m.type==='watch').at(-1).monitor===1")
        click('auto')
        assert page.evaluate("!st.auto && !messages.filter(m=>m.type==='watch').at(-1).enabled")
        click('auto')
        assert page.evaluate('st.monitor===1&&st.auto')
    click('tab','main')
    for w,h in [(1300,880),(945,640),(390,844)]:
        page.set_viewport_size(dict(width=w,height=h))
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert page.locator('.compare .card').count()==6
        assert page.locator('.compare .card').evaluate_all('els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)')

def scan(page):
    page.evaluate('''async()=>{window.drawTest=async(hero,sq,sz,h)=>{
       st.hero=hero;st.build=0;st.owned=[];offers=[];render();
       const c=document.createElement('canvas');c.width=Math.round(h*16/9);c.height=h;
       const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
       ctx.drawImage(await loadPic("arena.jpg"),0,0,c.width,c.height);
       const b=context(st).b;
       const choices=sq?[...new Set([...b.start,...b.souvenirs].map(t=>t[0]))].slice(0,3):b.items.slice(0,3).map(t=>t[0]);
       const w=Math.round(sq?sz:sz*88/64);
       if(sz)for(const [i,n] of choices.entries()){
         const k=await loadPic('icons/'+DB.items[n].i+'.webp'),x=Math.round(c.width*(.25+i*.2)+sz%23),y=Math.round(c.height*.31+sz%23);
         ctx.save();ctx.fillStyle='#23232a';ctx.fillRect(x-13,y-13,w+26,sz+26);
         if(sq){ctx.beginPath();ctx.arc(x+w/2,y+sz/2,w*.48,0,2*Math.PI);ctx.clip()}
         ctx.drawImage(k,x,y,w,sz);ctx.restore()
       }
       const url=c.toDataURL('image/jpeg',.91);
       const hits=await detect(url,ranking);
       handleMatches(hits,true);
       return {expected:sz?choices:[],found:offers,raw:hits.map(o=>o.n)};
    }}''')
    for case in [('sniper',True,60,1080),('sniper',False,44,1080),('lina',True,55,900),('axe',False,49,900),('sniper',True,0,1080)]:
        res=page.evaluate('args=>drawTest(...args)',case)
        print(case,res,flush=True)
        assert res['expected']==res['found']
        if not case[2]:assert not res['raw']

with server() as url,sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    for desktop in [True,False]:
        page=browser.new_page(viewport={'width':1152,'height':814})
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
        if desktop:
            page.add_init_script('''window.messages=[];window.bridge=m=>{
               const v=JSON.parse(m);messages.push(v);
               if(v.type==='ready')window.receive('boot',{monitors:['Экран 1','Экран 2'],errors:[]})
            }''')
            page.goto(url)
            assert page.evaluate("messages.find(m=>m.type==='watch').enabled")
            page.evaluate('''()=>{
                restore({hero:'sniper',auto:false});
                if(!st.auto)throw new Error('1.1 migration');
                receive('live',{active:true,monitor:0});
                if(messages.at(-1).items||messages.at(-1).tracker)throw new Error('Menu must hide panels');
                window.eventFrame={active:true,event:true,layout:'souvenir',row:{x:.34,y:.21,w:.49,h:.06},slots:['Gloves of Haste','','','','',''],monitor:0,hero:'sniper',inventory:['Gloves of Haste'],
                    offers:['Training Scope','Drum Magazine','Flak Bombs'].map((n,i)=>({n,slot:i+1,x:300+i*200,y:405,size:58,square:true}))};
                receive('live',eventFrame);receive('live',eventFrame);
            }''')
            assert page.evaluate("confirmed==='sniper'&&equipped[0]==='Gloves of Haste'&&!st.owned.length")
            assert page.evaluate("!messages.at(-1).items.content.includes('Собирать')&&messages.at(-1).picks.live")
            assert page.evaluate("messages.at(-1).picks.content.includes('Лучшее')")
            assert page.locator('[data-category=s] .source').inner_text()=='С экрана'
            assert page.locator('[data-category=i] .card').count()==3
            page.evaluate("receive('clear');receive('live',eventFrame)")
            assert page.evaluate("!messages.at(-1).picks")
            page.evaluate("receive('live',{active:true,event:true});receive('live',eventFrame)")
            assert page.evaluate("offers.length===3")
            page.evaluate("receive('live',{active:true,event:true})")
            assert page.evaluate("offers.length===0&&hotBuild()")
            page.evaluate("receive('live',{active:false});receive('live',{active:true,event:true,hero:'lina'});receive('live',{active:true,event:true,hero:'lina'})")
            assert page.evaluate("st.hero==='lina' && hotBuild()")
            page.evaluate("receive('live',{active:false}); chooseCurrent('sniper');render()")
            assert page.evaluate("!hotBuild()&&!equipped.length&&!messages.at(-1).picks")
            print("Automatic overlays, hero, inventory, dismissal and focus passed.")
        else:
            page.route('**/single',lambda route:route.fulfill(path=str(ROOT.parent/'Balagan.html'),content_type='text/html'))
            page.goto(url+'single')
        flows(page)
        if desktop:scan(page)
        assert not errors,errors
        page.close()
    # Test first paint of the exact embedded file when the Windows bridge
    # accepts messages but never sends settings back.
    page=browser.new_page(viewport={'width':1152,'height':814})
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script('''window.chrome=window.chrome||{};
      window.sent=[]; window.chrome.webview={postMessage:msg=>sent.push(JSON.parse(msg).type)}''')
    page.route('**/single',lambda route:route.fulfill(path=str(ROOT.parent/'Balagan.html'),content_type='text/html'))
    page.goto(url+'single')
    assert page.evaluate("native && !bootReceived && sent.includes('ready')")
    assert page.locator('.heroName').is_visible() and not page.locator('#launch').count()
    assert 'Sniper' in page.locator('.heroName').inner_text()
    page.locator('.autostatus').wait_for(state='detached',timeout=14000)
    assert not page.evaluate("native")
    assert len(page.evaluate("sent.filter(v=>v==='ready')"))>=2
    page.locator('[data-act="choose"]').first.click()
    assert page.locator('dialog[open] .pick').first.is_visible()
    assert not errors,errors
    print('First paint and manual comparison available without Windows response.')
    page.close()
    browser.close()
    print('Browser tests passed.')
