// Exercise the real host's shortcut, drag and layout handlers with synthetic
// screen and mouse input, including a secondary display left of the primary.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../portable/main.cjs','utf8');
const bindings=new Map(),commands=[];
let occupied=false,point={x:0,y:0},sender;
const box={x:-1920,y:-80,width:1920,height:1080};
const mock={
 screen:{getCursorScreenPoint:()=>point,getPrimaryDisplay:()=>({bounds:box})},
 globalShortcut:{
  register(key,fn){if(occupied&&key==='Alt+CapsLock')return false;bindings.set(key,fn);return true},
  unregister(key){bindings.delete(key)}
 },
 ipcMain:{on(event,fn){if(event==='panel-drag')sender=fn}},
 windows:true,displays:[{bounds:box}],game:0,st:{monitor:-1,scale:100,corner:0},
 send:(cmd,data)=>commands.push([cmd,data]),setTimeout,clearTimeout,local:s=>s
};
let sends=0,resizes=0;
const win={
 loaded:true,webContents:{send(){sends++}},setBounds(rect){resizes++;this.rect=rect},
 setPosition(x,y){Object.assign(this.rect,{x,y})},getBounds(){return {...this.rect}},
 showInactive(){this.visible=true;this.minimized=false},hide(){this.visible=false},isVisible(){return this.visible},
 isMinimized(){return !!this.minimized},isAlwaysOnTop(){return !!this.topmost},
 setAlwaysOnTop(v){this.topmost=v},moveTop(){this.zTop=true},
 setIgnoreMouseEvents(v){this.clickThrough=v}
};
Object.assign(mock,{items:win,tracker:{...win},picks:{...win}});
vm.runInNewContext(source.slice(source.indexOf('function panelBounds'),source.indexOf('function bind(){')),mock);
mock.bindMove(true);
assert.deepEqual([...bindings.keys()],['Alt+CapsLock']);
assert.equal(commands.at(-1)[1],'Alt + Caps Lock');
bindings.get('Alt+CapsLock')();
assert.equal(commands.at(-1)[0],'arrange');
mock.bindMove(false);
assert.equal(bindings.size,0);
occupied=true;mock.bindMove(true);
assert.deepEqual([...bindings.keys()],['Control+Alt+CapsLock']);
assert.equal(commands.at(-1)[1],'Ctrl + Alt + Caps Lock');
const p={key:'items',content:'test',w:340,h:205};
const act=phase=>sender({sender:win.webContents},phase);
mock.position(win,p);
mock.position(win,{...p});
assert.equal(sends,1);
assert.equal(resizes,1);
// Alt+Tab may change OS visibility/z-order independently of our cache.
for(let i=0;i<30;i++){
 win.topmost=false;win.zTop=false;win.visible=(i%2===0);win.minimized=(i%3===0);
 mock.position(win,{...p});
 assert(win.visible&&win.topmost&&win.zTop&&!win.minimized);
}
assert.equal(sends,1); // identical content is not resent
mock.position(win,{...p,content:'updated'});
assert.equal(sends,2);
assert.equal(resizes,1);
mock.position(win,null);
mock.position(win,{...p,content:'updated'});
assert.equal(sends,3);
assert.equal(resizes,2);
assert(win.visible);
assert(win.clickThrough);
act('start');assert(!win.drag);
mock.position(win,{...p,edit:'drag'});
assert(!win.clickThrough);
point={x:-160,y:60};act('start');
const at=win.getBounds();
point={x:-350,y:250};act('move');
assert.equal(win.rect.x,at.x-190);assert.equal(win.rect.y,at.y+190);
mock.position(win,{...p,edit:'drag'});
assert.equal(win.rect.x,at.x-190);
point={x:-3000,y:3000};act('end');
assert.equal(commands.at(-1)[0],'moved');
const saved=commands.at(-1)[1];
assert.equal(saved.x,0);assert.equal(saved.y,1);
mock.position(win,{...p,place:saved,h:136});
assert(win.clickThrough);
assert.equal(win.rect.x,box.x);assert.equal(win.rect.y,box.y+box.height-136);
mock.position(mock.picks,{...p,key:'shop4',w:1288,h:36,anchor:{x:.2,y:.1,w:.62,h:.04}});
assert.equal(mock.picks.rect.width,1190);
assert.equal(mock.picks.rect.x,-1536);
mock.position(win,null);assert(!win.visible);
console.log('Passed Alt+CapsLock, fallback, pointer lock, screen bounds, size changes and four-column anchoring.');
