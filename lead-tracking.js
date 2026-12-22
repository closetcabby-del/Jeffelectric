// Website attribution is a candidate, not proof of a sale. No customer form values go to analytics.
// Same-tab, 24-hour last non-direct touch; no cookies or cross-device identity.
(() => {
  if (window.jeffAttributionLoaded) return;
  window.jeffAttributionLoaded = true;
  const key = 'jeff-lead-attribution-v1';
  const ttl = 24 * 60 * 60 * 1000;
  const safe = (x, max = 96) => typeof x === 'string' &&
    x.length <= max && /^[A-Za-z0-9_.~-]+$/.test(x) ? x : '';
  const id = x => safe(x, 256);
  const now = () => Date.now();
  const optedOut = () => window.navigator?.globalPrivacyControl === true ||
    window.navigator?.doNotTrack === '1' || window.doNotTrack === '1' ||
    window.jeffMarketingConsent === false;
  const getStorage = () => { try { return window.sessionStorage; } catch { return null; } };
  const read = () => {
    try {
      const x = JSON.parse(getStorage()?.getItem(key) || 'null');
      if (!x || !Number.isFinite(x.at) || x.at > now() || now() - x.at > ttl) return null;
      if (!['google_ads','google_lsa','google_organic','paid_social','organic_social','referral','other_tagged','unknown'].includes(x.channel)) return null;
      return { channel:x.channel, evidence:safe(x.evidence), source:safe(x.source), medium:safe(x.medium),
        campaignId:safe(x.campaignId), campaign:safe(x.campaign), clickType:['gclid','gbraid','wbraid'].includes(x.clickType)?x.clickType:'',
        clickId:id(x.clickId), landing: String(x.landing || '/').replace(/[^A-Za-z0-9_./-]/g,'').slice(0,140), at:x.at };
    } catch { return null; }
  };
  const clear = () => { try { getStorage()?.removeItem(key); } catch {} };
  const write = touch => { try { getStorage()?.setItem(key, JSON.stringify(touch)); } catch {} };
  const locationURL = () => new URL(window.location.href);
  const referrerHost = () => {
    try { return new URL(document.referrer).hostname.toLowerCase(); } catch { return ''; }
  };
  const own = host => host === locationURL().hostname || host === 'jeffelectric.online' || host === 'www.jeffelectric.online';
  const isGoogle = host => /^(www\.)?google\.(com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/.test(host);
  const socialHost = host => /(^|\.)(facebook\.com|instagram\.com|linkedin\.com|nextdoor\.com|tiktok\.com)$/.test(host);
  const socialSource = src => /^(facebook|fb|instagram|ig|meta|linkedin|nextdoor|tiktok)$/.test(src);
  const paid = med => /^(cpc|ppc|paid|paid_search|paid_social|paidsocial|display)$/.test(med);
  const makeTouch = () => {
    const url = locationURL(), q = url.searchParams;
    const source = safe(q.get('utm_source')).toLowerCase();
    const medium = safe(q.get('utm_medium')).toLowerCase();
    // Campaign labels are approved, non-personal URL tokens only; no search terms or full URL/referrer.
    const campaignId = safe(q.get('utm_id'));
    const campaign = safe(q.get('utm_campaign'));
    const clickType = ['gclid','gbraid','wbraid'].find(k => id(q.get(k))) || '';
    const clickId = clickType ? id(q.get(clickType)) : '';
    const host = referrerHost();
    let channel = '', evidence = '';
    if (clickId && (!source || source === 'google' || source === 'googleads' || source === 'google_ads')) {
      channel = 'google_ads'; evidence = 'google_click_identifier';
    } else if (clickId) {
      channel = 'unknown'; evidence = 'conflicting_campaign_tags';
    } else if (/^(google_lsa|lsa|local_services_ads)$/.test(source)) {
      channel = 'google_lsa'; evidence = 'campaign_tag';
    } else if (/^(google|googleads|google_ads)$/.test(source) && paid(medium)) {
      channel = 'google_ads'; evidence = 'campaign_tag';
    } else if (socialSource(source) && paid(medium)) {
      channel = 'paid_social'; evidence = 'campaign_tag';
    } else if (source === 'google' && medium === 'organic') {
      channel = 'google_organic'; evidence = 'campaign_tag';
    } else if (socialSource(source) && /^(social|organic|organic_social)$/.test(medium)) {
      channel = 'organic_social'; evidence = 'campaign_tag';
    } else if (source || medium) {
      channel = 'other_tagged'; evidence = 'campaign_tag';
    } else if (host && !own(host)) {
      if (isGoogle(host)) { channel = 'google_organic'; evidence = 'referrer_only'; }
      else if (socialHost(host)) { channel = 'organic_social'; evidence = 'referrer_only'; }
      else { channel = 'referral'; evidence = 'referrer_only'; }
    } 
    if (!channel) return null;
    return {channel,evidence,source,medium,campaignId,campaign,clickType:channel==='google_ads'?clickType:'',clickId:channel==='google_ads'?clickId:'',
      landing:url.pathname.replace(/[^A-Za-z0-9_./-]/g,'').slice(0,140),at:now()};
  };
  let touch = null;
  try {
    if (optedOut()) clear();
    else { touch = makeTouch() || read(); if (touch) write(touch); }
  } catch { /* Never block a customer form. */ }
  const refs = new WeakMap();
  const attach = (data, form) => {
    try {
      if (optedOut()) { clear(); touch = null; return; }
      if (!refs.has(form)) refs.set(form, window.crypto?.randomUUID?.() || '');
      if (touch && (now() - touch.at > ttl || now() < touch.at)) touch = null;
      const fields = {
        channel: touch?.channel || 'unknown', evidence: touch?.evidence || 'no_source_signal',
        lead_ref: refs.get(form), source: touch?.source, medium: touch?.medium,
        campaign_id: touch?.campaignId, campaign: touch?.campaign,
        landing: touch?.landing, form_page: locationURL().pathname.replace(/[^A-Za-z0-9_./-]/g,'').slice(0,140),
        captured_at: touch ? new Date(touch.at).toISOString() : '',
        ...(touch?.clickType && touch.clickId ? { [touch.clickType]: touch.clickId } : {})
      };
      const block = '\n\n[JE_MARKETING_ATTRIBUTION_V1]\n' +
        Object.entries(fields).filter(([,v])=>v).map(([k,v])=>k+'='+v).join('\n') +
        '\n[/JE_MARKETING_ATTRIBUTION_V1]';
      const field = 'fi-text-message';
      const existing = data.get(field);
      // Preserve the existing Forminit field and customer description. Never add new required fields.
      if ((typeof existing === 'string' || existing === null) && !(existing || '').endsWith(block))
        data.set(field, (existing || '') + block);
    } catch { /* Fail open: tracking must not interrupt lead delivery. */ }
  };
  window.JeffLeadAttribution = { attach };
})();

// Track actions, never form contents. A phone click is not a completed call.
(() => {
  if (window.jeffTrackingLoaded) return;
  window.jeffTrackingLoaded = true;
  const track = (name) => {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', name, { page_path: location.pathname });
      }
    } catch (_) { /* Analytics must not interrupt an enquiry. */ }
  };
  document.addEventListener('click', (event) => {
    if (event.target.closest && event.target.closest('a[href^="tel:"]')) track('phone_click');
  });
  window.jeffTrackLead = () => track('generate_lead');
})();
