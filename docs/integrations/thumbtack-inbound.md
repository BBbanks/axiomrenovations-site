# Thumbtack self-serve intake, staging only

This is separate from the older Partner API application and does not change account visibility, lead charges, outbound replies, or the production Operating Board. Do not enable against live Thumbtack until the following gates pass.

1. Confirm **Manage Webhooks** in Axiom's signed-in Thumbtack Pro account and record the exact event names/envelope and business identifier from a first-party test delivery or published schema. Current tests include the Pro lead response’s request category/location and createdAt fields, but use synthetic envelopes and are not proof of account delivery.
2. Use a private, Axiom-controlled, TLS Redis REST inbox for the preview; no production database or existing dashboard credentials. Set the four secret/config variables listed below in the preview environment. Preview protection must still allow requests to reach the route with its dedicated authentication; do not disable project-wide protection.
3. Send a synthetic lead and customer message to the deployed preview, repeat both, repeat with bad authentication and confirm exactly two entries. Confirm service errors result in 503 and no request bodies are printed. Storage keeps minimal normalized details for 14 days, not names, addresses, phone numbers, message bodies, or attachments.
4. Confirm the board import and review mechanism separately. This route is only ingress: nothing consumes the inbox or writes Operating Board entries yet. Use provider + business + negotiation as the matter key, and provider message ID only for message deduplication. Never overwrite an existing Contacted status from a replayed lead. Before activation, exercise a lead seen from both Gmail and webhook: expect one canonical board row, one alert, and an already Contacted stage unchanged after a replay. Do not guess identity when Gmail does not expose a matching lead reference.
5. Authorize activation of only lead and inbound-message events to the approved private destination after the above checks. Test using a provider-supplied test event if available; do not generate a billable consumer lead. Check the first genuine receipt, inbox record, AOE alert and board update before calling the integration live.

Preview configuration:
- `AOE_THUMBTACK_INBOUND_ENABLED=true` (omit until ready)
- `AOE_THUMBTACK_WEBHOOK_TOKEN` (random per account; send as the `X-AOE-Thumbtack-Token` custom header)
- `AOE_THUMBTACK_BUSINESS_ID`
- `AOE_THUMBTACK_INBOX_REDIS_URL` and `AOE_THUMBTACK_INBOX_REDIS_TOKEN` (preview inbox only)

The staging mail-reference helper accepts the decoded plain-text MIME part of an authenticated provider notice with a verified notification kind. It never opens links. Lead mail uses `/bid/{id}` and `bidPk`; message mail uses `/dispatcher/message` with matching bid aliases and an optional `bid_log_id`. The synthetic replay covers message-first and lead-first. Do not unify the namespaces until a paired provider observation proves the matching ID; do not assume the mail log ID equals the webhook message ID.

Run `node --test test/thumbtack-*.test.cjs`. To stop receiving, pause the webhook in Thumbtack, unset the enable flag, and rotate the receiver secret. Do not remove or change other lead settings.

Provider docs: https://developers.thumbtack.com/docs/pro-integrations/self-serve-webhooks
