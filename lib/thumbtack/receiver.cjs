"use strict";
const { createHash, timingSafeEqual } = require("node:crypto");
const types = new Map([["negotiationcreatedv4","lead"],["negotiationcreated","lead"],["messagecreatedv4","message"],["messagecreated","message"]]);
const ident = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(v) ? v : null;
const label = (v,n=100) => typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}]/gu," ").trim().slice(0,n) : "";
function normalize(payload, expectedBusiness) {
  const eventType=label(payload?.eventType ?? payload?.type).toLowerCase();
  const kind=types.get(eventType);
  const d=payload?.data;
  if(!kind || !d || typeof d!=="object" || Array.isArray(d)) return { error:"unsupported_event" };
  const negotiationID=ident(d.negotiationID);
  const messageID=ident(d.messageID);
  const seenBusiness=ident(d.business?.businessID ?? d.businessID);
  if(!negotiationID || (kind==="message" && !messageID)) return {error:"missing_event_id"};
  if(seenBusiness && seenBusiness!==expectedBusiness) return {error:"wrong_business"};
  if(kind==="message") {
    const direction=label(d.from).toLowerCase();
    if(direction==="business" || direction==="pro") return {skip:true};
    if(direction!=="customer") return {error:"unknown_message_direction"};
  }
  const time=label(kind==="message" ? (d.sentAt ?? payload.time) : (d.createdAt ?? d.createTime ?? payload.time),50);
  const category=d.request?.category ?? d.category;
  const location=d.request?.location ?? d.customer?.location;
  const occurredAt=Number.isFinite(Date.parse(time)) ? new Date(time).toISOString() : null;
  const stableID=kind==="lead" ? negotiationID : messageID;
  return {key:`thumbtack:${expectedBusiness}:${kind}:${stableID}`, event:{
    provider:"thumbtack", kind, negotiationID, ...(messageID ? {messageID}:{}), occurredAt,
    ...(kind==="lead"?{category:label(category?.name), city:label(location?.city), state:label(location?.state,30)}:{})
  }};
}
function same(a,b) {
  if(typeof a!=="string" || a.length>256) return false;
  const hash=x=>createHash("sha256").update(x).digest();
  return timingSafeEqual(hash(a),hash(b));
}
function buildReceiver({secret,businessID,putIfAbsent}) {
  return async function receive(request) {
    if(request.method!=="POST") return Response.json({error:"method_not_allowed"},{status:405,headers:{Allow:"POST","Cache-Control":"no-store"}});
    const reply=(status,body)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
    if(typeof secret!=="string" || secret.length<32 || !ident(businessID) || typeof putIfAbsent!=="function") return reply(503,{error:"receiver_not_ready"});
    if(!same(request.headers.get("x-aoe-thumbtack-token"),secret)) return reply(401,{error:"unauthorized"});
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||"")) return reply(415,{error:"expected_json"});
    let payload;
    const reader=request.body?.getReader();
    if(!reader) return reply(400,{error:"invalid_json"});
    try {
      const chunks=[];let size=0;
      while(true) {
        const {done,value}=await reader.read();
        if(done) break;
        if((size+=value.byteLength)>131072){void reader.cancel().catch(()=>{});return reply(413,{error:"payload_too_large"});}
        chunks.push(Buffer.from(value));
      }
      payload=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch { return reply(400,{error:"invalid_json"}); }
    const mapped=normalize(payload,businessID);
    if(mapped.skip) return reply(200,{status:"ignored"});
    if(mapped.error) return reply(422,{error:mapped.error});
    try {
      const saved=await putIfAbsent(mapped.key,mapped.event);
      if(typeof saved!=="boolean") throw new Error("invalid_store_result");
      return reply(saved?202:200,{status:saved?"queued":"duplicate"});
    } catch { return reply(503,{error:"inbox_unavailable"}); }
  };
}
module.exports={buildReceiver, normalize};
