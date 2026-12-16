import test from 'node:test';
import assert from 'node:assert/strict';
import boards from './public/glide-boards.mjs';
import {solve,start,slide,directions,award} from './public/glide.mjs';
assert.equal(boards.length,1000);
assert.equal(new Set(boards.map(([b])=>b.replace(/[^#]/g,'.'))).size,1000);
boards.forEach(([board,par],i)=>test('Glide '+(i+1),()=>{
  assert.equal(board.length,49);
  const {path}=solve(board);
  assert.equal(path.length,par);
  let s=start(board);
  for(const d of path)s=slide(board,s,directions[d]);
  assert.ok(s.win);
  assert.equal(s.fruit,3);
  assert.equal(board[s.pos],'H');
  assert.equal(s.used,[0,1,2,4,7][Math.floor(i/200)]);
  const w={coins:0};
  award(w,i,par+5,par);
  assert.equal(w.coins,1);
  award(w,i,par,par);
  assert.equal(w.coins,3);
  assert.equal(award(JSON.parse(JSON.stringify(w)),i,par,par).coins,0);
}));
test('Full album and coin limit',()=>{
  const world={coins:9999};
  for(let i=999;i>=0;i--)award(world,i,3,3);
  assert.equal(world.glideStars,'3'.repeat(1000));
  assert.equal(world.coins,10000);
});
