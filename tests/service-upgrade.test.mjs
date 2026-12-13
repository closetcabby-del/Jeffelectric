// Offline fixtures. No test submissions reach Forminit, Google or the job inbox.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const path='/200-amp-service-upgrade.html', page=read(path.slice(1));
test('the upgrade estimate stays local and keeps the production form contract',()=>{
  assert.equal((page.match(/<form\b/g)||[]).length,1);
  assert.ok(page.includes('id="estimate"') && page.includes('href="#estimate"'));
  const form = html => html.match(/<form\b[\s\S]*?<\/form>/)[0];
  const contract = html => [...form(html).matchAll(/(?:name|action)="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(contract(page),contract(read('index.html')));
  assert.match(page,/value="Panel Repair &amp; Replacement" selected>200-amp service upgrade/);
  assert.equal((page.match(/src="\/forminit-enquiry.js"/g)||[]).length,1);
  assert.match(read('electrical-panel-replacement.html'),/200-amp-service-upgrade\.html#estimate/);
});
function fixture(result,service='Panel Repair & Replacement') {
  const listeners={}, events=[], requests=[], button={},status={};
  const photos={files:[],addEventListener(){},setCustomValidity(){}};
  const form={
    action:'offline',dataset:{forminit:'estimate'},elements:{namedItem:()=>null},
    reportValidity:()=>true,replaceWith(){this.done=true},
    addEventListener:(key,fn)=>listeners[key]=fn,
    querySelector:s=>s.includes('file')?photos:s.includes('button')?button:status
  };
  const context=vm.createContext({
    window:{gtag:(...args)=>events.push(args)},location:{pathname:path},
    document:{documentElement:{lang:'en'},querySelector:()=>form,addEventListener:(key,fn)=>listeners[key]=fn,
      createElement:()=>({append(){},setAttribute(){},focus(){}})},
    FormData:class extends Map {constructor(){
      super([['fi-phone-phoneNumber','2025550100'],['fi-select-serviceType',service],['fi-text-message','mock-only']]);
      listeners.formdata({formData:this});
    }},
    fetch:async(url,args)=>{requests.push(args.body);return {ok:true,json:async()=>result}}
  });
  const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(x=>x[1].includes("'formdata'"));
  for(const js of [script[1],read('lead-tracking.js'),read('forminit-enquiry.js')]) vm.runInContext(js,context);
  return {events,requests,form,status,button,submit:()=>listeners.submit({preventDefault(){}})};
}
test('one received estimate yields one event and no customer fields', async()=>{
  const t=fixture({success:true,submission:{hashId:'receipt'}});
  await Promise.all([t.submit(),t.submit()]);
  assert.equal(t.requests.length,1);
  assert.equal(t.requests[0].get('fi-text-message'),'[200-amp service upgrade] mock-only');
  assert.equal(t.form.done,true);
  assert.equal(JSON.stringify(t.events),JSON.stringify([['event','generate_lead',{page_path:path}]]));
});
test('a missing receipt or rejected submission records no lead and allows retry', async()=>{
  for (const result of [{success:true},{success:false}]) {
    const t=fixture(result,'Something else'); await t.submit();
    assert.equal(t.events.length,0);
    assert.equal(t.requests[0].get('fi-text-message'),'mock-only');
    assert.equal(t.button.disabled,false);
    assert.match(t.status.textContent,/couldn’t confirm/);
  }
});
