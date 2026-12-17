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
    assert.match(form, /data-photo-status/);
    assert.match(form, /data-photo-list/);
    assert.match(form, /up to 20 JPG/);
    assert.match(form, /action="https:\/\/forminit\.com\/f\/pojgp0vhkve"/);
    for (const field of ['fi-sender-fullName','fi-phone-phoneNumber','fi-text-serviceAddress','fi-text-zipCode','fi-sender-email','fi-select-preferredContact','fi-select-preferredLanguage','fi-file-photo[]','fi-text-message']) {
      assert.ok(form.includes('name="'+field+'"'), field);
    }
    assert.ok(html.indexOf('src="/generator-intake.js?') > html.indexOf('</form>'));
    assert.equal((html.match(/src="\/generator-intake\.js\?/g) || []).length, 1);
    assert.doesNotMatch(html, /forminit-enquiry\.js|window\.addEventListener\('load'/);
  });
}

function harness({response={success:true, submission:{hashId:'SIMULATED'}}, httpStatus=200, reject=false, failDecode=false, encodedBytes=500_000}={}) {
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
  const makeElement = tag => ({
    tag,children:[],listeners:{},setAttribute(){},append(...children){this.children.push(...children);},
    replaceChildren(){this.children=[];},addEventListener(type,fn){this.listeners[type]=fn;},focus(){this.focused=true;}
  });
  const photoStatus=makeElement('p'),photoList=makeElement('ul');
  const form={
    action:'https://forminit.com/f/pojgp0vhkve',listeners:{},attrs:{},
    elements:{namedItem:name=>map[name]},
    querySelector(selector) {
      if(selector==='button[type="submit"]')return button;
      if(selector==='[data-form-status]')return status;
      if(selector==='input[type="file"]')return map['fi-file-photo[]'];
      if(selector==='[data-photo-status]')return photoStatus;
      if(selector==='[data-photo-list]')return photoList;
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
    constructor(){super(fields.map(f=>[f.name,f.value]));}
    append(key,value){if(!this.has(key))this.set(key,[]);this.get(key).push(value);}
  }
  let encodes=0;
  class MockImage {
    constructor(){this.naturalWidth=4032;this.naturalHeight=3024;}
    set src(value){if(failDecode)this.onerror();else this.onload();}
  }
  const document={
    querySelector:()=>form,
    createElement(tag){
      if(tag==='canvas')return {
        getContext(){return {fillRect(){},drawImage(){}};},
        toBlob(callback,type){encodes++;callback(new Blob([new Uint8Array(encodedBytes)],{type}));}
      };
      return makeElement(tag);
    }
  };
  const URLMock={createObjectURL:()=> 'blob:mock',revokeObjectURL(){}};
  runInNewContext(script,{document,window:{jeffTrackLead(){tracked++;}},FormData:MockFormData,AbortController,setTimeout,clearTimeout,Image:MockImage,URL:URLMock,File,
    fetch:async(url,options)=> {
      requests.push({url,options});
      if(reject)throw new Error('Mock network error');
      return {ok:httpStatus>=200&&httpStatus<300,status:httpStatus,json:async()=>response};
    }
  });
  return {form,button,status,map,requests,photoStatus,photoList,tracked:()=>tracked,encodes:()=>encodes,
    pick(files){const input=map['fi-file-photo[]'];input.files=files;input.listeners.change();input.files=[];},
    remove(index){photoList.children[index].children[1].listeners.click();},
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
  h.pick([{name:'big.jpg',type:'image/jpeg',size:36_000_000}]);
  await h.submit(); assert.match(h.status.textContent,/35 MB/); assert.equal(h.requests.length,0);
  h.remove(0);
  h.pick([{name:'image.heic',type:'image/heic',size:20}]);
  await h.submit(); assert.match(h.status.textContent,/JPG, PNG and WebP/); assert.equal(h.requests.length,0);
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
  h.pick([{name:'test.jpg',type:'image/jpeg',size:100}]);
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


const fakePhoto = (n,size) => ({name:'photo'+n+'.jpg',type:'image/jpeg',size,lastModified:n});
test('accepts 20 photos across multiple picker batches, allows removal, avoids duplicates',async()=>{
  const h=harness();
  const first=Array.from({length:10},(_,i)=>fakePhoto(i,750_000));
  const second=Array.from({length:10},(_,i)=>fakePhoto(i+10,750_000));
  h.pick(first); h.pick([...second,first[0]]);
  assert.match(h.photoStatus.textContent,/20 of 20/);
  assert.equal(h.photoList.children.length,20);
  h.pick([fakePhoto(20,750_000)]);
  assert.match(h.photoStatus.textContent,/no more than 20/);
  await h.submit(); assert.equal(h.requests.length,0);
  h.remove(20);
  assert.match(h.photoStatus.textContent,/20 of 20/);
  await h.submit();
  const uploads=h.requests[0].options.body.get('fi-file-photo[]');
  assert.equal(uploads.length,20);assert.equal(h.encodes(),0);
  assert.equal(uploads.reduce((s,f)=>s+f.size,0),15_000_000);
});
test('larger selection is resized to the 20 MB budget without dropping any photos',async()=>{
  const h=harness();
  const small=fakePhoto(0,500_000);
  h.pick([small,...Array.from({length:19},(_,i)=>fakePhoto(i+1,4_000_000))]);
  assert.match(h.photoStatus.textContent,/resized before sending/);
  await h.submit();
  const uploads=h.requests[0].options.body.get('fi-file-photo[]');
  assert.equal(uploads.length,20);assert.equal(uploads[0],small);assert.equal(h.encodes(),19);
  assert.ok(uploads.reduce((s,f)=>s+f.size,0)<=20_000_000);
  assert.equal(h.form.confirmation.children[0].textContent,'Questionnaire received');
});
test('resize failure preserves selected photos and does not send partial submission',async()=>{
  const h=harness({failDecode:true});
  h.pick([fakePhoto(0,12_000_000),fakePhoto(1,12_000_000)]);
  await h.submit(); assert.match(h.status.textContent,/could not prepare photo/);
  assert.equal(h.requests.length,0);assert.equal(h.button.disabled,false);
  assert.equal(h.photoList.children.length,2);assert.equal(h.map['fi-file-photo[]'].disabled,false);
});
test('uploaded photos remain selected on server rejection',async()=>{
  const h=harness({httpStatus:400,response:{success:false}});
  h.pick([fakePhoto(0,1000),fakePhoto(1,1000)]);await h.submit();
  assert.equal(h.photoList.children.length,2);
  assert.equal(h.requests.length,1);assert.equal(h.button.disabled,false);
  assert.equal(h.form.confirmation,undefined);
});
