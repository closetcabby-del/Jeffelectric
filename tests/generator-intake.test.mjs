import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const base = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, base), 'utf8');
const script = read('generator-intake.js');
const pages = ['generator-intake.html','standby-generator-installation.html'];

for (const page of pages) {
  test(page + ' initializes immediately after its form, with all required fields', () => {
    const html = read(page);
    const form = html.match(/<form data-forminit="generator-intake"[\s\S]*?<\/form>/)?.[0];
    assert.ok(form);
    assert.match(form, /action="https:\/\/forminit\.com\/f\/pojgp0vhkve"/);
    for (const field of ['fi-sender-fullName','fi-phone-phoneNumber','fi-text-serviceAddress','fi-text-zipCode','fi-sender-email','fi-select-preferredContact','fi-select-preferredLanguage','fi-file-photo[]','fi-text-message']) {
      assert.ok(form.includes('name="'+field+'"'), field);
    }
    assert.ok(html.indexOf('src="/generator-intake.js?') > html.indexOf('</form>'));
    assert.equal((html.match(/src="\/generator-intake\.js\?/g) || []).length, 1);
    assert.doesNotMatch(html, /forminit-enquiry\.js|window\.addEventListener\('load'/);
  });
}

function harness({response={success:true, submission:{hashId:'SIMULATED'}}, httpStatus=200, reject=false}={}) {
  const field = (name, value='', required=false) => ({
    name,value,required,files:[],error:'', listeners:{},
    addEventListener(type, fn) { this.listeners[type]=fn; },
    setCustomValidity(msg) { this.error=msg; },
    get validity() { return {valid:!this.error&&(!this.required||!!this.value)}; },
    get validationMessage() { return this.error||'Please fill out this field.'; },
    reportValidity() { return this.validity.valid; },
  });
  const fields = [
    field('fi-sender-fullName','Synthetic QA',true),
    field('fi-phone-phoneNumber','(202) 555-0142',true),
    field('fi-text-serviceAddress','TEST ONLY',true),
    field('fi-text-zipCode','77502',true),
    field('fi-sender-email'),
    field('fi-select-preferredContact','Phone call'),
    field('fi-select-preferredLanguage'),
    field('fi-file-photo[]'),
    field('fi-text-message'),
  ];
  const map = Object.fromEntries(fields.map(f=>[f.name,f]));
  const button={disabled:true,textContent:'Send generator questionnaire'};
  const status={textContent:'Loading questionnaire…'};
  const form={
    action:'https://forminit.com/f/pojgp0vhkve',listeners:{},attrs:{},
    elements:{namedItem:name=>map[name]},
    querySelector(selector) {
      if(selector==='button[type="submit"]')return button;
      if(selector==='[data-form-status]')return status;
      if(selector==='input[type="file"]')return map['fi-file-photo[]'];
      throw Error(selector);
    },
    querySelectorAll(){return [{value:' QA generator ',dataset:{question:'Preferred brand or model'}},{value:'',dataset:{question:'Optional unanswered'}}];},
    addEventListener(type,fn){this.listeners[type]=fn;},
    reportValidity(){
      const invalid=fields.find(f=>!f.validity.valid);
      if(invalid){this.listeners.invalid({target:invalid}); return false;}return true;
    },
    setAttribute(name,value){this.attrs[name]=value;},
    removeAttribute(name){delete this.attrs[name];},
    replaceWith(el){this.confirmation=el;},
  };
  let requests=[], tracked=0;
  class MockFormData extends Map {
    constructor(){super(fields.map(f=>[f.name,f.value])); if(map['fi-file-photo[]'].files.length)this.set('fi-file-photo[]',map['fi-file-photo[]'].files);}
  }
  const document={
    querySelector:()=>form,
    createElement(tag){return {tag,children:[],setAttribute(){},append(...children){this.children.push(...children);},focus(){this.focused=true;}};}
  };
  runInNewContext(script,{document,window:{jeffTrackLead(){tracked++;}},FormData:MockFormData,AbortController,setTimeout,clearTimeout,
    fetch:async(url,options)=> {
      requests.push({url,options});
      if(reject)throw new Error('Mock network error');
      return {ok:httpStatus>=200&&httpStatus<300,status:httpStatus,json:async()=>response};
    }
  });
  return {form,button,status,map,requests,tracked:()=>tracked,
    async submit(){let prevented=false;await form.listeners.submit({preventDefault(){prevented=true;}});assert.ok(prevented);}
  };
}
test('button enabled immediately, without window load',()=>{
  const h=harness();
  assert.equal(h.button.disabled,false); assert.equal(h.status.textContent,'');
});
test('correct required fields, phone, conditional email and photo validation before any request',async()=>{
  const h=harness();
  h.map['fi-phone-phoneNumber'].value='12345'; await h.submit();
  assert.match(h.status.textContent,/10-digit/); assert.equal(h.requests.length,0);
  h.map['fi-phone-phoneNumber'].value='2025550142';
  h.map['fi-select-preferredContact'].value='Email'; await h.submit();
  assert.equal(h.map['fi-sender-email'].required,true); assert.equal(h.requests.length,0);
  h.map['fi-select-preferredContact'].value='Text message';
  h.map['fi-file-photo[]'].files=[{name:'big.jpg',type:'image/jpeg',size:9*1024*1024}];
  await h.submit(); assert.match(h.status.textContent,/8 MB/); assert.equal(h.requests.length,0);
  h.map['fi-file-photo[]'].files=[{name:'image.heic',type:'image/heic',size:20}];
  await h.submit(); assert.match(h.status.textContent,/JPG, PNG or WebP/); assert.equal(h.requests.length,0);
});
test('serializes optional questionnaire answers, normalizes phone, omits absent photo and email',async()=>{
  const h=harness();
  await h.submit();
  assert.equal(h.requests.length,1);
  const {url,options}=h.requests[0];
  assert.equal(url,h.form.action); assert.equal(options.method,'POST');
  assert.equal(options.body.get('fi-phone-phoneNumber'),'+12025550142');
  assert.match(options.body.get('fi-text-message'),/Preferred brand or model: QA generator/);
  assert.doesNotMatch(options.body.get('fi-text-message'),/Optional unanswered/);
  assert.ok(!options.body.has('fi-sender-email')&&!options.body.has('fi-file-photo[]'));
  assert.equal(h.form.confirmation.children[0].textContent,'Questionnaire received');
  assert.equal(h.tracked(),1);
});
test('photo and email retained when provided',async()=>{
  const h=harness();
  h.map['fi-file-photo[]'].files=[{name:'test.jpg',type:'image/jpeg',size:100}];
  h.map['fi-select-preferredContact'].value='Email';h.map['fi-sender-email'].value='test@example.com';
  await h.submit();
  const body=h.requests[0].options.body;
  assert.equal(body.get('fi-sender-email'),'test@example.com');assert.equal(body.get('fi-file-photo[]')[0].name,'test.jpg');
});
for(const [label,options,pattern] of [
  ['HTTP rejection',{httpStatus:400,response:{success:false}},/could not confirm/],
  ['missing receipt',{response:{success:true}},/could not confirm/],
  ['network failure',{reject:true},/could not connect/],
  ['upload rejection',{httpStatus:413},/Photos are too large/],
]){
  test(label+' enables retry, preserves fields and never reports success',async()=>{
    const h=harness(options);await h.submit();
    assert.match(h.status.textContent,pattern);assert.equal(h.button.disabled,false);
    assert.equal(h.map['fi-sender-fullName'].value,'Synthetic QA');
    assert.equal(h.form.confirmation,undefined);assert.equal(h.tracked(),0);
  });
}
