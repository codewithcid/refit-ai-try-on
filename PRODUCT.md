# RE:FIT · Which two frames are worth trying in person?

**Fund a comparison test. Hold general release.** Find out whether shoppers struggle to choose between frames, find them in store, or both.

## P1 · The shopper’s decision

A shopper with ten recommendations wants to compare shapes around their eyes, keep two exact choices and ask an optician whether the bridge fits.

- **What happens today.** Lenskart describes digital shortlisting followed by online purchase or a store trial. Digital activity influenced about half of India revenue in FY26. [Annual report, p. 30](https://nsearchives.nseindia.com/corporate/LENSKART_24072026195947_SE_Intimation_AGM_Notice_Annual_Report_Non-Email_signed.pdf#page=46)
- **Where the decision can break.** An [App Store reviewer](https://apps.apple.com/us/app/lenskart-eyewear/id970343205?platform=iphone&see-all=reviews) valued comparing frames on their own face. A [Lenskart shopper](https://www.reddit.com/r/indiasocial/comments/1pxk9sb/update_lenskart_glasses_44k_vs_local_glasses_w/) found none of their online shortlist in store. These are anecdotes. We have no measured failure rate or first-hand interviews.

[RE:FIT](https://refit-vision-hack.vercel.app/#picks) analyses one selfie locally. Shoppers flip between two frames and the original, then share ranked IDs and fitting preferences by seven-day QR without sharing the selfie. Staff confirm stock and fit. **An accurate shortlist can still lead to a wasted trip.** Track whether staff can produce either requested frame.

## P4 · What would make this pay?

Lenskart reported **38.59 million virtual try-ons** in its Indian mobile apps in FY25. One shopper can try many frames. Measure eligible sessions and attempts per session before forecasting volume. [Lenskart prospectus, p. 294](https://static.lenskart.com/media/desktop/corporate/LenskartSolutionsLimited-RHP_signed.pdf#page=299)

**Try-on to add-to-cart** — Share of eligible assigned sessions adding any of the ten suggested products to cart in-session. Include failed starts. Randomise shoppers before rendering against today’s experience with identical products and prices. Separately measure seven-day purchases across channels, deduplicating orders. Both baselines require commerce data.

**Hypothetical economics for 10,000 ten-frame sessions.** Raising purchases from 4.0% to 4.4% adds 40 orders × ₹500 contribution = ₹20,000. Each session costs ₹0.10 for delivery plus ₹0.12 for staff (2% × 2/60 hours × ₹180/hour). Subtract ₹2,200 for **₹17,800 before fixed costs**. Break-even lift is 0.044 percentage points. Zero lift loses ₹2,200.

**The contest ceiling can still lose money.** At ₹2 incremental contribution per session, subtract staff time and divide by ten renders. Break-even delivery is **18.8 paise per image**. Replacing the delivery assumption with 19p per image meets the price test yet loses ₹200. Retries lower the ceiling. The [12p example](TRACK-03.md#cost-per-image) is illustrative. Finance must verify costs and margin after returns.

## P6 · How Lenskart should expand responsibility

1. **Observe first.** Research and store leads watch five consenting shoppers compare equally difficult pairs in alternating workflow order. Record decision time, timeouts, corrections and unavailable products. If stock blocks more choices than comparison, prioritise availability checks.
2. **Earn a 5% pilot.** Optics and catalogue teams validate five width bands, turned faces, lighting and matched blind comparisons. Privacy reviews shared links. Engineering verifies [quality and cost gates](TRACK-03.md#evaluation-and-decision). Analytics sizes the experiment from the measured baseline. Keep today’s try-on available for rollback.
3. **Expand only on incremental value.** Growth and Finance require improved cart additions, positive incremental contribution and stable returns. Retail can then trial a read-only availability check and suggest in-stock alternatives for shopper approval. Keep fit and substitutions under human control. Revert on identity or privacy incidents, budget breaches or materially worse returns.

## P3 · Check a review before expanding

**Live service health** — The [AWS dashboard](aws/README.md#read-the-dashboard) tracks cloud Passport creation, lookup, revocation and backend failures. A separate opt-in in **Your picks** reports attempted, ready and under-20-second slots and elapsed batch time. Repeated scans and demo sessions count. Use this signal to investigate service problems. It cannot measure unique store visits, purchasing intent or lift. The shopper can still present a standard QR when the cloud link service is unavailable.

In **Evaluation**, mark unseen cases, review every slot and choose **Export evidence**. Keep the file private. Run the [offline monitor](tools/monitor.mjs) on that export. Gallery archives and `npm run evaluate` reports have different formats.

```sh
node tools/monitor.mjs path/to/refit-evidence.json
node tools/monitor.mjs path/to/refit-evidence.json --cloudwatch > metrics.json
```

Only marked, non-demo attempts contribute to attempt counts and p95. **QueueBreaches** counts attempts where the slot took under 20 seconds but elapsed time from batch start reached 20 seconds. Retakes count a failed attempt or a reviewer’s Retry once. Add `--baseline-retake-pct N` with a measured percentage from a comparable cohort. A rise of at least five percentage points triggers a hold. Without a baseline, drift is omitted.

**Hold = 1** means investigate before proceeding. Review blockers immediately, inspect failures by input type, add a de-identified regression case and rerun. A zero still requires verified costs and human approval. Exit 2 with empty stdout means the export or options failed validation. Use a fresh complete log with marked cases. The monitor reruns the checks and compares summaries. An unsigned export cannot prove provenance.

The optional file contains only fixed numeric metrics under `REFIT/Review`. Review it locally. An authorised operator can manually use it as [CloudWatch PutMetricData](https://docs.aws.amazon.com/cli/latest/reference/cloudwatch/put-metric-data.html) JSON input in `us-east-1`. Submit each snapshot at most once. The tool uses no credentials and sends nothing.
