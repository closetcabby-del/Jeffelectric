// Offline/read-only report builder. Reads normalized ServiceM8 job records from stdin.
// No network access, external writes or customer contact data. Use trusted normalized fields only.
import { pathToFileURL } from 'node:url';
const channels=new Set(['google_ads','google_lsa','google_organic','paid_social','organic_social','referral','repeat','other_tagged','unknown']);
const block=/\[JE_MARKETING_ATTRIBUTION_V1\]\n([\s\S]*?)\n\[\/JE_MARKETING_ATTRIBUTION_V1\]/g;
export function parseAttribution(message=''){
  const matches=[...String(message).matchAll(block)];
  if(!matches.length) return {channel:'unknown',confidence:'unknown'};
  const fields=Object.fromEntries(matches.at(-1)[1].split('\n').filter(x=>x.includes('=')).map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)]));
  if(!channels.has(fields.channel)) return {channel:'unknown',confidence:'unknown'};
  return {channel:fields.channel,confidence:fields.channel==='unknown'?'unknown':'candidate',
    lead_ref:/^[0-9a-f-]{36}$/i.test(fields.lead_ref||'')?fields.lead_ref:undefined,evidence:fields.evidence||'unverified'};
}
export function report(jobs,from,to,adSpend=0){
 const amounts=new Map(), uniq=new Map(), globalLeads=new Set(); 
 let rejected=0;
 for(const j of jobs){
  if(!j.uuid||uniq.has(j.uuid)){rejected++;continue;}
  uniq.set(j.uuid,j);
 }
 const inWindow=x=>typeof x==='string'&&x.slice(0,10)>=from&&x.slice(0,10)<=to;
 const money=x=>Number.isFinite(Number(x))&&Number(x)>=0?Math.round(Number(x)*100):0;
 for(const j of uniq.values()){
  const tag=parseAttribution(j.description);
  // verified_source must come from an operator-reviewed or trusted provider match, not browser text.
  const trusted=channels.has(j.verified_source)&&j.verified_source!=='unknown'&&j.verified_evidence===true;
  const channel=trusted?j.verified_source:tag.channel, confidence=trusted?'verified':tag.confidence;
  const k=channel+'|'+confidence;
  const r=amounts.get(k)||{channel,confidence,leadKeys:new Set(),soldJobs:0,invoicedCents:0,paidCents:0};
  if(inWindow(j.created_date)){r.leadKeys.add(tag.lead_ref||j.uuid);globalLeads.add(tag.lead_ref||j.uuid);}
  if(j.status==='Completed'&&inWindow(j.invoice_date)&&money(j.invoice_amount)>0){r.soldJobs++;r.invoicedCents+=money(j.invoice_amount);}
  if(j.status==='Completed'&&inWindow(j.payment_date))r.paidCents+=money(j.payment_amount);
  amounts.set(k,r);
 }
 const rows=[...amounts.values()].map(({leadKeys,invoicedCents,paidCents,...r})=>({...r,newLeadRecords:leadKeys.size,invoiced:invoicedCents/100,paid:paidCents/100}));
 const verifiedGoogle=rows.find(r=>r.channel==='google_ads'&&r.confidence==='verified')?.paid||0;
 return {from,to,adSpend,records:uniq.size,duplicateOrInvalid:rejected,distinctNewLeadRecords:globalLeads.size,rows,
 verifiedGooglePaid:verifiedGoogle,verifiedGooglePaidROAS:adSpend>0?verifiedGoogle/adSpend:null,
 note:'Only verified Google Ads paid revenue contributes to verified ROAS. Invoice totals may include tax; use ex-tax net revenue for financial ROAS. Candidate rows are not confirmed. Input completeness and payment history must be reconciled.'};
}
if (process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let raw='';for await(const chunk of process.stdin)raw+=chunk;
 const input=JSON.parse(raw);console.log(JSON.stringify(report(input.jobs,input.from,input.to,input.adSpend),null,2));
}
