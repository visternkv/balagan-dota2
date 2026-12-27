'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const source=fs.readFileSync(__dirname+'/../portable/main.cjs','utf8');
const procs=[],emitted=[];let seq=0;const timers=new Map();
const env={windows:true,appDir:'app',path:require('node:path'),require:name=>({createInterface:({input})=>input}),game:0,
 spawn(){const p=new EventEmitter();p.stdout=new EventEmitter();p.stdin=new EventEmitter();p.stdin.end=()=>{p.ended=true};p.exitCode=null;p.kill=()=>{p.killed=true;p.exitCode=1;p.emit('close')};procs.push(p);return p},
 send:(cmd,res)=>emitted.push([cmd,res]),logStartup:()=>{},setTimeout:(fn,delay)=>{const id=++seq;timers.set(id,{fn,delay});return id},clearTimeout:id=>timers.delete(id)};
vm.createContext(env);vm.runInContext(source.slice(source.indexOf('let watcher=null'),source.indexOf('// Work entirely')),env);
function fire(delay){for(const [id,t] of [...timers])if(t.delay===delay){timers.delete(id);t.fn()}}
function frame(p,r){p.stdout.emit('line',JSON.stringify(r))}
env.watch(true,-1);assert.equal(procs.length,1);const first=procs[0];
frame(first,{active:true,event:true,monitor:0});assert([...timers.values()].some(t=>t.delay===12000));
frame(first,{active:false,monitor:-1});fire(12000);assert.equal(procs.length,1,'Inactive game must not restart watcher');
frame(first,{active:true,event:true,monitor:0});fire(12000);assert.equal(procs.length,2);assert(first.ended);assert.equal(emitted.at(-1)[1].failed,true);
fire(1800);assert(first.killed);
frame(first,{active:true,event:true,monitor:1});assert.equal(emitted.at(-1)[1].failed,true,'Ignore obsolete worker output');
frame(procs[1],{active:true,event:true,monitor:1});assert.equal(emitted.at(-1)[1].monitor,1);
env.watch(false,-1);fire(12000);assert.equal(procs.length,2,'Manual disable must cancel recovery');
console.log('Passed scanner stall restart, inactive/disabled guards and old-generation rejection.');
