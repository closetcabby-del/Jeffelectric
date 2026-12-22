# Marketing attribution — development pilot
Status: **draft; not deployed**. Use synthetic records only in this public repository.

## What this change does
Existing Forminit delivery remains the single receipt/notification path. The original description remains intact; the website appends a versioned, machine-readable candidate source block to the existing message. It never changes service, price, routing, phone number, Google Ads bidding, conversion values or the existing receipt criteria. Only the source block travels with the enquiry; Google Analytics still receives the existing non-PII events only. Current website landing/service/estimate/photo/generator paths and the optional shared intake helper are covered. Same-tab non-direct touch is retained for 24 hours; direct or internal navigation does not overwrite it. No cross-tab, cross-device or long-term identity. No new SaaS required.

A Google click ID (GCLID/GBRAID/WBRAID), tagged campaign or referrer is a *candidate*, not proof of a paying customer's acquisition source. Untagged social/Google referrer is not proof of organic traffic. Conflicting tags and missing signals are unknown. The reporting adapter accepts a verified channel only when a trusted operator/provider has separately confirmed evidence. A referral or repeat customer can override the website candidate; preserve both in the authorized system.

## ServiceM8 pilot (owner review required; not yet configured)
1. In the existing ServiceM8 intake/online inquiry workflow, inspect the incoming Forminit email/job description for the complete JE_MARKETING_ATTRIBUTION_V1 block. Keep the block on the job diary if the inbox-to-job conversion truncates the description. Use an internal source field/badge if enabled; otherwise a structured staff note (source, evidence, verified by, time) is adequate for the pilot. Never add tracking identifiers to customer-facing invoices or quotes. Do not change existing quote/job templates without review.
2. For direct ServiceM8 Online Bookings or Simple Online Enquiries, use distinct documented utm_source values (google_ads, google_lsa, google_organic, facebook, etc.) only when the placement is specific to that channel. Never label a general website button with a hard-coded paid source.
3. Phone: preserve the existing business number/ring behavior and call forwarding. Compare provider call time/area code/duration to ServiceM8 calls; mark ambiguous matches candidate/unknown and explicitly ask 'How did you hear about us?' Don't claim a click equals a received call. Assess the native call-reporting option first; a dedicated call analytics provider needs separate approval.
4. A private backend can subscribe to job.created, job.quote_accepted, job.invoice_sent, job.completed and job.invoice_paid webhooks; retrieve the job using the REST API with minimum scoped authorization, idempotently upsert by job UUID, link to the lead_ref and store only the necessary fields. Authenticate and validate webhook callbacks; keep secret keys in a secret store, not frontend or this repo. Do not post live webhook subscriptions until approved. Reconcile multi-payment/refunds and all active/archived records with accounting before financial reporting.
5. Run the offline normalization/report builder with sanitized JSON. Example schema:
```json
{"from":"2026-12-01","to":"2026-12-31","adSpend":100,"jobs":[{"uuid":"synthetic-job","created_date":"2026-12-03","invoice_date":"2026-12-04","payment_date":"2026-12-05","status":"Completed","invoice_amount":150,"payment_amount":150,"description":"synthetic customer request","verified_source":"referral","verified_evidence":true}]}
```
Dates are America/Chicago date strings; amounts USD, ideally ex tax and net refunds; report notes describe limitations. The adapter reports verified and candidate channels separately, deduplicates job UUID and lead reference, and never labels a missing source paid. Job/invoice/payment windows differ. Only verified Google Ads payment is used in its verified ROAS subtotal. This is not the complete accounting ledger.
6. For the later Google Ads closed-loop phase, review Google Data Manager/enhanced conversions for leads, data use terms, consent and privacy disclosures; use approved privacy-preserving identifiers and qualified/sold outcomes, not duplicate website conversion events. Do not upload actual customer data or change bidding until mapping, deduplication and event values are approved.

## Test and release gates
Run `node --test tests/marketing-attribution.test.mjs tests/lead-attribution-report.test.mjs tests/generator-intake.test.mjs`. These checks use synthetic click IDs and mocked network; they do not create genuine leads. Before any production deployment:
- Review first-party identifier retention, customer privacy notice, consent integration (window.jeffMarketingConsent=false disables capture; GPC/DNT respected). Confirm explicit consent policy as needed; do not deploy until approved. Ensure Forminit's terms/configuration permits identifiers in the private enquiry payload.
- Test an approved sandbox/test inbox and ServiceM8 synthetic job: click from sample tagged URL; navigate internally; submit estimate/generator/photo; validate same receipt, original answers/photos, complete attribution fields and no PII in analytics. Verify opt-out form still succeeds.
- Simulate quote → work order → invoice → payment and compare report; confirm no duplicate job, lead, revenue, or submission. Verify refund/partial payment reconciliation before enabling production report uploads.
- Check current form delivery, mobile behavior and phone routing; verify GBP, organic, referral, repeat, Google Ads, Meta and unknown classifications, and native ServiceM8 booking links on actual destination paths.
- Phase 1 release only after leadership approval, with rollback by reverting the change (does not remove prior stored notes). Phase 2 private backend and call tracking remain separate; no purchase or ads change from this branch.

Official references:
- https://support.servicem8.com/help-center/servicem8-add-ons/services-online-booking/how-to-track-the-source-of-your-online-bookings
- https://developer.servicem8.com/docs/webhooks-overview
- https://developer.servicem8.com/reference/post_event_webhook_subscription
- https://support.google.com/google-ads/answer/2998031
- https://support.google.com/google-ads/answer/11021502
