const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildReceiver}=require("../lib/thumbtack/receiver.cjs");
const s="synthetic-secret-not-for-production-0123456789";
const id="468046965846925323";
const data={negotiationID:"519153480500518912",business:{businessID:id},category:{name:"Brick Staining"},customer:{displayName:"Synthetic Person",location:{city:"Bonita Springs",state:"FL",street:"Synthetic Street"}},createTime:"2026-12-05T00:00:00Z"};
const lead={type:"NegotiationCreatedV4",data};
const msg={eventType:"MessageCreatedV4",data:{messageID:"519153481515696128",negotiationID:data.negotiationID,from:"Customer",text:"Synthetic private message",sentAt:data.createTime}};
function req(payload=lead, token=s, method="POST"){
 return new Request("https://aoe.invalid/receiver",{method,headers:{"content-type":"application/json","x-aoe-thumbtack-token":token},...(method==="POST"?{body:typeof payload==="string"?payload:JSON.stringify(payload)}:{})});
}
test("fail closed; reject wrong secret and wrong method",async()=>{
 assert.equal((await buildReceiver({})(req())).status,503);
 const handle=buildReceiver({secret:s,businessID:id,putIfAbsent:async()=>assert.fail()});
 assert.equal((await handle(req(lead,"wrong"))).status,401);
 assert.equal((await handle(req(lead,s,"GET"))).status,405);
});
test("duplicate leads & messages use separate stable keys; minimal retained data",async()=>{
 const store=new Map();
 const handle=buildReceiver({secret:s,businessID:id,putIfAbsent:async(k,v)=>{if(store.has(k))return false;store.set(k,v);return true;}});
 for(const e of [lead,msg]){
  assert.equal((await handle(req(e))).status,202);
  assert.equal((await handle(req(e))).status,200);
 }
 assert.equal(store.size,2);
 assert.equal([...store.values()][0].category,"Brick Staining");
 assert.doesNotMatch(JSON.stringify([...store.values()]),/Synthetic/);
});
test("wrong account, malformed/oversize input, unexpected event and own messages",async()=>{
 const handle=buildReceiver({secret:s,businessID:id,putIfAbsent:async()=>assert.fail()});
 assert.equal((await handle(req({...lead,data:{...data,business:{businessID:"wrong"}}}))).status,422);
 assert.equal((await handle(req("not-json"))).status,400);
 assert.equal((await handle(req("x".repeat(131073)))).status,413);
 assert.equal((await handle(req({type:"ReviewCreated",data}))).status,422);
 assert.equal((await handle(req({...msg,data:{...msg.data,from:"Business"}}))).status,200);
});
test("store failure produces retryable status without revealing error",async()=>{
 const handle=buildReceiver({secret:s,businessID:id,putIfAbsent:async()=>{throw Error("internal details");}});
 const result=await handle(req());
 assert.equal(result.status,503);
 assert.equal((await result.json()).error,"inbox_unavailable");
});
test("staging entry refuses events unless enabled and uses atomic expiring store",async()=>{
 const {makeHandler} = require("../api/thumbtack/inbound.js");
 const env={AOE_THUMBTACK_WEBHOOK_TOKEN:s,AOE_THUMBTACK_BUSINESS_ID:id,AOE_THUMBTACK_INBOX_REDIS_URL:"https://redis.invalid",AOE_THUMBTACK_INBOX_REDIS_TOKEN:"synthetic"};
 const keys=new Set();
 const send=async (handler)=>{
  const result={statusCode:0};
  const res={setHeader(){},status(code){result.statusCode=code;return this;},json(body){result.body=body;return result;}};
  return handler({method:"POST",headers:{"content-type":"application/json","x-aoe-thumbtack-token":s},body:lead},res);
 };
 const fake=async (url,opts)=>{
  assert.equal(url.hostname,"redis.invalid");
  assert.equal(opts.redirect,"error");
  const [op,key,entry,nx,ex,ttl]=JSON.parse(opts.body);
  assert.equal(op,"SET");assert.equal(nx,"NX");assert.equal(ex,"EX");assert.equal(ttl,1209600);
  assert.doesNotMatch(entry,/Synthetic/);
  if(keys.has(key)) return Response.json({result:null});
  keys.add(key);
  return Response.json({result:"OK"});
 };
 assert.equal((await send(makeHandler(env,fake))).statusCode,503);
 const handler=makeHandler({...env,AOE_THUMBTACK_INBOUND_ENABLED:"true"},fake);
 assert.equal((await send(handler)).statusCode,202);
 assert.equal((await send(handler)).statusCode,200);
 assert.equal(keys.size,1);
});

test("companion Pro lead response fields survive normalization",async()=>{
 const e={type:"NegotiationCreatedV4",data:{
  negotiationID:data.negotiationID,
  business:{businessID:id},
  customer:{firstName:"Synthetic"},
  createdAt:"2026-12-04T20:00:00-05:00",
  request:{category:{name:"Brick Staining"},location:{city:"Bonita Springs",state:"FL",street:"Synthetic Street"},description:"Synthetic description"},
 }};
 const handle=buildReceiver({secret:s,businessID:id,putIfAbsent:async(k,v)=>{
  assert.equal(v.category,"Brick Staining");assert.equal(v.city,"Bonita Springs");
  assert.equal(v.state,"FL");assert.equal(v.occurredAt,"2026-12-05T01:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(v),/Synthetic/);
  return true;
 }});
 assert.equal((await handle(req(e))).status,202);
 assert.equal((await handle(req({...msg,data:{...msg.data,from:undefined}}))).status,422);
});
