import {foods} from './world-data.mjs?v=85';
import {foodPower} from './garden-data.mjs?v=83';

// Each dish uses a pantry item plus a garden crop.
export const recipes = [
  [0,4,1,2,18],[0,2,1,4,19],[18,1,0,5,20],[19,1,1,5,21],
  [20,1,1,6,22],[21,1,0,8,23],[0,6,1,3,24],[24,1,0,4,25],
  [25,1,1,7,26],[26,1,0,9,27],[27,1,1,10,28],[28,1,0,14,29],
  [2,1,1,4,8],[7,1,0,5,3],[3,1,1,6,4],[8,1,0,8,9],
  [9,1,1,10,10],[4,1,0,10,5],[5,1,1,16,11],[10,1,0,16,12]
];
export function dish(stock,index) {
  if(!Number.isInteger(index)||!recipes[index]) throw Error('Unknown recipe.');
  const [a,n,b,m,out]=recipes[index];
  const ingredients=[[a,n],[b,m]];
  return {out,name:foods[out][0],trust:foodPower(out),ingredients,
    needs:ingredients.map(([id,q])=>foods[id][0]+' '+stock[id]+'/'+q).join(' · '),
    available:Math.min(1000-stock[out],Math.floor(stock[a]/n),Math.floor(stock[b]/m))};
}
export function cook(stock,index,quantity){
  const meal=dish(stock,index);
  if(!Number.isInteger(quantity)||quantity<1||quantity>meal.available) throw Error('Check ingredients and bag space.');
  for(const [id,q] of meal.ingredients) stock[id]-=q*quantity;
  stock[meal.out]+=quantity;
  return 'Cooked '+meal.name+' × '+quantity+'.';
}
