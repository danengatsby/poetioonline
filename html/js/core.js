/* POETIO core: i18n, API client, layout, router, shared fragments. Page modules register into P.pages. */
(function(){
"use strict";
const P = window.P = { pages:{} };
const $ = P.$ = (s, r=document) => r.querySelector(s);
const $$ = P.$$ = (s, r=document) => [...r.querySelectorAll(s)];

/* ---------------- i18n ---------------- */
const LKEY = "poetio_lang";
P.lang = localStorage.getItem(LKEY) || ((navigator.language||"").toLowerCase().startsWith("ro") ? "ro" : "en");
function fill(s, p){ return p ? String(s).replace(/\{(\w+)\}/g, (m,k) => k in p ? p[k] : m) : s; }
const escHtml = s => String(s==null?"":s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* Trusted HTML for t() params: t("{name} joined", {name: P.html(`<a …>${esc(name)}</a>`)}) */
P.html = s => ({__html: String(s)});
function tr(s, p, escape){
  let str = (P.lang==="ro" && window.RO && RO[s]) || s;
  if (p) { const q={};
    for (const k in p) { let v=p[k];
      if (v && typeof v==="object" && "__html" in v) v=v.__html;
      else { if (typeof v==="string" && P.lang==="ro" && window.RO && RO[v]) v=RO[v]; if (escape) v=escHtml(v); }
      q[k]=v; }
    str = fill(str, q); }
  return str;
}
/* t("English text", {params}) — English is the key; Romanian comes from window.RO (js/i18n.js).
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
P.setLang = l => { P.lang = l; localStorage.setItem(LKEY, l); document.documentElement.lang = l; renderChrome(); route(); };
const t = P.t, tn = P.tn, L = P.L;
P.formName = n => { const f = PN.forms.find(x=>x.name===n); return f ? L(f,"name") : n; };
P.catName = c => t(c);
P.langName = l => t({en:"English",ro:"Romanian",fr:"French",de:"German",es:"Spanish",it:"Italian",other:"Other language"}[l]||l);

/* ---------------- API ---------------- */
P.api = async (method, path, body) => {
  const opt = {method, credentials:"same-origin", headers:{"X-PN":"1"}};
  if (body!==undefined) { opt.headers["Content-Type"]="application/json"; opt.body=JSON.stringify(body); }
  let res;
  try { res = await fetch("/api"+path, opt); } catch(e) { throw new Error(t("Network error — check your connection.")); }
  let data = {}; try { data = await res.json(); } catch(e) {}
  if (!res.ok) { const err = new Error(data.key ? P.tText(data.key, data.params) : (data.error || P.tText("Request failed ({n})",{n:res.status}))); err.status = res.status; throw err; }
  return data;
};
const api = P.api;
P.ME = null;
P.isStaff = () => !!P.ME && (P.ME.role==="editor"||P.ME.role==="admin");
P.isAdmin = () => !!P.ME && P.ME.role==="admin";
let sideCache=null, sideAt=0;
P.invalidate = () => { sideCache=null; };

/* ---------------- helpers ---------------- */
const esc = P.esc = escHtml;
const enc = P.enc = encodeURIComponent;
P.fmtDate = d => d ? new Date(String(d).slice(0,10)+"T12:00:00").toLocaleDateString(P.lang==="ro"?"ro-RO":"en-US",{year:"numeric",month:"short",day:"numeric"}) : "";
P.fmtDateTime = d => d ? new Date(String(d).replace(" ","T")+"Z").toLocaleString(P.lang==="ro"?"ro-RO":"en-US",{year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}) : "";
P.today = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Bucharest"});   // same calendar as the server (contest deadlines)
P.daysBetween = (a,b) => Math.round((new Date(b+"T12:00:00") - new Date(a+"T12:00:00"))/864e5);
function hue(str){ let h=0; for(const c of String(str)) h=(h*31+c.charCodeAt(0))%360; return h; }
P.hue = hue;
P.avatar = (name, cls="", photo=null) => { if (photo) return `<img class="avatar ${cls}" src="${esc(photo)}" alt="" loading="lazy">`; const ini = String(name).split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase(); return `<span class="avatar ${cls}" style="background:hsl(${hue(name)},38%,34%)">${esc(ini)}</span>`; };
P.toast = msg => { let el=$(".toast"); if(!el){ el=document.createElement("div"); el.className="toast"; el.setAttribute("role","status"); document.body.appendChild(el);} el.textContent=msg; el.classList.add("show"); clearTimeout(el._h); el._h=setTimeout(()=>el.classList.remove("show"),2800); };
// poems may contain <b>, <i>, <center> (checked by the server): shown as formatting, stripped from excerpts
P.plainPoem = s => String(s).replace(/<\/?(?:b|i|center)>/g,"");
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
P.premiumBadge = on => on ? `<span class="badge-premium" title="Premium">★</span>` : "";
P.sampleBadge = on => on ? ` <span class="tag tag-sample" title="${esc(t("Sample content created by the POETIO team to show how the site works."))}">${t("Sample")}</span>` : "";
P.roleBadge = r => r==="admin" ? `<span class="badge-role">${t("Admin")}</span>` : r==="editor" ? `<span class="badge-role">${t("Editor")}</span>` : "";
/* Asks for a reason and files a report. */
P.report = async (kind, target) => {
  if (!P.ME) { location.hash = P.loginLink(P.here()); return; }
  const reason = prompt(t("Why are you reporting this? (the moderators will see your message)"));
  if (!reason || !reason.trim()) return;
  try { await api("POST","/reports",{kind,target,reason}); P.toast(t("Thank you — the moderators will review it.")); } catch(e) { P.toast(e.message); }
};
P.confirmDo = async (question, fn) => { if (!confirm(question)) return; try { await fn(); } catch(e) { P.toast(e.message); } };

/* ---------------- shared fragments ---------------- */
P.poemCard = (p, opts={}) => `<article class="card poem-card">
    <h3><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a>${p.featured?` <span class="badge-featured" title="${esc(t("Recommended"))}">✦</span>`:""}</h3>
    <div class="meta"><a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a>${P.premiumBadge(p.poet_premium)}${P.sampleBadge(p.poet_sample)}${p.famous?`<span class="tag">${t("Classic")}</span>`:`<span>${P.fmtDate(p.date)}</span>`}${p.lang&&p.lang!==(P.lang)?`<span class="lang-tag">${esc(p.lang.toUpperCase())}</span>`:""}</div>
    <div class="poem-excerpt" lang="${esc(p.lang||"")}">${esc(P.excerpt(p.body, opts.lines||4))}</div>
    <div class="meta"><a class="tag" href="#/poems?cat=${enc(p.category)}">${esc(P.catName(p.category))}</a><a class="tag" href="#/form/${esc(P.formSlug(p.form))}">${esc(P.formName(p.form))}</a><span title="${esc(t("Likes"))}">♥ ${p.likes}</span><span title="${esc(t("Comments"))}">💬 ${p.comments}</span></div>
  </article>`;
P.poemRow = p => `<div class="list-row">${P.avatar(p.poet_name)}<div class="grow"><a class="title" href="#/poem/${esc(p.id)}">${esc(p.title)}</a><div class="small muted">${t("by")} <a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a> · ${esc(P.formName(p.form))}</div></div><span class="small muted">♥ ${p.likes}</span></div>`;
P.contestRow = c => { const st=P.statusInfo(c.status,c.opens,c.deadline); return `<div class="list-row"><div class="grow"><a class="title" href="#/contest/${esc(c.id)}">${esc(L(c,"title"))}</a><div class="small muted">${esc(P.formsLabel(c.forms))} · ${esc(P.tText(c.prize))}</div></div><span class="status ${st.key}">${esc(st.label)}</span></div>`; };
P.formsLabel = forms => /any form/i.test(forms) ? t("Any form") : forms.split(",").map(s=>P.formName(s.trim())).join(", ");
P.poetCard = p => `<div class="card"><div class="byline">${P.avatar(p.name,"",p.photo)}<div><a href="#/poet/${esc(p.id)}"><b>${esc(p.name)}</b></a>${P.premiumBadge(p.premium)}${P.roleBadge(p.role)}${P.sampleBadge(p.sample)}<div class="small muted">${p.famous?esc(p.years):t("Member since {date}",{date:P.fmtDate(p.joined)})}</div></div></div><p class="small muted" style="margin:.4em 0">${esc((L(p,"bio")||"").slice(0,110))}${(L(p,"bio")||"").length>110?"…":""}</p><div class="small">${tn(p.poems,"{n} poem","{n} poems")}${p.country?" · "+esc(p.country):""}</div></div>`;
P.challengeBox = c => c ? `<div class="card challenge-box"><div class="label">${t("Weekly challenge")} · ${P.fmtDate(c.starts)} – ${P.fmtDate(c.ends)}</div><h3 style="margin:.3em 0"><a href="#/challenge/${c.id}">${esc(L(c,"title"))}</a></h3><p class="small">${esc(L(c,"prompt"))}</p><div class="meta"><span>✍ ${tn(c.entries,"{n} answer","{n} answers")}</span><a class="btn btn-sm" href="#/write?challenge=${c.id}">${t("Answer the challenge")}</a></div></div>` : "";
P.quoteOfDay = () => PN.quotes[Math.floor(Date.now()/864e5) % PN.quotes.length];
P.sidebar = async () => {
  if (!sideCache || Date.now()-sideAt>60e3) { sideCache = await api("GET","/sidebar"); sideAt=Date.now(); }
  const q=P.quoteOfDay(), s=sideCache, c=s.comment;
  const hot = n => n>=2 ? `<span class="hot" title="${esc(t("Popular discussion"))}">🔥</span> ` : "";
  return `<aside class="side">
    ${c?`<section class="side-box"><h3>${t("Random Community Comment")}</h3><blockquote class="rc">${esc(c.text)}</blockquote>
      <p class="small">${t("Comment by")} <a href="#/poet/${esc(c.poet)}">${esc(c.name)}</a> ${t("on")} <a href="#/poem/${esc(c.poem)}"><i>${esc(c.title)}</i></a></p></section>`:""}
    ${s.challenge?`<section class="side-box"><h3>${t("Weekly challenge")}</h3><p><a href="#/challenge/${s.challenge.id}"><b>${esc(L(s.challenge,"title"))}</b></a></p><p class="small">${esc(L(s.challenge,"prompt"))}</p><p><a class="btn btn-sm btn-orange" href="#/write?challenge=${s.challenge.id}">${t("Answer the challenge")}</a></p></section>`:""}
    <section class="side-box"><h3>${t("Recent Blog Posts")}</h3>${s.posts.map(po=>`<div class="side-item"><a href="#/post/${esc(po.id)}">${esc(L(po,"title"))}</a><div class="by">${t("by")} <i>${esc(po.name)}</i></div></div>`).join("")||`<p class="muted">${t("No posts yet.")}</p>`}</section>
    <section class="side-box"><h3>${t("In the Forum")}</h3>${s.threads.map(th=>`<div class="side-item">${hot(th.replies)}<a href="#/thread/${th.id}">${esc(th.title)}</a><div class="by">${t("by")} <i>${esc(th.name)}</i></div></div>`).join("")||`<p class="muted">${t("No discussions yet.")}</p>`}</section>
    <section class="side-box"><h3>${t("Open Contests")}</h3>${s.openContests.map(P.contestRow).join("")||`<p class="muted">${t("No open contests.")}</p>`}<p class="small"><a href="#/contests">${t("All contests")} →</a></p></section>
    <section class="side-box"><h3>${t("Most Liked Poems")}</h3>${s.topPoems.map(p=>`<div class="side-item"><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a> <span class="small muted">♥ ${p.likes}</span><div class="by">${t("by")} <i>${esc(p.poet_name)}</i></div></div>`).join("")}</section>
    <section class="side-box"><h3>${t("Quote of the Day")}</h3><blockquote class="rc">${esc(L(q,"text"))}</blockquote><p class="small">— ${esc(q.by)}, <i>${esc(q.src)}</i></p></section>
    <section class="side-box"><h3>${t("Browse by Category")}</h3><div class="pill-row">${PN.categories.map(c=>`<a class="tag" href="#/poems?cat=${enc(c)}">${esc(P.catName(c))}</a>`).join("")}</div></section>
  </aside>`;
};
P.notFound = msg => `<div class="empty"><h1>${t("Page not found")}</h1><p>${esc(msg||t("That page may have wandered off."))} <a href="#/">${t("Go home")}</a></p></div>`;
P.needLogin = next => { location.hash = P.loginLink(next); return null; };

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
const NAV = [
  ["home","#/","Home"],["poems","#/poems","Poems"],["poets","#/poets","Poets"],["contests","#/contests","Contests"],
  ["library","#/library","Library"],["forum","#/forum","Forum"],["blog","#/blog","Blog"],["community","#/community","Community"],["tools","#/tools","Tools & Games"],
];
const NAV_ALIAS = {poem:"poems",poet:"poets",contest:"contests",challenge:"challenges",book:"library",books:"library",thread:"forum",post:"blog",form:"forms",forms:"forms",notifications:"my",game:"tools",tool:"tools"};
const NAV2 = [   // [data-nav, link, label, title]
  ["forms","#/forms","Poem Types"],["","#/library?kind=book","Books"],["tools","#/tools","Resources"],["blog","#/blog","Blogs"],
  ["","#/tools/syllables","Syllable Counter"],["","#/forum/articles","Articles"],["forum","#/forum","Forum"],["potd","#/potd","POTD","Poem of the Day"],
  ["","#/poems?sort=new","New Poems"],["","#/library?kind=anthology","Anthology"],["","#/forum/classifieds","Classifieds"],["quotes","#/quotes","Quotes"],
];
const USER_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="currentColor"/><path fill="currentColor" d="M3.5 21c.6-4.6 4-7 8.5-7s7.9 2.4 8.5 7z"/></svg>`;
const FOOT_COUNTRIES = ["Romania","Moldova","England","Scotland","Ireland","United States","Canada","France","Germany","Austria","Spain","Italy"];
function renderChrome(){
  document.documentElement.lang = P.lang;
  $("#site-header").innerHTML = `
  <a class="skip-link" href="#app">${t("Skip to content")}</a>
  <div class="masthead"><div class="wrap header-main">
    <a href="#/" class="logo" aria-label="POETIO"><span class="logo-word">Poet<i>io</i></span><span class="logo-tag">${t("An international home for poets and poetry lovers")}</span></a>
    <div class="head-right">
      <form class="search" id="search-form" role="search"><input type="search" id="search-input" placeholder="${esc(t("Search…"))}" aria-label="${esc(t("Search"))}"><button type="submit" aria-label="${esc(t("Search"))}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15 15l6 6" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg></button></form>
      <div class="head-meta"><span id="user-area"></span><span class="lang-switch" role="group" aria-label="${esc(t("Language"))}"><button data-lang="ro" class="${P.lang==="ro"?"on":""}">RO</button><button data-lang="en" class="${P.lang==="en"?"on":""}">EN</button></span></div>
    </div>
    <button class="menu-toggle" id="menu-toggle" aria-label="${esc(t("Menu"))}" aria-expanded="false" aria-controls="mainnav">☰</button>
  </div></div>
  <nav class="mainnav" id="mainnav"><div class="wrap">
    <div class="nav-row">
      <a href="#/" data-nav="home" class="nb-home" aria-label="${esc(t("Home"))}"><svg viewBox="0 0 14 15" width="14" height="15" aria-hidden="true"><path fill="currentColor" d="M7 0 0 6.6h1.8V15h3.7v-4.6h3V15h3.7V6.6H14z"/></svg></a>
      <a href="#/write" data-nav="write" class="nb-green">${t("Submit")}</a>
      <span id="user-tabs"></span>
      <a href="#/contests" data-nav="contests" class="nb-orange">${t("Contests")}</a>
      <a href="#/featured" data-nav="featured" class="nb-sky">${t("Featured Poems")}</a>
      <a href="#/tools" class="nb-orange">${t("Fun & Games")}</a>
      <a href="#/poems" data-nav="poems">${t("Poems")}</a>
      <a href="#/poets" data-nav="poets">${t("Poets")}</a>
      <a href="#/poems?type=famous">${t("Famous Poems")}</a>
      <a href="#/poets?type=famous">${t("Famous Poets")}</a>
      <a href="#/tools/rhymes" title="${esc(t("Rhyme Finder"))}">${t("Dictionary")}</a>
    </div>
    <div class="nav-row">${NAV2.map(([k,h,l,ti])=>`<a href="${h}"${k?` data-nav="${k}"`:""}${ti?` title="${esc(t(ti))}"`:""}>${t(l)}</a>`).join("")}</div>
  </div></nav>`;
  const links = ls => ls.map(([h,l])=>`<a href="${h}">${esc(l)}</a>`).join("");
  const T = ls => ls.map(([h,l])=>[h,t(l)]);
  const y = new Date().getFullYear();
  /* footer (reference layout: black link bar, then four columns of small links on dark grey; every link is a real POETIO page) */
  const cl=t("Classic Poems"), cp=t("Classic Poets");
  const resources=T([["#/forms","Types of Poems"],["#/tools/syllables","Syllable Counter"],["#/tools/rhymes","Rhyme Finder"],["#/tools/prompts","Writing Prompts"],
    ["#/tools/analysis","Poem Analysis"],["#/game/verse","Complete the verse"],["#/game/author","Who wrote it?"],["#/game/magnetic","Magnetic poetry"],
    ["#/quotes","Poetry Quotes"],["#/library","Library"],["#/poems?type=famous","Classic Poems"],["#/terms#copyright","Copyright Information"],["#/challenges","Poetry Challenges"]])
    .concat(["haiku","sonnet","limerick","acrostic","cinquain","free-verse","couplet","senryu","ghazal","tanka"].map(id=>{ const f=PN.forms.find(x=>x.id===id); return f&&["#/form/"+id,L(f,"name")]; }).filter(Boolean))
    .sort((a,b)=>String(a[1]).localeCompare(String(b[1]),P.lang,{sensitivity:"base"}));
  $("#site-footer").innerHTML = `
  <div class="foot-bar"><div class="wrap">
    ${T([["#/premium","Premium"],["#/privacy#cookies","How We Use Cookies"],["#/terms","Terms of Use"],["#/privacy","Privacy Policy"],["#/contact","Contact Us"],["#/about","About Us"],["#/links","Site Links"]]).map(([h,l])=>`<a href="${h}">${esc(l)}</a>`).join(" | ")} |
    ${t("Poems are © {year} of their respective authors.",{year:y})} © ${y} POETIO. ${t("Classic poems are in the public domain.")}
  </div></div>
  <div class="wrap footer-grid">
    <div><h4>${t("Member Area")}</h4>${links(T([["#/my","My Admin"],["#/account","Profile and Settings"],["#/my/poems","Edit My Poems"],["#/my/inbox","My Comments Inbox"],["#/my/outbox","My Comments Outbox"],
        ["#/my/favorites","My Favorite Poems"],["#/notifications","Notifications"],["#/books/new","Publish a Book"],["#/contests","Poetry Contests"],["#/my/entries","My Contest Entries"],
        ["#/poet/me/followers","Followers"],["#/poems?following=1","Poems of Poets I Follow"],["#/library?kind=book","Member Books"],["#/challenges","Weekly Challenges"],["#/premium","Premium"]]))}
      <h4>${t("POETIO Social")}</h4>${links(T([["#/forum","Poetry Forum"],["#/blog","Blog"],["#/community","Community Activity"],["#/links","Site Links"]]))}</div>
    <div><h4>${t("Member Poems")}</h4>${links(T([["#/featured","Recommended Poems of the Week"],["#/top/new","Poems - Top 100 New"],["#/top/all-time","Poems - Top 100 All-Time"],
        ["#/poems?type=member&sort=liked","Poems - Most Liked"],["#/poems","Poems - by Topic"],["#/poems?type=member","Poems - New"],["#/poems?type=member&sort=views","Poems - Most Read"],["#/potd","Poem of the Day"]]))}
      <h4>${t("Member Poets")}</h4>${links(T([["#/poets?type=member&sort=liked","Most Liked Poets"],["#/poets?type=member&sort=new","New Poets"],["#/poets?type=member&sort=poems","Poets with the Most Poems"],
        ["#/poets?type=member&sort=active","Most Active in the Community"],["#/poets?type=member","Member Poets"],["#/poets","Poets by Country"]]))}
      <h4>${cl}</h4>${links([["#/poems?type=famous",t("All Classic Poems")],...["ro","en","fr","de"].map(l=>["#/poems?type=famous&lang="+l,`${cl} - ${P.langName(l)}`]),
        ...["Love","Nature"].map(c=>["#/poems?type=famous&cat="+enc(c),`${cl} - ${P.catName(c)}`]),
        ...["Sonnet","Ballad"].map(f=>["#/poems?type=famous&form="+enc(f),`${cl} - ${P.formName(f)}`]),["#/poems?type=famous&sort=short",`${cl} - ${t("Short")}`]])}</div>
    <div><h4>${cp}</h4>${links([["#/poets?type=famous",t("All Classic Poets")],["#/poets?type=famous&sort=liked",`${cp} - ${t("Most Liked")}`],["#/poets?type=famous&sort=poems",`${cp} - ${t("Most Poems")}`],...FOOT_COUNTRIES.map(c=>["#/poets?type=famous&country="+enc(c),`${cp} - ${t(c)}`])])}</div>
    <div><h4>${t("Poetry Resources")}</h4>${links(resources)}</div>
  </div>
  <div class="foot-consent"><a href="#/privacy#cookies">${t("Privacy and cookie settings")}</a>
    <div>${t("POETIO uses one necessary sign-in cookie. No ads, no tracking, no third-party cookies.")}</div></div>`;
  $$(".lang-switch button").forEach(b=>b.onclick=()=>P.setLang(b.dataset.lang));
  $("#search-form").addEventListener("submit",e=>{ e.preventDefault(); location.hash="#/search?q="+enc($("#search-input").value.trim()); });
  $("#menu-toggle").addEventListener("click",e=>{ const open=$("#mainnav").classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded",String(open)); });
  renderUser();
}
function renderUser(){
  const el=$("#user-area"), tabs=$("#user-tabs"); if(!el) return;
  el.innerHTML = P.ME
    ? `${t("Hi")}, <a href="#/poet/me">${esc(P.ME.name)}</a>${P.premiumBadge(P.ME.premium)}${P.isStaff()?` · <a href="#/admin">${t("Admin")}</a>`:""}`
    : `<a href="#/join">${t("Sign in")}</a> · <a href="#/join?mode=register">${t("Join Free")}</a>`;
  if (!tabs) return;
  tabs.innerHTML = P.ME
    ? `<a href="#/" id="nav-signout" class="nb-orange">${t("Logout")}</a><a href="#/links" data-nav="links" class="nb-grey">${t("Links")}</a><a href="#/my" data-nav="my" class="nb-sky nb-bell" id="nav-bell" aria-label="${esc(t("My Member Area"))}" title="${esc(t("My Member Area"))}">${USER_ICON}<span class="nbadge" id="nbadge" hidden></span></a>`
    : `<a href="#/join" data-nav="join" class="nb-orange">${t("Login")}</a><a href="#/links" data-nav="links" class="nb-grey">${t("Links")}</a><a href="#/join" class="nb-sky" aria-label="${esc(t("Sign in"))}" title="${esc(t("Sign in"))}">${USER_ICON}</a>`;
  P.setUnread(P.unread);
  const so=$("#nav-signout");
  if (so) so.onclick=async e=>{ e.preventDefault(); try{ await api("POST","/logout"); }catch(err){} P.ME=null; renderUser(); if(P.invalidate) P.invalidate(); if(location.hash==="#/"||location.hash==="") route(); else location.hash="#/"; };
}
P.renderUser = renderUser;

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
const isRouteHash = h => /^#\//.test(h);
function normalizeHash(){ if (isRouteHash(location.hash)) { history.replaceState(null, "", location.hash.slice(1)); return true; } return false; }
P.go = (to, opts={}) => { const url = to.startsWith("#/") ? to.slice(1) : to;
  if (url === P.here() + location.hash) return route(opts);
  history.pushState(null, "", url); route(opts); };
const fixLinks = root => { if (!root || root.nodeType!==1) return;
  if (root.matches('a[href^="#/"]')) root.setAttribute("href", root.getAttribute("href").slice(1));
  root.querySelectorAll('a[href^="#/"]').forEach(a=>a.setAttribute("href", a.getAttribute("href").slice(1))); };
new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(fixLinks))).observe(document.body, {childList:true, subtree:true});
document.addEventListener("click", e => {
  if (e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest("a[href]"); if (!a || a.target || a.hasAttribute("download")) return;
  const href = a.getAttribute("href");
  if (isRouteHash(href)) { e.preventDefault(); P.go(href); return; }
  if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/") || /\.\w{2,5}(\?|$)/.test(href.split("#")[0])) return;
  e.preventDefault(); P.go(href);
});
let seq=0, lastPath=null;
const MEMBER_PAGES = new Set(["my","account","write","notifications","stats"]);
async function route(opts={}){
  normalizeHash();
  const my=++seq;
  const app=$("#app");
  lastPath = P.here();
  let parts; try { parts=location.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch(e) { parts=["404"]; }
  const name=parts[0]||"home";
  const params=new URLSearchParams(location.search);
  const page=P.pages[name];
  const y=window.scrollY;
  $$("[data-nav]").forEach(a=>a.classList.toggle("active", a.dataset.nav===(NAV_ALIAS[name]||name)));
  $("#mainnav").classList.remove("open"); const mt=$("#menu-toggle"); if(mt) mt.setAttribute("aria-expanded","false");
  const slow=setTimeout(()=>{ if(my===seq && P.booted) app.innerHTML=`<div class="empty">${t("Loading…")}</div>`; },150);   // first load keeps the server-rendered content
  let html, failed=!page;
  try { html = page ? await page(params, parts[1], parts[2]) : P.notFound(); }
  catch(e) { failed=true; html = e.status===404 ? P.notFound(e.message) : `<div class="empty"><h1>${t("Something went wrong")}</h1><p>${esc(e.message)}</p><p><button id="reload-btn">${t("Try again")}</button></p></div>`; }
  clearTimeout(slow);
  if (my!==seq || html===null) return;   // a newer navigation started, or the page redirected
  if (!failed && P.ME && MEMBER_PAGES.has(name)) html = `<a class="member-bar" href="#/my">${t("Member Admin Area")}</a>` + html;   // green bar on the member's own pages
  app.innerHTML = html;
  const rb=$("#reload-btn",app); if(rb) rb.onclick=()=>location.reload();
  if (!failed && page.after) { try { page.after(params, parts[1], parts[2]); } catch(e) { console.error(e); } }
  const h1=$("h1",app);
  document.title = name==="home" ? t("POETIO – Poems, Poets, Contests & Community") : (h1 ? h1.textContent.trim()+" – POETIO" : "POETIO");
  const anchor = location.hash && !isRouteHash(location.hash) ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (anchor) anchor.scrollIntoView(); else window.scrollTo(0, opts.keepScroll?y:0);
  if (!opts.keepScroll && opts.focus!==false && P.booted) app.focus({preventScroll:true});   // screen readers: announce the new page
  P.booted = true;
  if (name!=="notifications") P.refreshUnread();
}
P.route = route;
P.boot = () => {
  normalizeHash();   // old links such as /#/poem/x become /poem/x
  renderChrome();
  // popstate: back/forward, and also fires for location.hash = "#/…"; a change of the in-page #anchor alone is not a new page
  window.addEventListener("popstate",()=>{ if (normalizeHash() || P.here()!==lastPath) route(); });
  window.addEventListener("hashchange",()=>{ if (isRouteHash(location.hash)) route(); });
  api("GET","/me").then(r=>{ P.ME=r.user; P.unread=r.unread||0; unreadAt=Date.now(); }).catch(()=>{}).finally(()=>{ renderUser(); route(); });
};
})();
