import {start,slide,solve,award,directions,names} from './glide.mjs';
import boards from './glide-boards.mjs';
const icons={A:'🍓',B:'🍊',M:'🍯',P:'🌀',Q:'🌀',H:'⛺',K:'🔑',G:'🔒','#':'🌲'};
const legends=['','Honey stops you.','Blue pools teleport you to the other pool and stop you.','Collect the key to open both gates.'];
const arrows=['↑','→','↓','←'];
const keys=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'];
export function mountGlide(dialog,getWorld,onAward){
  const el=id=>dialog.querySelector('#glide'+id);
  const area=el('Area'),level=el('Level'),grid=el('Grid'),note=el('Note');
  names.forEach((name,i)=>area.add(new Option(name,i)));
  let id,board,par,state,history,world;
  const cells=Array.from({length:49},()=>grid.appendChild(document.createElement('span')));
  const score=i=>Number(world.glideStars?.[i]||0);
  const label=i=>'#'+(i+1)+'  '+('★'.repeat(score(i))||'·')+'  / '+boards[i][1]+' moves';
  function draw(){
    cells.forEach((cell,i)=>{
      const tile=board[i];
      const gone=(tile==='A' && state.fruit&1)||(tile==='B' && state.fruit&2)||(state.key && 'KG'.includes(tile));
      cell.dataset.tile=gone?'.':tile;
      cell.textContent=i===state.pos?'🦥':gone?'':icons[tile]||'';
      cell.classList.toggle('here',i===state.pos);
    });
    el('Stats').textContent=history.length+' moves · Best possible '+par+' · Fruit '+((state.fruit&1)+(state.fruit>>1))+'/2'+(state.key?' · 🔑':'');
    el('Back').disabled=id===0;
    el('Next').disabled=id===999;
    el('Undo').disabled=!history.length||state.win;
    el('Hint').disabled=state.win;
    el('Total').textContent=(world.glideStars||'').replace(/0/g,'').length+' / 1,000 cleared';
  }
  function load(i){
    id=i;
    const region=Math.floor(i/200);
    area.value=region;
    dialog.dataset.area=region;
    level.replaceChildren(...Array.from({length:200},(_,j)=>{
      const k=region*200+j;
      return new Option(label(k),k);
    }));
    level.value=i;
    [board,par]=boards[i];
    state=start(board);
    history=[];
    note.textContent='Slide until a tree or edge stops you.';
    el('Rules').textContent='Get both fruits, then cross camp ⛺. '+(region===4?legends.slice(1).join(' '):legends[region]);
    draw();
  }
  function move(d){
    if(state.win)return;
    const next=slide(board,state,directions[d]);
    if(next===state){note.textContent='Blocked. Try another direction.';return}
    history.push(state);
    state=next;
    note.textContent='';
    if(state.win){
      const {stars,coins}=award(world,id,history.length,par);
      level.selectedOptions[0].textContent=label(id);
      note.textContent='★'.repeat(stars)+'  Home! '+(coins?'+'+coins+' coins':'Try another trail');
      onAward();
    }
    draw();
  }
  function unfinished(offset){
    for(let n=0;n<1000;n++){
      const i=(offset+n)%1000;
      if(!score(i))return i;
    }
    return offset%1000;
  }
  area.onchange=()=>load(Number(area.value)*200);
  level.onchange=()=>load(Number(level.value));
  el('Next').onclick=()=>load(id+1);
  el('Back').onclick=()=>load(id-1);
  el('Skip').onclick=()=>load(unfinished(id+1));
  el('Reset').onclick=()=>load(id);
  el('Undo').onclick=()=>{state=history.pop();note.textContent='';draw()};
  el('Close').onclick=()=>dialog.close();
  el('Hint').onclick=()=>{
    const result=solve(board,state);
    note.textContent=result?'Try '+arrows[result.path[0]]+' · '+result.path.length+' moves left':'Dead end! Undo or restart.';
  };
  dialog.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>move(+b.dataset.dir));
  dialog.onkeydown=e=>{
    if(e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||e.altKey)return;
    const d=keys.indexOf(e.key);
    if(d>=0){e.preventDefault();if(!e.repeat)move(d)}
  };
  let touch;
  grid.onpointerdown=e=>{touch=[e.clientX,e.clientY];grid.setPointerCapture(e.pointerId)};
  grid.onpointerup=e=>{
    if(!touch)return;
    const x=e.clientX-touch[0],y=e.clientY-touch[1];
    touch=null;
    if(Math.max(Math.abs(x),Math.abs(y))>18)move(Math.abs(x)>Math.abs(y)?(x>0?1:3):(y>0?2:0));
  };
  grid.onpointercancel=()=>{touch=null};
  return ()=>{
    world=getWorld();
    load(unfinished(0));
    dialog.showModal();
    el('Close').focus();
  };
}
