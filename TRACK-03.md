# RE:FIT • AI Try-On | Product and evaluation brief

**Track 03 · AI PM · solo**
[Compare on a portrait](https://refit-vision-hack.vercel.app/#compare) · [Open evaluation](https://refit-vision-hack.vercel.app/#pilot) · [Open live AR](https://refit-vision-hack.vercel.app/)

## Customer decision

An online shopper has narrowed their choice to two frames. They want to see how the shapes sit around their eyes and brows, pick one, or take both options to a store. Switching between images captured at different angles makes it hard to tell whether a change comes from the frame or the pose. **That last sentence is the hypothesis to test.**

Lenskart's [FY26 annual report, omnichannel section](https://nsearchives.nseindia.com/corporate/LENSKART_24072026195947_SE_Intimation_AGM_Notice_Annual_Report_Non-Email_signed.pdf#page=46) describes shoppers browsing, using 3D try-on, consulting reviews and shortlisting frames. The [Q4 FY26 shareholder letter](https://assets.lenskart.com/documents/2026/05/20/ShareholderResult-Q4-2026.pdf#page=8) reports that digital channels influenced about half of India revenue in FY26. These sources establish channel relevance. They provide no estimate of comparison friction or RE:FIT's conversion lift.

| Stage | Baseline to observe | RE:FIT intervention | Evidence to collect |
| --- | --- | --- | --- |
| Pick two candidates | Browse, try styles and remember a favourite | Try live, freeze a view or upload a portrait | Count attempts and refusals |
| Compare | Switch between previews or use screenshots | Pin the same pose, crop and scale in both columns | Time to a choice, retakes, alignment corrections |
| Decide | Ask a friend or store staff | Save a labelled comparison locally | Choice made and whether exported |
| Check physical fit | Visit an optician | Leave physical and prescription checks with staff | No automated clinical or purchase action |

**Field protocol.** With permission, observe at least five people making a real two-frame decision. Ask “Can you show me how you would choose between these?” Avoid naming the hypothesised problem first. Alternate which workflow goes first. Use equally difficult pairs, stop timing at a decision or timeout, and record unresolved cases separately. In Evaluation enter the two measured times, main obstacle and whether the person picked a pair. Export before reloading. Report sample size, paired differences and counts, including negative outcomes. The form starts empty. No interviews, tickets or customer results have been invented.

## Build contract

A successful photo attempt produces two labelled views of the same person. The wearer can inspect the original, swap either frame, adjust height, size, lateral position and tilt and export a PNG. The wearer judges realism. Face Landmarker estimates placement locally. The original face pixels form the base of both views. The photo path projects the front of the frame over the portrait. Live AR supports prepared meshes and curved, textured fronts with estimated arms.

| Input → action | Policy and output | Failure or human action | Verification |
| --- | --- | --- | --- |
| JPEG, PNG or WebP up to 12 MB → decode | Local only. Bound long edge to 1,600 px | Reject unreadable images. Ask for a new file | Browser invalid-file test |
| Portrait → landmarks | Screen for a single detected face, enough scale, uncropped anchor and acceptable pose | Retake when uncertain. Default maximum yaw 20°. Live AR follows one face and should be used alone | Cases 1–13 in [try-cases.js](dist/try-cases.js) |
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
3. Test strict limits. Exactly 20,000 ms or ₹0.20 fails. Local inference has no per-call API bill. Record the applicable rate per GB and other task costs from the organisers or provider. Use the browser transfer estimate as a sensitivity check. Cold load, camera permission delay and previously downloaded assets can differ widely. An unknown cost stays unverified.
4. The internal pilot rule requires ≥95% of synthetic cases, zero blockers, at least three marked judge attempts, all marked cases visually accepted, and estimated costs and times below both limits. This rule is our proposal. It is separate from the official judging bar. A passing estimate still needs actual cost verification.
5. Export evidence before reloading. The log is capped at 60 rows in memory. Rejected inputs retain a reason. Convert newly observed failures into de-identified test fixtures, add them to the suite and rerun before deployment. The photo tests cover deterministic policy and geometry. They cannot score photorealism.

**Current limitations.** Side poses, tinted backgrounds, rimless products, folded arms, existing spectacles and hair can cause poor composites. A detector may miss another face. One front view cannot establish exact side geometry, optical power or physical fit. Uploaded styles last for the current comparison and its live session. The comparison strip keeps the 15 bundled styles plus up to two uploads even if the separate ReFrame catalogue is changed.

**Timing scope.** The portrait timer starts on file selection or capture. Replacing a product on an existing portrait measures decode through both previews appearing. When starting with a product alone, preparation precedes the live or photo timer. Measure the entire customer journey separately, including page load, cropping, permission prompts and retries. An individual render time cannot establish end-to-end compliance.

## Impact and launch judgment

The economic hypothesis is that fewer abandoned comparisons increase purchase conversion. Use a randomised holdout with the same products, prices and session eligibility. Measure completed comparisons, purchase conversion within seven days, contribution net of returns, staff interventions and latency. Compare conversion on all eligible assigned sessions to avoid selecting only successful try-ons.

**Illustrative scenario** with 10,000 sessions, 4.0% baseline, 4.4% target, ₹500 contribution per order, ₹0.10 delivery per task, 2% staff review, two minutes at ₹180/hour. A 0.4 percentage-point lift means 40 incremental orders. Value is ₹20,000. Delivery costs ₹1,000 and support costs ₹1,200, leaving ₹17,800 before fixed costs. Break-even lift is 0.044 percentage points. With zero lift the same scenario loses ₹2,200. At 100 million eligible sessions the assumed ₹0.22 per session would cost ₹22 million before fixed costs. This is a sensitivity calculation, with no claim about actual volume or effect. If the contest includes support in task cost, this example exceeds the cap.

**Decision today** is to hold general release. First validate three unseen cases and costs, then review a consented, representative sample offline. Try a 5% pilot only after review. Stop on an identity/privacy incident, a threshold breach, or material deterioration in returns. Monitor retry rate, manual adjustments, conversion and device-specific p95. Treat a five-point rise in retake rate versus pilot baseline as a drift investigation trigger. Expand only with positive incremental contribution and acceptable return rates. Revert to existing try-on during an investigation.

## Five-minute demo

- **0:00–0:40** Explain the two-frame decision, show the reported baseline and separate observations from assumptions.
- **0:40–2:10** Open a judge's portrait, change look B with a front product shot, reveal the original, adjust and export. Show the actual time.
- **2:10–3:10** Try a second portrait and use Live → Compare for the third person. Include a rejected input and recovery.
- **3:10–4:15** Mark verdicts, change the turn limit, rerun, restore and inspect the launch decision.
- **4:15–5:00** Show the break-even calculation, the largest unresolved failure and the decision you would make today.

Record a Loom from the working build with consent. Submit the correct role, project, user, differentiator, public code link, Loom and honest self-ratings by 4:30 PM IST. Do not publish private data, local evidence exports or credentials. The original prototype predates the sprint. The builder reports approval to continue it. Describe that history accurately.
