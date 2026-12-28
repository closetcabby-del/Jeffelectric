/* Basic consent mode: no Google script or event prior to an opt-in. */
(() => {
  'use strict';
  const KEY = 'je-privacy-choice-v1';
  const MAX_AGE = 180 * 24 * 60 * 60 * 1000;
  const GA = 'G-4BK4Q6NXD6', ADS = 'AW-18475284552';
  const es = document.documentElement.lang === 'es';
  const gpc = navigator.globalPrivacyControl === true;
  let choice = null, loaded = false;
  const configured = new Set();
  const storage = {
    read() { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && typeof x.analytics === 'boolean' && typeof x.ads === 'boolean' && Number.isFinite(x.savedAt) && Date.now()-x.savedAt < MAX_AGE && x.savedAt <= Date.now() ? x : null; } catch (_) {return null;} },
    write(value) { try {localStorage.setItem(KEY, JSON.stringify(value));} catch (_) {} }
  };
  function consent(c) {
    return { analytics_storage:c.analytics?'granted':'denied',
      ad_storage:c.ads?'granted':'denied', ad_user_data:c.ads?'granted':'denied',
      ad_personalization:'denied' };
  }
  const denied = {analytics:false,ads:false};
  window.dataLayer = window.dataLayer || [];
  function push() { window.dataLayer.push(arguments); }
  // Events from existing code are allowed only for opted-in categories.
  window.gtag = function(type, name, params) {
    if (type !== 'event' || !loaded || !choice || !(choice.analytics || choice.ads)) return;
    const p = Object.assign({},params || {});
    if (p.send_to && typeof p.send_to === 'string') {
      if (p.send_to.startsWith('AW-') && !choice.ads) return;
      if (p.send_to.startsWith('G-') && !choice.analytics) return;
    } else {
      const targets = [choice.analytics ? GA : null, choice.ads ? ADS : null].filter(Boolean);
      if (!targets.length) return;
      p.send_to = targets;
    }
    push(type,name,p);
  };
  push('consent','default',consent(denied));
  push('set','ads_data_redaction',true);
  function clearOptionalCookies(c) {
    const names = document.cookie.split(';').map(v=>v.split('=')[0].trim());
    for(const name of names) {
      if ((!c.analytics && /^_ga(?:_|$)|^_gid$|^_gat/.test(name)) ||
          (!c.ads && /^_gcl|^_gac|^_gcl_au$/.test(name))) {
        for(const domain of ['',location.hostname,'.'+location.hostname]) {
          document.cookie = name+'=; Max-Age=0; Path=/; SameSite=Lax'+(domain?'; Domain='+domain:'');
        }
      }
    }
  }
  function apply(c) {
    choice = {analytics:!!c.analytics, ads:!!c.ads && !gpc, savedAt:c.savedAt || Date.now()};
    window['ga-disable-'+GA] = !choice.analytics;
    if (loaded || choice.analytics || choice.ads) push('consent','update',consent(choice));
    if (!choice.analytics || !choice.ads) clearOptionalCookies(choice);
    if (!(choice.analytics || choice.ads)) return;
    if (!loaded) {
      loaded = true;
      push('js',new Date());
      const tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://www.googletagmanager.com/gtag/js?id='+ (choice.analytics ? GA : ADS);
      document.head.appendChild(tag);
    }
    // Preserve the same measurement/conversion IDs and existing lead event flow.
    if (choice.analytics && !configured.has(GA)) {
      push('config',GA,{allow_google_signals:false,allow_ad_personalization_signals:false}); configured.add(GA);
    }
    if (choice.ads && !configured.has(ADS)) {
      push('config',ADS,{allow_ad_personalization_signals:false}); configured.add(ADS);
    }
  }
  const saved = storage.read();
  if (saved) apply(saved); else apply(denied);
  function mount() {
    const panel = document.createElement('section');
    panel.className = 'je-cookie-panel'; panel.id = 'je-cookie-panel';
    panel.setAttribute('aria-labelledby','je-cookie-title');
    panel.hidden = !!saved;
    const copy = es ? {
      title:'Sus preferencias de privacidad', desc:'Usamos tecnologías necesarias para que el sitio funcione. La medición de visitas y anuncios de Google es opcional. Puede rechazarla sin afectar las solicitudes de servicio.', privacy:'Política de privacidad', accept:'Permitir medición opcional', reject:'Rechazar todo lo opcional', custom:'Elegir preferencias', analytics:'Medición de visitas (Google Analytics)', ads:'Medición publicitaria (Google Ads)', save:'Guardar preferencias', saved:'Preferencias guardadas.', gpc:'Su navegador indica una preferencia global de privacidad; la medición publicitaria está desactivada.', close:'Cerrar preferencias'
    } : {
      title:'Your privacy choices', desc:'We use necessary technologies to make the site work. Google website and advertising measurement is optional. You can decline it without affecting service requests.', privacy:'Privacy policy', accept:'Allow optional measurement', reject:'Reject optional measurement', custom:'Choose preferences', analytics:'Website measurement (Google Analytics)', ads:'Advertising measurement (Google Ads)', save:'Save preferences', saved:'Preferences saved.', gpc:'Your browser signals a Global Privacy Control preference; advertising measurement is off.', close:'Close preferences'
    };
    const inner=document.createElement('div'); inner.className='je-cookie-inner';
    const header=document.createElement('div'); header.className='je-cookie-copy';
    const h=document.createElement('h2'); h.id='je-cookie-title';h.textContent=copy.title;
    const p=document.createElement('p');p.textContent=copy.desc+' ';
    const a=document.createElement('a');a.href=es?'/es/privacidad.html':'/privacy-policy.html';a.textContent=copy.privacy;p.append(a);
    header.append(h,p);
    if(gpc){const note=document.createElement('p');note.textContent=copy.gpc;header.append(note);}
    const actions=document.createElement('div');actions.className='je-cookie-actions';
    const options=document.createElement('div'); options.className='je-cookie-options';options.id='je-cookie-options';options.hidden=true;
    const status=document.createElement('p');status.className='je-cookie-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    function toggle(text, checked, disabled) {
      const label=document.createElement('label'), input=document.createElement('input');input.type='checkbox';input.checked=checked;input.disabled=disabled;label.append(input,document.createTextNode(text));options.append(label);return input;
    }
    const analytics=toggle(copy.analytics,choice.analytics,false), ads=toggle(copy.ads,choice.ads,gpc);
    const focusReturn = {node:null};
    function dismiss() {panel.hidden=true;options.hidden=true;customize.setAttribute('aria-expanded','false');if(focusReturn.node && focusReturn.node.isConnected) focusReturn.node.focus();else document.querySelector('.je-skip-link')?.focus();}
    function commit(a,b) {
      const next={analytics:a,ads:b && !gpc,savedAt:Date.now()};
      storage.write(next);apply(next);status.textContent=copy.saved;dismiss();
    }
    function btn(text, handler, cls) {const b=document.createElement('button');b.type='button';b.textContent=text;if(cls)b.className=cls;b.addEventListener('click',handler);return b;}
    actions.append(btn(copy.reject,()=>commit(false,false)),btn(copy.accept,()=>commit(true,true),'je-cookie-primary'));
    const customize=btn(copy.custom,()=>{options.hidden=!options.hidden; customize.setAttribute('aria-expanded',String(!options.hidden)); if(!options.hidden) analytics.focus();});
    customize.setAttribute('aria-controls',options.id);customize.setAttribute('aria-expanded','false');actions.append(customize);
    options.append(btn(copy.save,()=>commit(analytics.checked,ads.checked),'je-cookie-primary'),btn(copy.close,()=>{if(storage.read())dismiss();else{options.hidden=true;customize.setAttribute('aria-expanded','false');customize.focus();}}));
    inner.append(header,actions,options,status);panel.append(inner);
    const skip=document.querySelector('.je-skip-link'); if(skip) skip.after(panel); else document.body.prepend(panel);
    document.querySelectorAll('[data-je-cookie-settings]').forEach(trigger=>{
      trigger.hidden=false;trigger.addEventListener('click',()=>{
        focusReturn.node=trigger;analytics.checked=choice.analytics;ads.checked=choice.ads;
        panel.hidden=false;options.hidden=false;customize.setAttribute('aria-expanded','true');
        panel.scrollIntoView({block:'start',behavior:'auto'});analytics.focus();
      });
    });
    // Existing Housecall Pro chat loads only when the visitor requests it.
    document.querySelectorAll('[data-je-chat-open]').forEach(button => {
      button.hidden=false;
      button.addEventListener('click',()=>{
        if(document.getElementById('housecall-pro-chat-bubble'))return;
        const script=document.createElement('script');script.id='housecall-pro-chat-bubble';
        script.src='https://chat.housecallpro.com/proChat.js';script.type='text/javascript';
        script.dataset.color=button.dataset.color;script.dataset.organization=button.dataset.organization;
        button.disabled=true;button.textContent=es?'Abriendo chat…':'Opening chat…';
        script.addEventListener('load',()=>{button.textContent=es?'Chat habilitado':'Chat enabled';});
        script.addEventListener('error',()=>{script.remove();button.disabled=false;button.textContent=es?'Abrir chat':'Open chat';});
        document.body.append(script);
      });
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
