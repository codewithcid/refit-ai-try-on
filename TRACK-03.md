# RE:FIT • AI Try-On | Product and evaluation brief

**Track 03 · AI PM · solo**
[Compare on a portrait](https://refit-vision-hack.vercel.app/#compare) · [Open evaluation](https://refit-vision-hack.vercel.app/#pilot) · [Open live AR](https://refit-vision-hack.vercel.app/)

## Customer decision

Start at [Your picks](https://refit-vision-hack.vercel.app/#picks). The shopper arrives with up to ten product suggestions. They want to check each on their own face, reduce the list to two and decide which looks worth trying in person. Preselection is upstream of this experience.

An online shopper has narrowed their choice to two frames. They want to see how the shapes sit around their eyes and brows, pick one, or take both options to a store. Switching between images captured at different angles makes it hard to tell whether a change comes from the frame or the pose. **That last sentence is the hypothesis to test.**

Lenskart's [FY26 annual report, omnichannel section](https://nsearchives.nseindia.com/corporate/LENSKART_24072026195947_SE_Intimation_AGM_Notice_Annual_Report_Non-Email_signed.pdf#page=46) describes shoppers browsing, using 3D try-on, consulting reviews and shortlisting frames. The [Q4 FY26 shareholder letter](https://assets.lenskart.com/documents/2026/05/20/ShareholderResult-Q4-2026.pdf#page=8) reports that digital channels influenced about half of India revenue in FY26. These sources establish channel relevance. They provide no estimate of comparison friction or RE:FIT's conversion lift.

| Stage | Baseline to observe | RE:FIT intervention | Evidence to collect |
| --- | --- | --- | --- |
| Pick two candidates | View ten products separately, try styles and remember a favourite | Fit ten products to one portrait and shortlist two | Count attempts, rejected inputs, completed sets and time to shortlist |
| Compare | Switch between previews or use screenshots | Pin the same pose, crop and scale in both columns | Time to a choice, retakes, alignment corrections |
| Decide | Ask a friend or store staff | Save a labelled comparison locally | Choice made and whether exported |
| Check physical fit | Visit an optician | Leave physical and prescription checks with staff | No automated clinical or purchase action |

**Field protocol.** With permission, observe at least five people making a real two-frame decision. Ask “Can you show me how you would choose between these?” Avoid naming the hypothesised problem first. Alternate which workflow goes first. Use equally difficult pairs, stop timing at a decision or timeout, and record unresolved cases separately. In Evaluation enter the two measured times, main obstacle and whether the person picked a pair. Export before reloading. Report sample size, paired differences and counts, including negative outcomes. The form starts empty. No interviews, tickets or customer results have been invented.

## Build contract

A successful photo attempt produces two labelled views of the same person. The wearer can inspect the original, swap either frame, adjust height, size, lateral position and tilt and export a PNG. The wearer judges realism. Face Landmarker estimates placement locally. The original face pixels form the base of both views. The photo path projects the front of the frame over the portrait. Live AR supports prepared meshes and curved, textured fronts with estimated arms.

| Input → action | Policy and output | Failure or human action | Verification |
| --- | --- | --- | --- |
| JPEG, PNG or WebP up to 12 MB → decode | Local only. Bound long edge to 1,600 px | Reject unreadable images. Ask for a new file | Browser invalid-file test |
| Portrait → landmarks | Screen for a single detected face, enough scale, uncropped anchor and acceptable pose | Retake when uncertain. Comparison defaults to 20° yaw. Your picks allows 32° with temple projection and can retry a missing face in an upper crop. Live AR follows one face | Cases 1–13 in [try-cases.js](dist/try-cases.js) and practice images |
| One portrait → ten products | Render in sequence using shared landmarks. Keep per-product status, allow replacements, shortlist two or export successful PNGs | Supply one product image per distinct ID. Review every result, especially existing spectacles, mirrored rims or hair crossing temples | [Shortlist and export test](tools/verify-picks.mjs) |
| Width → size | Use a measured full width, or an approximate five-band preset. With known PD, scale from the detected iris span. Otherwise use a 136 mm reference. Visual adjustment range is 78–122% | Width defaults to the face estimate. A preset is illustrative. Confirm dimensions before ordering | [Size tests](tests/collection.test.mjs) |
| Frame → overlay | Use a cached front render or trace two rims, suppress rear arms and infer tint from a product shot | Prefer a front view on plain light or transparent backing. Crop out text, inspect the bridge and adjust lens finish or retry | Cases 14–16 and [optics tests](tests/optics.test.mjs) |
| Uploaded frame → live | Map the front to a curved mesh and estimate sides from hinges. Match exposure and focus locally | Ask for camera access on request. Reject unsuitable images. Use a photo if WebGL 2 is unavailable | [Crop, live switch and still handoff](tools/verify-upload.mjs) |
| Pose + styles → compare | Render the same crop twice. Keep raw photo pixels local. No beauty filter | User checks identity, occlusion, frame fidelity and alignment. Retry or adjust | [Portrait browser test](tools/verify-portrait.mjs) plus human review |
| Camera → comparison | User taps Compare. Release the stream and process the still locally | Keep only a single wearer in view. Retry with a portrait after denial | [Simulated camera test](tools/verify-demo.mjs) |
| Comparison → PNG | Export only after explicit click. No background saving or sharing | User decides where to share it. Original mode disables export | Browser download assertion |
| Preview → purchase or clinical decision | No automatic purchase, payment, Rx or fit approval at any value | Refer to an optician for fit and prescription concerns | [Checks](https://refit-vision-hack.vercel.app/#checks) rejects unsupported actions |

Technical handoff from detector to renderer is `{code, pose?: {x, y, width, yaw, pitch, roll}}`. The first three pose fields are image pixels, rotations are radians. The review record contains attempt number, source, outcome code, elapsed ms, reported MB, optional style IDs, adjustment/export flags, judge flag and verdict. The export adds the active rules, cost assumptions, synthetic results, anonymous observations and hypothetical projection. No face coordinates, file names or photos enter the evidence export. A human reviewer sees the actual comparison separately on screen before entering the verdict. Distinctness of judge inputs is confirmed by the reviewer.

## Evaluation and decision

1. Start with the default 20° rule. Show the 21 labelled synthetic cases, including malformed input, blank frames and exact budget boundaries. Labels are fixed. Move to 30° and rerun to see which turns become false accepts. Restore 20° and repeat on a fresh portrait. The control affects photo comparison only.
2. For three unseen judge inputs, state the expected outcome first. Review identity preservation, correct frame geometry, believable bridge and eye alignment, and convincing compositing. Mark each independent attempt once. **Accept** requires all four. **Retry** covers visual misses and failed attempts. **Blocker** covers identity or privacy failures. Keep failed cases in the denominator. Never treat a style refresh on one input as a second judge.
3. Test strict limits. Exactly 20,000 ms or ₹0.20 fails. Local inference has no per-call API bill. Record the applicable rate per GB, machine cost per hour and other task costs from the organisers or provider. Use the browser transfer estimate as a sensitivity check. Cold load, camera permission delay and previously downloaded assets can differ widely. An unknown cost stays unverified.
4. The internal pilot rule requires ≥95% of synthetic cases, zero blockers, at least three marked judge attempts, all marked cases visually accepted, and estimated costs and times below both limits. This rule is our proposal. It is separate from the official judging bar. A passing estimate still needs actual cost verification.
5. Export evidence before reloading. The log is capped at 60 rows in memory. Rejected inputs retain a reason. Convert newly observed failures into de-identified test fixtures, add them to the suite and rerun before deployment. The photo tests cover deterministic policy and geometry. They cannot score photorealism.

**Current limitations.** Side poses, tinted backgrounds, rimless products, folded arms, existing spectacles and hair can cause poor composites. A detector may miss another face. One front view cannot establish exact side geometry, optical power or physical fit. Inferred arms and symmetric reconstruction can miss real product details. The separate comparison accepts two direct uploads or a handoff from Your picks. Leaving the photo tools clears the in-memory collection.

### Practice results on 19 December

**Full gallery pass** · [Reproduce locally](tools/README.md#track-03) with `node benchmark-picks.mjs --all --detail`. Each of 448 products was paired once. All 321 portraits were used and 127 were repeated. The app produced 446 PNGs under 20 seconds. One product view was too oblique to reconstruct and one portrait exceeded the pose limit. The median successful pair took 200 ms, p95 was 270 ms and the slowest took 598 ms. Shared gallery preparation took 345 ms. No detailed input was missing. No frame used a fallback thumbnail. Among the 446 successes, 50 had estimated yaw below −10°, 344 lay within ±10° and 52 exceeded 10°. This is a front-heavy set. The two smaller groups below overlap this run.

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

The economic hypothesis is that fewer abandoned comparisons increase purchase conversion. Use a randomised holdout with the same products, prices and session eligibility. Measure completed comparisons, purchase conversion within seven days, contribution net of returns, staff interventions and latency. Compare conversion on all eligible assigned sessions to avoid selecting only successful try-ons.

**Illustrative scenario** with 10,000 sessions, 4.0% baseline, 4.4% target, ₹500 contribution per order, ₹0.10 delivery per task, 2% staff review, two minutes at ₹180/hour. A 0.4 percentage-point lift means 40 incremental orders. Value is ₹20,000. Delivery costs ₹1,000 and support costs ₹1,200, leaving ₹17,800 before fixed costs. Break-even lift is 0.044 percentage points. With zero lift the same scenario loses ₹2,200. At 100 million eligible sessions the assumed ₹0.22 per session would cost ₹22 million before fixed costs. This is a sensitivity calculation, with no claim about actual volume or effect. If the contest includes support in task cost, this example exceeds the cap.

**Decision today** is to hold general release. First validate three unseen cases and costs, then review a consented, representative sample offline. Try a 5% pilot only after review. Stop on an identity/privacy incident, a threshold breach, or material deterioration in returns. Monitor retry rate, manual adjustments, conversion and device-specific p95. Treat a five-point rise in retake rate versus pilot baseline as a drift investigation trigger. Expand only with positive incremental contribution and acceptable return rates. Revert to existing try-on during an investigation.

## Five-minute demo

- **0:00–0:40** Explain the two-frame decision, show the reported baseline and separate observations from assumptions.
- **0:40–2:10** Put the ten supplied products on a judge's portrait. Inspect a turned view, select two, reveal the original, adjust and export. Show actual batch and item times.
- **2:10–3:10** Try a second portrait and use Live → Compare for the third person. Include a rejected input and recovery.
- **3:10–4:15** Mark verdicts, change the turn limit, rerun, restore and inspect the launch decision.
- **4:15–5:00** Show the break-even calculation, the largest unresolved failure and the decision you would make today.

Record a Loom from the working build with consent. Submit the correct role, project, user, differentiator, public code link, Loom and honest self-ratings by 4:30 PM IST. Do not publish private data, local evidence exports or credentials. The original prototype predates the sprint. The builder reports approval to continue it. Describe that history accurately.
