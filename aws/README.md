# Passport and monitoring on AWS

**What the shopper gets** — Show a store associate the two frames worth bringing out. The default QR carries the choices directly. The optional cloud QR lets the shopper stop new lookups before the seven days are up. The [try-on](../dist/picks.js) still runs on the device. A cloud outage leaves the camera, local comparison, standard QR and staff preview usable once the app assets are available.

## Try it in two sessions

1. On the [hosted demo](https://refit-vision-hack.vercel.app/#picks), select **Try on a model**. Shortlist two different frames using **+**. No monitoring request is sent by default.
2. Select **Take to store**, review the order and choose **Create store QR**. **Staff preview** reads this standard version even if you later create a cloud link.
3. Choose **Create cloud link**. Scan the new code on a connected phone or use **Copy link** in a separate browser. Check the goal, preferred fit, budget and both frame IDs. The shopper's nickname stays on their screen.
4. In the original tab select **Revoke link**, confirm, then reload the second device. It should show **Cloud link unavailable**. Already opened views and copies cannot be recalled. The original tab now displays the standard QR again.
5. To exercise the independent timing path, tick **Share counts & timing only** before the next batch. Watch for **Summary sent**. Leave it unchecked when sharing is unnecessary.

The revocation code lives only in the opening page's memory. Revoke before closing or refreshing it. Losing that page leaves the cloud link valid until server expiry. Editing, deleting or remembering a local profile does not modify a previously shared link. Each link is a snapshot. Treat both formats as readable by anyone holding them. Staff still verify product references, fit and stock.

## What crosses the network

The hosted client calls [one same-origin proxy](../api/passport.mjs). It validates a fixed action and JSON body, keeps the service key server-side and accepts only the configured US East (N. Virginia) Gateway origin. API Gateway routes to a single Node.js Lambda. [The handler](handler.mjs) validates again before any database operation. Requests are POST only, with a 1,024-byte decoded body limit and no arbitrary metadata. The browser sends no cookies or referrer on these calls.

| Action | Allowed fields | Success |
| --- | --- | --- |
| `passes` | One or two ordered `ids` and numeric choices for `goal`, `fit` and `budget` | 201 with a read token, a separate revoke token and expiry |
| `redeem` | `token` | 200 with those choices and expiry. A missing, revoked or expired link returns 404 |
| `revoke` | `revokeToken` | 204 after idempotent deletion |
| `metrics` | `attempted`, `ready`, `under20s`, `elapsedMs` | 204 with no database write |

The standard `#v1` fragment is unsigned and includes the choices. The viewer checks its clock. The optional `#v2` fragment carries only an opaque read token. The [staff client](../dist/store.js) sends that token in a POST body. The database stores a digest of the read token, the four preference fields, millisecond expiry and a TTL in seconds. The handler checks time on every lookup, independently of [asynchronous DynamoDB cleanup](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html). Reads are consistent. A conditional write protects an existing record.

The application never attaches images, landmarks, recordings, names, prescriptions, review logs or storage contents to these requests. The proxy and function avoid logging bodies, headers and tokens. Cloud platforms may still process standard request metadata. A QR can remain in browser history or a clipboard. Use synthetic examples for shared demonstrations.

## Read the dashboard

Open **CloudWatch → Dashboards → RE-FIT-Vision-183** in the event sandbox. [Dashboard source](dashboard.json) uses one-minute periods in `us-east-1`. The [Lambda runtime](runtime.mjs) emits [Embedded Metric Format](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format.html) events under `REFIT/Passport` with one fixed dimension, `Service=RE-FIT`. Log retention is three days. CloudWatch metric retention is independent.

| Widget | How to interpret it |
| --- | --- |
| Store links | `PassCreated`, `PassRedeemed` and `RevokeRequests` count successful operations. Repeat reads count individually. |
| Lookup misses and backend errors | `PassUnavailable` includes expected scans after revocation. Investigate sustained `ServerErrors` and `InvalidRequests`. Gateway throttles and proxy rejections occur outside these handler counters. |
| Opted-in frame counts | `ClientAttempts`, `ClientReady` and `ClientUnder20s` sum slots in reported batches. Timing is measured from the start of that batch to each ready slot. Exactly 20 seconds misses the target. |
| Batch completion | `ClientElapsedMs` reports the final slot time. The widget shows p95 of completed batch reports, including partial successes. |

These optional summaries include demos and can include retries. They omit abandoned and unreported batches. A lookup does not establish a store visit or purchase. Keep the separate [review monitor](../tools/monitor.mjs), blind comparisons and official hidden-pair measurements for judging. No sales lift or official latency result follows from these counters.

## Reproduce the checks

Use Node 22 and installed Chrome. From the repository root run the following commands.

```sh
npm test
npm ci --prefix tools
node tools/verify-cloud.mjs
node tools/build-passport.mjs
```

The unit suite needs no dependencies, account or network. The browser replay intercepts the hosted origin locally, uses an in-memory table with the real handler, decodes both rendered QRs using an independent reader and tests a fresh mobile-sized staff session. The builder bundles Lambda as CommonJS and writes an ignored `local-results/refit-cloud.json` with no secrets. Node's Lambda runtime provides AWS SDK v3.

After deployment, `node tools/verify-cloud.mjs --live` explicitly uses the public example on the hosted site. It creates a temporary cloud pass, sends one opted-in summary, verifies the staff view and revokes the pass. It checks rejection after revocation. No event gallery or personal inputs are needed. A failed or interrupted run can leave a pass until expiry.

## Deploy a separate instance

1. In a fork, set your own HTTPS hostname consistently in [the browser client](../dist/passport-cloud.js), [link builder](../dist/store-pass.js), [proxy](../api/passport.mjs), [browser check](../tools/verify-cloud.mjs) and related tests. Localhost and Windows deliberately keep the standard path. The hosted demo is restricted to its configured origin.
2. Link the web project to Vercel. Generate 32 cryptographically random bytes encoded as 64 lowercase hex characters. Store this string as the **sensitive production** environment variable `REFIT_PROXY_KEY`. Compute SHA-256 over the exact UTF-8 string with no newline. Only the lowercase digest goes into CloudFormation. Keep the raw key out of source, command arguments and logs.
3. With an authorised sandbox session in `us-east-1`, deploy the generated template. The [stack](stack.mjs) creates the HTTP API, Lambda, a dedicated execution role scoped to table operations and log writes, a three-day log group and an on-demand table. Set `STACK` and `PROXY_DIGEST` in the shell. Use a unique stack and dashboard name for a separate instance.

```sh
aws cloudformation deploy --region us-east-1 --stack-name "$STACK" \
  --template-file local-results/refit-cloud.json --capabilities CAPABILITY_IAM \
  --parameter-overrides "ProxyDigest=$PROXY_DIGEST"
aws cloudformation describe-stacks --region us-east-1 --stack-name "$STACK" \
  --query 'Stacks[0].Outputs' --output table
aws cloudwatch put-dashboard --region us-east-1 --dashboard-name "$STACK" \
  --dashboard-body file://aws/dashboard.json
```

4. Set the stack's `Origin` output as `REFIT_AWS_ORIGIN` in Vercel production, with no path. Deploy the repository root using [vercel.json](../vercel.json). Run the live check. Verify that `PassCreated`, `PassRedeemed`, `RevokeRequests` and `PassUnavailable` each increment and that reported counts agree with the browser. Metrics may appear after a delay.
5. For a failed lookup, first distinguish a 404 from a timeout. Ask for a fresh code after expiry or revocation. On a 429, wait before retrying. For persistent 5xx errors check the Vercel configuration, Gateway status and Lambda logs. Do not paste links, payloads or tokens into support logs.

Gateway throttling targets three requests per second with a burst of eight. This is a demo limit. The public proxy checks browser origin and validates payloads, but does not authenticate shoppers. Additional abuse protection, access policies, cost alarms and consent review are needed before a larger rollout. AWS requests, storage, logging, metrics, dashboard and Vercel execution can incur costs independently of local rendering. For teardown, stop issuing links, allow existing links to expire, remove the two production settings and redeploy, then retire the dedicated stack and its separate dashboard. Removing the table ends lookups for any remaining links.
