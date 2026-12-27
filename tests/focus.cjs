'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let now=1000,seq=0,refresh=0,rendered=0;const timers=new Map();
const box={x:0,y:0,width:1920,height:1080};
const frame={active:true,event:true,monitor:0,inventory:[]};
const st={auto:true,autoHero:false,showBuild:true,hero:'sniper',owned:[],monitor:-1};
const actions=[];
const env={native:true,bootReceived:true,st,Date:{now:()=>now},arranging:false,offers:[],hiddenPicks:false,
 seenRelics:new Set(),DB:{heroes:{sniper:{}},items:{}},trackBag:()=>false,orderScreen:a=>a,
 setTimeout:(fn,delay)=>{let id=++seq;timers.set(id,{fn,at:now+delay});return id},
 clearTimeout:id=>timers.delete(id),
 render:()=>{rendered++;actions.push('render')},refreshMini:()=>{refresh++;actions.push('refresh')},tell:()=>{},
};
vm.createContext(env);
vm.runInContext(fs.readFileSync(__dirname+'/../web/live.js','utf8'),env);
function observe(data,delta=200){now+=delta;env.handleLive(data)}
observe(frame);assert.equal(rendered,1);
// Unchanged game frame after a fast Alt+Tab: Windows may have hidden or
// lowered the mini-window even though the visual state hasn't changed.
for(let i=0;i<6;i++)observe(frame);
assert(refresh>0,'Stable confirmed event frames must periodically reconcile mini-windows');
let oldRefresh=refresh;
observe({active:false});assert.equal(actions.at(-1),'render');
for(let i=0;i<10;i++)observe({active:false});assert.equal(refresh,oldRefresh,'Never restore over another app');
for(let i=0;i<20;i++){observe(frame);assert.equal(actions.at(-1),'render');observe({active:false});assert.equal(actions.at(-1),'render')}
observe(frame);const expire=[...timers.values()].sort((a,b)=>b.at-a.at)[0];
expire.fn();assert.equal(actions.at(-1),'render');
assert.equal(vm.runInContext('inGame',env),false);
observe(frame);assert.equal(vm.runInContext('inGame',env),true);
console.log('Passed stable-frame reconciliation, repeated Alt+Tab, stale capture hide and recovery.');
