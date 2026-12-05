"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {parseEmailReference:parse,emailMatterKey:key}=require("../lib/thumbtack/email-reference.cjs");
const bidID="999900001234567891", business="900001000123456789";
const message=log=>`https://www.thumbtack.com/dispatcher/message?bid_id=${bidID}&bid_pk=${bidID}&bidPk=${bidID}&bid_log_id=${log}`;
const l=`https://www.thumbtack.com/bid/${bidID}?bidPk=${bidID}&ignored=synthetic`;
test("message-first and lead-first replay group by exact string ID",()=>{
 const lead=parse(`New lead <${l}>`,"lead"), first=parse(message("1000"),"message"), later=parse(message("1001"),"message");
 assert.deepEqual(lead,{kind:"lead",bidID,logID:null});
 assert.deepEqual(first,{kind:"message",bidID,logID:"1000"});
 for(const replay of [[first,lead,lead,first,later],[lead,first,lead,first,later]]){
  assert.equal(new Set(replay.map(e=>key(business,e))).size,1);
  assert.deepEqual([...new Set(replay.map(e=>e.logID).filter(Boolean))],["1000","1001"]);
 }
});
test("wrong origin, routes and conflicting IDs are not joined",()=>{
 assert.equal(parse(l.replace("www.thumbtack.com","www.thumbtack.com.example.org"),"lead"),null);
 assert.equal(parse(l.replace("www.thumbtack.com","user@www.thumbtack.com"),"lead"),null);
 assert.equal(parse(l.replace("https:","http:"),"lead"),null);
 assert.equal(parse(l+"&bidPk=123","lead"),null);
 assert.equal(parse(message("1000")+"&bid_pk=123","message"),null);
 assert.equal(parse(l+"\n"+l.replaceAll(bidID,"123"),"lead"),null);
 assert.equal(parse(message("1000")+"\n"+message("1001"),"message"),null);
 assert.equal(parse(message("1000"),"lead"),null);
});
test("cross-channel key requires a paired matching provider ID",()=>{
 const ref=parse(l,"lead");
 assert.equal(key(business,ref),`thumbtack:${business}:email-bid:${bidID}`);
 assert.equal(key(business,ref,"123"),key(business,ref));
 assert.equal(key(business,ref,bidID),`thumbtack:${business}:negotiation:${bidID}`);
});
