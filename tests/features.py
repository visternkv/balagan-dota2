"""Desktop message regression checks. Does not access the network or the game."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil
root=Path(__file__).resolve().parents[2]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    page=browser.new_page(viewport={'width':1174,'height':862})
    page.set_default_timeout(14000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('http://localhost/single',lambda r:r.fulfill(path=str(root/'Balagan.html'),content_type='text/html'))
    page.add_init_script("""window.messages=[];window.bridge=raw=>{
      const msg=JSON.parse(raw);messages.push(msg);
      if(msg.type==='ready')receive('boot',{state:{hero:'hoodwink',control:1,liveVersion:2,claimed:['Ballista'],auto:true,autoHero:true},monitors:['Экран 1']});
      if(msg.type==='source')setTimeout(()=>receive('source',{id:msg.id}),0);
    }""")
    page.goto('http://localhost/single')
    ev=page.evaluate
    def click(a,v=''):
        button='[data-act="'+a+'"]'+('[data-v="'+v+'"]' if v else '')
        page.locator(button).first.click()
    def english(name):
        err=ev("""()=>[...document.querySelectorAll('button,main h3,main small,main p,main strong,main .subrow,dialog[open],input[placeholder],option')].map(el=>[el.innerText,el.title,el.placeholder,el.getAttribute('aria-label')].join(' ')).filter(v=>/[А-яЁё]/.test(v))""")
        assert not err,(name,err[:2])
    page.wait_for_function("checkState==='offline'")
    assert ev("messages.some(m=>m.type==='source'&&m.page==='geroi')")
    assert ev("!document.querySelector('[data-act=scan],[data-act=upload]')&&$('.actions').innerText==='Своя сборка'")
    # The footer and help must not display source names.
    for lang in ['ru','en']:
        ev("code=>{st.lang=code;render()}",lang)
        for state in ['idle','running','ok','offline','updated','incompatible']:
            ev("k=>{checkState=k;updateStatus()}",state)
            footer=page.locator('footer .dataStatus').inner_text()
            assert ev("document.querySelector('footer .dataStatus').textContent===checkLabel()")
            assert ev("checkLabel().includes(DB.source.date.split('-').reverse().join('.'))")
            assert ev("checkLabel().includes(DB.source.runs.toLocaleString(st.lang==='ru'?'ru-RU':'en-US'))")
            assert not any(word in footer.lower() for word in ['battlepass','сайт','site','svit','свит','шум','shum'])
        ev("showInfo()")
        helptext=page.locator('dialog').inner_text().lower()
        assert not any(word in helptext for word in ['battlepass','shum','шум','svit','свит'])
        ev("closePop();tab='settings';render()")
        assert page.locator('.sourceRows>div').count()==5
        ev("tab='main';render()")
    ev("st.lang='ru';checkState='offline';render()")
    print('Passed footer in both languages and all six update states.')
    for key in ['main','relics']:
        click('tab',key);click('tab','settings');click('tab','settings')
        assert ev('tab')==key
    click('language','en')
    assert ev("st.lang==='en'&&messages.filter(m=>m.type==='save').at(-1).state.lang==='en'")
    english('relics')
    click('tab','settings');english('settings')
    click('tab','settings');click('tab','main');english('main')
    for action in ['heroes','builds','choose','aug','info','reset']:
        click(action);english(action);click('close')
    bad=ev("""()=>{
     let failures=[];
     for(const [hero,h] of Object.entries(DB.heroes))for(const [idx,b] of h.builds.entries()){
      st.hero=hero;st.build=idx;ranking=evaluation(observedState());
      const frag=document.createElement('template');frag.innerHTML=home();localize(frag.content);
      const hits=frag.content.textContent.match(/[А-яЁё]+/g);if(hits)failures.push([hero,...hits]);
     }
     for(const [name,t] of Object.entries(DB.items)){
       const labels=[description(t),...(t.stats||[]).map(translateStat)];
       if(labels.some(v=>/[А-яЁё]/.test(v)))failures.push(name)
     }
     st.hero='hoodwink';st.build=0;render();return failures
    }""")
    assert not bad,bad[:5]
    ev("""()=>{
     window.frame={active:true,event:true,monitor:0,hero:'hoodwink',inventory:['Apex','Boots of Speed']};
     receive('live',frame);receive('live',frame)
    }""")
    assert ev("st.claimed.length===1 && messages.at(-1).tracker.content.includes('Apex')")
    ev("receive('live',frame)")
    assert ev("st.claimed.length===2 && !missingRecipes().some(r=>r.n==='Apex') && messages.at(-1).tracker.content.includes('2 / 22')")
    assert ev("messages.at(-1).items&&messages.at(-1).tracker.content.includes('acquired')")
    ev("receive('nextRelics')")
    assert ev('relicPageNo===1')
    ev("receive('tracker')")
    assert ev('!messages.at(-1).tracker&&messages.at(-1).items')
    ev("receive('tracker');receive('live',{active:false})")
    assert ev('!messages.at(-1).tracker&&!messages.at(-1).items')
    click('tab','relics');click('claim','Apex')
    ev("for(let j=0;j<5;j++)receive('live',frame)")
    assert ev("!st.claimed.includes('Apex')")
    ev("receive('live',{active:false})")
    click('language','ru')
    assert ev("document.documentElement.lang==='ru'&&st.claimed[0]==='Ballista'")
    click('tab','main')
    # The shop can be partially covered. Never call one item the best of three.
    ev("""()=>{
      restore({hero:'hoodwink',auto:true,autoHero:true,liveVersion:2,owned:['Dc Tranquil Boots'],goal:'Dc Tranquil Boots'});
      if(st.owned[0]!=='Tranquil Boots'||st.goal!=='Tranquil Boots')throw Error('Old name migration');
      st.owned=[];st.goal='';
      window.shopFrame={active:true,event:true,monitor:0,hero:'hoodwink',layout:'shop',row:{x:.18,y:.073,w:.47,h:.031},
        slots:['','','','','',''],extra:'Soul Ring',offers:[
        {n:'Tranquil Boots',slot:3,x:1479,y:283,size:76,parts:['Boots of Speed','Wind Lace','Ring of Regen'],done:['Boots of Speed']}]};
      receive('live',shopFrame);
    }""")
    assert ev("messages.at(-1).items.content.includes('Soul Ring')&&messages.at(-1).items.content.includes('Wind Lace')")
    assert ev("messages.at(-1).picks.content.includes('Tranquil Boots')&&!messages.at(-1).picks.content.includes('★')")
    assert ev("messages.at(-1).picks.content.includes('class=\"have\"')&&equipped.length===0&&st.owned.length===0")
    assert ev("!document.querySelector('[data-category=i] .best')")
    ev("""()=>{
      receive('live',{...shopFrame,offers:[{...shopFrame.offers[0],done:[]}],extra:''});
    }""")
    assert ev("messages.at(-1).items.content.includes('Boots of Speed')&&!messages.at(-1).items.content.includes('Soul Ring')")
    # Equal ratings must still display the inventory and special offer.
    ev("""()=>{
      receive('live',{...shopFrame,slots:['Dagon 4','Dagon 5','Soul Ring','','',''],offers:[
       {n:'Dagon 4',slot:1,x:673,y:283,size:76},{n:'Dagon 5',slot:2,x:1076,y:283,size:76}]});
    }""")
    assert ev("messages.at(-1).items.content.includes('Soul Ring')&&messages.at(-1).items.content.includes('Оценки равны')")
    assert ev("messages.at(-1).picks.content.includes('Dagon 4')&&!messages.at(-1).picks.content.includes('★')")
    ev("receive('live',{active:false})")
    ev("""()=>{
      window.fourNames=['Desolator','Wraith Band','Crystalys','Tranquil Boots'];
      st.goal='Tranquil Boots';
      window.four={...shopFrame,extra:'',columns:4,offers:fourNames.map((n,i)=>({n,slot:i+1,x:420+322*i,y:226,size:61,parts:DB.items[n].rec[0]}))};
      receive('live',four)
    }""")
    assert ev("offers.length===4&&messages.at(-1).picks.content.includes('four')&&messages.at(-1).picks.content.includes('Tranquil Boots')")
    assert ev("messages.at(-1).items.content.includes('Boots of Speed')")
    assert page.locator('[data-category=i] .card').count()==4
    ev("""()=>{receive('live',{...four,columns:3,offers:four.offers.slice(0,3),extra:'Tranquil Boots'})}""")
    assert ev("offers.length===4&&messages.at(-1).items.content.includes('recommended')&&!messages.at(-1).picks.content.includes('★')")
    ev("""()=>{receive('live',{...four,columns:3,offers:four.offers.slice(0,3)})}""")
    assert ev("offers.length===3&&!messages.at(-1).items.content.includes('Tranquil Boots</strong>')")
    ev("receive('live',{active:false})")
    print('Passed four products and side offer comparison.')
    print('Passed partial shop, side offer, ownership checkmarks and 1.4 name migration.')
    ev("receive('live',four);receive('arrange')")
    assert ev("arranging&&messages.at(-1).picks.key==='shop4'&&messages.at(-1).items.edit.includes('Alt + Caps Lock')")
    ev("receive('moved',{key:'items',x:.2,y:.7});receive('moved',{key:'shop4',x:.15,y:.1});receive('arrange')")
    assert ev("!arranging&&!messages.at(-1).tracker.edit&&messages.at(-1).items.place.y===.7")
    ev("receive('live',{...four,columns:3,offers:four.offers.slice(0,3)})")
    assert ev("!messages.at(-1).picks.place&&messages.at(-1).items.place.x===.2")
    ev("receive('arrange');receive('live',{active:false})")
    assert ev("!arranging&&!messages.at(-1).items")
    ev("restore(messages.filter(m=>m.type==='save').at(-1).state)")
    assert ev("st.positions.items.x===.2&&st.positions.shop4.y===.1")
    click('tab','settings');click('arrange')
    assert ev("!arranging&&!messages.at(-1).items&&!messages.at(-1).tracker")
    ev("receive('live',four);receive('arrange')")
    assert ev("messages.at(-1).tracker.edit&&messages.at(-1).items.place.x===.2")
    click('resetPositions')
    assert ev("!arranging&&Object.keys(st.positions).length===0")
    ev("receive('live',{active:false});tab='main';st.goal='';st.lang='ru';render()")
    assert ev("Object.values(DB.heroes).every(h=>h.builds.filter(b=>b.source).length>=2)")
    assert ev("Object.values(DB.heroes).flatMap(h=>h.builds.filter(b=>b.source)).length===64")
    assert ev("document.querySelectorAll('.shop .pin').length===6")
    ev("document.querySelector('.shop .pin[data-v=\"5\"]').click()")
    assert ev("context(st).b.name==='Svit'&&st.pins.hoodwink==='Svit'&&$('.shop .pin').getAttribute('aria-pressed')==='true'")
    ev("window.saved16=messages.filter(m=>m.type==='save').at(-1).state;chooseCurrent('lina');chooseCurrent('hoodwink')")
    assert ev("context(st).b.name==='Svit'")
    ev("restore(saved16);receive('live',{active:true,event:false,hero:'hoodwink',inventory:['Apex']})")
    assert ev("!messages.at(-1).items&&!messages.at(-1).tracker")
    ev("""()=>{
     window.lane={...shopFrame,augment:'hoodwink_acorn_shot',augmentBox:{x:.78,y:.10,w:.02,h:.03},
     extraBox:{x:.78,y:.27,w:.02,h:.03}};
     receive('live',lane)
    }""")
    assert ev("messages.at(-1).items.content.includes('★ Свит')&&messages.at(-1).augment.content.includes('>S<')&&messages.at(-1).special.content.includes('Soul Ring')")
    ev("receive('live',{...lane,augment:'hoodwink_scurry'})")
    assert ev("!messages.at(-1).augment.content.includes('>S<')")
    ev("receive('live',{...frame,offers:four.offers})")
    assert ev("!messages.at(-1).picks&&!messages.at(-1).special&&!messages.at(-1).augment&&messages.at(-1).tracker&&messages.at(-1).items&&!messages.at(-1).items.content.includes('<aside>')")
    ev("receive('live',lane);receive('live',{...lane,event:false});receive('arrange')")
    assert ev("!inGame&&!arranging&&!messages.at(-1).items&&!messages.at(-1).tracker&&!messages.at(-1).picks&&!messages.at(-1).special&&!messages.at(-1).augment")
    ev("receive('live',lane);receive('live',{active:true,failed:true})")
    assert ev("!inGame&&!messages.at(-1).items&&!messages.at(-1).tracker&&!messages.at(-1).picks")
    ev("selectBuild(5,true)")
    assert ev("!st.pins.hoodwink")
    print('Passed pin, hero change, menu/end, side grades, immediate shop exit and capture failure.')
    ev("restore({hero:'hoodwink',build:'constructor',owned:[[],{}],scale:'NaN',corner:99,monitor:null,tracker:1,liveVersion:2})")
    assert ev("st.build===0&&st.scale===100&&st.monitor===-1&&st.owned.length===0&&st.corner===0&&st.tracker===true")
    ev("window.paid={...lane,extra:'',slots:['Tranquil Boots','','','','','']};receive('live',paid)")
    assert ev("!messages.at(-1).items.content.includes('<aside>')&&messages.at(-1).items.content.includes('Уже взято')")
    ev("window.msgCount=messages.length;receive('live',paid);receive('live',paid)")
    assert ev("messages.length===msgCount")
    ev("for(let i=0;i<2;i++)receive('live',{...frame,hero:'lina',inventory:['Daedalus']})")
    assert ev("st.hero==='hoodwink'&&equipped.join('|')==='Tranquil Boots'&&!messages.at(-1).picks")
    ev("receive('live',{active:false})")
    print('Passed invalid settings, owned single offer, unchanged frame and transient hero checks.')
    ev("""()=>{
      const limited=["Rizzrak's Saw","Circlet of the Omniscience"];
      const limitedBoxes=[{x:.86,y:.38,w:.02,h:.03},{x:.86,y:.49,w:.02,h:.03}];
      receive('live',{...four,hero:'mars',augment:'mars_arena_of_blood',augmentBox:lane.augmentBox,limited,limitedBoxes,extra:''});
    }""")
    assert ev("st.hero==='mars' && messages.at(-1).augment.content.includes('Arena Of Blood') && messages.at(-1).special.content.includes('Saw') && messages.at(-1).special2.content.includes('Circlet') && messages.at(-1).special2.anchor.y===.49")
    ev("receive('live',{active:false})")
    assert ev("!messages.at(-1).special2&&!messages.at(-1).special&&!messages.at(-1).augment")
    ev("""()=>{
      receive('live',{...four,layout:'souvenir',columns:3,offers:[2,3].map(slot=>({slot,n:'Frenzied Whistle',x:slot*310,y:382,size:62,square:true}))});
    }""")
    assert ev("!liveOffers&&!messages.at(-1).picks&&!messages.at(-1).special2")
    ev("receive('live',{active:false})")
    # Simulate both native bridges and real pointer capture. A content
    # refresh in the middle of a drag must not destroy the handle.
    panel=browser.new_page(viewport={'width':340,'height':174})
    panel.set_content((root/'Carnival/bundle/panel.html').read_text())
    panel.evaluate("""()=>{
      window.phases=[];window.dragPanel=x=>phases.push(x);
      showPanel('test',340,174,'Alt + Caps Lock');
    }""")
    panel.mouse.move(180,84);panel.mouse.down()
    panel.mouse.move(210,85,steps=3)
    panel.evaluate("showPanel('updated',340,174,'Alt + Caps Lock')")
    panel.mouse.move(225,95);panel.mouse.up()
    assert panel.evaluate("phases[0]==='start'&&phases.includes('move')&&phases.at(-1)==='end'&&phases.filter(x=>x==='end').length===1")
    panel.evaluate("showPanel('locked',340,174);window.phases=[]")
    panel.mouse.click(180,84)
    assert panel.evaluate("phases.length===0&&grip.hidden")
    panel.evaluate("""()=>{
     delete window.dragPanel;window.chrome.webview={postMessage:v=>phases.push(v)};
     showPanel('ready',340,174,'Alt + Caps Lock');
    }""")
    panel.mouse.move(140,60);panel.mouse.down();panel.mouse.move(170,75);panel.mouse.up()
    assert panel.evaluate("phases.join(',')==='drag-start,drag-move,drag-end'")
    panel.close()
    print('Passed dragging, locking, persistence, reset and both panel bridges.')
    assert not errors,errors
    print('Passed settings return, offline startup, two languages, all builds, relic capture, pagination, undo and shortcut tests.')
    browser.close()
