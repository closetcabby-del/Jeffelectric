import test from 'node:test';import assert from 'node:assert/strict';
import {parseAttribution,report} from '../scripts/lead-attribution-report.mjs';
const tag='[JE_MARKETING_ATTRIBUTION_V1]\nchannel=google_ads\nevidence=google_click_identifier\nlead_ref=00000000-0000-4000-8000-000000000001\n[/JE_MARKETING_ATTRIBUTION_V1]';
const base={created_date:'2026-12-03',invoice_date:'2026-12-04',payment_date:'2026-12-05',status:'Completed',invoice_amount:1000,payment_amount:1000};
test('browser evidence is candidate not verified',()=>assert.equal(parseAttribution(tag).confidence,'candidate'));
test('unknown lead cannot be assumed organic',()=>assert.equal(parseAttribution('').channel,'unknown'));
test('verified referral overrides candidate Google source; duplicates and unpaid quotes not counted',()=>{
 const jobs=[{...base,uuid:'a',description:tag,verified_source:'referral',verified_evidence:true},{...base,uuid:'a',description:tag},
 {...base,uuid:'b',description:tag,verified_source:'google_ads',verified_evidence:true},
 {...base,uuid:'c',description:tag,status:'Quote'},{...base,uuid:'d',description:tag}];
 const out=report(jobs,'2026-12-01','2026-12-31',100);
 assert.equal(out.duplicateOrInvalid,1);assert.equal(out.verifiedGooglePaid,1000);assert.equal(out.verifiedGooglePaidROAS,10);
 assert.equal(out.rows.find(r=>r.channel==='referral').paid,1000);
 assert.equal(out.rows.find(r=>r.confidence==='candidate').soldJobs,1);
 assert.equal(out.distinctNewLeadRecords,1);
});
test('paid/invoice dates and lead-created dates evaluated independently',()=>{
 const out=report([{...base,uuid:'a',created_date:'2026-11-30',invoice_date:'2026-12-04',payment_date:'2027-01-01'}],'2026-12-01','2026-12-31',100);
 assert.equal(out.rows[0].newLeadRecords,0);assert.equal(out.rows[0].invoiced,1000);assert.equal(out.rows[0].paid,0);
});
