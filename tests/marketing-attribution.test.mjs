import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
const script = fs.readFileSync(new URL('../lead-tracking.js', import.meta.url),'utf8');
function page(url, referrer='', store=new Map(), navigator={}, consent=undefined) {
  const storage={ getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k) };
  const window={ location:new URL(url), navigator, sessionStorage:storage, crypto:webcrypto, jeffMarketingConsent:consent };
  const document={referrer,addEventListener(){}};
  vm.runInNewContext(script,{window,document,URL,location:window.location});
  return {window,store};
}
function attach(p,form={}, data=new FormData()) {
  if(!data.has('fi-text-message'))data.set('fi-text-message','Customer description');
  p.window.JeffLeadAttribution.attach(data,form);
  return data.get('fi-text-message');
}
const home='https://jeffelectric.online/';
test('Google click identifier and campaign reach existing form message',()=>{
  const p=page(home+'?gclid=FAKE-TEST-123&utm_source=google&utm_medium=cpc&utm_id=2429');
  const text=attach(p);assert.match(text,/^Customer description/);assert.match(text,/channel=google_ads/);
  assert.match(text,/gclid=FAKE-TEST-123/);assert.match(text,/campaign_id=2429/);assert.match(text,/lead_ref=[0-9a-f-]{36}/);
});
test('retains source on same-tab internal navigation',()=>{
  const p=page(home+'?gclid=FAKE-TEST-123');
  assert.match(attach(page(home+'generator-intake.html',home,p.store)),/gclid=FAKE-TEST-123/);
});
test('new source supersedes prior touch',()=>{
  const p=page(home+'?gclid=FAKE-TEST-123');
  let t=attach(page(home+'?utm_source=facebook&utm_medium=paid_social','',p.store));
  assert.match(t,/channel=paid_social/);assert.doesNotMatch(t,/gclid=/);
});
test('tagged Google click without ID remains a candidate',()=>assert.match(attach(page(home+'?utm_source=google&utm_medium=cpc')),/evidence=campaign_tag/));
test('untagged social click is not claimed as paid',()=>assert.doesNotMatch(attach(page(home+'?fbclid=FAKE-TEST','https://l.facebook.com/')),/channel=paid_social/));
test('direct is unknown, not paid or organic',()=>assert.match(attach(page(home)),/channel=unknown/));
test('Google referrer alone is evidence only',()=>assert.match(attach(page(home,'https://www.google.com/search?q=private')),/evidence=referrer_only/));
test('conflicting source does not claim Google Ads or retain click ID',()=>{
 const t=attach(page(home+'?utm_source=facebook&utm_medium=paid_social&gclid=FAKE-TEST'));
 assert.match(t,/channel=unknown/);assert.doesNotMatch(t,/gclid=/);
});
test('privacy signal disables capture and clears previous attribution',()=>{
  const p=page(home+'?gclid=FAKE-TEST-123');const q=page(home+'?gclid=FAKE-NEW','',p.store,{globalPrivacyControl:true});
  assert.equal(attach(q),'Customer description');assert.equal(q.store.size,0);
});
test('explicit marketing opt-out does not change the customer message',()=>assert.equal(attach(page(home+'?gclid=FAKE-TEST','',new Map(),{},false)),'Customer description'));
test('ignores raw search terms, URL query and invalid tokens',()=>{
  const t=attach(page(home+'?utm_source=google&utm_medium=cpc&utm_term=private-name&gclid=bad%0Aline&email=person%40example.com'));
  assert.doesNotMatch(t,/private-name|person|gclid=|bad/);
});
test('stable lead reference on retry and idempotent attachment',()=>{
 const p=page(home+'?gclid=FAKE-TEST-123'), form={}, data=new FormData();
 const a=attach(p,form,data);assert.equal(attach(p,form,data),a);
 assert.equal(attach(p,form).match(/lead_ref=(.*)/)[1],a.match(/lead_ref=(.*)/)[1]);
});
test('expired session source is discarded',()=>{
 const p=page(home+'?gclid=FAKE-TEST-123'); const old=JSON.parse(p.store.get('jeff-lead-attribution-v1'));
 old.at-=25*3600000;p.store.set('jeff-lead-attribution-v1',JSON.stringify(old));
 assert.match(attach(page(home,'',p.store)),/channel=unknown/);
});
test('all supported form handlers call attach and preserve receipt flow',()=>{
 for(const name of ['forminit-enquiry.js','generator-intake.js','intake-submit.js'])
  assert.match(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'),/JeffLeadAttribution\?\.attach\(data, form\)/);
});

import {parseAttribution,report} from '../scripts/lead-attribution-report.mjs';
test('simulated paid form -> ServiceM8 description -> verified report',()=>{ const description=attach(page(home+'?gclid=SYNTHETIC-CLICK')); assert.equal(parseAttribution(description).confidence,'candidate'); const job={uuid:'synthetic-only',description,verified_source:'google_ads',verified_evidence:true,created_date:'2026-12-10',invoice_date:'2026-12-11',payment_date:'2026-12-12',status:'Completed',invoice_amount:500,payment_amount:500}; const r=report([job],'2026-12-01','2026-12-31',100); assert.equal(r.verifiedGooglePaidROAS,5); });
