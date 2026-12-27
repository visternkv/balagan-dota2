const {app,BrowserWindow,dialog,screen,globalShortcut,ipcMain}=require('electron');
const source=require('./source.cjs');
const fs=require('node:fs'),path=require('node:path');
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
app.disableHardwareAcceleration();
app.setName('Balagan Portable');
const dir=path.join(app.getPath('appData'),'BalaganHelper');
fs.mkdirSync(path.join(dir,'PortableProfile'),{recursive:true});
app.setPath('userData',path.join(dir,'PortableProfile'));
const settings=path.join(dir,'settings.json');
const appDir=__dirname;
const mainFile=path.join(appDir,'index.html');
const panelFile=path.join(appDir,'panel.html');
const title='Балаган 1.0.1 · Dota 2';
const windows=process.platform==='win32';
const sandbox={sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,preload:path.join(appDir,'preload.cjs')};
let main,items,picks,tracker,augment,special,special2,errors=[],displays=[],game=0,closeTimer,working=false,booting=true;
let st={monitor:-1};
function logStartup(message){
 try{fs.appendFileSync(path.join(dir,'portable.log'),new Date().toISOString()+' '+message+'\r\n')}catch{}
}
function monitorNames(){return displays.map((d,i)=>'Экран '+(i+1)+' · '+d.w+' × '+d.h)}
function send(cmd,v){if(main&&!main.isDestroyed())main.webContents.send('update',cmd,v)}
function setupWindow(options){
 const w=new BrowserWindow({backgroundColor:'#101019',webPreferences:sandbox,show:false,...options});
 w.removeMenu();
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 w.webContents.on('will-navigate',event=>event.preventDefault());
 w.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 return w;
}
async function helper(...args){
 const r=await run(path.join(appDir,'BalaganDisplay.exe'),args,{encoding:'buffer',maxBuffer:48*1024*1024,windowsHide:true,timeout:12000});
 return r.stdout;
}
async function screens(){
 if(windows){
  const v=JSON.parse((await helper('displays')).toString('utf8'));
  displays=v.monitors.map(r=>{
   const w=r.Max.X-r.Min.X,h=r.Max.Y-r.Min.Y;
   const ctr=screen.screenToDipPoint({x:Math.round((r.Min.X+r.Max.X)/2),y:Math.round((r.Min.Y+r.Max.Y)/2)});
   return {bounds:screen.getDisplayNearestPoint(ctr).bounds,w,h};
  });
  if(v.game>=0)game=v.game;
 }else{
  displays=screen.getAllDisplays().map(d=>({bounds:d.bounds,w:d.size.width,h:d.size.height}));
 }
}
let watcher=null,retryTimer,watchdog,watchScreen=-1,wanted=false;
function stopWatcher(){
 clearTimeout(retryTimer);clearTimeout(watchdog);
 const old=watcher;watcher=null;
 if(old){old.stdin.end();const kill=setTimeout(()=>{if(old.exitCode===null)old.kill()},1800);old.once('close',()=>clearTimeout(kill))}
}
function watch(enabled,monitor,force=false){
 if(!windows)return;
 wanted=enabled===true;
 monitor=Number.isInteger(monitor)?monitor:-1;
 if(wanted&&watcher&&monitor===watchScreen&&!force)return;
 stopWatcher();watchScreen=monitor;
 if(!wanted)return;
 const proc=spawn(path.join(appDir,'BalaganDisplay.exe'),['watch',String(monitor)],{windowsHide:true,stdio:['pipe','pipe','ignore']});
 watcher=proc;
 proc.stdin.on('error',()=>{});
 proc.on('error',()=>logStartup('Could not start auto scan'));
 const lines=require('node:readline').createInterface({input:proc.stdout,crlfDelay:Infinity});
 lines.on('line',line=>{
  if(watcher!==proc||line.length>65536)return;
  let res;
  try{res=JSON.parse(line)}catch{return}
  if(res.active&&res.monitor>=0)game=res.monitor;
  clearTimeout(watchdog);
  // The worker normally reports inactivity on focus loss. A stuck capture
  // while active should not leave the companion waiting forever.
  if(res.active)watchdog=setTimeout(()=>{
   if(watcher!==proc||!wanted)return;
   logStartup('Auto scan stalled; restarting worker');
   send('live',{active:false,failed:true});
   watch(true,watchScreen,true);
  },12000);
  send('live',res);
 });
 proc.on('close',()=>{
  if(watcher!==proc)return;
  clearTimeout(watchdog);watcher=null;send('live',{active:false,failed:true});
  if(wanted)retryTimer=setTimeout(()=>watch(true,watchScreen),5000);
 });
}
// Work entirely in display-independent coordinates, including monitors
// whose desktop origin is negative. Save the fraction of usable travel.
function panelBounds(){
 return (displays[st.monitor]||displays[game]||screen.getPrimaryDisplay()).bounds;
}
function clamp(n,lo,hi){return Math.max(lo,Math.min(hi,n))}
function dragPanel(win,phase){
 if(!win||!win.data?.edit||!win.isVisible())return;
 const point=screen.getCursorScreenPoint();
 if(phase==='start'){
   win.drag={point,box:panelBounds(),bounds:win.getBounds(),key:win.data.key};
   return;
 }
 const d=win.drag;
 if(!d||!['move','end'].includes(phase))return;
 const {bounds:b,box}=d,dx=Math.max(0,box.width-b.width),dy=Math.max(0,box.height-b.height);
 const x=clamp(b.x+point.x-d.point.x,box.x,box.x+dx);
 const y=clamp(b.y+point.y-d.point.y,box.y,box.y+dy);
 win.setPosition(x,y,false);
 win.lastBounds=null;
 if(phase==='end'){
   win.drag=null;
   const place={x:(x-box.x)/Math.max(1,dx),y:(y-box.y)/Math.max(1,dy)};
   win.data.place=place;
   send('moved',{key:d.key,...place});
 }
}
ipcMain.on('panel-drag',(event,phase)=>{
 const win=[items,picks,tracker].find(w=>w?.webContents===event.sender);
 if(win)dragPanel(win,phase);
});
function position(win,data){
 win.data=data;
 if(!win.loaded)return;
 if(!data){
  if(win.sent||win.isVisible()){win.setIgnoreMouseEvents(true);win.hide()}
  win.drag=null;win.sent=null;win.lastBounds=null;return;
 }
 if(win.drag&&data.edit&&win.drag.key===data.key)return;
 win.drag=null;
 if(typeof data.content!=='string'||data.w<36||data.w>1500||data.h<20||data.h>420)return;
 const box=panelBounds();
 let zoom=Math.min(Math.min(Math.max(st.scale||100,80),140)/100,(box.width-24)/data.w);
 if(win===tracker)zoom=Math.min(zoom,Math.max(.69,(box.width*.174-12)/data.w),box.height*.57/data.h);
 if(data.shop&&!(st.corner>=2))zoom=Math.min(zoom,Math.max(.7,(box.width*.182-18)/data.w));
 let w=Math.round(data.w*zoom),h=Math.round(data.h*zoom);
 let x=box.x+box.width-w-16,y=box.y+22;
 const a=data.anchor;
 if(win===tracker){
  x=st.corner%2===1?box.x+box.width-w-10:box.x+10;
  y=box.y+Math.round(box.height*.235);
 }else if(a&&a.x>=0&&a.y>=0&&a.w>0&&a.h>0&&a.x+a.w<=1.001&&a.y+a.h<=1){
  x=box.x+Math.round(a.x*box.width);y=box.y+Math.round(a.y*box.height);
  w=Math.round(a.w*box.width);h=Math.round(a.h*box.height);
 }else if(win===picks){
  x=box.x+Math.floor((box.width-w)/2);
  y=box.y+Math.max(6,Math.floor(box.height/10)-h);
  // Keep the overlay above the area searched for offers, even at 720p.
  if(items.data&&!(st.corner>=2)){
   const reserved=items.getBounds().width+26;
   const available=box.width-reserved-10;
   if(available>300&&w>available){w=available;h=Math.round(data.h*w/data.w)}
   if(available>300)x=st.corner===1?Math.max(box.x+reserved,box.x+Math.floor((box.width-w)/2)):Math.min(box.x+box.width-reserved-w,box.x+Math.floor((box.width-w)/2));
  }
 }else{
  if(st.corner%2===1)x=box.x+16;
  if(st.corner>=2)y=box.y+box.height-h-40;
 }
 if(data.place&&[data.place.x,data.place.y].every(Number.isFinite)){
  x=box.x+Math.round(clamp(data.place.x,0,1)*Math.max(0,box.width-w));
  y=box.y+Math.round(clamp(data.place.y,0,1)*Math.max(0,box.height-h));
 }
 const old=win.sent,rect=win.lastBounds;
 if(!old||!!old.edit!==!!data.edit)win.setIgnoreMouseEvents(!data.edit);
 if(!rect||x!==rect.x||y!==rect.y||w!==rect.width||h!==rect.height){
  win.lastBounds={x,y,width:w,height:h};
  win.setBounds(win.lastBounds);
 }
 if(!old||old.content!==data.content||old.w!==data.w||old.h!==data.h||old.edit!==data.edit){
  win.webContents.send('panel',data);
 }
 // The OS may lower a still-visible window without changing the data
 // or dimensions. Reconcile z-order even when cached content is identical.
 // Never activate the overlay or steal the game's keyboard focus.
 if(!win.isAlwaysOnTop())win.setAlwaysOnTop(true,'screen-saver');
 if(!old||!win.isVisible()||win.isMinimized())win.showInactive();
 win.moveTop();
 win.sent=data;
}
function showPicks(data,delay=16000){
 clearTimeout(closeTimer);
 position(picks,data);
 if(data&&!data.live&&!data.edit)closeTimer=setTimeout(()=>{position(picks,null);bindMove(!!(items.data||tracker.data));send('dismiss')},delay);
}
function errorNote(){
 const k=st.control?'Ctrl + Alt + W':'Alt + W';
 showPicks({content:'<div class="choices"><article><strong>'+local('Не удалось сравнить. '+k+' — своя сборка.','Could not compare. '+k+' — custom build.')+'</strong></article></div>',w:486,h:74},4700);
}
async function scan(){
 if(working||!windows||booting)return;
 working=true;
 try{
  if(main.isFocused()){
    main.minimize();
    await new Promise(resolve=>setTimeout(resolve,440));
  }
  const frame=await helper('scan',String(st.monitor??-1),String(game));
  if(frame.length<4){errorNote();return}
  if(st.monitor<0&&frame[0]!==game){game=frame[0];if(items.data)position(items,items.data)}
  send('shot',{auto:false,jpg:frame.subarray(1).toString('base64')});
 }catch{errorNote()}
 finally{working=false}
}
function showMain(){if(main?.isMinimized())main.restore();main?.show();main?.focus()}
// Reserve Alt+CapsLock only while an overlay is visible.
let moveShortcut='',moveRequested=false,lastPress=0;
function bindMove(active){
 if(!windows||active===moveRequested)return;
 moveRequested=active;
 if(moveShortcut)globalShortcut.unregister(moveShortcut);
 moveShortcut='';
 if(!active)return;
 for(const key of ['Alt+CapsLock','Control+Alt+CapsLock']){
   if(globalShortcut.register(key,()=>{
    const now=Date.now(),elapsed=now-lastPress;lastPress=now;
    if(elapsed>=250)send('arrange');
   })){moveShortcut=key;break}
 }
 send('moveKey',moveShortcut.replace('Control','Ctrl').replace('CapsLock','Caps Lock').replaceAll('+',' + '));
 if(!moveShortcut)send('notice',local('Клавиши перемещения заняты. Откройте настройки.','Move shortcuts are in use. Open Settings.'));
}
function bind(){
 globalShortcut.unregisterAll();errors=[];moveShortcut='';moveRequested=false;
 if(!windows)return;
 const prefix=st.control?'Control+Alt+':'Alt+';
 const actions={B:()=>{screens().catch(()=>{}).finally(()=>send('toggle'))},V:()=>send('tracker'),N:()=>send('nextRelics'),X:()=>{showPicks(null);position(augment,null);position(special,null);position(special2,null);send('clear')},W:showMain};
 for(const [key,callback] of Object.entries(actions)){
   if(!globalShortcut.register(prefix+key,callback))errors.push(prefix+key);
 }
}
function panel(transparent=false){
 const win=setupWindow({width:340,height:103,transparent,backgroundColor:transparent?'#00000000':'#101019',frame:false,focusable:false,resizable:false,movable:false,minimizable:false,maximizable:false,skipTaskbar:true,alwaysOnTop:true,hasShadow:false});
 win.setIgnoreMouseEvents(true);
 win.setAlwaysOnTop(true,'screen-saver');
 let retry=null;
 const load=()=>win.loadFile(panelFile).catch(()=>send('notice',local('Не удалось загрузить мини-окно','Could not load overlay')));
 win.webContents.on('render-process-gone',(_,details)=>{
  win.loaded=false;win.sent=null;win.lastBounds=null;win.data=null;
  win.setIgnoreMouseEvents(true);win.hide();
  logStartup('Overlay renderer stopped ('+details.reason+')');
  clearTimeout(retry);retry=setTimeout(()=>{if(!win.isDestroyed())load()},2000);
 });
 win.once('closed',()=>clearTimeout(retry));
 load();
 return win;
}
ipcMain.on('panel-ready',event=>{
 for(const win of [items,picks,tracker,augment,special,special2])if(win?.webContents===event.sender){
  win.loaded=true;win.sent=null;win.lastBounds=null;position(win,win.data);
 }
});
function local(ru,en){return st.lang==='en'?en:ru}
function titleForLanguage(){main.setTitle(local(title,'Balagan 1.0.1 · Dota 2'))}
function save(data){
 if(!data||typeof data.hero!=='string'||!Array.isArray(data.claimed))return;
 const changed=st.control!==data.control,langChanged=st.lang!==data.lang;
 st=data;if(langChanged)titleForLanguage();
 if(changed){bind();send('keys',errors)}
 try{
  fs.writeFileSync(settings+'.portable.tmp',JSON.stringify(data),'utf8');
  fs.renameSync(settings+'.portable.tmp',settings);
 }catch{send('notice',local('Не удалось сохранить настройки','Could not save settings'))}
}
ipcMain.on('helper',(event,raw)=>{
 if(!main||event.sender!==main.webContents||typeof raw!=='string'||raw.length>600000)return;
 let m;
 try{m=JSON.parse(raw)}catch{return}
 switch(m.type){
 case 'ready':
  if(booting)logStartup('Main UI rendered');
  booting=false;
  send('boot',{state:st,monitors:monitorNames(),errors});
  main.show();break;
 case 'source':
  if(Number.isSafeInteger(m.id))source.request(m.page).then(html=>send('source',{id:m.id,html})).catch(err=>send('source',{id:m.id,error:err.message}));
  break;

 case 'watch':watch(m.enabled,m.monitor);break;
 case 'save':save(m.state);break;
 case 'panels':position(items,m.items);position(tracker,m.tracker);showPicks(m.picks);position(augment,m.augment);position(special,m.special);position(special2,m.special2);bindMove(!!(m.items||m.picks||m.tracker));break;

 case 'error':setTimeout(errorNote,120);break;
 }
});
function fail(reason){
 logStartup('Startup error: '+reason);
 dialog.showErrorBox(title,'Не удалось открыть помощник. '+reason);
 app.quit();
}
async function start(){
 logStartup('Balagan 1.0.1 Full starting');
 try{const data=JSON.parse(fs.readFileSync(settings,'utf8'));if(data&&data.hero)st=data}catch{}
 const {width,height}=screen.getPrimaryDisplay().workAreaSize;
 main=setupWindow({title,width:Math.min(1190,width),height:Math.min(900,height),minWidth:600,minHeight:420,icon:path.join(appDir,'balagan.ico')});
 titleForLanguage();
 main.on('closed',()=>app.quit());
 main.on('page-title-updated',e=>e.preventDefault());
 main.webContents.on('render-process-gone',(_,d)=>fail('Сбой интерфейса ('+d.reason+').'));
 main.once('ready-to-show',()=>main.show());
 items=panel();picks=panel(true);tracker=panel();augment=panel();special=panel();special2=panel();
 displays=screen.getAllDisplays().map(d=>({bounds:d.bounds,w:d.size.width,h:d.size.height}));
 // A slow display lookup must never delay the main window.
 screens().then(()=>{if(!booting)send('screens',monitorNames())}).catch(()=>logStartup('Using system display list'));
 bind();
 await main.loadFile(mainFile);

 setTimeout(()=>{if(booting)logStartup('The UI did not confirm startup')},10000);
}
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',showMain);
 app.whenReady().then(start).catch(err=>fail(err.message));
 app.on('will-quit',()=>{wanted=false;stopWatcher();globalShortcut.unregisterAll()});
}
