import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync('public/game.js','utf8');
const handlers=source.slice(source.indexOf('function isImmersive()'),source.indexOf('for (const button of document.querySelectorAll',source.indexOf('function isImmersive()')));
for(const mode of ['native','unsupported','rejected','webkit'])test('First person fullscreen '+mode,async()=>{
  const flags=new Set(), ids={};
  const byId=id=>ids[id]??=Object.assign(new EventTarget(),{setAttribute(){}});
  const viewport={clientWidth:1440,clientHeight:900,classList:{
    contains:k=>flags.has(k),add:k=>flags.add(k),remove:k=>flags.delete(k),
    toggle:k=>flags.has(k)?!flags.delete(k):!!flags.add(k)}};
  const document=new EventTarget(),window=new EventTarget();
  if(mode==='webkit'){
    document.webkitFullscreenEnabled=true;
    viewport.webkitRequestFullscreen=()=>{document.webkitFullscreenElement=viewport;document.dispatchEvent(new Event('webkitfullscreenchange'))};
    document.webkitExitFullscreen=()=>{document.webkitFullscreenElement=null;document.dispatchEvent(new Event('webkitfullscreenchange'))};
  }
  if(mode==='native')viewport.requestFullscreen=async()=>{document.fullscreenElement=viewport};
  if(mode==='rejected')viewport.requestFullscreen=async()=>{throw Error('blocked')};
  document.exitFullscreen=async()=>{document.fullscreenElement=null};
  const game={viewport,document,window,byId,canvas:{focus(){}},width:640,height:360,screenCenter:180,
    active:{level:0},grid:[[]],room:null,practice:null,binoculars:false,glide:{},sceneDialog:{},
    ctx:{createRadialGradient:()=>({addColorStop(){}})},createForestFloor:()=>({load(){}})};
  runInNewContext(handlers,game);
  byId('touchFull').dispatchEvent(new Event('click'));
  await new Promise(resolve=>setImmediate(resolve));
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(game.isImmersive());
  assert.equal(game.canvas.width,576);
  viewport.clientWidth=390;viewport.clientHeight=844;
  window.dispatchEvent(new Event('resize'));
  assert.equal(game.depths.length,166);
  viewport.clientWidth=844;viewport.clientHeight=390;
  window.dispatchEvent(new Event('resize'));
  assert.equal(game.depths.length,780);
  byId('screenTools').onclick({currentTarget:byId('screenTools')});
  assert.ok(flags.has('showTools'));
  await game.toggleScreen();
  assert.equal(game.canvas.width,640);
  assert.equal(flags.size,0);
  assert.equal(byId('screenTools').hidden,true);
});
