import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync('public/game.js','utf8');
const handlers=source.slice(source.indexOf("canvas.addEventListener('pointerdown'"),source.indexOf("document.addEventListener('mousemove'"));
for(const [name,button,ctrlKey,pointerType,expected] of [
 ['Right click',2,false,'mouse',['tame']],['Control click',0,true,'mouse',['tame']],
 ['Left click',0,false,'mouse',['attack']],['Middle',1,false,'mouse',[]],['Touch',0,false,'touch',[]]
]) test(name,()=>{
 const canvas=new EventTarget(),calls=[];
 runInNewContext(handlers,{canvas,document:{pointerLockElement:canvas},active:null,lookPointer:null,tame:()=>calls.push('tame'),swingSword:()=>calls.push('attack')});
 for(const type of ['pointerdown','contextmenu','click']){
   const e=Object.assign(new Event(type,{cancelable:true}),{button,ctrlKey,pointerType});
   canvas.dispatchEvent(e);
   if(type==='contextmenu')assert.ok(e.defaultPrevented);
 }
 assert.deepEqual(calls,expected);
});
