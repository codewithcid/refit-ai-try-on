# RE:FIT • AI Try-On | Product and evaluation brief

**Track 03 · AI PM · solo**
[Try ten frames](https://refit-vision-hack.vercel.app/#picks) · [Open evaluation](https://refit-vision-hack.vercel.app/#pilot) · [Passport](https://refit-vision-hack.vercel.app/#passport) · [One-command start](README.md#one-command-start)

**Solo contribution** — I defined the customer decision, built the try-on, recovery and store handoff with AI coding assistance, and set the evaluation and rollout criteria.

## Customer decision

Start at [Your picks](https://refit-vision-hack.vercel.app/#picks). The shopper arrives with up to ten product suggestions. They want to check each on their own face, reduce the list to two and decide which looks worth trying in person. Preselection is upstream of this experience.

**Hypothesis** — A shopper switching between photographs can mistake a change of pose for a change in fit. Holding the portrait still while switching frames could help them choose. The [GrowthX Builder Handbook](https://growthx.club/docs/visionhack-builder-handbook#cover) names **try-on to add-to-cart** as the Track 03 metric. Measure the share of eligible assigned try-on sessions adding at least one shortlisted frame to cart. Include failed and abandoned attempts in the denominator.

Lenskart's [FY26 annual report, omnichannel section](https://nsearchives.nseindia.com/corporate/LENSKART_24072026195947_SE_Intimation_AGM_Notice_Annual_Report_Non-Email_signed.pdf#page=46) describes shoppers browsing, using 3D try-on, consulting reviews and shortlisting frames. The [Q4 FY26 shareholder letter](https://assets.lenskart.com/documents/2026/05/20/ShareholderResult-Q4-2026.pdf#page=8) reports that digital channels influenced about half of India revenue in FY26. These sources establish channel relevance. They provide no estimate of comparison friction or RE:FIT's conversion lift.

| Stage | Baseline to observe | RE:FIT intervention | Evidence to collect |
| --- | --- | --- | --- |
| Pick two candidates | View ten products separately, try styles and remember a favourite | Fit ten products to one portrait and shortlist two | Count attempts, rejected inputs, completed sets and time to shortlist |
| Compare | Switch between previews or use screenshots | Flip between two looks and the original on one fixed portrait | Time to a choice, retakes, alignment corrections |
| Decide | Ask a friend or store staff | Save a labelled comparison or bring a ranked shortlist to the store by QR | Choice, export, cart addition and whether staff locate the right products |
| Check physical fit | Visit an optician | Leave physical and prescription checks with staff | No automated clinical or purchase action |

**Field protocol.** With permission, observe at least five people making a real two-frame decision. Ask “Can you show me how you would choose between these?” Avoid naming the hypothesised problem first. Alternate which workflow goes first. Use equally difficult pairs, stop timing at a decision or timeout, and record unresolved cases separately. In Evaluation enter the two measured times, main obstacle and whether the person picked a pair. Export before reloading. Report sample size, paired differences and counts, including negative outcomes. The form starts empty. No interviews, tickets or customer results have been invented.

## Build contract

Each successful product yields a preview. The shopper can shortlist two, compare side by side or flip between the same crops using A, B and O for original. The wearer judges realism and can adjust placement or export a PNG. Face Landmarker estimates pose locally. The photo path projects a frame onto the original portrait. Live AR supports prepared meshes and curved, textured fronts with estimated arms.

| Input → action | Policy and output | Failure or human action | Verification |
| --- | --- | --- | --- |
| Your picks → decode | JPEG, PNG or WebP up to 12 MiB, 50 megapixels and 16,384 px per side. Bound working long edge to 1,600 px | Reject unreadable images. Ask for a new file | [Collection tests](tests/collection.test.mjs) |
| Portrait → landmarks | Screen for a single detected face, enough scale, uncropped anchor and acceptable pose | Retake when uncertain. Comparison defaults to 20° yaw. Your picks allows 32° with temple projection and can retry a missing face in an upper crop. Live AR follows one face | Cases 1–13 in [try-cases.js](dist/try-cases.js) and practice images |
| One portrait → ten products | Render in sequence using shared landmarks. Keep per-product status, allow replacements, shortlist two or export successful PNGs | Supply one product image per distinct ID. Review every result, especially existing spectacles, mirrored rims or hair crossing temples | [Shortlist and export test](tools/verify-picks.mjs) |
| Width → size | Use a measured full width, or an approximate five-band preset. With known PD, scale from the detected iris span. Otherwise use a 136 mm reference. Visual adjustment range is 78–122% | Width defaults to the face estimate. A preset is illustrative. Confirm dimensions before ordering | [Size tests](tests/collection.test.mjs) |
| Frame → overlay | Use a cached front render or trace two rims, suppress rear arms and infer tint from a product shot | Prefer a front view on plain light or transparent backing. Crop out text, inspect the bridge and adjust lens finish or retry | Cases 14–16 and [optics tests](tests/optics.test.mjs) |
| Uploaded frame → live | Map the front to a curved mesh and estimate sides from hinges. Match exposure and focus locally | Ask for camera access on request. Reject unsuitable images. Use a photo if WebGL 2 is unavailable | [Crop, live switch and still handoff](tools/verify-upload.mjs) |
| Pose + styles → compare | Render the same crop twice. Keep raw photo pixels local. No beauty filter | User checks identity, occlusion, frame fidelity and alignment. Retry or adjust | [Portrait browser test](tools/verify-portrait.mjs) plus human review |
| Camera → comparison | User taps Compare. Release the stream and process the still locally | Keep only a single wearer in view. Retry with a portrait after denial | [Simulated camera test](tools/verify-demo.mjs) |
| Comparison → PNG | Export only after explicit click. No background saving or sharing | User decides where to share it. Original mode disables export | Browser download assertion |
| Shortlist → Passport | On request encode one or two ordered frame references, visit goal, fit preference, budget and seven-day expiry | Shopper reviews the selection. Staff verify references, availability and fit | [Visit form](dist/visit.js), [link validation](dist/store-pass.js) and [staff workflow](dist/store.js) |
| Preview → purchase or clinical decision | No automatic purchase, payment, Rx or fit approval at any value | Refer to an optician for fit and prescription concerns | [Checks](https://refit-vision-hack.vercel.app/#checks) rejects unsupported actions |

Technical handoff from detector to renderer is `{code, pose?: {x, y, width, yaw, pitch, roll}}`. The first three pose fields are image pixels, rotations are radians. The review record contains attempt number, source, outcome code, elapsed ms, reported MB, optional style IDs, adjustment/export flags, judge flag and verdict. The export adds the active rules, cost assumptions, synthetic results, anonymous observations and hypothetical projection. No face coordinates, file names or photos enter the evidence export. A human reviewer sees the actual comparison separately on screen before entering the verdict. Distinctness of judge inputs is confirmed by the reviewer.

### Store handoff and privacy

Choose **Take to store** from the shortlist or comparison. A nickname is optional. The profile lasts in memory until reload unless the shopper chooses **Remember**. That saves the profile and shortlist locally. The [QR encoder](dist/assets/QR-LICENSE.txt) runs in the browser. The link fragment excludes the nickname, selfie, frame images and prescription. The on-screen ticket can still show the nickname.

**Staff preview** opens locally. A phone scan opens the hosted page online. Studio IDs identify demo frames. An uploaded product with no reference requires a catalogue choice or a manually entered 4–9 digit ID. Staff confirm the product with the shopper and can mark **Brought**, **Tried on** and **Favourite**. Those marks stay on the staff screen. The prototype has no inventory lookup, reservation or checkout integration.

The standard QR puts the choices in an unsigned fragment. Anyone holding it can read the preferences. The viewer checks expiry against its clock and requests a refreshed pass after seven days. Deleting a profile clears local choices without revoking existing copies. Expiry does not delete remembered data.

On the hosted demo a shopper can choose **Create cloud link**. A connected staff device uses a random read token to retrieve only the ordered frame IDs and three preferences. The [AWS service](aws/README.md) enforces seven days and supports early revocation from the original tab until reload. Revoke before leaving that tab. A previous read cannot be undone. The standard QR and local staff preview remain independent. Treat either code as an unverified request and avoid sharing it publicly.

**Share counts & timing only** is a separate opt-in on the hosted ten-frame view. The server receives three frame counts and elapsed batch time. CloudWatch also records aggregate Passport requests. Use these counters for service health. Selection bias, retries and incomplete batches prevent inference about conversion or official pass rates. The original evaluation log and blinded votes remain local.

## Evaluation and decision

In the same tab, open **Evaluation** when finished with photos. **Product spec**, **Review log**, **Eval set** and **Cost per image** are directly accessible. The summary counts ready previews and distinct judge cases separately. Its p95 covers ready attempts only.

1. Inspect the [21 labelled synthetic checks](dist/try-cases.js). The default two-frame limit of 20° yields 21/21. Set 30° and rerun. Two strong turns become false accepts, yielding 19/21. Restore 20°. Your picks uses a separate 32° limit.
2. For three unseen judge inputs, state the expected outcome first. Review identity preservation, correct frame geometry, believable bridge and eye alignment, and convincing compositing. Mark each independent attempt once. **Accept** requires all four. **Retry** covers visual misses and failed attempts. **Blocker** covers identity or privacy failures. Keep failed cases in the denominator. Never treat a style refresh on one input as a second judge.
3. Test strict limits. Exactly 20,000 ms or ₹0.20 fails. Local inference has no per-call API bill. Record the applicable rate per GB, machine cost per hour and other task costs from the organisers or provider. Use the browser transfer estimate as a sensitivity check. Cold load, camera permission delay and previously downloaded assets can differ widely. An unknown cost stays unverified.
4. The internal pilot rule requires ≥95% synthetic passes, zero blockers, complete marked evidence and at least three distinct unseen judge inputs. Every marked attempt must be ready, visually accepted and below both strict limits. A passing estimate still needs actual cost verification.
5. Export evidence before reloading. The log is capped at 60 rows in memory. Rejected inputs retain a reason. Convert newly observed failures into de-identified test fixtures, add them to the suite and rerun before deployment. The photo tests cover deterministic policy and geometry. They cannot score photorealism.

**Blind comparison** — An operator loads two authorised single portraits with the same person, SKU and framing, free of source labels. Confirm the match and choose **Prepare handoff**. The [local ballot](dist/blind.js) randomises sides and accepts one vote per prepared pair, including tie, no match and reject both. Export preserves aggregate counts only. Local votes are separate from the pilot rule and official Lenskart staff judging.

**Current limitations.** Side poses, tinted backgrounds, rimless products, folded arms, existing spectacles and hair can cause poor composites. A detector may miss another face. One front view cannot establish exact side geometry, optical power or physical fit. Inferred arms and symmetric reconstruction can miss real product details. The separate comparison accepts two direct uploads or a handoff from Your picks. Leaving the photo tools clears the in-memory collection.

### Cost per image

The [estimate](dist/pilot.js) adds reported MB × ₹/GB ÷ 1,000, elapsed seconds × ₹/machine-hour ÷ 3,600 and other ₹ per image. All three rates are required. Local inference has zero paid API calls. The app includes batch wait and cumulative browser transfer, so shared costs can repeat. Cache and unreported transfers can also change the estimate.

**Example only** — 10 MB at ₹8/GB costs 8p. At ₹360/hour, 200 ms costs 2p. Adding 2p in other charges gives **12p for one image**. Opening this illustration leaves actual rates untouched. The organisers measure cost on a common machine. Official cost is unverified.

### Public upload replay

[Saved browser run](evidence/browser.json) · [Reproduction](tools/README.md#browser-replay). With the sample rates above, the single upload took 609 ms from portrait submission and cost an estimated 15.16p. Ten uploads reached the last preview in 996 ms from portrait submission. From cold navigation, the full set was ready in 1,399 ms and exported in 1,722 ms. The most expensive queued preview was estimated at 19.08p. The full batch estimate was ₹0.371, or 3.71p per usable image. These are two views of the same run and should never be added together.

The 19.08p figure leaves less than one paisa of headroom. At the same rates and 8.90 MB, another 100 ms would put the last preview over budget. Even when all ten succeed, the batch cost exceeds the ₹0.10 delivery assumption in the business scenario below. Replacing that assumption with ₹0.371 gives about ₹15,090 incremental contribution per 10,000 sessions at the assumed lift and margin, before fixed costs. Use the common machine and verified rates for any launch decision.

**Changes tested on desktop Chrome** — Streaming gzip for the WASM runtime reduced reported cold transfer from 15.13 MB to 8.84 MB on the single upload. For three or more uncached product uploads on devices exposing at least four logical processors, [two or three workers](dist/frame-workers.js) isolate frames while the face detector starts. They receive only product pixels. Results appear in order. If a worker fails or times out, the normal path handles unfinished slots.

In a separate local comparison on the same ten public uploads, time to the last preview in three cold contexts was 1,518 / 1,241 / 1,276 ms before parallelisation and 1,104 / 734 / 841 ms afterwards. The median fell 34% and all ten output PNGs matched byte for byte. The slowest parallel run would exceed the illustrative per-slot price. This is a small engineering comparison. The 448-product run below tests the serial single-pair path.

### Practice results on 19 December

**Full gallery pass** · [Reproduce locally](tools/README.md#track-03) with `node benchmark-picks.mjs --all --detail`. Each of 448 products was paired once. All 321 portraits were used and 127 were repeated. The app produced 446 PNGs under 20 seconds. One product and one portrait failed. No detailed input was missing and no frame needed a fallback thumbnail. The [latest run](evidence/practice.json) took 220 ms at the median, 288 ms at p95 and 781 ms at the slowest success. Gallery preparation took 474 ms separately. The earlier build used in rehearsal had the same completion count, with a 200 ms median and 270 ms p95. These timings vary with machine load.

| Pose estimate | Darker, ready / attempted | Brighter, ready / attempted |
| --- | ---: | ---: |
| Left, below −10° | 17/17 | 33/33 |
| Front, within ±10° | 18/18 | 326/327 |
| Right, above 10° | 4/4 | 48/48 |

One portrait could not be classified, so the six cells account for 447 attempts. Four darker right turns are too few to infer reliability in low light. Prioritise that slice for the next blind comparison. Brightness uses a 0.93 threshold on the renderer estimate. A separate six-portrait thumbnail matrix uses a 0.96 split. The two smaller groups below overlap the full gallery.

These are reproducible engineering checks on an AMD Ryzen 7 6800H system in headless Chrome. They measure whether a PNG was produced within the time limit. Each run starts a new browser. The page and gallery load precede the timed loop. The timer includes input preparation for that pair, detection, rendering and PNG encoding. P95 and maximum cover successful attempts only. A rejected product counts against the success rate.

| Practice sample | Under 20 s | P95 | Slowest success | Gallery preparation |
| --- | ---: | ---: | ---: | ---: |
| Development, thumbnails | 39/40 | 338 ms | 769 ms | 373 ms |
| Second group, thumbnails | 40/40 | 247 ms | 598 ms | 379 ms |
| Development, detailed | 39/40 | 421 ms | 597 ms | 353 ms |
| Second group, detailed | 40/40 | 332 ms | 703 ms | 330 ms |

The groups use disjoint faces and products. Each row at a different resolution reuses the same pairs. Both groups are now visible to development. The detailed path uses local inputs capped at 1,600 pixels per side. Reproduce with the [browser checks](tools/README.md). There were no missing inputs or thumbnail retries in the two detailed runs.

On all 448 products, the detailed path extracted 442 directly, mirrored four angled rims and separated one dark frame from a gradient backdrop. Both resolutions rejected one severe angle. A separate test encoded all ten products on each of six portraits across three yaw ranges and two image brightness ranges. Those bins use a face-lighting proxy. They do not constitute a controlled relighting study. Hair intersections and far-side lens width on strong turns still need review.

**Sizing and review safeguards.** The opt-in adult iris estimate uses the [Google Research iris reference](https://research.google/blog/mediapipe-iris-real-time-iris-tracking-depth-estimation/) on sharp near-frontal images. Both diameters must agree within 12% and each must span at least 14 pixels. Entering a known pupil distance overrides the estimate. The band widths are illustrative. No physical size error has been measured. One portrait contributes at most one judge case across its ten looks and comparison. Built-in and library portraits are excluded. Reviewers must still recognise repeat uploads, and should test each distinct case on a fresh photo. The tab stores only an incremental number for linking the review rows.

### Review integrity

Each live camera session and its captured comparison share one review number. Exact copies of an uploaded portrait reuse that number in the same tab even if the file is renamed. The browser matches file bytes with a temporary SHA-256 digest. No identifiers derived from the file, filenames or images are included in the evidence export. A recrop or re-encoding can create a different file, so a reviewer still confirms that the wearers and cases are distinct. Clearing evidence resets the matching table.

The review log retains up to 60 attempts. If it drops a marked case or a verdict, the evaluation stays on hold and the export records incomplete evidence. Export the remaining entries, clear the log and rerun the assessment.

Marking any frame as a judge input marks its entire batch. A partial batch cannot pass review. Each replacement gets a new batch identifier, preserving the failed attempt. The [batch breakdown](dist/batch-proof.js) charges cumulative page transfer and elapsed time once per batch, plus all fixed attempt fees, then divides by the successful outputs. When none succeeded, cost per ready preview is undefined. This estimate is useful for budgeting. The stricter per-attempt calculation still controls the decision.

For each new incident, record the failed stage, lighting and pose group if available, expected action, severity and owner. Reproduce on a synthetic fixture, add a failing regression test and rerun the matching slice and the full set before re-enabling the affected path. Escalate any identity or privacy blocker immediately. [Monitor a review export locally](tools/monitor.mjs) to catch retake drift and timing, pricing or review gaps.

### Decisions made during the sprint

| Decision | Evidence or trade-off | Next check |
| --- | --- | --- |
| Keep the original face pixels and project the frame locally | Predictable latency and no external photo processing. Existing eyewear remains visible | Compare against paired references in a blinded trial |
| Analyse the selfie once, then render each product separately | A bad product can be replaced without losing nine results. Timing records include the queue wait | Verify cold start and sustained batches on the organisers' hardware |
| Offer higher-resolution files on demand in local practice | Four fewer mirrored rims across the gallery. Only the selected face and frames are fetched in detail | Inspect thin metal, asymmetric patterns and sunglasses |
| Keep human review for all fit and purchase decisions | Inputs can lack dimensions, prescription information or a clear front view | Record acceptance, rejected images and manual adjustments separately |
| Decline to infer glasses removal or hidden side artwork | Generating those regions could change the person's eyes or product identity | Request an unobstructed selfie and a frontal product shot |

**Track benchmark.** The official 40 pairs are hidden. The goal is at least 38 outputs under 20 seconds and a cost ceiling of ₹0.20 per image. Run the [practice benchmark](tools/benchmark-picks.mjs) locally to measure single-pair processing through PNG encoding. Its fixed, development-visible sample includes failures in the denominator. It cannot establish hidden-set performance, official size-band accuracy or blind preference. For visual review, compare matched products and wearers under two light levels and three angles. Randomise left and right, conceal method names, and record failures and ties as well as preferences. Do not count unpaired reference pages as votes.

**Timing scope.** The portrait timer starts on file selection or capture. Replacing a product on an existing portrait measures decode through both previews appearing. When starting with a product alone, preparation precedes the live or photo timer. Measure the entire customer journey separately, including page load, cropping, permission prompts and retries. An individual render time cannot establish end-to-end compliance.

## Impact and launch judgment

Randomise eligible sessions between RE:FIT and the existing flow, keeping products and prices comparable. Measure try-on to add-to-cart first. Use seven-day purchases, contribution after returns, staff interventions and latency to decide whether to expand. Cart and purchase attribution require commerce data. A store QR by itself supplies neither.

**Illustrative purchase scenario for 10,000 ten-frame sessions**

| Assumption | Calculation | Result |
| --- | --- | ---: |
| Purchase conversion | 4.0% → 4.4%, up 0.4 percentage points | 40 extra orders |
| Contribution | 40 × ₹500 per order | ₹20,000 |
| Delivery | ₹0.10 per full session × 10,000 | ₹1,000 |
| Staff intervention | 2% × 2/60 hours × ₹180/hour = ₹0.12 expected per session | ₹1,200 |
| Net before fixed costs | ₹20,000 − ₹1,000 − ₹1,200 | **₹17,800** |

The assumed **₹0.22 per session** includes delivery and expected staff time. It is independent of the **12p per-image** pricing example. Neither figure is measured. Break-even purchase lift is 0.044 percentage points. Zero lift loses ₹2,200. Replace these assumptions with measured rates before making an investment decision.

**Decision today — hold general release.** The next three steps depend on each other.

1. Research and store teams observe real decisions with consent, test handoff comprehension and count unresolved visits. Catalogue and optics specialists validate outer widths, five size bands, identity and turns across three angles and two lighting conditions.
2. Run unseen cases, matched blind staff comparisons and common-machine pricing. Privacy reviewers assess exposure of shared links and device retention. Finance validates actual session costs and contribution.
3. Only after those checks, test a 5% pilot against a holdout. Monitor cart additions, seven-day purchases, retakes, manual changes, returns and device-specific p95. Investigate a five-percentage-point rise in retakes. Revert to existing try-on on an identity or privacy incident, a budget or timing breach, or materially worse returns. Expand only with positive incremental contribution and acceptable returns.

## Five-minute demo

Follow the [GrowthX Builder Handbook, sections 10–12](https://growthx.club/docs/visionhack-builder-handbook#cover). Keep a clean recording ready and the spec, evaluation and attempt log one click away. Rehearse twice. Keep feedback scores off stage.

| Time | Live action |
| --- | --- |
| 0:00–0:30 | In one sentence explain who struggles to compare ten suggestions and why the change should improve try-on to add-to-cart. |
| 0:30–2:35 | Use a synthetic portrait. Show ten results, select Sienna and Orion Air, flip to the original and save the comparison. Create a store QR with sample preferences. Show the simulated staff fitting and explain that the IDs are illustrative. |
| 2:35–3:30 | Return to the ten. Deliberately replace the fourth product with an unreadable test image. Check nine usable previews and both favourites. Replace just that item with [its original front](dist/assets/front/RF-103.webp). |
| 3:30–5:00 | Show Product spec, both attempts in Review log, the 30° false accepts and restored 20° rule in Eval set. Open Cost per image, distinguish illustrative from actual rates and explain the hold decision. |
| 5:00–7:00 | Take questions and run new authorised sample inputs. State the expected result first. Keep failures visible. |

**Submission** — The handbook specifies 3:45–4:30 pm IST on 19 December. Submit through the check-in page with a live link, all code on the event GitLab, a README runnable on new data with `npm start`, and an end-to-end Loom accessible while signed out. Include a contribution line per builder. Save evaluation output with time and cost status, review the AI PM rubric and keep credentials and organiser data out of the repository. GitHub is the public mirror.

**Provenance** — The prototype began on 18 December before the sprint. The builder reports approval to continue it. The handbook normally requires a fresh start. Confirm the scope of the exception with the organisers and distinguish earlier work from sprint changes.
