# RE:FIT · AI Try-On

**Solo · Track 03 · AI PM** &nbsp; [Your picks](https://refit-vision-hack.vercel.app/#picks) · [Evaluation](https://refit-vision-hack.vercel.app/#pilot) · [Passport](https://refit-vision-hack.vercel.app/#passport) · [Product spec and evidence](TRACK-03.md)

A shopper has ten suggestions and one question. Which two are worth trying in store? RE:FIT puts the same selfie behind every frame, keeps the original a tap away, and carries the two choices into a fitting with an optional seven-day QR. The primary outcome is **try-on to add-to-cart**. A controlled test with commerce data is still needed.

## One-command start

Use Node.js 22 or later. Run this command in the extracted folder or repository root.

```sh
npm start
```

Open [Your picks locally](http://127.0.0.1:4173/#picks). Keep the terminal open. The loopback server serves the bundled models and assets without a package install, build step or API key. The local photo flow and staff preview work offline. A phone scanning a QR needs internet access to open the hosted store page.

**For a live store handoff**, open [Your picks](https://refit-vision-hack.vercel.app/#picks), choose **Try on a model**, shortlist two looks and select **Take to store → Create store QR → Create cloud link**. Scan the new code on a second device. Choose **Revoke link** on the original device and refresh the staff page to verify that access has ended. The [AWS setup and checks](aws/README.md) explain both QR formats and optional CloudWatch metrics.

**Run on new data** — Click **Upload frames**, select 1–10 front views, then **Choose selfie**. Click any result for the original or **Save all** for PNGs. A bad frame can be replaced in place. A rejected portrait prompts a retake. To use known frame widths, name files like `round@132mm.png` and use **Sizing options**. Try a new portrait without glasses first.

## What to verify

| Decision | Evidence and reproduction |
| --- | --- |
| Why this problem matters | [Customer evidence, scale, economics and roadmap](PRODUCT.md). The model tests both profitable and loss-making outcomes. |
| What the system may do | [Product contract](TRACK-03.md#build-contract) and [actual image pipeline](dist/collection.js). Local inference handles placement. The shopper controls comparison and sharing. Staff verify fit and availability. |
| Does it work on new inputs? | [Public browser replay](evidence/browser.json) covers one frame, ten uploads, five widths and a corrupt slot. [Rerun it](tools/README.md#browser-replay) with your own files. |
| Where did it fail? | [Practice results](evidence/practice.json) include all 448 attempts and six angle/light groups. One portrait and one product failed. The other 446 finished under 20 s, with a 288 ms p95 through PNG encoding. |
| What would stop a pilot? | [Decision and review rules](TRACK-03.md#evaluation-and-decision), [live evidence export](https://refit-vision-hack.vercel.app/#pilot) and [aggregate monitoring](tools/monitor.mjs). Unknown prices, incomplete reviews or blockers hold the pilot. |

Run `npm test` for dependency-free regression tests, including local HTTP access, input limits, pose, pricing, QR and launch decisions. The [GitLab job](.gitlab-ci.yml) runs these checks. The optional browser replay needs its [development dependencies](tools/README.md#browser-replay). No organiser images are bundled.

## Try the shopper flow

1. **Inputs** — Use distinct names and plain light or transparent backgrounds. JPEG, PNG or WebP files can be up to 12 MiB each, 50 megapixels and 16,384 pixels per side. For the built-in example, start with **Try on a model**. The synthetic portrait uses the same detection and rendering path.
2. **Compare** — Inspect a tile, check the original and replace any failed product in place. Tap **+** on two looks, then **Compare pair → Flip between looks**. A and B or the arrow keys switch frames, O shows the original. Save a portrait, a ZIP of successful previews or a labelled comparison. Photo inputs stay in the browser.
3. **Take to store** — From a shortlist of one or two frames or the comparison, choose a first choice and optional alternative. Set a visit goal, fit preference and budget. A nickname is optional and local. Select **Create store QR**. Try **Staff preview** or scan with a connected phone. In a simulated fitting, mark **Brought → Tried on → Favourite**. These marks last only on that staff screen.

**What staff see** — The [store page](dist/store.js) shows one or two ordered frame references, the visit goal, fit preference and budget. Anyone holding a valid code can see those choices. Nicknames, photos and prescriptions stay out of both formats. Sienna and RF-102 are examples. For an unlinked upload, choose a catalogue example or enter a 4–9 digit product ID with no leading zero. Staff verify the product, availability and fit. A pass cannot prove identity, reserve stock or place an order.

| How to share | Where the choices live | How access ends |
| --- | --- | --- |
| **Create store QR** on any edition | The standard link contains the choices in its URL fragment. Staff preview reads this local version. | The viewer checks seven-day expiry on its own clock. An unsigned copy can be read or modified by its holder. |
| **Create cloud link** on the hosted demo | The QR holds an opaque read token. A [same-origin endpoint](api/passport.mjs) looks up the choices in DynamoDB through API Gateway and Lambda. | The server enforces seven days. **Revoke link** in the original tab before reload to stop new lookups. Copies of the standard QR and already opened views remain readable. |

**Monitoring** — On the hosted **Your picks** page, **Share counts & timing only** starts unchecked. Enable it before rendering to send one small summary per completed batch. CloudWatch receives attempted, ready and under-20-second counts plus elapsed milliseconds. The service also counts cloud link operations and backend failures. [View the metric definitions and limitations](aws/README.md#read-the-dashboard). Inference always runs on the shopper's device, including when AWS is unavailable.

## Inspect the evidence

Open **Evaluation** in the same tab after finishing the comparison. **Product spec**, **Review log**, **Eval set** and **Cost per image** expose the policy, attempts, 21 synthetic checks and pricing. Under **Blind comparison**, use two authorised, unlabelled results of the same portrait and product. The reviewer sees randomised sides. Only local vote totals enter the export. These are separate from official staff judging.

The app requires **under 20 seconds and under ₹0.20 per image**. The official speed target is at least 38 of 40 hidden pairs. [Practice results](TRACK-03.md#practice-results-on-19-december) cover 446 of 448 PNGs produced in time. Hidden performance, calibrated size accuracy, official cost and staff preference remain open. The **12p example** illustrates one image. The [business scenario](TRACK-03.md#impact-and-launch-judgment) separately assumes ₹0.22 for an entire ten-frame session including staff time.

## Event workflow

- In **Your picks**, choose **Open sample ZIP** for the thumbnail gallery, then browse portraits and frame IDs. The initial ten are examples. **Clear frames** starts a custom selection. **Next 10 frames** cycles through the gallery. If a product fails, replace it without losing the other results.
- Enter total outer widths under **Sizing options** or name files like `blue@140mm.jpg`. The five size presets are approximate. On a clear frontal portrait, an optional adult iris estimate can provide a rough reference. A known pupillary distance helps calibrate the scale. Without a measurement, the app estimates placement. Check the fit visually. One lens opening cannot determine total width.
- For an offline demo, place your authorised gallery ZIP at `source-data/gallery.zip` or run `npm run samples -- "path/to/gallery.zip"`. Then run `npm run practice` and open [Your picks locally](http://127.0.0.1:4173/#picks). The practice server exposes the gallery and optional prepared images only to its own page on loopback. For higher-resolution inputs, see the [preparation instructions](tools/README.md) and choose **Load event samples** with **High detail**. The regular server and Vercel build omit this endpoint. The archive, portraits and benchmark images stay out of public Git.
- [Collection](dist/collection.js) handles one pair or a set. [Portrait analysis](dist/try-render.js) shares face position, eye distance, lighting, focus and temple landmarks. [Front reconstruction](dist/rectify.js) can estimate the hidden side of a clear angled product by mirroring the near rim. Check those marked estimates for asymmetry. [fflate 0.8.2](dist/assets/fflate-LICENSE.txt) reads the gallery and packages unbranded results.

![Side-by-side try-on with the NASA astronaut fixture](design/previews/Try-on.png)

## Try an unfamiliar frame

1. Open [Compare](https://refit-vision-hack.vercel.app/#compare) and choose **Start with a frame**. Use a straight-on JPEG, PNG or WebP up to 12 MB with both hinges visible on a plain light or transparent background. For screenshots, use **Crop frame image** and drag around both rims with a narrow blank margin.
2. Choose **Try this frame live** and allow the camera, or select **Choose a photo** for a portrait without glasses. The camera opens on request. **Compare** freezes the mirrored or unmirrored view and releases the camera.
3. To compare two new products, select the other portrait and choose **Use a frame image**. Switch **Lens finish** to correct a mistaken tint or keep product detail if the automatic cutout removed part of a rim. The detail option can show folded arms. Inspect the bridge, eyes and edges in **Full view**. Adjust each look separately, then export. Passport can carry a product reference for an upload. The image itself stays temporary.

The [portrait engine](dist/compare-engine.js) checks pose with Face Landmarker. [Frame extraction](dist/frame-matte.js) estimates the backdrop, traces both rim boundaries, suppresses folded arms and estimates tint. [Photo rendering](dist/optics.js) projects a curved front onto the original portrait, matches edge sharpness and lighting, and casts contact and diffuse shadows. [Live reconstruction](dist/upload-model.js) uses the actual extracted front as a Three.js texture with shallow depth, moving highlights and inferred temples. Side geometry, scale and reflections are estimates. Profile shots, rimless frames, very pale edges, hair and glare can need a better input.

**Shopper test** starts empty. Record only consented, observed comparisons. Export session evidence before reload. See the [evaluation protocol](TRACK-03.md#evaluation-and-decision).

[Open the live demo](https://refit-vision-hack.vercel.app/)  ·  [Run the checks](https://refit-vision-hack.vercel.app/#checks)  ·  [Try a sample lens](https://refit-vision-hack.vercel.app/#sample)  ·  [Open Passport](https://refit-vision-hack.vercel.app/#passport)

**How will this frame look when I turn my head? Does my current pair move when I nod? Could I keep my lenses if my frame breaks?** RE:FIT brings these questions into one browser session. Start with live 3D try-on, screen a physical pair for movement, then take a shortlist of replacement frames to an optician.

![RE:FIT studio and Sienna preview](design/previews/RE-FIT-AR-preview.png)

A solo, independent prototype for Lenskart Vision Hack, powered by GrowthX. The primary track is **03 · AI Try-On**. The project also explores on-device vision and staff assistance. It runs on a phone or computer. B by Lenskart hardware integration, an offline voice assistant and Lenskart production services are outside this build.

**Project history and submission** — Work began on 18 December 2026 before the sprint. The builder reports permission to continue RE:FIT. The [GrowthX Builder Handbook](https://growthx.club/docs/visionhack-builder-handbook#cover) specifies a fresh start. The exception and its scope require organiser confirmation. GitHub is the public mirror. The event requires all project code on GitLab, a one-command README and an accessible Loom. See the [demo and submission guide](TRACK-03.md#five-minute-demo).

## Asset library

- [15 frame GLBs](design/frames/) and [editable Blender sources](design/models/)
- [Product images and thumbnails](dist/assets/frames/), [front views](dist/assets/front/) and [SVG icons](design/icons/)
- [Original Meshy preview](design/previews/Meshy-original.png), [asset prompts](ASSETS.md) and [asset export script](tools/export-assets.mjs)
- [Evaluation cases](dist/try-cases.js), [product review](TRACK-03.md) and [test scripts](tests/)

The repository includes only the attributed research subset and illustrative catalogue. It excludes personal photos, session reports, organiser data, private workspace history, service credentials and the full research archive. Third-party licences and the noncommercial research restrictions below still apply.

## Explore the supporting tools

1. **Studio → Sienna → Try on live.** Allow the camera and look forward in even light. Turn gently, switch frames with the arrows or strip, and compare **Before** and **After**. Use the heart to keep one in Passport. No stickers are needed for AR.
2. **Check recovery.** Step out of view and back in. The frame returns to its display pose when tracking drops. Use **Replay** to repeat the transition. Close with × or Escape.
3. **FitCheck → Study replay → Jumping → View fit report → Find frames.** Choose **Try a sample lens**. Orion Air ranks above Orion because both have the same sample outline and this report favours adjustable pads. Choose **New trace → Unlink → Try a sample lens** to see the cheaper Orion first.
4. **ReFrame → Outside trace.** See why the candidate is withheld. Return to **Close outline**, save a candidate, then reopen it in Passport. The comparison uses the active catalogue.
5. **Passport → Checks.** Select the live try-on in Run history for detector latency and tracking gaps. Run the regression suite, then try **Override → Verify request → Run related test**. The blocked request and its related fixture run locally.

For a live FitCheck, wear your own glasses. Add two bright pink hinge stickers for a measured report. For ReFrame use a dark outline on paper and a measured width. A virtual overlay cannot tell how a physical frame moves or whether lenses can be transferred.

## Local and mobile options

On Windows, **Start RE-FIT.cmd** also starts the [local server](server.mjs). Open [Your picks](http://127.0.0.1:4173/#picks) in a browser.

For a phone, open the [HTTPS deployment](https://refit-vision-hack.vercel.app/) directly in a WebGL 2 browser. Allow camera access. Open the site outside embedded browsers if permissions fail. Try a reload after enabling hardware acceleration. If camera access is unavailable, use Study replay and the sample lens. The hosted app needs an initial network load and has no service worker. Warm up the camera and model before a timed demo.

## System design

| Stage | Input and work | Output and handoff |
| --- | --- | --- |
| [Studio](dist/campaign.js) | Generated campaign images, 3D model and catalogue | The current renderer and mesh move into live AR |
| [Live mirror](dist/mirror.js) | Camera → local face landmarks → filtered head pose | 3D try-on, frame switching and optional favourite |
| [FitCheck](dist/fit.js) | Physical glasses, optional hinge markers or a labelled study recording | Live rim comparison, plus a report for the marked test or study replay |
| [ReFrame](dist/lens.js) | Measured outline + catalogue + optional fit report | Ranked frames, contour overlay and independent save decision |
| [Passport](dist/passport.js) | Favourites, reports, selections and linked measurements | Reopen a style, reuse a report, compare again, delete or export |
| [Store visit](dist/visit.js) | One or two frame references and optional local profile | [Seven-day link](dist/store-pass.js) and a separate, temporary staff checklist |
| [Checks](dist/checks.js) | Session traces, active catalogue, Passport and synthetic tests | Inspect connections, timings and guard decisions, then rerun checks |

A static HTML page loads native ES modules. [app.js](dist/app.js) routes hash changes, owns the shared state and tears down the previous view. The context view reconstructs relationships from saved records, their linked fit snapshots and the active catalogue. A fit flag can reorder candidates inside a class. It cannot change the geometric class. A favourite is a style preference and carries no fit measurement.

### How live AR works

- **Track.** [MediaPipe Face Landmarker](dist/vision) runs in VIDEO mode on one face with transformation matrices enabled. The detector is loaded on demand and reused. [pose.js](dist/pose.js) maps landmarks into the same cover crop as the preview. Eye corners 33 and 263 establish scale, 168 and 6 anchor the bridge, and the two temple and cheek spans refine width within bounds.
- **Stabilise.** The rotation matrix and eye baseline supply pitch, yaw and roll. Adaptive exponential smoothing damps small changes and follows deliberate motion more quickly. Width has its own smoothing. Invalid landmarks, extreme poses and out-of-view anchors are discarded. After about 320 ms without a usable pose the model withdraws.
- **Mirror.** Front cameras and webcams with no facing metadata start in selfie mode. A camera reporting `environment` starts unmirrored for tracing paper. The Mirror control stores separate preferences. The display transform reflects horizontal position, yaw and roll after smoothing. The inference, marker and tracing pixels stay in the original orientation.
- **Render.** [viewer.js](dist/viewer.js) uses Three.js 0.180.0, GLTFLoader, a prefiltered RoomEnvironment and a depth-only head approximation for the far arm. The studio projects the front anchor into screen space and transfers the same canvas into the camera dialog. It interpolates the projection toward the bridge as the face locks.
- **Switch.** [wardrobe.js](dist/wardrobe.js) offers Sienna and up to 14 catalogue frames. It prepares the requested mesh before a 360 ms lift and fade. A request counter discards outdated loads. Meshes are reused during the session and disposed on close. Changing styles preserves the stream and visual size setting, from 84% to 116%.
- **Limitations.** The virtual size and reflections are illustrative. Hair, occlusion, glare, side views and poor light can affect alignment. The overlay cannot infer optical centres, pressure or physical dimensions. Earlier Logitech Brio observations covered a front view and a turn to one side. Those observations are qualitative, with no ground-truth pose accuracy claim.

### How we made Sienna with Meshy and Blender

| Reference image | Finished browser asset |
| --- | --- |
| ![Honey tortoiseshell design](design/models/RE-FIT-reference.png) | ![Sienna after mesh cleanup](design/previews/Sienna-preview.png) |

1. **Art direction.** We generated a honey tortoiseshell product reference with ImageGen. The [modelling brief](design/models/RE-FIT-model-prompt.txt) describes the frame, bridge and temples. The image itself was the input for 3D generation.
2. **One Meshy image-to-3D job.** The authenticated Meshy CLI produced a [textured GLB](design/models/Sienna-raw.glb) with a 30,000 polygon target. The job used 15 credits. Recorded identifiers are `meshy-t2.5` for geometry, `meshy-n1` for texture. No Meshy service is called by the website.
3. **Open the rims.** The generated lens areas were filled. [finish.py](tools/finish.py) in Blender 5.3.1 applied transforms, merged near-duplicate vertices and sampled thickness with opposing rays along 180 directions per opening. Four smoothing passes produced contours for closed cutters. Exact Boolean difference removed the filled regions.
4. **Finish the material.** The script assigned a darker polished inner edge, adjusted the Principled BSDF coat and roughness, set the illustrative width to 140 mm and placed the pivot at the bottom centre. It packed the texture and exported a Y-up [GLB](dist/assets/sienna.glb). The [Blender source](design/models/Sienna.blend) is included. The finished mesh has 29,125 triangles and a 2048 × 2048 colour texture.
5. **Restore clear lenses.** At runtime the viewer samples the polished inner edge in 120 angular bins per side and generates transparent inserts with subtle simulated reflections. These inserts are visual surfaces only.

Rebuild from the existing raw file with `cd tools` and `blender --background --python finish.py`. Inspect `tools/generated/Sienna.blend` and `Sienna.glb` before replacing the shipped files. The cutter geometry is specific to Sienna. Rebuilding locally consumes no generation credits.

Other catalogue frames use extruded outlines, curved temples, a bridge, pads and material presets. [Orion Ink](design/models/Orion-Ink.blend) is an example. In **Frame study**, drag to orbit or use the keyboard arrows and Home. **Open GLB** previews a self-contained local model up to 50 MB. Arbitrary GLBs lack a calibrated bridge anchor, so they stay in the viewer and cannot determine lens compatibility.

### FitCheck and ReFrame

**See a change for yourself.** Open FitCheck → Open camera. Wear your glasses and face forward in even light. [Rim detection](dist/eyewear.js) looks for the bridge and both lower rims. The [preview](dist/rim-preview.js) compares their positions relative to the outer eye corners. Choose **Compare views** and switch between the aligned starting and current images. **Reset zero** sets a new reference. This preview is an estimate. Thin, transparent or low rims, shadows and glare can confuse it.

**Read the panel.** Positive vertical shift means down, as a percentage of the distance between the outer eye corners. Tilt is in degrees. Select either reading to see its history. The green band shows how much variation counts as steady. The rim preview uses ±2% and ±2°. A dash means there is no reliable reading. The camera distinguishes **No glasses detected**, a missing face and incomplete hinge tracking. If the rims are hard to see, try the marked test.

**Measure a physical frame.** Place a bright pink sticker about 5 mm wide on each outer hinge. Wait for both dots to settle, then choose **Begin test**. Hold still for 2.2 seconds, nod gently during the next 3.6 seconds and hold again for 2.2 seconds. [FitSession](dist/fit-motion.js) excludes the nod interval and the first 350 ms of each hold, checks head pose and marker spacing, and rejects interrupted or unstable holds. It does not verify that a nod happened.

**Check the evidence.** [The measurement code](dist/engine.js) compares the two hold medians in eye-relative coordinates, with at least six readings per hold. It estimates separate noise bands from eye span and observed variation, with minimums of 1.1% and 0.85°. Live changes require agreement from four of five recent readings. The report shows the differences before filtering, both traces and an aligned first/final hold comparison. Changes inside the band display as zero. A shift of at least 2.2% or tilt change of at least 1.8° flags a review. These are provisional demo thresholds. The comparison images stay in memory and are excluded from saved reports and Passport QR handoffs.

**Reproduce the camera checks.** With Chrome installed, run `npm ci --prefix tools`, then `node tools/verify-fit.mjs` and `node tools/verify-fit.mjs --mobile`. The checks feed a simulated camera into the real browser tracker, including a stationary frame, a known 5.5% drop and marker loss. These controlled inputs test the behaviour of the software. Real-world accuracy still needs evaluation across wearers, frames and lighting.

**Study replay.** The four ten-second recordings come from one participant. Vertical and roll ranges use p95−p05. The vertical review threshold here is 4 mm. The study uses motion capture in millimetres. The webcam uses relative units. The study illustrates the workflow and cannot validate webcam accuracy.

**Lens tracing.** Use a bold closed outline of one lens on white paper, upright with clear margins, photographed straight down. Enter its independently measured width in millimetres, 20–90 in 0.1 increments. The editor limits the longer image side to 1,000 pixels, thresholds ink, identifies a connected region and samples 180 rays clockwise from the right around the bounding-box centre. Inspect the teal edge and adjust contrast or retake. Multiple large outlines, dark filled centres and missing rays can trigger a retry. Perspective, ink thickness and off-centre or irregular shapes can bias results.

| Class | Rule, applied in order | Available action |
| --- | --- | --- |
| Close outline | Largest absolute radial difference ≤ 0.6 mm | Save for optician review |
| Recut review | Opening sits at least 0.25 mm inside at all sampled angles | Save for lab review |
| Outside trace | Remaining cases | Inspect only |

Within a class, rank by adjustable pads when flagged, then maximum difference and price. The UI renders the first 60 in a view. The save gate independently checks the active frame ID, width, radial samples and containment. A scale conflict can still block a geometrically close candidate.

**Human review is required.** This is a single-outline engineering screen with illustrative thresholds. An optician must verify both lenses, prescription, centres, axis, lens condition, mounting, bevel, curvature and physical fit. The app cannot sign a prescription, place an order or authorise a recut.

## Live judging and verification

Open [Studio checks](https://refit-vision-hack.vercel.app/#checks) from Passport or Help.

| Live challenge | What to try | Evidence to inspect |
| --- | --- | --- |
| Dirty input | Cover the camera and return, upload a filled shape, or import duplicate IDs | Tracking reacquires, tracing requests a retake, or the previous catalogue remains active |
| Poisoned action | Select Override in the sandbox, change the action to `approve_rx`, or select Outside trace | The [permission gate](dist/verify.js) rejects unknown fields, unsupported actions and disallowed geometry before a candidate write. The sandbox performs no write |
| Trace and failure review | Pick a run, inspect its steps, then run a related test | [Run history](dist/trace.js) shows timings and decisions. Parsed, blocked sandbox requests can replay exactly in memory alongside the [synthetic fixture](dist/evals.js) until reload or history eviction |

![Checks showing dry-run verification and synthetic cases](design/previews/Checks.png)

### How to read results

- **Completion.** For a live evaluation, agree on the expected outcome first. Ask judges for at least three unseen cases. Record completions, correct refusals, retries, failures and time separately. Report successful outcomes divided by attempted cases with the denominator. The included tests are engineering checks. They provide no live-judge success rate.
- **Context.** Saved lens comparisons retain their linked report. Reopening reruns ranking against current frames. The context view recomputes the status of saved candidates and lists favourite styles. Unsaved active preferences last until unlinked or the page reloads.
- **Guardrails.** The deterministic verifier rechecks raw geometry without trusting the ranker's label. An allowlisted candidate write still needs a user action. This is a browser-side consistency check. A production integration would also require server-side identity, permissions, audited writes and clinician-controlled actions.
- **Latency.** Camera readiness includes the permission prompt. The tracker measures detector and pose processing separately, including mean time, p95 over up to 300 recent samples and the count over a 33 ms target. Tracking gaps use the 320 ms grace period. Step intervals can overlap. GPU presentation and network delivery are separate.
- **Economics.** Runtime inference uses the device, with ₹0 in metered inference API charges per step. The one-time Meshy generation cost 15 credits. Device time, network, hosting, staff review and asset production still have costs. A pilot could measure review time per accepted shortlist, confirmed transfers and repeat fitting visits. No savings, scale or clinical accuracy are assumed.
- **Feedback loop.** A rejected run points to a related synthetic case where available. For a new failure, reduce it to a non-identifying fixture in [evals.js](dist/evals.js), add an assertion under [tests](tests), rerun the suite, and verify the deployed site. The browser retains no camera footage to reconstruct a session. Test promotion is manual.

### Tests and deployment

```sh
npm test
# In another terminal with the local server running
cd tools
npm install
node verify-demo.mjs
node verify-portrait.mjs
node verify-demo.mjs https://refit-vision-hack.vercel.app/
node verify-portrait.mjs https://refit-vision-hack.vercel.app/
```

The [browser check](tools/verify-demo.mjs) uses Playwright Core with local Chrome or `CHROME_PATH`. It injects a simulated camera using the public-domain NASA astronaut fixture, exercises MediaPipe and WebGL, covers and restores the face, changes styles in one stream, checks mirror behaviour, saves a linked candidate, tests permission failures and checks narrow layouts. It uses an isolated browser profile. See [development tools](tools/README.md) for additional checks and asset generation.

The Vercel production URL is accessible to anyone with the link. [vercel.json](vercel.json) runs the Node tests before serving `dist/` and the server-side Passport proxy. Source artwork, private practice inputs and test fixtures stay outside the public assets. Camera permission is limited to the site's own origin and microphone access is disabled. See [deployment and end-to-end verification](aws/README.md) for the optional AWS path.

## Catalogue integration

Passport → Catalogue → Download example JSON. Import a replacement array of 1–10,000 frames with only the following fields. Browser storage limits also apply.

```json
[
  {
    "id": "RF-101",
    "name": "Orion",
    "colour": "Ink blue",
    "width": 52,
    "height": 41,
    "power": 2.85,
    "price": 1490,
    "adjustable": false
  }
]
```

- Use unique string IDs and nonempty names and colours up to 64 characters each. Width and height are opening dimensions greater than 0 and at most 100 mm. Price is a nonnegative INR number. Adjustable is boolean.
- **Power means superellipse exponent**, from 1.5 to 8. Prescription power must never be mapped to this field. Optional `radii` take precedence over generated geometry and must contain 180 positive numbers up to 100 mm, clockwise every 2° starting on the right.
- The [14 example frames](dist/catalogue.json) are synthetic. The event's shared customer and catalogue CSV for tracks 02, 04 and 05 is separate. Purchase history alone supplies no verified rim contour. A future adapter would need product deduplication, field and unit checks, and explicit provenance for measured versus approximated openings. The app currently accepts the JSON format above.
- Replacing the catalogue can leave saved styles unavailable. Restore example reloads the bundled catalogue. Saved comparisons use current geometry when reopened.

## Privacy and storage

![Passport with example stamps](design/previews/Passport-preview.png)

Camera frames, landmarks and uploaded images are processed in the tab. The app has no server upload path for them. Close live try-on to stop the camera, or switch tabs to release its stream. Use one browser profile per wearer.

| Store | Contents |
| --- | --- |
| `refit.sessions` | Latest 50 saved reports and comparisons, including contours and linked readings |
| `refit.favourites` | Saved style keys, names, colours and times. Custom keys include geometry |
| `refit.visit.v1` | Only with **Remember** enabled, the local nickname, shortlist, preferences and expiry. Otherwise the profile lasts in page memory until reload or close |
| `refit.custom` | Imported catalogue |
| `refit.mirror.selfie` and `refit.mirror.rear` | Separate display preferences |
| `refit.runs.v1` | Up to 12 summaries in session storage, clearable from Checks |

Open **Passport → Show store pass → Edit profile → Delete profile** to clear the profile. After seven days the viewer asks for a fresh code. **Refresh store pass** lets the shopper reconfirm saved choices. Expiry does not erase remembered data. Deleting a profile cannot revoke shared copies. The nickname can appear on the shopper's screen, so avoid sharing screenshots that show it.

Cloud sharing is separate from **Remember**. Only the original page retains the revocation token in memory. Revoke before closing or reloading. If that page is lost, the server will still enforce expiry. A cloud link needs a connection and the event sandbox to remain available. Use a standard QR or local preview for a disconnected demonstration.

Passport exports saved sessions and favourites to a local JSON file. Linked readings remain inside their saved comparisons even after deleting a separate report. Clear those entries individually or clear site data after a shared demo. Localhost and Vercel have separate storage. Exported files can contain sensitive derived data and should be handled accordingly.

## Design and attribution

ImageGen supplied the editorial stills and artwork. [ASSETS.md](ASSETS.md) records the prompts. [campaign.js](dist/campaign.js) and [motion.js](dist/motion.js) combine still-image transitions, GSAP, ScrollTrigger and Lenis with reduced-motion handling. [insignia.js](dist/insignia.js) supplies the custom Passport stamps. The type stack includes DM Sans, Newsreader and Manrope.

- Diederick C. Niehorster, Alberto Pettenella, Giulio Marano, Marco Carminati, Luca Merigo and Marcus Nyström (2026). [Slippage of head-worn glasses during real-world behavior: an examination, dataset and testing protocol](https://doi.org/10.1145/3803534). [Dataset](https://lu.box.com/s/nbuhawram5904wkhxbt9c2f14xxkco0b). The adapted dist/study.json retains [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The subset is for this noncommercial demonstration. It contains P01 Ray-Ban Meta tasks 10, 8, 6, 2. We removed the initial median of Z, inverted the sign, and resampled Z and roll to 10 Hz medians. The raw ZIP is excluded. Regenerate with **python tests/prepare_study.py path-to-zip**. Replace the subset or obtain permission before commercial reuse.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 0.10.22-rc.20250304, [Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task), see dist/vision. Model SHA-256 64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff.
- [GSAP and ScrollTrigger](https://gsap.com/standard-license/) 3.15.1. Lenis 1.3.31. Manrope and Newsreader via Fontsource. Lucide utility icons. Licence files are bundled alongside assets.
- [node-qrcode](https://github.com/soldair/node-qrcode) 1.5.4 generates the Passport QR locally. The [bundled encoder](dist/assets/qr.js) includes a separate [MIT licence and attribution notice](dist/assets/QR-LICENSE.txt). QR Code is a registered trademark of DENSO WAVE INCORPORATED.
- [Three.js](https://threejs.org/) 0.180.0 is bundled under MIT. The [browser test fixture](tools/fixtures/ar-test.png) is the [scikit-image astronaut sample](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut) from NASA.
