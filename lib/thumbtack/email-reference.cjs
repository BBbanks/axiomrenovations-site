"use strict";
// Only accept decoded text/plain from a provider notification whose sender
// authentication and notification kind were verified at the Gmail boundary.
const numericID = x => typeof x === "string" && /^[0-9]{1,32}$/.test(x);
function parseEmailReference(text, kind) {
  if (typeof text !== "string" || text.length > 262144 || !["lead","message"].includes(kind)) return null;
  let found = null;
  for (const match of text.matchAll(/https:\/\/[^\s<>"']+/gi)) {
    let url;
    try { url = new URL(match[0]); } catch { continue; }
    if (url.origin !== "https://www.thumbtack.com" || url.username || url.password) continue;
    const lead = /^\/bid\/([0-9]{1,32})$/.exec(url.pathname);
    if (kind === "lead" ? !lead : url.pathname !== "/dispatcher/message") continue;
    const refs = ["bidPk","bid_pk","bid_id"].flatMap(k=>url.searchParams.getAll(k));
    const bidID = kind === "lead" ? lead[1] : refs[0];
    if (!numericID(bidID) || !refs.length || refs.some(id=>id!==bidID)) return null;
    const logs = kind === "message" ? url.searchParams.getAll("bid_log_id") : [];
    const logID = logs[0] ?? null;
    if (logs.length && (!numericID(logID) || logs.some(id=>id!==logID))) return null;
    if (found && (found.bidID !== bidID || found.logID !== logID)) return null;
    found={kind,bidID,logID};
  }
  return found;
}
// Do not pass a paired ID based on resemblance alone: it needs matching
// authenticated email and first-party webhook evidence for this lead.
function emailMatterKey(businessID,reference,pairedNegotiationID) {
  if (!numericID(businessID) || !numericID(reference?.bidID)) return null;
  const scope=pairedNegotiationID===reference.bidID?"negotiation":"email-bid";
  return `thumbtack:${businessID}:${scope}:${reference.bidID}`;
}
module.exports={parseEmailReference,emailMatterKey};
