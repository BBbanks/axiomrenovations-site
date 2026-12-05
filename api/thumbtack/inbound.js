"use strict";
const { Readable } = require("node:stream");
const { buildReceiver } = require("../../lib/thumbtack/receiver.cjs");

const retention = 14 * 24 * 60 * 60;

function makeStore(url, token, request = fetch) {
  if (!url || !token) return undefined;
  let target;
  try { target = new URL(url); } catch { return undefined; }
  if (target.protocol !== "https:" || target.username || target.password ||
      target.search || target.hash || target.pathname !== "/") return undefined;
  return async (key, entry) => {
    const response = await request(target, {
      method: "POST", redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["SET", `aoe-inbox:v1:${key}`, JSON.stringify(entry), "NX", "EX", retention]),
      signal: AbortSignal.timeout(2500)
    });
    if (!response.ok) throw Error("inbox_http_error");
    const body = await response.json();
    if (body.result === "OK") return true;
    if (body.result === null && !body.error) return false;
    throw Error("inbox_write_error");
  };
}

function makeHandler(env = process.env, request = fetch) {
  const handler = buildReceiver({
    secret: env.AOE_THUMBTACK_WEBHOOK_TOKEN,
    businessID: env.AOE_THUMBTACK_BUSINESS_ID,
    putIfAbsent: makeStore(env.AOE_THUMBTACK_INBOX_REDIS_URL, env.AOE_THUMBTACK_INBOX_REDIS_TOKEN, request)
  });
  return async function inbound(req,res) {
    // An unconfigured or deliberately disabled deployment never accepts leads.
    if (env.AOE_THUMBTACK_INBOUND_ENABLED !== "true") {
      res.setHeader("Cache-Control","no-store");
      return res.status(503).json({error:"receiver_not_ready"});
    }
    const headers = new Headers();
    for (const [key,value] of Object.entries(req.headers)) if (typeof value==="string") headers.set(key,value);
    let opts = { method:req.method, headers };
    if (req.method==="POST") {
      opts = {...opts,duplex:"half",
        body:req.body === undefined ? Readable.toWeb(req)
          : (Buffer.isBuffer(req.body) || typeof req.body==="string" ? req.body : JSON.stringify(req.body))};
    }
    const result=await handler(new Request("https://aoe.invalid/inbound",opts));
    result.headers.forEach((value,key)=>res.setHeader(key,value));
    return res.status(result.status).json(await result.json());
  };
}
module.exports = makeHandler();
module.exports.makeHandler = makeHandler;
module.exports.makeStore = makeStore;
