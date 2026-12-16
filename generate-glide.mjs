import {solve} from './public/glide.mjs';
import {writeFileSync} from 'node:fs';
let seed=850086;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const boards=[],unique=new Set();
for(const [region,extra] of ['','MMM','PQ','KGG','MMPQKGG'].entries()){
  const batch=[];
  for(let n=0;n<200000 && batch.length<200;n++){
    const tiles=('SABH'+extra+'#'.repeat(7+Math.floor(random()*8))).padEnd(49,'.').split('');
    for(let i=48;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [tiles[i],tiles[j]]=[tiles[j],tiles[i]];
    }
    const board=tiles.join('');
    const layout=board.replace(/[^#]/g,'.');
    if(unique.has(layout))continue;
    const result=solve(board);
    if(!result||result.path.length<3+region||result.used!==[0,1,2,4,7][region])continue;
    unique.add(layout);
    batch.push([board,result.path.length]);
  }
  if(batch.length!==200)throw Error('Insufficient boards in '+region+' '+batch.length);
  batch.sort((a,b)=>a[1]-b[1]);
  console.log(region,batch.length,batch[0][1],batch.at(-1)[1]);
  boards.push(...batch);
}
writeFileSync('public/glide-boards.mjs','export default [\n'+boards.map(b=>JSON.stringify(b)).join(',\n')+'\n];\n');
