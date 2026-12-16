export const directions = [-7,1,7,-1];
export const names = ['Fern Hollow','Honey Marsh','Moon Pools','Amber Keep','Cloud Summit'];
export function start(board) {
  return {pos:board.indexOf('S'), fruit:0, key:false, used:0, win:false};
}
export function slide(board,state,dir){
  if(state.win || !directions.includes(dir)) return state;
  let {pos,fruit,key,used}=state;
  for(;;){
    const next=pos+dir;
    if(next<0||next>=49||(Math.abs(dir)===1 && Math.floor(next/7)!==Math.floor(pos/7)))break;
    const tile=board[next];
    if(tile==='#'||(tile==='G'&&!key))break;
    pos=next;
    if(tile==='G') used|=4;
    if(tile==='K') key=true;
    if(tile==='A'||tile==='B') fruit|=tile==='A'?1:2;
    if(tile==='H' && fruit===3) return {pos,fruit,key,used,win:true};
    if(tile==='P'||tile==='Q'){
      pos=board.indexOf(tile==='P'?'Q':'P');used|=2;break;
    }
    if(tile==='M'){used|=1;break}
  }
  return pos===state.pos && fruit===state.fruit && key===state.key ? state : {pos,fruit,key,used,win:false};
}
export function solve(board,initial=start(board)){
  const queue=[[initial,'']], seen=new Set();
  for(let i=0;i<queue.length;i++){
    const [s,path]=queue[i];
    if(s.win)return {path,used:s.used};
    const code=s.pos*8+s.fruit*2+Number(s.key);
    if(seen.has(code))continue;
    seen.add(code);
    directions.forEach((dir,j)=>{
      const next=slide(board,s,dir);
      if(next!==s)queue.push([next,path+j]);
    });
  }
  return null;
}
export function award(world,id,moves,par){
  const stars=moves===par?3:moves<=par+3?2:1;
  const scores=world.glideStars||'';
  const best=Number(scores[id]||0);
  if(stars<=best)return {stars,coins:0};
  world.glideStars=scores.padEnd(id,'0').slice(0,id)+stars+scores.slice(id+1);
  const coins=Math.min(10000-world.coins,stars-best);
  world.coins+=coins;
  return {stars,coins};
}
