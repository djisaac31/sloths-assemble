const {randomBytes}=require('node:crypto');
const hub='https://stormy-tropic-czw3.here.now';
const grants=new Map();
const ttl=12*3600*1000;
setInterval(()=>{for(const [key,g] of grants)if(g.until<Date.now())grants.delete(key)},60000).unref();

async function universe(req,res,path,{database,session,readBody,sendJson,allowedOrigin}) {
  const send=(code,data)=>sendJson(res,code,data);
  if(path==='/api/universe/connect'){
    if(req.method!=='POST'||!req.headers.origin||!allowedOrigin(req)||!session)return send(403,{error:'Sign in first.'});
    if(!database)return send(503,{error:'Cloud database unavailable.'});
    const token=randomBytes(32).toString('hex');
    grants.set(token,{id:session.userId,name:session.username,until:Date.now()+ttl});
    return send(200,{token,name:session.username});
  }
  if(req.headers.origin!==hub)return send(403,{error:'Wrong site.'});
  res.setHeader('Access-Control-Allow-Origin',hub);
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  const token=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  const grant=grants.get(token);
  if(!grant||grant.until<Date.now())return send(401,{error:'Reconnect your cloud account.'});
  if(path==='/api/universe/logout'&&req.method==='POST'){grants.delete(token);return send(200,{ok:true})}
  const slot=path.split('/').pop();
  if(!/^(stars|[1-9]|1[0-7])$/.test(slot))return send(400,{error:'Invalid slot.'});
  const key='universe:'+grant.id+':'+slot;
  const empty={revision:0,data:null};
  if(req.method==='GET')return send(200,{...await database.read(key,empty),name:grant.name});
  if(req.method!=='POST')return send(405,{error:'Invalid method.'});
  const body=await readBody(req,512000);
  if(!body||typeof body.data!=='object'||!body.data)return send(400,{error:'Invalid save.'});
  const revision=await database.update(key,empty,save=>{
    if(body.revision!==save.revision)return false;
    save.data=body.data;
    return ++save.revision;
  });
  return revision?send(200,{revision}):send(409,{error:'Another tab saved first. Reopen this game.'});
}
module.exports={universe,active(token){const g=grants.get(token);return g && g.until>Date.now()?g:null}};
