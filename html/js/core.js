/* POETIO core: i18n, API client, layout, router, shared fragments. Page modules register into P.pages. */
(function(){
"use strict";
const P = window.P = window.P || { pages:{} };
P.pages = P.pages || {};
const $ = P.$ = (s, r=document) => r.querySelector(s);
const $$ = P.$$ = (s, r=document) => [...r.querySelectorAll(s)];

/* ---------------- i18n ---------------- */
const LKEY = "poetio_lang";
P.lang = (navigator.language||"").toLowerCase().startsWith("ro") ? "ro" : "en";
try { P.lang = localStorage.getItem(LKEY) || P.lang; } catch { /* storage disabled */ }
function pageLanguage() {
  const ui=new URLSearchParams(location.search).get("ui");
  return ui==="en" || ui==="ro" ? ui : "";
}
P.lang=pageLanguage() || P.lang;
let preferredLanguage=P.lang;
// Romanian visitors need the dictionary before first paint; English visitors never
// download it (103 KB). loadScript() is defined with the chunk loader below and
// hoisted by the script's execution order: this runs at boot, loader is ready.
// (Deferred until after the loader definitions via queueMicrotask guard below.)
function fill(s, p){ return p ? String(s).replace(/\{(\w+)\}/g, (m,k) => k in p ? p[k] : m) : s; }
const escHtml = PN.escHtml; // shared with the SSR renderer (js/data.js)
/* Trusted HTML for t() params: t("{name} joined", {name: P.html(`<a …>${esc(name)}</a>`)}) */
P.html = s => ({__html: String(s)});
function tr(s, p, escape){
  let str = P.lang==="ro" && window.RO && Object.hasOwn(RO,s) ? RO[s] : s;
  if (p) { const q={};
    for (const k in p) { let v=p[k];
      if (v && typeof v==="object" && "__html" in v) v=v.__html;
      else if (escape) v=escHtml(v);
      q[k]=v; }
    str = fill(str, q); }
  return str;
}
/* t("English text", {params}) — English is the key; Romanian comes from window.RO (js/i18n.js).
   Params are literal data. Translate labels explicitly before passing them to a template.
   Output is meant for innerHTML: string params are HTML-escaped (wrap trusted markup with P.html).
   P.tText is the same without escaping, for textContent / toasts / prompt() / confirm(). */
P.t = (s, p) => tr(s, p, true);
P.tText = (s, p) => tr(s, p, false);
/* plural helper: tn(n, "{n} poem", "{n} poems") — Romanian: 1 / 2–19 / 20+ ("de") */
P.tn = (n, one, many) => {
  if (P.lang==="ro") {
    const ro1 = RO[one]||one, roMany = RO[many]||many;
    if (n===1) return fill(ro1,{n});
    const de = n>=20 && (n%100===0 || n%100>=20);   // 20 de poezii, 100 de poezii; 0/1–19/101 fără „de”
    return fill(de ? roMany.replace("{n} ", "{n} de ") : roMany, {n});
  }
  return fill(n===1?one:many, {n});
};
/* L(obj,"title") picks the Romanian variant (title_ro) when the UI is Romanian, with fallback */
P.L = (o, f) => o ? (P.lang==="ro" ? (o[f+"_ro"] || o[f]) : (o[f] || o[f+"_ro"])) || "" : "";
P.setLang = async lang => {
  if(lang===P.lang && lang===preferredLanguage) return;
  if($("#auth-form button[type=submit]")?.disabled) return;
  const previous=P.lang;
  // i18n.js (the RO dictionary, ~103 KB) loads lazily: EN-first visits never pay
  // for it. Switching to Romanian awaits it so labels translate in the same render
  // instead of after a reload. A failed load leaves English strings (current fallback).
  if (lang==="ro" && !window.RO) {
    try { await loadScript("/js/i18n.js"); } catch { /* keep English labels */ }
  }
  P.lang=preferredLanguage=lang;
  try { localStorage.setItem(LKEY, lang); } catch { /* storage disabled */ }
  if (pageLanguage() || /^\/(poem|poems|poet|dictionary)(\/|$)/.test(location.pathname)) {
    const url=new URL(location.href);
    url.searchParams.set("ui",lang);
    if(!url.searchParams.has("lang") && (url.pathname.startsWith("/poem/") || $("#f-lang"))) {
      url.searchParams.set("lang",$("#f-lang")?.value || previous);
    }
    history.replaceState(history.state,"",url);
  }
  renderChrome();
  route({relabel:true,keepScroll:true});
};
const t = P.t, tn = P.tn, L = P.L;

/* ---------------- lazy page chunks ----------------
   Page modules used to all load up front (~650 KB on every route). Each chunk is
   now fetched on first visit to its routes and cached for the tab. Versions come
   from the server-stamped asset hashes (index.html), so a changed chunk busts cache.
   Loading is sequential within a chunk list: modules assume global P/PN, and the
   page itself is looked up only after its chunk has executed. */
const CHUNKS = {
  poems: ["/js/pages-poems.js"],
  community: ["/js/pages-community.js", "/js/publishing.js"],
  tools: ["/js/pages-tools.js"],
  admin: ["/js/pages-admin.js"],
  legal: ["/js/pages-legal.js"],
  members: ["/js/pages-members.js"],
  resources: ["/js/pages-resources.js"],
  portal: ["/js/portal-data.js", "/js/pages-portal.js"],
  extra: ["/js/community-extra.js"],
};
const ROUTE_CHUNK = {
  "": "poems", poems: "poems", poem: "poems", poets: "poems", poet: "poems",
  write: "poems", join: "poems", recover: "poems", featured: "poems", top: "poems",
  my: "poems", account: "poems", search: "poems", forms: "poems", form: "poems",
  potd: "poems", quotes: "poems", about: "poems",
  contests: "community", contest: "community", challenges: "community", challenge: "community",
  library: "community", book: "community", books: "community", forum: "community",
  thread: "community", blog: "community", post: "community", notifications: "community",
  community: "community", links: "community",
  tools: "tools", game: "tools", dictionary: "tools",
  premium: "admin", stats: "admin", admin: "admin",
  privacy: "legal", terms: "legal", contact: "legal",
  explore: "members",
  resources: "resources",
  poetry: "portal",
  quote: "extra", collections: "extra", sponsors: "extra", rewards: "extra",
};
const loadedChunks = new Map();
let assetVersions = {};
try { assetVersions = JSON.parse(document.documentElement.dataset.assets || "{}"); } catch { /* bare shell */ }
P.assetVersions = assetVersions;
function assetUrl(src) {
  const v = assetVersions[src];
  return v ? src + "?v=" + v : src;
}
function loadScript(src) {
  if (loadedChunks.has(src)) return loadedChunks.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = assetUrl(src.replace(/^\//, ""));
    s.onload = resolve;
    s.onerror = () => reject(new Error("Could not load " + src));
    document.head.appendChild(s);
  });
  loadedChunks.set(src, p);
  return p;
}
async function loadChunk(name) {
  for (const src of CHUNKS[name] || []) await loadScript(src);
}
// community-extra paints promotions/art panels inside pages owned by other chunks
// (home, poem, poet). Load it after the route chunk for those routes; failures are
// non-fatal (the panels have their own guards and call sites check for them).
function needsExtra(name) { return name === "" || name === "poem" || name === "poet"; }
// Member presence/sub-pages (messages, online list, ...) live in pages-members.js.
// P.updatePresence/P.memberPage are called optionally from core/pages-poems, so guard
// with ?. everywhere already done; load the chunk when a /my/* sub-page needs it.
function needsMembers(name, parts) {
  // pages-members.js owns the /my/* sub-pages and presence heartbeat, plus the
  // community/explore link strips used by poets/community pages. Call sites guard
  // with ?. so a failed/late load degrades to no strip rather than a crash.
  return name === "explore" || name === "poets" || name === "poet" || name === "community" || name === "links" || name === "forum"
    || (name === "my" && parts[1] && parts[1] !== "poems");
}
async function loadChunksFor(name, parts) {
  const jobs = [];
  if (ROUTE_CHUNK[name]) jobs.push(loadChunk(ROUTE_CHUNK[name]));
  if (needsExtra(name)) jobs.push(loadChunk("extra").catch(() => {}));
  if (needsMembers(name, parts)) jobs.push(loadChunk("members").catch(() => {}));
  // pages-portal.js is chrome for every route (P.portalNav strip). Its word
  // tool needs P.estimateSyllables from pages-tools.js, so tools ride along on
  // /poetry only; elsewhere the strip needs no syllable helper. Non-fatal.
  if (name !== "poetry") jobs.push(loadChunk("portal").catch(() => {}));
  else jobs.push(loadChunk("tools").catch(() => {}));
  await Promise.all(jobs);
}
P.loadChunk = loadChunk;
// Cross-chunk helpers used by pages-community at render time.
P.ensurePublishing = () => loadChunk("community");
// Boot-time dictionary: RO UI needs window.RO before renderChrome()/route() paint
// translated chrome. Awaited by boot; EN visits skip the 103 KB download entirely.
P.ensureI18n = () => (P.lang==="ro" && !window.RO) ? loadScript("/js/i18n.js") : Promise.resolve();
P.formName = n => { const f = PN.forms.find(x=>x.name===n); return f ? L(f,"name") : n; };
P.catName = c => t(c);
P.langName = l => t({en:"English",ro:"Romanian",fr:"French",de:"German",es:"Spanish",it:"Italian",other:"Other language"}[l]||l);

/* ---------------- API ---------------- */
P.apiMessage = (key, params) => {
  const labels={...params};
  if (labels.field) labels.field=P.tText(labels.field);
  if (labels.forms) labels.forms=P.formsLabel(labels.forms);
  if (labels.form) labels.form=P.formName(labels.form);
  return P.tText(key,labels);
};
let sessionVersion=0;
P.api = async (method, path, body, signal) => {
  const version=sessionVersion;
  if(method==="GET" && /^\/(?:poems|home|sidebar|forum|threads|search|top|potd|books|contests|challenges|community|me\/.+)(?:[/?]|$)/.test(path)){
    path+=(path.includes("?")?"&":"?")+"ui="+(P.lang==="ro"?"ro":"en");
  }
  const opt = {method, signal, credentials:"same-origin", headers:{"X-PN":"1"}};
  if (body!==undefined) { opt.headers["Content-Type"]="application/json"; opt.body=JSON.stringify(body); }
  if(P.ME && (/^\/(?:me|portal|blog|books)\//.test(path) || path==="/blog" || path==="/books" || /^\/forum\/[^/]+\/threads/.test(path))) opt.headers["X-PN-Member"]=P.ME.id;
  let res;
  try { res = await fetch("/api"+path, opt); } catch(e) { throw new Error(t("Network error — check your connection.")); }
  const data = await res.json().catch(()=>null);
  if (version!==sessionVersion) throw new Error(t("You are signed out."));
  if (!res.ok) {
    const err = new Error(data?.key ? P.apiMessage(data.key, data.params) : (data?.error || P.tText("Request failed ({n})",{n:res.status})));
    err.status = res.status;
    throw err;
  }
  if (!data || typeof data!=="object") throw new Error(t("Invalid server response. Please check before trying again."));
  return data;
};
const api = P.api;
P.ME = null;
let sessionPending=null, sessionFailed=false;
P.fetchSession = async () => {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),5000);
  try {
    const r=await api("GET","/me",undefined,controller.signal);
    if (r.user!==null && (!r.user?.id || !r.user.joined || !r.user.name)) {
      throw new Error(t("Could not verify your session."));
    }
    return r;
  } finally { clearTimeout(timer); }
};
function verifySession(){
  const version=sessionVersion;
  sessionFailed=false;
  sessionPending=P.fetchSession().then(r=>{
    if(version!==sessionVersion) return;
    P.ME=r.user;
    P.unread=r.unread||0;
    unreadAt=Date.now();
  }).catch(()=>{
    if(version===sessionVersion) sessionFailed=true;
  }).finally(()=>{
    if(version!==sessionVersion) return;
    sessionPending=null;
    renderUser();
  });
}
P.isStaff = () => !!P.ME && (P.ME.role==="editor"||P.ME.role==="admin");
P.isAdmin = () => !!P.ME && P.ME.role==="admin";
let sideCache=null, sideAt=0, sideLang="";
P.invalidate = () => { sideCache=null; visits.clear(); };
P.updateLike = (id,{liked,likes}) => {
  sideCache=null;
  for(const view of visits.values()){
    const item=view.catalog?.items.find(p=>p.id===id);
    if(item) Object.assign(item,{liked,likes});
  }
};

/* ---------------- helpers ---------------- */
const esc = P.esc = escHtml;
const enc = P.enc = encodeURIComponent;
P.fmtDate = d => d ? new Date(String(d).slice(0,10)+"T12:00:00").toLocaleDateString(P.lang==="ro"?"ro-RO":"en-US",{year:"numeric",month:"short",day:"numeric"}) : "";
P.fmtDateTime = d => d ? new Date(String(d).replace(" ","T")+"Z").toLocaleString(P.lang==="ro"?"ro-RO":"en-US",{year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}) : "";
P.today = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Bucharest"});   // same calendar as the server (contest deadlines)
P.daysBetween = (a,b) => Math.round((new Date(b+"T12:00:00") - new Date(a+"T12:00:00"))/864e5);
function hue(str){ let h=0; for(const c of String(str)) h=(h*31+c.charCodeAt(0))%360; return h; }
P.hue = hue;
P.avatar = (name, cls="", photo=null) => {
  if (photo) {
    const src = cls!=="avatar-lg" && photo.startsWith("/media/avatars/") ? photo+"?size=96" : photo;
    return `<img class="avatar ${cls}" src="${esc(src)}" alt="" width="96" height="96" loading="lazy" decoding="async">`;
  }
  const ini=String(name).split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase();
  return `<span class="avatar ${cls}" style="background:hsl(${hue(name)},38%,34%)">${esc(ini)}</span>`;
};
// Send just the public permalink and title, never the reader's query or fragment.
// The site makes no requests to social networks when displaying these links.
P.shareLinks = (path,title,translated=false) => {
  const url=location.origin+path+(typeof translated==="string" ? "?lang="+enc(translated) : translated ? "?ui="+P.lang : "");
  const destinations=[
    ["Facebook","https://www.facebook.com/sharer/sharer.php?u="+enc(url)],
    ["WhatsApp","https://wa.me/?text="+enc(title+" "+url)],
    ["X","https://twitter.com/intent/tweet?text="+enc(title)+"&url="+enc(url)],
    [t("E-mail"),"mailto:?subject="+enc(title)+"&body="+enc(url)]
  ];
  return `<nav class="share-links" aria-label="${t("Share")}">
    <strong>${t("Share")}</strong>
    ${destinations.map(([label,href])=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`).join("")}
    <button id="share-btn" type="button" class="btn-ghost btn-sm" data-copy-url="${esc(url)}">${t("Copy link")}</button>
  </nav>`;
};
document.addEventListener("click", async event=>{
  const button=event.target.closest?.("[data-copy-url]");
  if (!button) return;
  const url=button.dataset.copyUrl;
  try { await navigator.clipboard.writeText(url); P.toast(t("Link copied")); }
  catch { P.askDialog({title:P.tText("Copy this link:"), input:true, value:url, confirmLabel:P.tText("Done")}).catch(()=>{}); }
});
P.toast = msg => { let el=$(".toast"); if(!el){ el=document.createElement("div"); el.className="toast"; el.setAttribute("role","status"); document.body.appendChild(el);} el.textContent=msg; el.classList.add("show"); clearTimeout(el._h); el._h=setTimeout(()=>el.classList.remove("show"),2800); };
// poems may contain <b>, <i>, <center> (checked by the server): shown as formatting, stripped from excerpts
P.plainPoem = PN.plainPoem; // shared with the SSR renderer (js/data.js)
/* one block per line (hanging indent for wrapped lines); <b> <i> <center> are closed at each line end and reopened on the next */
P.poemHtml = s => { const open=[]; const OPEN={b:"<b>",i:"<i>",center:'<span class="pc">'}, CLOSE={b:"</b>",i:"</i>",center:"</span>"};
  return String(s??"").replace(/\r\n?/g,"\n").split("\n").map(line=>{ let out=open.map(k=>OPEN[k]).join("");
    out+=esc(line).replace(/&lt;(\/?)(b|i|center)&gt;/g,(m,sl,k)=>{ if(!sl){ open.push(k); return OPEN[k]; } const at=open.lastIndexOf(k); if(at<0) return ""; const after=open.splice(at); return after.reverse().map(x=>CLOSE[x]).join("")+after.slice(0,-1).reverse().map(x=>(open.push(x),OPEN[x])).join(""); });
    return `<span class="ln">${out}${open.slice().reverse().map(k=>CLOSE[k]).join("")}</span>`; }).join(""); };
/* countries: ISO code + English name (what the database stores); names are shown in the visitor's language */
P.COUNTRIES = "AD:Andorra|AE:United Arab Emirates|AF:Afghanistan|AG:Antigua & Barbuda|AI:Anguilla|AL:Albania|AM:Armenia|AO:Angola|AQ:Antarctica|AR:Argentina|AS:American Samoa|AT:Austria|AU:Australia|AW:Aruba|AX:Åland Islands|AZ:Azerbaijan|BA:Bosnia & Herzegovina|BB:Barbados|BD:Bangladesh|BE:Belgium|BF:Burkina Faso|BG:Bulgaria|BH:Bahrain|BI:Burundi|BJ:Benin|BL:St. Barthélemy|BM:Bermuda|BN:Brunei|BO:Bolivia|BQ:Caribbean Netherlands|BR:Brazil|BS:Bahamas|BT:Bhutan|BV:Bouvet Island|BW:Botswana|BY:Belarus|BZ:Belize|CA:Canada|CC:Cocos (Keeling) Islands|CD:Congo - Kinshasa|CF:Central African Republic|CG:Congo - Brazzaville|CH:Switzerland|CI:Côte d’Ivoire|CK:Cook Islands|CL:Chile|CM:Cameroon|CN:China|CO:Colombia|CR:Costa Rica|CU:Cuba|CV:Cape Verde|CW:Curaçao|CX:Christmas Island|CY:Cyprus|CZ:Czechia|DE:Germany|DJ:Djibouti|DK:Denmark|DM:Dominica|DO:Dominican Republic|DZ:Algeria|EC:Ecuador|EE:Estonia|EG:Egypt|EH:Western Sahara|ER:Eritrea|ES:Spain|ET:Ethiopia|FI:Finland|FJ:Fiji|FK:Falkland Islands|FM:Micronesia|FO:Faroe Islands|FR:France|GA:Gabon|GB:United Kingdom|GD:Grenada|GE:Georgia|GF:French Guiana|GG:Guernsey|GH:Ghana|GI:Gibraltar|GL:Greenland|GM:Gambia|GN:Guinea|GP:Guadeloupe|GQ:Equatorial Guinea|GR:Greece|GS:South Georgia & South Sandwich Islands|GT:Guatemala|GU:Guam|GW:Guinea-Bissau|GY:Guyana|HK:Hong Kong SAR China|HM:Heard & McDonald Islands|HN:Honduras|HR:Croatia|HT:Haiti|HU:Hungary|ID:Indonesia|IE:Ireland|IL:Israel|IM:Isle of Man|IN:India|IO:British Indian Ocean Territory|IQ:Iraq|IR:Iran|IS:Iceland|IT:Italy|JE:Jersey|JM:Jamaica|JO:Jordan|JP:Japan|KE:Kenya|KG:Kyrgyzstan|KH:Cambodia|KI:Kiribati|KM:Comoros|KN:St. Kitts & Nevis|KP:North Korea|KR:South Korea|KW:Kuwait|KY:Cayman Islands|KZ:Kazakhstan|LA:Laos|LB:Lebanon|LC:St. Lucia|LI:Liechtenstein|LK:Sri Lanka|LR:Liberia|LS:Lesotho|LT:Lithuania|LU:Luxembourg|LV:Latvia|LY:Libya|MA:Morocco|MC:Monaco|MD:Moldova|ME:Montenegro|MF:St. Martin|MG:Madagascar|MH:Marshall Islands|MK:North Macedonia|ML:Mali|MM:Myanmar (Burma)|MN:Mongolia|MO:Macao SAR China|MP:Northern Mariana Islands|MQ:Martinique|MR:Mauritania|MS:Montserrat|MT:Malta|MU:Mauritius|MV:Maldives|MW:Malawi|MX:Mexico|MY:Malaysia|MZ:Mozambique|NA:Namibia|NC:New Caledonia|NE:Niger|NF:Norfolk Island|NG:Nigeria|NI:Nicaragua|NL:Netherlands|NO:Norway|NP:Nepal|NR:Nauru|NU:Niue|NZ:New Zealand|OM:Oman|PA:Panama|PE:Peru|PF:French Polynesia|PG:Papua New Guinea|PH:Philippines|PK:Pakistan|PL:Poland|PM:St. Pierre & Miquelon|PN:Pitcairn Islands|PR:Puerto Rico|PS:Palestinian Territories|PT:Portugal|PW:Palau|PY:Paraguay|QA:Qatar|RE:Réunion|RO:Romania|RS:Serbia|RU:Russia|RW:Rwanda|SA:Saudi Arabia|SB:Solomon Islands|SC:Seychelles|SD:Sudan|SE:Sweden|SG:Singapore|SH:St. Helena|SI:Slovenia|SJ:Svalbard & Jan Mayen|SK:Slovakia|SL:Sierra Leone|SM:San Marino|SN:Senegal|SO:Somalia|SR:Suriname|SS:South Sudan|ST:São Tomé & Príncipe|SV:El Salvador|SX:Sint Maarten|SY:Syria|SZ:Eswatini|TC:Turks & Caicos Islands|TD:Chad|TF:French Southern Territories|TG:Togo|TH:Thailand|TJ:Tajikistan|TK:Tokelau|TL:Timor-Leste|TM:Turkmenistan|TN:Tunisia|TO:Tonga|TR:Türkiye|TT:Trinidad & Tobago|TV:Tuvalu|TW:Taiwan|TZ:Tanzania|UA:Ukraine|UG:Uganda|UM:U.S. Outlying Islands|US:United States|UY:Uruguay|UZ:Uzbekistan|VA:Vatican City|VC:St. Vincent & Grenadines|VE:Venezuela|VG:British Virgin Islands|VI:U.S. Virgin Islands|VN:Vietnam|VU:Vanuatu|WF:Wallis & Futuna|WS:Samoa|XK:Kosovo|YE:Yemen|YT:Mayotte|ZA:South Africa|ZM:Zambia|ZW:Zimbabwe".split("|").map(x=>x.split(":"));
const COUNTRY_ALIAS = {england:"GB",scotland:"GB",wales:"GB","northern ireland":"GB",uk:"GB",usa:"US","united states of america":"US",moldova:"MD","republic of moldova":"MD"};
const COUNTRY_BY_NAME = new Map(P.COUNTRIES.map(([c,n])=>[n.toLowerCase(),c]));
P.countryCode = name => { const k=String(name||"").trim().toLowerCase(); return COUNTRY_BY_NAME.get(k)||COUNTRY_ALIAS[k]||""; };
let regionNames=null;
P.countryName = name => { const c=P.countryCode(name); if(!c||/^(england|scotland|wales)$/i.test(name)) return t(name);
  try{ regionNames = regionNames&&regionNames.lang===P.lang ? regionNames : Object.assign(new Intl.DisplayNames([P.lang],{type:"region"}),{lang:P.lang}); return regionNames.of(c)||name; }catch(e){ return name; } };
P.flag = name => { const c=P.countryCode(name); return c ? `<span class="flag" role="img" aria-label="${esc(P.countryName(name))}">${String.fromCodePoint(...[...c].map(ch=>0x1F1E6+ch.charCodeAt(0)-65))}</span>` : ""; };
P.countryOptions = current => { const list=P.COUNTRIES.map(([c,n])=>[n,P.countryName(n)]).sort((a,b)=>a[1].localeCompare(b[1],P.lang));
  const known=!current||list.some(([n])=>n===current);
  return `<option value="">—</option>${known?"":`<option value="${esc(current)}" selected>${esc(current)}</option>`}${list.map(([n,l])=>`<option value="${esc(n)}"${n===current?" selected":""}>${esc(l)}</option>`).join("")}`; };
P.excerpt = (body, lines=4) => { const ls=P.plainPoem(body).split("\n").filter(l=>l.trim()!==""); return ls.slice(0,lines).join("\n") + (ls.length>lines?"\n…":""); };
P.busy = (btn, on) => { if(!btn) return; btn.disabled=on; btn.style.opacity=on?.6:1; };
P.loginLink = next => `#/join?next=${enc(next)}`;
P.here = () => location.pathname + location.search;   // current route, e.g. "/poem/x?y=1"
P.paras = s => String(s||"").split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,"<br>")}</p>`).join("");
P.formSlug = name => (PN.forms.find(f=>f.name===name)||{}).id || String(name).toLowerCase().replace(/[^a-z0-9]+/g,"-");
P.statusInfo = (status, opens, deadline) => {
  if (status==="soon") return {key:"soon", label:t("Opens {date}",{date:P.fmtDate(opens)})};
  if (status==="closed") return {key:"closed", label:t("Closed")};
  const d=Math.max(0,P.daysBetween(P.today(),deadline));
  return {key:"open", label: d===0 ? t("Closes today") : tn(d,"{n} day left","{n} days left")};
};
P.premiumBadge = on => on ? `<span class="badge-premium" role="img" aria-label="${esc(t("Premium"))}" title="Premium">★</span>` : "";
P.sampleBadge = on => on ? ` <span class="tag tag-sample" title="${esc(t("Sample content created by the POETIO team to show how the site works."))}">${t("Sample")}</span>` : "";
P.roleBadge = r => r==="admin" ? `<span class="badge-role">${t("Admin")}</span>` : r==="editor" ? `<span class="badge-role">${t("Editor")}</span>` : "";
/* Accessible modal replacing native prompt()/confirm(): real <dialog> semantics
   (Esc, backdrop, focus trap via browser), labelled input, focus restored on close.
   Resolves the entered text (input mode) / true (confirm mode) / null (cancel). */
P.askDialog = ({title="", message="", input=false, value="", placeholder="", confirmLabel, cancelLabel, danger=false, textarea=false}={}) => new Promise(resolve => {
  const prevFocus = document.activeElement;
  const dlg = document.createElement("dialog");
  dlg.className = "pn-dialog";
  dlg.setAttribute("aria-label", title || message);
  const confirmText = confirmLabel || t("Confirm");
  const cancelText = cancelLabel || t("Cancel");
  dlg.innerHTML = `<form method="dialog" class="pn-dialog-box">
    ${title?`<h2>${esc(title)}</h2>`:""}
    ${message?`<p>${esc(message)}</p>`:""}
    ${input?(textarea?`<label class="pn-dialog-field">${esc(title||t("Type here"))}<textarea rows="4" maxlength="500">${esc(value)}</textarea></label>`:`<label class="pn-dialog-field">${esc(title||t("Type here"))}<input type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="500"></label>`):""}
    <div class="pn-dialog-actions">
      <button type="button" class="btn-ghost" data-act="cancel">${esc(cancelText)}</button>
      <button type="submit" class="${danger?"btn-danger":"btn"}" data-act="ok">${esc(confirmText)}</button>
    </div></form>`;
  const finish = v => { dlg.remove(); document.removeEventListener("keydown", onKey, true); prevFocus?.focus?.({preventScroll:true}); resolve(v); };
  const onKey = e => { if (e.key === "Escape") { e.preventDefault(); finish(null); } };
  document.addEventListener("keydown", onKey, true);
  dlg.addEventListener("cancel", e => { e.preventDefault(); finish(null); });
  const field = $("input,textarea", dlg);
  $("[data-act=cancel]", dlg).onclick = () => finish(null);
  $("form", dlg).onsubmit = e => { e.preventDefault(); finish(input ? (field?.value ?? "") : true); };
  dlg.querySelector?.(".pn-dialog-box")?.addEventListener?.("click", e => { if (e.target === dlg) finish(null); });
  dlg.addEventListener("click", e => { if (e.target === dlg) finish(null); });
  document.body.appendChild(dlg);
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open","");
  (field || $("[data-act=cancel]", dlg))?.focus();
});
P.confirmDialog = (question, opts={}) => P.askDialog({message:question, danger:true, ...opts}).then(v => v === true);
/* Asks for a reason and files a report. */
P.report = async (kind, target) => {
  if (!P.ME) { location.hash = P.loginLink(P.here()); return; }
  const reason = await P.askDialog({title:t("Report"), message:t("Why are you reporting this? (the moderators will see your message)"), input:true, textarea:true, confirmLabel:t("Send report")});
  if (!reason || !reason.trim()) return;
  try { await api("POST","/reports",{kind,target,reason:String(reason).trim()}); P.toast(t("Thank you — the moderators will review it.")); } catch(e) { P.toast(e.message); }
};
P.confirmDo = async (question, fn) => { const ok = await P.confirmDialog(question); if (!ok) return; try { await fn(); } catch(e) { P.toast(e.message); } };

/* ---------------- shared fragments ---------------- */
// A reader can also choose a different language from the catalog filter.
P.poemHref = p => "#/poem/"+enc(p.id)+(["ro","en"].includes(p.lang) ? "?lang="+p.lang : "");
P.poemCard = (p, opts={}) => `<article class="card poem-card">
    <h3><a href="${P.poemHref(p)}">${esc(p.title)}</a>${p.featured?` <span class="badge-featured" title="${esc(t("Recommended"))}">✦</span>`:""}</h3>
    <div class="meta"><a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a>${P.premiumBadge(p.poet_premium)}${P.sampleBadge(p.poet_sample)}${p.famous?`<span class="tag">${t("Classic")}</span>`:`<span>${P.fmtDate(p.date)}</span>`}${p.lang&&p.lang!==(P.lang)?`<span class="lang-tag">${esc(p.lang.toUpperCase())}</span>`:""}</div>
    <div class="poem-excerpt" lang="${esc(p.lang||"")}">${esc(P.excerpt(p.body, opts.lines||4))}</div>
    <div class="meta"><a class="tag" href="#/poems?cat=${enc(p.category)}">${esc(P.catName(p.category))}</a><a class="tag" href="#/form/${esc(P.formSlug(p.form))}">${esc(P.formName(p.form))}</a><span title="${esc(t("Likes"))}"><span aria-hidden="true">♥</span><span class="sr-only">${esc(t("Likes"))}: </span>${p.likes}</span><span title="${esc(t("Comments"))}"><span aria-hidden="true">💬</span><span class="sr-only">${esc(t("Comments"))}: </span>${p.comments}</span></div>
  </article>`;
P.poemRow = p => `<div class="list-row">${P.avatar(p.poet_name)}<div class="grow"><a class="title" href="${P.poemHref(p)}">${esc(p.title)}</a><div class="small muted">${t("by")} <a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a> · ${esc(P.formName(p.form))}</div></div><span class="small muted">♥ ${p.likes}</span></div>`;
P.contestRow = c => { const st=P.statusInfo(c.status,c.opens,c.deadline); return `<div class="list-row"><div class="grow"><a class="title" href="#/contest/${esc(c.id)}">${esc(L(c,"title"))}</a><div class="small muted">${esc(P.formsLabel(c.forms))} · ${esc(P.tText(c.prize))}</div></div><span class="status ${st.key}">${esc(st.label)}</span></div>`; };
P.formsLabel = forms => /any form/i.test(forms) ? t("Any form") : forms.split(",").map(s=>P.formName(s.trim())).join(", ");
P.poetCard = p => `<div class="card"><div class="byline">${P.avatar(p.name,"",p.photo)}<div><a href="#/poet/${esc(p.id)}"><b>${esc(p.name)}</b></a>${P.premiumBadge(p.premium)}${P.roleBadge(p.role)}${P.sampleBadge(p.sample)}<div class="small muted">${p.famous?esc(p.years):t("Member since {date}",{date:P.fmtDate(p.joined)})}</div></div></div><p class="small muted" style="margin:.4em 0">${esc((L(p,"bio")||"").slice(0,110))}${(L(p,"bio")||"").length>110?"…":""}</p><div class="small">${tn(p.poems,"{n} poem","{n} poems")}${p.country?" · "+esc(p.country):""}</div></div>`;
P.challengeBox = c => c ? `<div class="card challenge-box"><div class="label">${t("Weekly challenge")} · ${P.fmtDate(c.starts)} – ${P.fmtDate(c.ends)}</div><h3 style="margin:.3em 0"><a href="#/challenge/${c.id}">${esc(L(c,"title"))}</a></h3><p class="small">${esc(L(c,"prompt"))}</p><div class="meta"><span>✍ ${tn(c.entries,"{n} answer","{n} answers")}</span><a class="btn btn-sm" href="#/write?challenge=${c.id}">${t("Answer the challenge")}</a></div></div>` : "";
P.premiumIcon = () => `<svg class="premium-flame" width="46" height="50" viewBox="0 0 46 50" aria-hidden="true">
  <ellipse cx="23" cy="46" rx="21" ry="3" fill="#9c5705"/>
  <path fill="#efa50b" d="M9 39h28l6 6Q23 50 3 45z"/><path fill="#ffdb4a" d="M4 28h38l-3 10q-16 6-32 0z"/>
  <ellipse cx="23" cy="29" rx="19" ry="4" fill="#d78a03"/>
  <path fill="#ff8b0e" d="M15 37C1 26 16 19 14 11Q18 14 18 17C24 10 23 5 20 1c10 6 14 14 11 22 5-2 6-7 6-7 6 12 0 20-6 21Z"/>
  <path fill="#ffd622" d="M17 37c-7-7 2-12 1-17l4 4c3-5 5-8 4-13 9 10 1 16 6 18l3-4c1 6-2 11-5 12Z"/>
  <path fill="#fff7a4" d="M21 37q-5-4 3-13c-1 6 6 7 4 13Z"/><path fill="#fff4b1" d="M11 41h24l3 2H8Z"/>
</svg>`;
// Keep the cover and its translated title consistent across the shelf and the reader.
P.bookCover = (book, big=false) => {
  const designs={"salt-hours":"tide","voices-of-the-cold-season":"frost","classics-of-world-poetry":"folio"};
  const design=Object.hasOwn(designs,book.id)?designs[book.id]:"plain";
  return `<div class="book-cover cover-${design}${big?" big":""}" style="--h:${P.hue(book.title)}">
    <span>${esc(L(book,"title"))}</span><small>${esc(book.author_name)}</small>
  </div>`;
};
P.quoteOfDay = () => PN.quotes[Math.floor(Date.now()/864e5) % PN.quotes.length];
P.premiumNote = () => !P.ME?.premium?`<div class="premium-note">${P.premiumIcon()}<div>${t("Track your poems with statistics and publish unlimited books with {premium}.",{premium:P.html(`<a href="#/premium">${t("Free Premium")}</a>`)})}</div></div>`:"";
P.sidebar = async ({premium=false, compact=false, contentOnly=false, discovery=""}={}) => {
  const lang = P.lang;
  if (!sideCache || sideLang!==lang || Date.now()-sideAt>60e3) {
    // The main content should remain available if the optional feed fails.
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),3000);
    try {
      const feed=await api("GET","/sidebar",undefined,controller.signal);
      if(lang===P.lang && ["posts","threads","openContests","topPoems"].every(key=>Array.isArray(feed[key]))) {
        sideCache=feed; sideLang=lang; sideAt=Date.now();
      }
    } catch { /* use the previous feed or the local quote and categories */ }
    finally { clearTimeout(timeout); }
  }
  const q=P.quoteOfDay(), s=sideLang===lang?sideCache:null, c=s?.comment;
  const hot = n => n>=2 ? `<span class="hot" role="img" aria-label="${esc(t("Popular discussion"))}" title="${esc(t("Popular discussion"))}">🔥</span> ` : "";
  const sections=`
    ${c?`<section class="side-box side-comment"><h3>${t("Random Community Comment")}</h3><blockquote class="rc">${esc(c.text)}</blockquote>
      <p class="comment-credit">${t("Comment by")} <a href="#/poet/${esc(c.poet)}">${esc(c.name)}</a> ${t("on")} <a href="#/poem/${esc(c.poem)}"><i>${esc(c.title)}</i></a></p></section>`:""}
    ${premium?P.premiumNote():""}
    ${await discovery}
    ${s?`
    <section class="side-box"><h3>${t("Recent Blog Posts")}</h3>${s.posts.map(po=>`<div class="side-item"><a href="#/post/${esc(po.id)}">${esc(L(po,"title"))}</a><div class="by">${t("by")} <i>${esc(po.name)}</i></div></div>`).join("")||`<p class="muted">${t("No posts yet.")}</p>`}</section>
    ${s.challenge?`<section class="side-box"><h3>${t("Weekly challenge")}</h3><p><a href="#/challenge/${s.challenge.id}"><b>${esc(L(s.challenge,"title"))}</b></a></p><p class="small">${esc(L(s.challenge,"prompt"))}</p><p><a class="btn btn-sm btn-orange" href="#/write?challenge=${s.challenge.id}">${t("Answer the challenge")}</a></p></section>`:""}
    `:""}
    ${s && !compact ? `
    <section class="side-box"><h3>${t("In the Forum")}</h3>${s.threads.map(th=>`<div class="side-item">${hot(th.replies)}<a href="#/thread/${th.id}">${esc(th.title)}</a><div class="by">${t("by")} <i>${esc(th.name)}</i></div></div>`).join("")||`<p class="muted">${t("No discussions yet.")}</p>`}</section>
    <section class="side-box"><h3>${t("Open Contests")}</h3>${s.openContests.map(P.contestRow).join("")||`<p class="muted">${t("No open contests.")}</p>`}<p class="small"><a href="#/contests">${t("All contests")} →</a></p></section>
    <section class="side-box"><h3>${t("Most Liked Poems")}</h3>${s.topPoems.map(p=>`<div class="side-item"><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a> <span class="small muted">♥ ${p.likes}</span><div class="by">${t("by")} <i>${esc(p.poet_name)}</i></div></div>`).join("")}</section>
    `:""}
    <section class="side-box"><h3>${t("Quote of the Day")}</h3><blockquote class="rc">${esc(L(q,"text"))}</blockquote><p class="small">— ${esc(q.by)}, <i>${esc(q.src)}</i></p></section>
    ${compact ? "" : `<section class="side-box"><h3>${t("Browse by Category")}</h3><div class="pill-row">${PN.categories.map(c=>`<a class="tag" href="#/poems?cat=${enc(c)}">${esc(P.catName(c))}</a>`).join("")}</div></section>`}
  `;
  return contentOnly ? sections : `<aside class="side">${sections}</aside>`;
};
P.notFound = msg => `<div class="empty"><h1>${t("Page not found")}</h1><p>${esc(msg||t("That page may have wandered off."))} <a href="#/">${t("Go home")}</a></p></div>`;
P.redirect = to => { P.go(to,{replace:true}); return null; };
P.needLogin = next => P.redirect(P.loginLink(next));

/* comment list + form, shared by poems and blog posts */
P.commentsBlock = (comments, {canPost, next, delPath, reportKind, closed}) => `
  <div id="comments">${comments.map(c=>`<div class="comment"><a href="#/poet/${esc(c.poet)}"><b>${esc(c.name)}</b></a>${P.premiumBadge(c.premium)}${P.sampleBadge(c.sample)} <span class="small muted">· ${P.fmtDate(c.date)}</span>
    <span class="comment-actions">${c.canDelete?`<button class="linkish del-comment" data-path="${esc(delPath+c.id)}">${t("Delete")}</button>`:""}${P.ME&&!c.canDelete?`<button class="linkish report-btn" data-kind="${reportKind}" data-target="${c.id}">${t("Report")}</button>`:""}</span>
    <div style="white-space:pre-line">${esc(c.text)}</div></div>`).join("")||`<p class="muted">${t("Be the first to comment.")}</p>`}</div>
  ${closed?`<p class="notice">${t("The author has turned off comments on this poem.")}</p>`:canPost?`<form id="comment-form"><label for="c-text">${t("Leave a comment as {name}",{name:P.ME.name})}</label><textarea id="c-text" class="short" maxlength="2000" required></textarea><p><button>${t("Post Comment")}</button></p></form>`
    :`<p class="notice"><a href="${P.loginLink(next)}">${t("Sign in or join")}</a> ${t("to like poems and leave comments.")}</p>`}`;
P.bindComments = (postPath) => {
  $$(".del-comment").forEach(b=>b.onclick=()=>P.confirmDo(t("Delete this comment?"), async()=>{ await api("DELETE",b.dataset.path); route({keepScroll:true}); }));
  P.bindReports();
  const f=$("#comment-form");
  if (f) f.onsubmit=async e=>{ e.preventDefault(); const txt=$("#c-text").value.trim(); if(!txt) return; const btn=$("button",f); P.busy(btn,true);
    try { await api("POST",postPath,{text:txt}); P.toast(t("Comment posted")); route({keepScroll:true}); } catch(err) { P.toast(err.message); P.busy(btn,false); } };
};
P.bindReports = () => $$(".report-btn").forEach(b=>b.onclick=()=>P.report(b.dataset.kind, b.dataset.target));

/* ---------------- layout ---------------- */
const NAV_ALIAS = {explore:"poets",poem:"poems",poet:"poets",contest:"contests",challenge:"challenges",book:"library",books:"library",thread:"forum",post:"blog",form:"forms",forms:"forms",notifications:"my",game:"tools",tool:"tools"};
const USER_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="currentColor"/><path fill="currentColor" d="M3.5 21c.6-4.6 4-7 8.5-7s7.9 2.4 8.5 7z"/></svg>`;
const FOOT_COUNTRIES = ["Romania","Moldova","England","Scotland","Ireland","United States","Canada","France","Germany","Austria","Spain","Italy"];
const compactHome=matchMedia("(max-width:900px)");
function adjustFolds(){
  $$(".home-fold, .footer-fold").forEach(fold=>fold.open=!compactHome.matches);
}
if(compactHome.addEventListener) compactHome.addEventListener("change",adjustFolds);
else compactHome.addListener(adjustFolds);
function renderChrome(){
  document.documentElement.lang = P.lang;
  // The header and its links are already in the HTML, even without JavaScript.
  const nav=$("#mainnav"), search=$("#search-input");
  nav.setAttribute("aria-label",t("Menu"));
  search.placeholder=t("Search…");
  if(P.booted) search.value="";
  $('#extra-links [data-nav="potd"]').title=t("Poem of the Day");
  $$(".lang-switch button").forEach(button=>{
    button.setAttribute("aria-pressed",String(P.lang===button.dataset.lang));
  });
  const links = ls => ls.map(([h,l])=>`<a href="${h}">${esc(l)}</a>`).join("");
  const T = ls => ls.map(([h,l])=>[h,t(l)]);
  const y = new Date().getFullYear();
  /* footer (reference layout: black link bar, then four columns of small links on dark grey; every link is a real POETIO page) */
  const cl=t("Classic Poems"), cp=t("Classic Poets");
  const resources=[["/poetry",P.lang==="ro"?"Portal de poezie":"Poetry portal"],["/resources",P.lang==="ro"?"Toate resursele":"All resources"],...PN.resources.links(P.lang==="ro","site")].concat(T([["#/dictionary","Dictionary"],["#/forms","Types of Poems"],["#/tools/syllables","Syllable Counter"],["#/tools/rhymes","Rhyme Finder"],["#/tools/prompts","Writing Prompts"],
    ["#/tools/analysis","Poem Analysis"],["#/game/verse","Complete the verse"],["#/game/author","Who wrote it?"],["#/game/magnetic","Magnetic poetry"],
    ["#/game/trivia","Poetry Trivia"],["#/game/duel","Poetry Duel"],["#/game/blackout","Blackout Poetry"],["#/game/wheel","Poetry Wheel"],
    ["#/quotes","Poetry Quotes"],["#/library","Library"],["#/poems?type=famous","Classic Poems"],["#/terms#copyright","Copyright Information"],["#/challenges","Poetry Challenges"]]))
    .concat(["haiku","sonnet","limerick","acrostic","cinquain","free-verse","couplet","senryu","ghazal","tanka"].map(id=>{ const f=PN.forms.find(x=>x.id===id); return f&&["#/form/"+id,L(f,"name")]; }).filter(Boolean))
    .sort((a,b)=>String(a[1]).localeCompare(String(b[1]),P.lang,{sensitivity:"base"}));
  $("#site-footer").innerHTML = `
  <div class="foot-bar"><div class="wrap">
    ${T([["#/premium","Premium"],["#/privacy#cookies","How We Use Cookies"],["#/terms","Terms of Use"],["#/privacy","Privacy Policy"],["#/contact","Contact Us"],["#/about","About Us"],["#/links","Site Links"]]).map(([h,l])=>`<a href="${h}">${esc(l)}</a>`).join(" | ")} |
    ${t("Poems are © {year} of their respective authors.",{year:y})} © ${y} POETIO. ${t("Classic poems are in the public domain.")}
  </div></div>
  <details class="footer-fold"><summary>${t("Site Links")}</summary>
  <div class="wrap footer-grid">
    <div><h4>${t("Member Area")}</h4>${links(T([["#/my","My Admin"],["#/account","Profile and Settings"],["#/my/poems","Edit My Poems"],["#/my/inbox","My Comments Inbox"],["#/my/outbox","My Comments Outbox"],
        ["#/my/favorites","My Favorite Poems"],["#/notifications","Notifications"],["#/books/new","Publish a Book"],["#/contests","Poetry Contests"],["#/my/entries","My Contest Entries"],
        ["#/poet/me/followers","Followers"],["#/poems?following=1","Poems of Poets I Follow"],["#/library?kind=book","Member Books"],["#/challenges","Weekly Challenges"],["#/premium","Premium"]]))}
      <h4>${t("POETIO Social")}</h4>${links(T([["#/forum","Poetry Forum"],["#/blog","Blog"],["#/community","Community Activity"],["#/forum/wall","Community wall"],["#/my/messages","Private messages"],["#/explore/classics","Classic poets A–Z"],["#/links","Site Links"]]))}</div>
    <div><h4>${t("Member Poems")}</h4>${links(T([["#/featured","Recommended Poems of the Week"],["#/top/new","Top New Poems"],["#/top/all-time","Top Member Poems"],
        ["#/poems?type=member&sort=liked","Poems - Most Liked"],["#/poems","Poems - by Topic"],["#/poems?type=member","Poems - New"],["#/poems?type=member&sort=views","Poems - Most Read"],["#/potd","Poem of the Day"]]))}
      <h4>${t("Member Poets")}</h4>${links(T([["#/poets?type=member&sort=liked","Most Liked Poets"],["#/poets?type=member&sort=new","New Poets"],["#/poets?type=member&sort=poems","Poets with the Most Poems"],
        ["#/poets?type=member&sort=active","Most Active in the Community"],["#/poets?type=member","Member Poets"],["#/poets","Poets by Country"]]))}
      <h4>${cl}</h4>${links([["#/poems?type=famous",t("All Classic Poems")],...["ro","en","fr","de"].map(l=>["#/poems?type=famous&lang="+l,`${cl} - ${P.langName(l)}`]),
        ...["Love","Nature"].map(c=>["#/poems?type=famous&cat="+enc(c),`${cl} - ${P.catName(c)}`]),
        ...["Sonnet","Ballad"].map(f=>["#/poems?type=famous&form="+enc(f),`${cl} - ${P.formName(f)}`]),["#/poems?type=famous&sort=short",`${cl} - ${t("Short")}`]])}</div>
    <div><h4>${cp}</h4>${links([["#/poets?type=famous",t("All Classic Poets")],["#/poets?type=famous&sort=liked",`${cp} - ${t("Most Liked")}`],["#/poets?type=famous&sort=poems",`${cp} - ${t("Most Poems")}`],...FOOT_COUNTRIES.map(c=>["#/poets?type=famous&country="+enc(c),`${cp} - ${t(c)}`])])}</div>
    <div><h4>${t("Poetry Resources")}</h4>${links(resources)}</div>
  </div>
  </details>
  <div class="foot-consent"><a href="#/privacy#cookies">${t("Privacy and cookie settings")}</a>
    <div>${P.lang==='ro'?'POETIO folosește un cookie pentru autentificare. Materialele sponsorizate sunt marcate.':'POETIO uses a sign-in cookie. Sponsored content is labelled.'}</div></div>`;
  adjustFolds();
  renderUser();
}
function bindHeader(){
  // Only the navigation stays pinned. Allow for wrapping labels, sign-in and zoom.
  if(window.ResizeObserver){
    const mast=$(".masthead"), nav=$("#mainnav"), root=document.documentElement;
    const sizeMenu=()=>{
      root.style.setProperty("--mast-height",mast.offsetHeight+"px");
      root.style.setProperty("--menu-height",nav.offsetHeight+"px");
    };
    const observer=new ResizeObserver(sizeMenu);
    observer.observe(mast);
    observer.observe(nav);
    sizeMenu();
  }
  $$(".lang-switch button").forEach(b=>b.onclick=e=>{ e.preventDefault(); P.setLang(b.dataset.lang); });
  $("#search-form").onsubmit=e=>{ e.preventDefault(); P.go("/search?q="+enc($("#search-input").value.trim())); };
}
function renderUser(){
  const el=$("#user-area"), tabs=$("#user-tabs"); if(!el) return;
  el.innerHTML = P.ME
    ? `<a class="user-link" href="#/poet/me">${esc(P.ME.name)}</a>${P.premiumBadge(P.ME.premium)}${P.isStaff()?`<a href="#/admin">${t("Admin")}</a>`:""}`
    : "";
  if (!tabs) return;
  if (sessionPending || sessionFailed) {
    tabs.innerHTML=`<a href="#/links" data-nav="links" class="nb-grey">${t("Links")}</a>`;
    return;
  }
  tabs.innerHTML = P.ME
    ? `<a href="#/" id="nav-signout" class="nb-orange">${t("Logout")}</a><a href="#/links" data-nav="links" class="nb-grey">${t("Links")}</a><a href="#/my" data-nav="my" class="nb-sky nb-bell" id="nav-bell" aria-label="${esc(t("My Member Area"))}" title="${esc(t("My Member Area"))}">${USER_ICON}<span class="nbadge" id="nbadge" hidden></span></a>`
    : `<a href="#/join" data-nav="join" class="nb-orange">${t("Login")}</a><a href="#/links" data-nav="links" class="nb-grey">${t("Links")}</a><a href="#/join" class="nb-sky" aria-label="${esc(t("Sign in"))}" title="${esc(t("Sign in"))}">${USER_ICON}</a>`;
  P.setUnread(P.unread);
  const so=$("#nav-signout");
  if (so) so.onclick=P.signOut;
}
P.renderUser = renderUser;

// localStorage is shared, but each open editor has its own sessionStorage and memory.
const LOGOUT_KEY="poetio:logout";
let logoutChannel;
try { logoutChannel=new BroadcastChannel(LOGOUT_KEY); } catch { /* use storage events */ }
function receiveLogout(user){
  if(!user?.id || !user.joined) return;
  P.writeDrafts.clear(user,true);
  if(P.ME && (P.ME.id!==user.id || P.ME.joined!==user.joined)) return;
  if(P.ME || sessionPending) resetSession();
}
if(logoutChannel) logoutChannel.onmessage=e=>receiveLogout(e.data);
window.addEventListener("storage",e=>{
  if(e.key!==LOGOUT_KEY || !e.newValue) return;
  let user;
  try { user=JSON.parse(e.newValue); } catch { return; }
  receiveLogout(user);
});
function announceLogout(user){
  if(logoutChannel){
    try { logoutChannel.postMessage(user); return; } catch { /* fall back to storage */ }
  }
  try {
    localStorage.setItem(LOGOUT_KEY,JSON.stringify(user));
    localStorage.removeItem(LOGOUT_KEY);
  } catch { /* storage disabled */ }
}
function resetSession(){
  sessionVersion++;
  sessionPending=null;
  sessionFailed=false;
  P.ME=null;
  P.unread=0;
  unreadAt=0;
  renderUser();
  P.invalidate();
  $("#app").replaceChildren();
  P.go("/");
}
P.endSession = () => {
  if(!P.ME) return;
  const user={id:P.ME.id,joined:P.ME.joined};
  P.writeDrafts.clear(user);
  announceLogout(user);
  resetSession();
};
P.signOut = async e => {
  e.preventDefault();
  try {
    const result=await api("POST","/logout");
    if(result.ok!==true) throw new Error();
  } catch { P.toast(t("Sign out could not be confirmed. Please try again.")); return; }
  P.endSession();
};

/* ---------------- notifications: unread badge on the bell, refreshed every 90 s while the tab is visible ---------------- */
P.unread = 0;
let unreadAt = 0;
P.setUnread = n => {
  P.unread = Math.max(0, Number(n)||0);
  const b=$("#nbadge"), bell=$("#nav-bell"); if(!b||!bell) return;
  b.textContent = P.unread>99 ? "99+" : String(P.unread); b.hidden = !P.unread;
  const label = P.tText("My Member Area") + (P.unread ? " – " + P.tText("Notifications ({n} unread)",{n:P.unread}) : "");
  bell.setAttribute("aria-label", label); bell.title = label;
};
P.refreshUnread = async (force) => {
  if (!P.ME || document.visibilityState==="hidden" || (!force && Date.now()-unreadAt<30e3)) return;
  unreadAt = Date.now();
  try { P.setUnread((await api("GET","/notifications/count")).unread); } catch(e) {}
};
setInterval(()=>P.refreshUnread(true), 90e3);
document.addEventListener("visibilitychange", ()=>P.refreshUnread());

/* ---------------- router ----------------
   Routes are real paths (/poem/slug) so search engines and link previews see every page; the server renders the
   shell for any path. Templates still write href="#/…": those links are rewritten to "/…" as they enter the page,
   and any navigation to "#/…" (old bookmarks, location.hash = "#/…") is turned into the matching path. */
const isRouteHash = h => /^#\/(?![\\/])/.test(h);
function normalizeHash(){ if (isRouteHash(location.hash)) { history.replaceState(null, "", location.hash.slice(1)); return true; } return false; }
function pageAnchor(){
  const hash=location.hash;
  if(!hash || isRouteHash(hash)) return null;
  let id=hash.slice(1);
  try { id=decodeURIComponent(id); } catch { /* a literal percent sign is valid in an element ID */ }
  return document.getElementById(id);
}
P.go = (to, opts={}) => { const url = to.startsWith("#/") ? to.slice(1) : to;
  if (!/^\/(?![\\/])/.test(url)) return;
  if (url === P.here() + location.hash) return route(opts);
  history[opts.replace?"replaceState":"pushState"](null, "", url);
  return route(opts);
};
const fixLinks = root => { if (!root || root.nodeType!==1) return;
  if (root.matches('a[href^="#/"]')) root.setAttribute("href", root.getAttribute("href").slice(1));
  root.querySelectorAll('a[href^="#/"]').forEach(a=>a.setAttribute("href", a.getAttribute("href").slice(1))); };
// The observer stayed as a safety net for late insertions (sidebars, toasts, polls)
// but re-scanning whole subtrees on every mutation is pure cost on chatty pages:
// a mutation batch now only queues the touched roots and fixes them once, after
// the current frame, skipping roots that are already disconnected or link-free.
// Route renders call fixLinks(app) directly (synchronous, before paint), so the
// queued path only handles out-of-band insertions.
let pendingFix = new Set(), fixQueued = false;
function flushFixLinks() {
  fixQueued = false;
  const roots = pendingFix; pendingFix = new Set();
  for (const r of roots) if (r.isConnected) fixLinks(r);
}
new MutationObserver(ms => {
  let any = false;
  for (const m of ms) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    // cheap pre-filter: subtrees without any hash-route link cost nothing
    if ((n.matches && n.matches('a[href^="#/"]')) || n.querySelector?.('a[href^="#/"]')) { pendingFix.add(n); any = true; }
  }
  if (any && !fixQueued) { fixQueued = true; requestAnimationFrame(flushFixLinks); }
}).observe(document.body, {childList:true, subtree:true});
document.addEventListener("click", e => {
  if (!seq || e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest("a[href]"); if (!a || a.target || a.hasAttribute("download")) return;
  const href = a.getAttribute("href");
  if (isRouteHash(href)) { e.preventDefault(); P.go(href); return; }
  if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/") || /\.\w{2,5}(\?|$)/.test(href.split("#")[0])) return;
  e.preventDefault(); P.go(href);
});
// Keep server metadata on the first paint. Replace it on history navigation,
// including a language change, and ignore responses for an abandoned route.
// Send just the catalog selections that affect the page. A flag is enough
// for custom searches so no entered text or personal data is forwarded.
function headQuery(lang){
  const selection=new URLSearchParams(location.search);
  const query=new URLSearchParams({path:location.pathname,locale:lang,explicit:pageLanguage()?"1":"0"});
  for(const key of ["type","cat","form","sort","kind","lang","page"]){
    if(selection.has(key)) query.set(key,selection.get(key));
  }
  for(const key of ["q","w","country","mode","topic","following","minl","maxl"]){
    if(selection.has(key)) query.set(key,"1");
  }
  return query.toString();
}
const headKey = headQuery;
let renderedHead = $('meta[property="og:title"]') ? headKey(document.documentElement.lang) : "";
const pageTags='meta[name="description"],meta[name="robots"],meta[name^="twitter:"],meta[property^="og:"],link[rel="canonical"],link[hreflang],script[type="application/ld+json"]';
function applyHead(head){
  $$(pageTags,document.head).forEach(tag=>tag.remove());
  document.title=head.title;
  const add=(name,attrs,text)=>{
    const el=document.createElement(name);
    Object.entries(attrs).forEach(([key,value])=>el.setAttribute(key,value));
    if (text) el.textContent=text;
    document.head.appendChild(el);
  };
  Object.entries(head.meta).forEach(([name,content])=>add("meta",{name,content}));
  Object.entries(head.properties||{}).forEach(([property,content])=>add("meta",{property,content}));
  (head.links||[]).forEach(attrs=>add("link",attrs));
  for (const value of [head.data,head.breadcrumbs]) if (value) add("script",{type:"application/ld+json"},JSON.stringify(value).replace(/</g,"\\u003c"));
}
async function refreshHead(my,failed,publicRoute){
  const key=headKey(P.lang);
  if (!failed && key===renderedHead) return;
  renderedHead="";
  const text=$("#app h1")?.textContent.trim();
  applyHead({title:text ? text+" – POETIO" : "POETIO",meta:{robots:"noindex"}});
  if (failed || !publicRoute) return;
  try {
    const head=await api("GET","/page-meta?"+key);
    if (seq!==my) return;
    if (head.meta.robots) { renderedHead=key; return; }
    applyHead(head);
    renderedHead=key;
  } catch { /* keep a local title and avoid stale canonical URLs */ }
}
// Only the key goes in history. Keep recent lists and scroll offsets in this tab.
const visits=new Map();
let activeVisit=null, visitId=0;
window.addEventListener("scroll",()=>{ if(activeVisit) activeVisit.y=window.scrollY; },{passive:true});
let seq=0, lastPath=null;
// The server already recorded the initial document. Only report completed in-app transitions.
let lastDocument=P.here();
const MEMBER_PAGES = new Set(["my","account","write","notifications","stats"]);
const SECTION_PAGES = new Set(["blog","library","forum","tools","quotes","contests","challenges"]);
async function route(opts={}){
  normalizeHash();
  if(activeVisit) activeVisit.y=window.scrollY;
  activeVisit=null;
  P.stopMemberUpdates?.();
  const my=++seq;
  const app=$("#app");
  lastPath = P.here();
  let parts; try { parts=location.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch(e) { parts=["404"]; }
  const name=parts[0]||"home";
  const params=new URLSearchParams(location.search);
  const ui=pageLanguage() || preferredLanguage;
  params.delete("ui");
  if (ui && ui!==P.lang) { P.lang=ui; renderChrome(); }
  // Lazy chunks: fetch this route's module before looking the page up. Unknown
  // routes (404) load nothing. A failed chunk is a hard error page, not a silent
  // 404, so a broken deploy is visible instead of masquerading as missing pages.
  if (!Object.hasOwn(P.pages,name)) {
    try { await loadChunksFor(name, parts); }
    catch(e) { /* fall through: page lookup below decides 404 vs error */ }
    if (my!==seq) return;
  }
  const page=Object.hasOwn(P.pages,name) ? P.pages[name] : null;
  const previous=(opts.restore || opts.relabel) && visits.get(history.state?.visit);
  const restored=previous && previous.owner===P.ME?.id &&
    (previous.path===lastPath || opts.relabel && ((name==="dictionary" && previous.lookup) || (name==="poems" && (previous.catalog || previous.search))));
  const view=restored ? previous : {};
  view.path=lastPath;
  const y=restored ? view.y : window.scrollY;
  const registration=opts.relabel && name==="join" && params.get("mode")==="register" && $("#auth-form[data-challenge]");
  const slow=setTimeout(()=>{
    // Keep the first server-rendered page visible while verifying the session.
    if(my===seq && (P.booted || my>1 || !app.querySelector(":scope > :not(noscript)"))) {
      app.innerHTML=`<div class="empty" role="status">${t("Loading…")}</div>`;
    }
  },150);
  if(sessionPending){
    await sessionPending;
    if(my!==seq){ clearTimeout(slow); return; }
  }
  $$("[data-nav]").forEach(a=>a.classList.toggle("active", a.dataset.nav===(NAV_ALIAS[name]||name)));
  // A failed check is not a guest session. Keep the requested URL available for retry.
  const blocked=sessionFailed && (MEMBER_PAGES.has(name) || ["admin","join","recover","books"].includes(name)
    || (name==="poet" && parts[1]==="me") || (name==="poems" && !!params.get("following"))
    || (name==="blog" && parts[1]==="new") || (name==="forum" && parts[2]==="new")
    || (["post","book"].includes(name) && parts[2]==="edit"));
  let html, failed=!page || blocked;
  try {
    if (blocked) html="";
    else if (page && !parts[1] && SECTION_PAGES.has(name)) {
      const [content,side] = await Promise.all([page(params),P.sidebar({premium:true,compact:true})]);
      html = content===null ? null : `<div class="grid"><div class="section-main">${content}</div>${side}</div>`;
    } else html = page ? await page(params, parts[1], parts[2], view, registration) : P.notFound();
  }
  catch(e) { failed=true; html = e.status===404 ? P.notFound(e.message) : `<div class="empty"><h1>${t("Something went wrong")}</h1><p>${esc(e.message)}</p><p><button id="reload-btn">${t("Try again")}</button></p></div>`; }
  clearTimeout(slow);
  if (my!==seq || html===null) return;   // a newer navigation started, or the page redirected
  if(sessionFailed) html=`<div class="notice" role="alert">${t("Could not verify your session.")} <button type="button" class="btn-sm" id="session-retry">${t("Try again")}</button></div>`+html;
  if (!failed && P.ME && MEMBER_PAGES.has(name)) html = `<a class="member-bar" href="#/my">${t("Member Admin Area")}</a>` + html;   // green bar on the member's own pages
  view.owner=P.ME?.id;
  const key=restored ? history.state.visit : ++visitId;
  view.key=key;
  visits.delete(key);
  visits.set(key,view);
  if(visits.size>16) visits.delete(visits.keys().next().value);
  history.replaceState({...history.state,visit:key},"");
  app.innerHTML = html;
  fixLinks(app);
  if(!failed)P.portalNav?.(app,name,parts[1],parts[2]);
  $$(".home-fold",app).forEach((fold,i)=>{
    fold.open=!compactHome.matches || !!view.folds?.[i];
    fold.ontoggle=()=>{
      if(compactHome.matches && fold.isConnected) (view.folds??=[])[i]=fold.open;
    };
  });
  if(registration && !failed) {
    // Transfer fields directly between the two renderings. Never put credentials in storage or history.
    for(const input of $$("input[id]",registration)){
      const target=document.getElementById(input.id);
      if(target){ target.value=input.value; target.checked=input.checked; }
    }
  }
  const retry=$("#session-retry",app);
  if(retry) retry.onclick=()=>{ retry.disabled=true; verifySession(); route(); };
  const rb=$("#reload-btn",app); if(rb) rb.onclick=()=>location.reload();
  if (lastDocument!==lastPath) {
    lastDocument=lastPath;
    if (!failed) {
      const lang=["ro","en"].includes(params.get("lang")) ? params.get("lang") : P.lang;
      fetch("/api/navigation",{method:"POST",credentials:"same-origin",keepalive:true,referrerPolicy:"no-referrer",
        headers:{"X-PN":"1","Content-Type":"application/json"},body:JSON.stringify({path:location.pathname,lang})}).catch(()=>{});
    }
  }
  if (!failed && page.after) { try { page.after(params, parts[1], parts[2], view); } catch(e) { console.error(e); } }
  const publicRoute=!(MEMBER_PAGES.has(name) || ["search","recover","join","books","admin"].includes(name) || parts.length>2 || (name==="poet" && parts[1]==="me"));
  refreshHead(my,failed,publicRoute);
  const anchor = pageAnchor();
  // Stop a pending animation from moving the index if Back is pressed immediately.
  if (anchor && !restored) anchor.scrollIntoView({behavior:name==="dictionary"?"instant":"auto"});
  else window.scrollTo({top:restored||opts.keepScroll ? y : 0,behavior:"instant"});
  activeVisit=view;
  view.y=window.scrollY;
  if (!opts.keepScroll && opts.focus!==false && P.booted) app.focus({preventScroll:true});   // screen readers: announce the new page
  if(!P.booted) P.updatePresence?.();
  P.booted = true;
  if (name!=="notifications") P.refreshUnread();
}
P.route = route;
P.boot = async () => {
  history.scrollRestoration="manual";
  normalizeHash();   // old links such as /#/poem/x become /poem/x
  bindHeader();
  verifySession();
  await P.ensureI18n().catch(()=>{});
  renderChrome();
  // popstate: back/forward, and also fires for location.hash = "#/…"; a change of the in-page #anchor alone is not a new page
  window.addEventListener("popstate",()=>{
    if (normalizeHash() || P.here()!==lastPath) route({restore:true});
    // A native jump to #types or #form-guides creates an entry without a visit key.
    else if (activeVisit && !history.state?.visit) history.replaceState({...history.state,visit:activeVisit.key},"");
  });
  window.addEventListener("hashchange",()=>{ if (isRouteHash(location.hash)) route(); });
  route();
};
})();
