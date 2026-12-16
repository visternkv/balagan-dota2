'use strict';
const $=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
if(window.chrome?.webview && !window.bridge)window.bridge=s=>window.chrome.webview.postMessage(s);
let native=typeof window.bridge==='function';
let bootReceived=false,initializing=true;

const asset=path=>window.FILES?.[path]||path;
const e=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const symbols={
 down:'M6 9l6 6 6-6',back:'M14 6l-6 6 6 6',right:'M9 6l6 6-6 6',close:'M6 6l12 12M6 18L18 6',add:'M5 12h14M12 5v14',check:'M5 12l4 4L20 5',
 scan:'M8 3H4a1 1 0 00-1 1v4m13-5h4a1 1 0 011 1v4M3 16v4a1 1 0 001 1h4m13-5v4a1 1 0 01-1 1h-4M2 12h20',
 cards:'M6 15L3 5l11-3 1 3M9 7l12 2-2 13-12-2zM12 14l2-2 1 3-2 1z',
 box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 4.8l9 5',
 gears:'M10 3l-1 2.2-2 .9L4.6 6 3 9l1.5 1.7v2.6L3 15l1.8 3 2.2-.2 2 1.1 1 2.1h4l1-2.1 2-1.1 2.2.2 1.8-3-1.5-1.7v-2.6L21 9l-1.6-3-2.4.1-2-.9L14 3zM15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0',
 gem:'M2 9l5-6h10l5 6-10 12zM2 9h20M8 9l4 12 4-12-4-6z',
 window:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1M11 11h7v6h-7z',
 monitor:'M3 4h18v13H3zM8 21h8M12 17v4',
 search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
 refresh:'M3 4v6h6M4 10a8 8 0 1 1 1 7',tune:'M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6zM14 15h4v4h-4z',
 upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
 star:'M12 2l3 7 7 1-5.2 5 1.2 7-6-3.5L6 22l1.2-7L2 10l7-1z',
 crown:'M2 6l5 5 5-8 5 8 5-5-3 12H5zM6 21h12', edit:'M4 15L17 2l5 5L9 20l-6 1zM14 5l5 5',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8v.1'
};
function ic(id,size=18){return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[id]+'"/></svg>'}
function iconSrc(i){
 const ext=['starforge','treads-agi','treads-int','soul-ring','meteor-hammer'].includes(i)?'.png':'.webp';
 return asset('icons/'+i+ext);
}
function icon(i,cls=''){if(i==='newAbility')return '<img alt="" class="'+cls+'" src="'+asset('mask.svg')+'">';return '<img draggable="false" class="'+cls+'" alt="" src="'+iconSrc(i)+'">'}
function pic(n,cls=''){return icon(DB.items[n].i,cls)}
function art(k){return '<img class="art" alt="" draggable="false" src="'+asset('art/'+k+'.png')+'">'}
const btn=(a,s,cl='',v='',hint='')=>'<button type="button" data-act="'+a+'" data-v="'+e(v)+'" class="'+cl+'"'+(hint?' title="'+e(hint)+'" aria-label="'+e(hint)+'"':'')+'>'+s+'</button>';
const combo=s=>'<kbd>'+s+'</kbd>';
const pct=p=>Intl.NumberFormat(st.lang==='en'?'en-US':'ru-RU',{maximumFractionDigits:1}).format(p)+'%';
const keys=k=>(st.control?'Ctrl + Alt + ':'Alt + ')+k;
let previousTab='main';
let arranging=false,moveKey='Alt + Caps Lock';
const panelKeys=['items','tracker','shop3','shop4','souvenir','picks'];
function validPosition(p){
 return p&&[p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1);
}
const initial={pins:{},showBuild:true,positions:{},lang:'ru',updates:true,tracker:true,autoClaim:true,trackAll:false,hero:'sniper',build:0,owned:[],claimed:[],goal:'',monitor:-1,control:0,corner:0,scale:100,auto:true,autoHero:true,liveVersion:2,hunt:false};
let st={...initial},tab='main',mode='s',offers=[],ranking={},mini=false,miniWin=null,historyStack=[],draft=[],onlyHero=true,missing=false,query='',scanBusy=false,noticeTimer,lastShown=0,scanningSeq=0;
let monitors=[],hotkeyErrors=[],hiddenPicks=false;
const popup=$('#pop');
function restore(raw){
 if(!raw||typeof raw.hero!=='string'||!Object.hasOwn(DB.heroes,raw.hero))return;
 st={...initial,...raw,lang:raw.lang==='en'?'en':'ru'};
 st.pins=Object.fromEntries(Object.keys(DB.heroes).filter(k=>typeof raw.pins?.[k]==='string'&&raw.pins[k].length<100).map(k=>[k,raw.pins[k]]));
 st.positions=Object.fromEntries(panelKeys.filter(k=>validPosition(raw.positions?.[k])).map(k=>[k,raw.positions[k]]));
 for(const key of ['control','monitor','corner','scale']){
  if(!Number.isInteger(st[key]))st[key]=initial[key];
 }
 if(st.scale<80||st.scale>140)st.scale=100;
 if(st.corner<0||st.corner>3)st.corner=0;
 if(st.control!==1)st.control=0;
 for(const key of ['auto','autoHero','hunt','showBuild','tracker','autoClaim','trackAll','updates'])if(typeof st[key]!=='boolean')st[key]=initial[key];
 if(raw.liveVersion!==2){st.auto=true;st.autoHero=true;st.liveVersion=2}
 const position=DB.heroes[st.hero].builds.findIndex(b=>b.name===raw.buildName);
 if(position>=0)st.build=position;
 st.build=buildIndex(st.hero,st.build);
 for(const k of ['owned','claimed'])st[k]=[...new Set((Array.isArray(st[k])?st[k]:[]).map(canonicalItem).filter(n=>typeof n==="string"&&Object.hasOwn(DB.items,n)))];
 st.claimed=st.claimed.filter(n=>DB.items[n].relic);
 st.goal=canonicalItem(st.goal);
 if(typeof st.goal!=="string"||!Object.hasOwn(DB.items,st.goal))st.goal='';
}
function tell(type,data={}){if(native){try{window.bridge(JSON.stringify({type,...data}))}catch{useOfflineMode()}}}
function useOfflineMode(){
 if(!native)return;
 native=false;
 mini=false;
 render();
 toast('Окна поверх игры недоступны. Можно сравнивать предметы вручную.');
}
function persist(){
 st.buildName=DB.heroes[st.hero].builds[st.build]?.name;
 if(native)tell('save',{state:st});
 else try{localStorage.setItem('carnival1',JSON.stringify(st))}catch{}
}
function toast(message){const el=$('#notice');el.textContent=translateText(message);el.classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el.classList.remove('show'),3800)}
function header(){
 return '<header><div class="wrap bar"><div class="brand"><img src="'+asset('mask.svg')+'" alt="">БАЛАГАН</div><nav>'+
 btn('tab','Помощник',tab==='main'?'active':'','main')+
 btn('tab','Реликвии <span class="tally">'+st.claimed.length+'/22</span>',tab==='relics'?'active':'','relics')+
 '</nav><div class="spacer"></div>'+autoStatus()+btn('mini',ic('window')+(hotBuild()?'Скрыть сборку':native&&!st.showBuild?tr('Включить сборку','Enable build'):'Мини-окно')+(native?combo(keys('B').replaceAll(' + ',' ')):''),'border top-mini'+(hotBuild()?' lit':''))+
 '<div class="languages" role="group" aria-label="'+tr('Язык','Language')+'">'+['ru','en'].map(code=>btn('language',code.toUpperCase(),code===st.lang?'selected':'',code,code==='en'?'English':'Русский')).join('')+'</div>'+
 btn('tab',ic('gears',21),'bare gear'+(tab==='settings'?' lit':''),'settings','Настройки')+'</div></header>'
}
function render(){
 document.documentElement.lang=st.lang;
 document.title=tr('Балаган · Dota 2','Balagan · Dota 2');
 ranking=evaluation(observedState());
 $('#app').innerHTML=header()+'<main class="wrap">'+(tab==='main'?home():tab==='relics'?relicPage():settingsPage())+'</main>';
 if(tab==='relics')relicList();
 localize($('#app'));
 document.getElementById('launch')?.remove();
 updateStatus();
 if(!initializing)refreshMini();
}
function recommendationRow(category,title,pool,owned){
 const shown=offers.filter(n=>!!DB.items[n].s===(category==='s'));
 const names=shown.length?shown:sortRank(pool,ranking).filter(n=>!owned.has(n)).slice(0,3);
 const ranked=sortRank(names,ranking).filter(n=>!owned.has(n));
 const best=(liveOffers&&shown.length===1)||ranked.length>1&&ranking[ranked[0]].score===ranking[ranked[1]].score?'':ranked[0];
 const cards=names.map(n=>{
  const r=ranking[n],winner=n===best;
  const mark=winner?'<span class="best">'+ic('crown',17)+'</span>':'';
  const tier='<b class="tier '+r.tier+'">'+r.tier+'</b>';
  const hint=n+' · '+r.tier+' · '+r.why+(winner?' · Лучшее':'');
  return btn('detail',tier+mark+'<span class="reward '+(category==='s'?'round':'')+'">'+pic(n)+'</span>'+
   '<strong>'+e(n)+'</strong><small>'+e(r.why)+'</small>','card'+(winner?' winner':''),n,hint);
 }).join('');
 const origin=shown.length?'<span class="source">'+(liveOffers?'С экрана':'Ваши варианты')+'</span>'+
  btn('clear',ic('refresh',13)+' Сбросить','text small'):'';
 return '<section class="recommendations" data-category="'+category+'" aria-label="'+title+'">'+
  '<div class="rowTitle"><h3>'+title+'</h3>'+origin+'</div><div class="cards">'+
  (cards||'<small>Все варианты отмечены.</small>')+'</div></section>';
}
function home(){
 const {h,b,owned}=context(observedState());
 const hero='<section class="hero"><div class="heropic">'+art(st.hero)+'</div><div class="identity"><div class="eyebrow">DOTA 2 <i></i> ТЁМНЫЙ КАРНАВАЛ</div>'+
 btn('heroes',e(h.name)+ic('down',23),'heroName')+
 '<div class="subtitle">'+(native&&st.auto?btn('autoHero',st.autoHero?(confirmed?'Герой определён':'Автовыбор героя'):'Герой закреплён','heroAuto','','Переключить распознавание героя'):e(translateStat(h.attr)))+'<span>•</span>Балаган безумия</div></div><div class="buildslot"><div class="eyebrow">СБОРКА</div>'+
 btn('builds',icon(b.icon)+e(buildTitle(b))+ic('down'),'build')+
 '<small>'+(isPinned(b)?'★ ':'')+e(buildNote(b))+'</small></div></section>';
 const left='<section class="panel compare"><div class="sectionTitle"><h2>'+ic('cards',21)+'Что взять</h2>'+
  '<div class="priority">Приоритет для '+e(b.ability||b.name)+btn('info',ic('info',16),'bare','','Как считается оценка')+'</div></div>'+
  recommendationRow('s','Сувениры',[...h.own,...h.extra],owned)+
  recommendationRow('i','Лавка',h.pool,owned)+
  '<div class="actions">'+btn('choose',ic('edit',17)+tr('Своя сборка','Custom build'),'primary')+'</div></section>';
 const row=(n,p,small=false)=>btn('detail',pic(n)+(owned.has(n)?'<b class="tick">'+ic('check',13)+'</b>':'')+(!small?'<span>'+e(n)+'</span>':''),'gearItem'+(small?' sm':'')+(st.goal===n?' marked':''),n,n+(p?' · '+pct(p)+(b.source==='Svit'?tr(' у победителей',' of winners'):tr(' забегов',' of runs')):''));
 const right='<section class="panel shop"><div class="sectionTitle"><h2>'+ic('box',21)+'Сборка предметов</h2>'+'<div class="otherBuilds">'+btn('builds',tr('Все сборки','All builds')+' '+h.builds.length+ic('right',14),'small text')+btn('mini',ic('window',19),'bare','','Мини-окно сборки')+'</div>'+'</div>'+
 buildRows()+
 '<div class="subrow">'+(b.openers.length?tr('Первые покупки','Opening items'):tr('Нет данных о первых покупках','No opening item data'))+'</div><div class="openers">'+b.openers.map(x=>row(...x,true)).join('')+
 (b.boots&&!b.openers.some(x=>x[0]===b.boots)?'<span class="split"></span>'+row(b.boots,null,true)+'<small>Обувь</small>':'')+'</div>'+
 '<div class="subrow">К финалу'+btn('browse','Все предметы '+ic('right',14),'small text','i')+'</div>'+
 '<div class="items">'+b.items.map(x=>row(...x)).join('')+'</div></section>';
 const per=equipped.filter(n=>!st.owned.includes(n)).map(n=>btn('detail',pic(n),'ownedItem detected',n,n+' · Вижу на экране')).join('')+st.owned.map(n=>btn('detail',pic(n),'ownedItem',n,n)).join('');
 const goal=st.goal?btn('detail','Цель '+pic(st.goal)+e(st.goal),'text goal',st.goal):'';
 const lower='<section class="panel upgrades"><div class="sectionTitle"><h2>'+ic('gem',21)+'Примочки</h2>'+btn('aug','Подробнее '+ic('right',15),'text small')+'</div><div class="augs">'+b.core.slice(0,2).map(x=>btn('aug',icon(spellIcon(st.hero,x[0])||b.icon)+'<div><small>'+e(x[0])+'</small><b>'+e(translateStat(x[1]))+' <em>'+e(x[2])+'</em></b></div>','aug')).join('')+'</div></section>'+
 '<section class="panel run"><div class="sectionTitle"><h2>'+ic('check',20)+'Уже взято</h2>'+btn('reset',ic('refresh',15)+'Новый забег','small text')+'</div><div class="owned">'+per+btn('browse',ic('add',19),'plus',mode,'Добавить в инвентарь')+(per?'':'<small>Отмечайте взятые предметы и сувениры</small>')+'</div>'+goal+'</section>';
 return hero+'<div class="grid">'+left+right+lower+'</div><footer>'+btn('info',ic('info',14)+'Как считаются рекомендации','text small')+'<span class="dataStatus">'+checkLabel()+'</span></footer>';
}
function relicPage(){
 return '<section class="hero achievement"><div><div class="eyebrow">ДОСТИЖЕНИЕ</div><h1>Создайте 22 разные реликвии</h1><div class="progressLine"><progress value="'+st.claimed.length+'" max="22"></progress><b>'+st.claimed.length+' / 22</b></div></div><div class="achievementActions">'+(native?btn('tracker',ic('window',17)+(st.tracker?tr('Окно реликвий включено','Relic overlay on'):tr('Окно реликвий','Relic overlay'))+combo(keys('V').replaceAll(' + ',' ')),'border'+(st.tracker?' lit':'')):'')+btn('hunt',ic('star')+(st.hunt?'Приоритет включён':'Дать приоритет'),st.hunt?'primary':'border')+'</div></section>'+
 '<div class="filters">'+searchField('Поиск по названию или компоненту',query)+btn('heroFilter',e(DB.heroes[st.hero].name),'border'+(onlyHero?' lit':''))+btn('missing','Только недостающие','border'+(missing?' lit':''))+btn('heroes','Сменить героя '+ic('down',15),'border')+'</div><div id="relicList"></div>';
}
function relicList(){
 const {h}=context(st);
 const entries=DB.relics.filter(n=>(!onlyHero||h.relics.includes(n))&&(!missing||!st.claimed.includes(n))&&[n,...ingredients(n).keys()].some(k=>includes(k,query)));
 $('#relicList').innerHTML='<div class="subrow">Показано '+entries.length+' из 26 · отметки сохраняются между забегами</div><div class="rgrid">'+entries.map(n=>{
 const t=DB.items[n],owned=st.claimed.includes(n);
 return '<article class="'+(owned?'claimed':'')+'">'+btn('detail',pic(n)+'<div><strong>'+e(n)+'</strong><small><i class="coin"></i>'+t.cost.toLocaleString(st.lang==='en'?'en-US':'ru-RU')+' · '+(h.relics.includes(n)?'Доступно':'Другие герои')+'</small></div>','rel',n)+btn('claim',ic('check',17),'checkbox'+(owned?' on':''),n,owned?'Снять отметку':'Отметить для достижения')+'</article>'
 }).join('')+'</div>'+(!entries.length?'<p>Нет совпадений. Измените фильтры.</p>':'')
 localize($('#relicList'));
}
function optionRow(action,name,description,enabled){
 return '<div class="pref"><div><h3>'+name+'</h3><small>'+description+'</small></div>'+btn(action,enabled?tr('Включено','On'):tr('Выключено','Off'),'border'+(enabled?' lit':''))+'</div>'
}
function settingsPage(){
 return '<section class="panel prefs"><h1>Настройки</h1>'+
 (native?
 '<div class="pref"><div><h3>'+tr('Обновление данных','Data updates')+'</h3><small class="dataStatus">'+checkLabel()+'</small></div>'+btn('checkSite',ic('refresh',15)+tr('Проверить','Check now'),'border')+'</div>'+
 '<div class="sourceRows">'+sourceRows()+'</div>'+
 optionRow('updates',tr('Проверять при запуске','Check at startup'),tr('При запуске проверяются сборки, статистика, рецепты и 6 предметов. Кнопка «Проверить» обновляет всех героев и стандартные предметы Valve на выбранном языке.','Startup checks builds, stats, recipes and 6 items. Check now refreshes all heroes and standard Valve items in the current language.'),st.updates)+
 optionRow('tracker',tr('Мини-окно реликвий','Relic overlay'),tr('Показывать недостающие реликвии и их рецепты в игре.','Show missing relics and their recipes during a game.'),st.tracker)+
 optionRow('trackAll',tr('Реликвии всех героев','Relics for all heroes'),tr('По умолчанию в мини-окне видны только рецепты текущего героя.','By default, only recipes available to your current hero are shown.'),st.trackAll)+
 optionRow('autoClaim',tr('Засчитывать из инвентаря','Track from inventory'),tr('Запоминать реликвию после трёх совпадений подряд у выбранного героя. Снять отметку можно на вкладке «Реликвии».','Mark a relic after three consecutive sightings on your hero. You can undo a mark in Relics.'),st.autoClaim)+
 '<div class="pref"><div><h3>Экран с Dota 2</h3><small>Для сканирования и мини-окон. Играйте в окне без рамки.</small></div><select id="monitor"><option value="-1" '+(st.monitor===-1?'selected':'')+'>Авто · экран игры</option>'+monitors.map((s,i)=>'<option value="'+i+'" '+(st.monitor===i?'selected':'')+'>'+e(s.replace(/^Экран /,tr('Экран ','Display ')))+'</option>').join('')+'</select></div>'+
 '<div class="pref positionPref"><div><h3>'+tr('Положение мини-окон','Overlay positions')+'</h3><small>'+
 (moveKey?combo(moveKey):'')+tr('Перетащите окна мышью. Нажмите сочетание ещё раз, чтобы закрепить их.','Drag the overlays. Press the shortcut again to lock them.')+'</small></div><div class="positionButtons">'+
 btn('arrange',arranging?tr('Закрепить','Lock'):tr('Переместить','Move'),'border'+(arranging?' lit':''))+
 btn('resetPositions',tr('Сбросить','Reset'),'border')+'</div></div>'+
 '<div class="pref"><div><h3>Мини-окно сборки</h3><small>Мини-окна пропускают клики в игру.</small></div><select id="corner">'+['Справа сверху','Слева сверху','Справа снизу','Слева снизу'].map((x,i)=>'<option value="'+i+'" '+(st.corner===i?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'+
 '<div class="pref"><div><h3>Размер подсказок</h3><small>Масштаб панелей поверх игры</small></div><select id="scale">'+[80,90,100,110,120,140].map(x=>'<option value="'+x+'" '+(st.scale===x?'selected':'')+'>'+x+'%</option>').join('')+'</select></div>'+
 '<div class="pref"><div><h3>Автосканирование</h3><small>В активном окне Dota 2 видно тир над каждой карточкой. Лавка и шесть слотов инвентаря проверяются вместе. При переключении из игры сканирование останавливается.</small></div>'+btn('auto',st.auto?'Включено':'Выключено','border'+(st.auto?' lit':''))+'</div>'+
 '<div class="pref"><div><h3>Распознавать героя</h3><small>По значкам способностей внизу экрана. Ручной выбор закрепит героя. Если значки не видны, проверьте имя на панели сборки.</small></div>'+btn('autoHero',st.autoHero?'Включено':'Выключено','border'+(st.autoHero?' lit':''))+'</div>'+
 '<div class="pref"><div><h3>Сочетание клавиш</h3><small>Смените модификатор, если сочетания заняты в игре.</small></div><select id="control"><option value="0" '+(!st.control?'selected':'')+'>Alt</option><option value="1" '+(st.control?'selected':'')+'>Ctrl + Alt</option></select></div>'+
 '<div class="pref"><div><h3>Горячие клавиши</h3><p>'+combo(keys('V'))+' Показать или скрыть реликвии</p><p>'+combo(keys('N'))+' Следующая страница рецептов</p><p>'+combo(keys('B'))+' Показать или скрыть сборку</p><p>'+combo(keys('X'))+' Скрыть подсказки выбора</p><p>'+combo(keys('W'))+' Открыть помощник</p>'+(hotkeyErrors.length?'<p class="warn">Заняты другой программой '+e(hotkeyErrors.join(', '))+'</p>':'')+'</div></div>'
 :'<div class="pref"><div><h3>Версия для браузера</h3><p>Сравнивайте варианты в разделе «Своя сборка». Мини-окно использует режим «картинка в картинке», если его поддерживает браузер. Автосканирование и горячие клавиши есть в приложении для Windows.</p></div></div>')+
 '<p>Сканирование локальное. Кадры экрана и инвентарь не отправляются на сайт. Помощник не управляет игрой и не читает её память.</p>'+btn('info',ic('info')+'Данные и оценки','text')+'</section>'
}
function dialog(title,body,wide=false){
 popup.className=wide?'wide':'';
 popup.innerHTML='<div class="modalTitle"><h2>'+title+'</h2>'+btn('close',ic('close',22),'bare','','Закрыть')+'</div><div class="modalContent">'+body+'</div>';
 localize(popup);
 if(!popup.open)popup.showModal();
 $('.modalContent').scrollTop=0;
}
function closePop(){popup.close();historyStack=[]}
function searchField(label,q=''){return '<label class="search">'+ic('search')+'<input placeholder="'+e(label)+'" type="search" autocomplete="off" value="'+e(q)+'"></label>'}
const norm=s=>s.toLowerCase().replace(/[^а-яa-z0-9ё]/g,'');
const includes=(s,q)=>norm(s).includes(norm(q));
function chooseHero(){
 dialog('Выберите героя',searchField('Поиск по 31 герою')+'<div class="heroes">'+Object.entries(DB.heroes).map(([k,h])=>btn('hero',art(k)+'<span>'+e(h.name)+'</span>',k===st.hero?'chosen':'',k)).join('')+'</div>',true);
 const input=$('dialog input');input.focus();input.oninput=()=>all('.heroes button').forEach(el=>el.hidden=!includes(el.innerText||el.textContent,input.value))
}
function chooseBuild(){
 const {h}=context(st);
 dialog('Сборки '+e(h.name),buildRows(true)+'<p>'+tr('Звезда выбирает сборку и запоминает её для этого героя. Выбор другой строки снимает закрепление.','Star a build to select and remember it for this hero. Selecting another row clears the pin.')+'</p>',true)
}
function showInfo(){
 const heroes=Object.values(DB.heroes),builds=heroes.flatMap(h=>h.builds).filter(b=>b.n);
 const sampled=heroes.filter(h=>h.builds.some(b=>b.n)).length;
 dialog(tr('Как считаются рекомендации','How suggestions work'),'<p class="dataStatus">'+checkLabel()+'</p><p>'+
 tr('На сложности «Безумие» есть статистика по '+builds.length+' сборкам для '+sampled+' героев. Для остальных доступны стартовые рекомендации. Проценты показывают частоту выбора.',
    'Madness difficulty has statistics for '+builds.length+' builds across '+sampled+' heroes. The remaining heroes have starter suggestions. Percentages indicate pick rates.')+
 '</p><p>'+tr('S — наивысший приоритет, A — подходит сборке, B — запасной вариант, C — низкий приоритет. Оценки учитывают выбранную цель, сборку и инвентарь. При равенстве баллов корона не показывается.',
 'S is top priority, A fits your build, B is an alternative and C has low priority. Grades consider your target, build and inventory. Ties have no crown.')+
 '</p><p>'+tr('Проверяйте распознанные значки. Сканер не учитывает скидки и случайные бонусы. Прогресс хранится на компьютере и не синхронизируется со Steam.',
 'Check the recognized icons. The scanner ignores discounts and random modifiers. Progress is stored locally and does not sync with Steam.')+
 '</p><p>'+tr('Встроенные подборки показывают порядок покупок по актам, частые предметы у победителей и сборки на боссов для Legion Commander и Marci. Тир примочки учитывает способность. Текст и размер бонуса не считываются.', 'Built-in guides cover item order by act, popular items in winning runs and boss builds for Legion Commander and Marci. Augment grades reflect the ability. The scanner does not read bonus text or values.')+
 '</p><small>'+tr('Независимый помощник. Dota 2 и изображения игры принадлежат Valve.','Independent companion. Dota 2 and game images belong to Valve.')+'</small>');
}
function showAug(){
 const {b}=context(st);
 dialog('Примочки',b.core.map(([a,l,v,p])=>'<div class="pick">'+icon(spellIcon(st.hero,a)||b.icon)+'<div><small>'+e(a)+'</small><strong>'+e(translateStat(l))+' <em>'+e(v)+'</em></strong></div>'+(p?'<span>'+pct(p)+'</span>':'')+'</div>').join('')+'<p>Сначала ищите верхние примочки. Сверяйте способность и эффект, значение бонуса зависит от уровня.</p>')
}
function detail(n,prev=false){
 if(!prev)historyStack.push(n);
 const t=DB.items[n],r=ranking[n],{h,owned,claimed}=context(observedState());
 const parts=t.rec?.map(group=>'<div class="parts">'+group.map(p=>btn('detail',pic(p)+e(p)+(owned.has(p)?ic('check',14):''),'part',p)).join('<span>+</span>')+(t.fee||t.scroll&&!t.relic?'<small>+ рецепт '+(t.fee||'')+'</small>':'')+'</div>').join('<div class="or">или</div>')||'';
 const avail=t.relic?Object.values(DB.heroes).filter(x=>x.relics.includes(n)):[];
 const reason=r?'<b class="tier '+r.tier+'">'+r.tier+'</b> '+e(r.why)+(r.freq!=null?' · '+pct(r.freq)+' '+r.kind:''):'Вне текущей сборки';
 const uses=Object.keys(DB.items).filter(k=>h.pool.includes(k)&&DB.items[k].rec?.some(a=>a.includes(n)));
 dialog((historyStack.length>1?btn('back',ic('back'),'bare','','Назад'):'')+pic(n,'thumb')+e(n),
  '<div class="reason">'+reason+'</div>'+(t.cost?'<p><i class="coin"></i>'+t.cost.toLocaleString(st.lang==='en'?'en-US':'ru-RU')+' золота</p>':'')+
  itemTooltip(t)+
  (parts?'<h3>Из чего собрать</h3>'+parts:'')+
  (uses.length?'<h3>Что собрать дальше</h3><div class="parts">'+uses.map(p=>btn('detail',pic(p)+e(p),'part',p)).join('')+'</div>':'')+
  (t.relic?'<details><summary>Доступно героям ('+avail.length+')</summary><p>'+e(avail.map(h=>h.name).join(', '))+'</p></details>':'')+
  '<div class="detailActions">'+(r?btn('take',ic(owned.has(n)?'close':'check')+(owned.has(n)?'Убрать из взятых':'Уже взято'),'primary',n):'')+
  (r&&parts&&!owned.has(n)?btn('goal',ic('star')+(st.goal===n?'Снять цель':'Собирать'),'border',n):'')+
  (t.relic?btn('claim',ic('gem')+(claimed.has(n)?'Учтено для 22':'В зачёт 22'),'border'+(claimed.has(n)?' lit':''),n):'')+'</div>');
}
function picker(compare,category=mode){
 const {h}=context(st);
 const group=category==='s'?[...h.own,...h.extra]:Object.keys(ranking).filter(n=>!DB.items[n].s);
 const ranked=sortRank(group,ranking);
 const q='';
 const cap=category==='i'?4:3;
 dialog(compare?(cap===4?tr('Сравните до четырёх товаров','Compare up to four items'):'Сравните до трёх вариантов'):'Предметы и сувениры',
 '<div class="filters">'+searchField('Название или эффект',q)+btn('cat','Сувениры','border'+(category==='s'?' lit':''),'s')+btn('cat','Лавка','border'+(category==='i'?' lit':''),'i')+'</div>'+
 (compare?'<div class="selection"></div>':'')+'<div class="options"></div>',true);
 popup.dataset.pick=compare?'compare':'browse';popup.dataset.cat=category;
 const input=$('dialog input');
 const update=()=>{
  if(compare)$('.selection').innerHTML=draft.map(n=>btn('remove',pic(n)+ic('close',13),'part',n,n)).join('')+btn('apply','Сравнить · '+draft.length+'/'+cap,'primary');
  $('.options').innerHTML=ranked.filter(n=>includes(n,input.value)||includes(description(DB.items[n]),input.value)).map(n=>btn(compare?'option':'detail',pic(n)+'<div><strong>'+e(n)+'</strong><small>'+e(ranking[n].why)+'</small></div>'+(compare&&draft.includes(n)?ic('check'):'<b class="tier '+ranking[n].tier+'">'+ranking[n].tier+'</b>'),'pick'+(compare&&draft.includes(n)?' selected':''),n)).join('')||'<p>Совпадений нет.</p>'
  localize(popup);
 };
 input.focus();input.oninput=update;update();
 $('.modalContent').onclick=ev=>{
  const el=ev.target.closest('button');if(!el)return;
  const {act:a,v}=el.dataset;
  if(a==='option'||a==='remove'){
   if(draft.includes(v))draft=draft.filter(n=>n!==v);
   else if(draft.length<cap)draft.push(v);else toast(cap===4?tr('Уже выбрано четыре товара','Four items already selected'):'Уже выбрано три варианта');
   update();
  }
 }
}
function anchoredPicks(frame,winner,state){
 const shop=frame.layout==='shop';
 const nick={'Voodoo Staff':'Посох вуду','Squirrel Scope':'Беличий прицел','Nightsilver Glaive':'Глефа ночного серебра'};
 const columns=shop&&frame.columns===4?4:3;
 const slots=Array.from({length:columns},(_,i)=>{
  const slot=i+1;
  const hit=frame.offers.find(o=>o.slot===slot);
  if(!hit)return '<article class="unknown"><div><strong>Не распознано</strong></div><b>?</b></article>';
  const n=hit.n,r=ranking[n],top=n===winner&&frame.offers.find(o=>o.n===winner)===hit;
  const title=e(st.lang==='en'?n:(nick[n]||n));
  const badge='<b class="grade '+r.tier+'">'+r.tier+'</b>';
  const star=top?'<em>★ '+(offers.length===2?'Из двух':'Лучшее')+'</em>':'';
  let content='';
  if(shop){
   const recipe=recipeProgress(n,state.owned,hit.parts,hit.done);
   const parts=recipe?.recipe.map((part,i)=>{
    if(!recipe.seen[i]&&!recipe.have[i])return '';
    return '<i class="'+(recipe.have[i]?'have':'')+'">'+pic(part)+'</i>';
   }).join('')||'';
   content=badge+'<div><strong>'+title+'</strong></div><span class="components">'+parts+'</span>'+star;
  }else{
   content=pic(n)+'<div><strong>'+title+'</strong><small>'+star+e(r.why)+'</small></div>'+badge;
  }
  return '<article class="'+(top?'win':'')+'">'+content+'</article>'
 }).join('');
 return {live:true,anchor:frame.row,w:shop?columns*322:1014,h:shop?36:68,content:'<div class="anchored '+frame.layout+(columns===4?' four':'')+'">'+slots+'</div>'};
}
function shopDetails(frame,wanted,state,winner){
 const side=frame.extra&&!frame.offers.some(o=>o.n===frame.extra);
 const bestSide=side&&winner===frame.extra;
 const recipe=bestSide?null:recipeProgress(wanted,state.owned,state.scannedParts?.[wanted],state.scannedDone?.[wanted]);
 const i=recipe?.have.findIndex((got,j)=>!got&&recipe.seen[j]);
 const next=i>=0?recipe.recipe[i]:'';
 const complete=recipe&&recipe.count===recipe.recipe.length;
 const label=next?'Компонент':complete?'Сборка':'Приоритет';
 const allOwned=frame.offers.every(o=>state.owned.includes(o.n))&&(!frame.extra||state.owned.includes(frame.extra));
 const advice=allOwned&&frame.offers.length===1?tr('Уже взято','Already owned'):next?pic(next)+e(next):complete?(DB.items[wanted].scroll?'Остался рецепт':'Все части есть'):wanted?e(ranking[wanted].why):'Оценки равны';
 const grade=ranking[frame.extra]?.tier;
 const extra=frame.extra&&grade?'<div class="shopline limited '+(bestSide?'recommended':'')+'"><span>Особое</span>'+pic(frame.extra)+'<strong>'+e(frame.extra)+'</strong><b class="grade '+grade+'">'+(bestSide?'★ ':'')+grade+'</b></div>':'';
 const slots=frame.slots.map((n,j)=>{
   const boot=frame.boots?.[j];
   const tile=['treads-agi','treads-int'].includes(boot)?icon(boot):n&&DB.items[n]?pic(n):'';
   return '<i>'+tile+'</i>'
 }).join('');
 return '<div class="shopline"><span>'+label+'</span>'+advice+'</div>'+
  '<div class="bag"><span>Инвентарь</span>'+slots+'</div>'+extra;
}
function panelData(choice=false){
 const p=panelContent(choice);
 if(st.lang==='en'){
  const t=document.createElement('template');t.innerHTML=p.content;localize(t.content);p.content=t.innerHTML;
 }
 return p;
}
function panelContent(choice=false){
 const state=observedState();
 const {h,b,owned}=context(state);
 const frame=liveOffers&&layoutFrame;
 const order=sortRank(frame?.extra&&frame.offers.length>1?[...offers,frame.extra]:offers,ranking);
 const winner=order.length>=2&&!owned.has(order[0])&&ranking[order[0]].score>ranking[order[1]].score?order[0]:'';
 if(choice&&frame)return anchoredPicks(frame,winner,state);
 if(!choice){
  let items=b.items.map(t=>t[0]);
  if(!isPinned(b)&&st.goal&&!items.includes(st.goal))items=[st.goal,...items.slice(0,5)];
  const single=frame?.layout==='shop'&&order.length===1&&!owned.has(order[0])?order[0]:'';
  const observed=winner||single;
  const shop=observed&&!DB.items[observed].s&&liveOffers;
  const wanted=shop?observed:native?'':nextPurchase(b,owned);
  const part=st.goal&&DB.items[st.goal].rec?.[0];
  const list=part||b.openers.map(t=>t[0]);
  const info=part?st.goal:list.length?'Старт':tr('Нет данных о старте','No opener data');
  const status=unavailable?'Нет кадра':autoPanel()?(st.autoHero&&!confirmed?'Герой? '+keys('W'):'● Авто'):native?keys('B'):'СБОРКА';
  const current=native&&!wanted?'':wanted?'<aside><span>'+(shop?'В лавке':'Собирать')+'</span>'+pic(wanted)+'<b>'+e(wanted)+'</b></aside>':'<aside>Сборка готова</aside>';
  const shopping=frame?.layout==='shop';
  const inline=shopping?shopDetails(frame,observed,state,winner):'';
  return {w:340,h:shopping?(frame.extra?205:174):current?136:103,shop:shopping,content:'<section class="'+(shopping?'withShop':'')+'"><header>'+icon(b.icon)+e(h.name)+'<small>'+(isPinned(b)?'★ ':'')+e(buildTitle(b))+'</small></header>'+current+'<main>'+items.map(n=>'<div class="'+(n===wanted?'goal':'')+'">'+pic(n)+(owned.has(n)?'<b>✓</b>':'')+'</div>').join('')+'</main>'+(shopping?inline:'<footer><strong>'+e(info)+'</strong>'+list.map(n=>pic(n)).join('')+'<span class="'+(autoPanel()?'running':'')+'">'+status+'</span></footer>')+'</section>'}
 }
 return {live:liveOffers,w:Math.max(1,offers.length)*255,h:74,content:'<div class="choices">'+offers.map(n=>'<article class="'+(winner===n?'win':'')+'">'+pic(n)+'<div><strong>'+e(n)+'</strong><small>'+(winner===n?'★ Лучшее · ':'')+e(ranking[n].why)+'</small></div><b>'+ranking[n].tier+'</b></article>').join('')+'</div>'}
}
function updatePanel(win,p){
 if(!win||win.closed)return;
 win.document.body.innerHTML=p.content;
 win.document.body.style.width=p.w+'px';
 win.document.body.style.transformOrigin='0 0';
 win.onresize=()=>win.document.body.style.transform='scale('+win.innerWidth/p.w+','+win.innerHeight/p.h+')';win.onresize()
}
async function miniToggle(){
 if(native){
  if(inGame&&st.auto){if(!st.showBuild){st.showBuild=true;persist()}else muteBuild=!muteBuild}
  else {st.showBuild=!st.showBuild;persist();toast(st.showBuild?tr('Сборка появится в матче ивента','Build enabled for the event'):tr('Окно сборки отключено','Build overlay off'))}
  render();return;
 }
 if(miniWin&&!miniWin.closed){const previous=miniWin;miniWin=null;mini=false;previous.close();render();return}
 const p=panelData();
 try{
   if(window.documentPictureInPicture)miniWin=await window.documentPictureInPicture.requestWindow({width:p.w,height:p.h});
 }catch{}
 if(!miniWin||miniWin.closed)miniWin=window.open('','build','popup,width='+p.w+',height='+p.h);
 if(!miniWin)return toast('Разрешите всплывающее окно в браузере');
 miniWin.document.title=tr('Сборка · Балаган','Build · Balagan');
 const style=miniWin.document.createElement(window.MINICSS?'style':'link');
 if(window.MINICSS)style.textContent=window.MINICSS;else{style.rel='stylesheet';style.href=new URL('mini.css',location.href).href}
 miniWin.document.head.append(style);mini=true;
 miniWin.addEventListener('pagehide',()=>{mini=false;miniWin=null;render()},{once:true});render()
}
function placed(key,panel){
 if(!panel)return null;
 const edit=arranging?tr('Перетащите','Drag')+'  ·  '+(moveKey||tr('Настройки','Settings')):'';
 return {...panel,key,place:st.positions?.[key],edit};
}
function shopBadge(anchor,grade,label){
 if(!anchor||!grade)return null;
 return {anchor,w:42,h:36,live:true,content:'<div class="sideGrade '+grade+'" title="'+e(label)+'">'+grade+'</div>'};
}
function refreshMini(){
 if(native){
  const active=inGame&&st.auto;
  const frame=active&&liveOffers&&!hiddenPicks&&layoutFrame;
  const shop=frame?.layout==='shop'?frame:null;
  const offerBadge=i=>{
   const name=shop?.limited?.[i]||(i===0&&shop?.extra);
   return name?shopBadge(shop.limitedBoxes?.[i]||(i===0&&shop.extraBox),ranking[name]?.tier,name):null;
  };
  const key=shop?'shop'+shop.columns:'souvenir';
  tell('panels',{
   tracker:placed('tracker',active&&(trackerVisible()||arranging)?trackerPanel():null),
   items:placed('items',active&&(hotBuild()||arranging)?panelData():null),
   picks:placed(key,frame&&offers.length?panelData(true):null),
   augment:shop&&shopBadge(shop.augmentBox,augmentGrade(shop.augment),spells[shop.augment]?.[1]),
   special:offerBadge(0),special2:offerBadge(1)
  });
 }
 else if(mini)updatePanel(miniWin,panelData())
}
function arrangePanels(){
 if(!inGame||!st.auto)return toast(tr('Перемещение доступно во время матча ивента','Move overlays during an event match'));
 arranging=!arranging;render();
}
function handleMatches(list,automatic=false){
 // Prefer aligned offers over unrelated inventory icons.
 let hits=list.filter(x=>ranking[x.n]);
 let row=[];
 for(const a of hits){
   const matches=hits.filter(z=>z.square===a.square&&Math.abs(z.y-a.y)<a.size*.65&&Math.abs(z.size-a.size)<a.size*.38);
   if(matches.length>row.length)row=matches;
 }
 if(row.length>=2)hits=row;
 if(hits.length<2||automatic&&row.length<2){
   if(automatic){if(offers.length&&Date.now()-lastShown>5200){offers=[];render()}return}
   offers=[];render();
   const message=hits.length?'Найден только один значок. Добавьте варианты вручную.':'Не удалось определить варианты. Выберите их вручную.';
   if(native)tell('error',{message});
   draft=hits.map(x=>x.n);
   if(!automatic)picker(true,hits[0]?(hits[0].square?'s':'i'):mode);
   return
 }
 hiddenPicks=false;offers=orderScreen(hits.slice(0,hits[0]?.square?3:4)).map(z=>z.n);
 mode=DB.items[offers[0]].s?'s':'i';lastShown=Date.now();
 if(!automatic)tab='main';
 closePop();render()
}
async function readShot(url,automatic=false){
 if(scanBusy)return;
 if(!automatic)liveOffers=false;
 const seq=scanningSeq;
 scanBusy=true;if(!automatic)render();
 try{
   const list=await detect(url,ranking);
   if(seq===scanningSeq)handleMatches(list,automatic);
 }catch(err){
   imageCache.delete(url);
   if(!automatic){offers=[];toast('Не удалось прочитать скриншот');if(native)tell('error',{message:'Не удалось прочитать скриншот'})}
 }finally{scanBusy=false;if(!automatic)render()}
}
window.receive=(type,payload)=>{
 switch(type){
 case 'boot':
   if(bootReceived||!native)break;
   bootReceived=true;
   monitors=payload.monitors||[];hotkeyErrors=payload.errors||[];
   try{restore(payload.state)}catch{st={...initial}}
   if(!monitors[st.monitor])st.monitor=-1;requestScan();startupCheck();
   if(st.buildName){const i=DB.heroes[st.hero].builds.findIndex(b=>b.name===st.buildName);if(i>=0)st.build=i}
   st.build=buildIndex(st.hero,st.build);
   render();
   if(hotkeyErrors.length)toast('Некоторые сочетания клавиш заняты. Проверьте настройки.');break;
 case 'arrange':arrangePanels();break;
 case 'moveKey':
   moveKey=payload;
   if(arranging||tab==='settings')render();
   break;
 case 'moved':
   if(panelKeys.includes(payload?.key)&&validPosition(payload)){
    st.positions={...st.positions,[payload.key]:{x:payload.x,y:payload.y}};
    persist();refreshMini();
   }
   break;
 case 'source':sourceReply(payload);break;
 case 'tracker':trackerToggle(true);break;
 case 'nextRelics':cycleRecipes();break;
 case 'live':handleLive(payload);break;
 case 'shot':readShot('data:image/jpeg;base64,'+payload.jpg,payload.auto);break;
 case 'toggle':miniToggle();break;
 case 'dismiss':hiddenPicks=true;break;
 case 'clear':removePicks();break;
 case 'keys':hotkeyErrors=payload||[];render();break;
 case 'screens':monitors=payload||[];if(tab==='settings')render();break;
 case 'notice':toast(payload);break;
 }
};
if(typeof window.onHelperMessage==='function')window.onHelperMessage(window.receive);
function toggleSet(list,n){return list.includes(n)?list.filter(x=>x!==n):[...list,n]}
function finish(){closePop();persist();render()}
function newRun(){relicPageNo=0;ignoredRelics.clear();seenRelics.clear();runs.clear();stopLive();st.owned=[];offers=[];draft=[];st.goal='';scanningSeq++}
document.addEventListener('click',ev=>{
 const el=ev.target.closest('button');if(!el)return;
 const {act:a,v}=el.dataset;
 switch(a){
 case 'tab':
   if(v==='settings'){if(tab==='settings')tab=previousTab;else {previousTab=tab;tab='settings'}}
   else tab=v;
   render();break;
 case 'language':st.lang=v;finish();break;
 case 'tracker':trackerToggle();break;
 case 'arrange':arrangePanels();break;
 case 'resetPositions':st.positions={};arranging=false;finish();toast(tr('Положение окон сброшено','Overlay positions reset'));break;
 case 'checkSite':checkSite();break;
 case 'trackAll':case 'autoClaim':case 'updates':
   st[a]=!st[a];relicPageNo=0;finish();if(a==='updates'&&st.updates)checkSite(false);break;
 case 'mini':miniToggle();break;
 case 'close':closePop();break;
 case 'clear':removePicks();break;
 case 'heroes':chooseHero();break;
 case 'hero':chooseCurrent(v);st.autoHero=false;confirmed='';finish();break;
 case 'builds':chooseBuild();break;
 case 'build':case 'pin':selectBuild(+v,a==='pin');break;
 case 'back':historyStack.pop();detail(historyStack.at(-1),true);break;
 case 'detail':detail(v);break;
 case 'aug':showAug();break;
 case 'info':showInfo();break;
 case 'choose':draft=offers.slice();picker(true);break;
 case 'browse':picker(false,v);break;
 case 'cat':picker(popup.dataset.pick==='compare',v);break;
 case 'apply':if(draft.length<2){$('.selection button:last-child').textContent=(popup.dataset.cat==='i'?tr('Нужно 2–4 товара','Choose 2–4 items'):tr('Нужно 2–3 варианта','Choose 2–3 options'));return}
   liveOffers=false;hiddenPicks=false;offers=draft.slice();mode=DB.items[offers[0]].s?'s':'i';lastShown=Date.now();finish();break;
 case 'take':
   st.owned=toggleSet(st.owned,v);
   if(st.owned.includes(v)&&DB.items[v].relic&&!st.claimed.includes(v))st.claimed.push(v);
   if(st.goal===v)st.goal='';if(offers.includes(v))offers=[];
   finish();break;
 case 'reset':dialog('Начать новый забег?','<p>Отметки «Уже взято» и цель сборки сбросятся. Прогресс достижения сохранится.</p>'+btn('confirm','Начать заново','primary'));break;
 case 'confirm':newRun();finish();break;
 case 'goal':st.goal=st.goal===v?'':v;finish();break;
 case 'claim':
   st.claimed=toggleSet(st.claimed,v);
   if(st.claimed.includes(v))ignoredRelics.delete(v);else ignoredRelics.add(v);
   finish();break;
 case 'hunt':st.hunt=!st.hunt;finish();break;
 case 'auto':st.auto=!st.auto;requestScan();finish();break;
 case 'autoHero':st.autoHero=!st.autoHero;confirmed=seenHero='';heroFrames=0;finish();break;
 case 'missing':missing=!missing;render();break;
 case 'heroFilter':onlyHero=!onlyHero;render();break;
 }
});
document.addEventListener('input',ev=>{if(ev.target.matches('main .search input')){query=ev.target.value;relicList()}});
document.addEventListener('change',ev=>{if(ev.target.matches('.prefs select')){st[ev.target.id]=Number(ev.target.value);if(ev.target.id==='corner'){
 st.positions={...st.positions};delete st.positions.items;delete st.positions.tracker;
}if(ev.target.id==='monitor')requestScan();persist();render()}});
popup.addEventListener('cancel',()=>{historyStack=[]});
popup.addEventListener('click',ev=>{if(ev.target===popup){const b=popup.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)closePop()}});
// First paint never waits for the host IPC round trip. The same view works
// in a normal browser, including if the desktop bridge is unavailable.
if(!native)try{restore(JSON.parse(localStorage.getItem('carnival1')))}catch{st={...initial}}
render();
initializing=false;
if(native){
 tell('ready');
 setTimeout(()=>{if(!bootReceived)tell('ready')},1200);
 setTimeout(()=>{if(!bootReceived)useOfflineMode()},6500);
}
