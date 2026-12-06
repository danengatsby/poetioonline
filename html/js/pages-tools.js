/* POETIO tools & games: syllable counter, rhyme finder, prompts, poem analysis (Premium), verse quiz, author quiz, magnetic poetry */
(function(){
"use strict";
const {pages, api, t, tn, L, esc, enc, $, $$} = P;

/* ---------- text helpers (approximate, heuristic) ---------- */
function sylEn(word){
  let w=word.toLowerCase().replace(/[^a-z]/g,""); if(!w) return 0; if(w.length<=3) return 1;
  w=w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/,"").replace(/^y/,"");
  const m=w.match(/[aeiouy]{1,2}/g); return m?m.length:1;
}
const HIATUS=new Set(["ae","ao","eo","oe","ee","ii","oo","uu","ue","uă","eă","eu"]);
function sylRo(word){
  const w=word.toLowerCase().replace(/[^a-zăâîșțşţ]/g,""); if(!w) return 0;
  let n=0;
  for(const m of w.matchAll(/[aeiouăâîy]+/g)){
    const g=m[0]; n++;
    if(g.length===2 && HIATUS.has(g)) n++;
    else if(g==="ie" && m.index+2===w.length && m.index>0) n++;          // poe-zi-e
    else if(g.length>=3 && !/^(eai|eau|iau|ioa|oai|eoa)$/.test(g)) n++;  // rough triphthong/hiatus split
  }
  if(/[^aeiouăâî]i$/.test(w) && n>1) n--;   // final non-syllabic i (lupi, pomi)
  return Math.max(n,1);
}
const words = line => (line.match(/[\p{L}'’-]+/gu)||[]).map(w=>w.replace(/^['’-]+|['’-]+$/g,"")).filter(Boolean);
const sylLine = (line, lang) => words(line).reduce((s,w)=>s+(lang==="ro"?sylRo(w):sylEn(w)),0);
function rhymeKey(word, lang){
  let w=word.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g,"").replace(/[^a-z]/g,"");
  if(!w) return "";
  if(lang!=="ro" && w.length>3 && /[^aeiouy]e$/.test(w) && !/le$/.test(w)) w=w.slice(0,-1)+"·";
  const g=[...w.matchAll(/[aeiouy]+/g)]; if(!g.length) return w;
  let x=g[g.length-1]; if(lang==="ro" && /[aeiouy]$/.test(w) && g.length>1) x=g[g.length-2];
  return w.slice(x.index).replace(/y/g,"i").replace("·","e");
}
const lastWord = line => { const w=words(line); return w.length?w[w.length-1]:""; };
const langSelect = id => `<select id="${id}" aria-label="${esc(t("Language"))}"><option value="ro" ${P.lang==="ro"?"selected":""}>Română</option><option value="en" ${P.lang==="en"?"selected":""}>English</option></select>`;
const shuffle = a => { a=[...a]; for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random()*a.length)];

/* ---------- hub ---------- */
const TOOLS = [
  ["syllables","🔢","Syllable counter","Count syllables line by line and check a haiku's 5-7-5."],
  ["rhymes","🎵","Rhyme finder","Find rhymes among the words used in POETIO poems."],
  ["prompts","💡","Writing prompts","Get a random prompt, form and word to start writing."],
  ["analysis","📐","Poem analysis","Syllables per line, rhyme scheme and likely form.",true],
];
const GAMES = [
  ["verse","🧩","Complete the verse","Guess the missing word in a classic poem."],
  ["author","🎭","Who wrote it?","Read two lines and guess the poet."],
  ["magnetic","🧲","Magnetic poetry","Build a poem from word tiles."],
];
pages.tools = (params, sub) => {
  if(sub && TOOL_PAGES[sub]) return TOOL_PAGES[sub](params);
  const tile=(base,[id,ic,title,desc,prem])=>`<a class="card tool-tile" href="#/${base}/${id}"><span class="tool-icon">${ic}</span><h3>${t(title)} ${prem?`<span class="badge-premium">★ Premium</span>`:""}</h3><p class="small muted">${t(desc)}</p></a>`;
  return `<h1>${t("Tools & Games")}</h1><p class="muted">${t("Helpers for writing and a few games for poetry lovers.")}</p>
  <h2>${t("Tools for poets")}</h2><div class="cards">${TOOLS.map(x=>tile("tools",x)).join("")}
    <a class="card tool-tile" href="#/forms"><span class="tool-icon">📖</span><h3>${t("Poetic Forms")}</h3><p class="small muted">${t("Definitions and examples of the most popular forms.")}</p></a>
    <a class="card tool-tile" href="#/quotes"><span class="tool-icon">❝</span><h3>${t("Poetry Quotes")}</h3><p class="small muted">${t("What poets have said about poetry.")}</p></a></div>
  <h2 class="mt">${t("Games")}</h2><div class="cards">${GAMES.map(x=>tile("game",x)).join("")}</div>`;
};
pages.tools.after = (params, sub) => { if(sub && TOOL_AFTER[sub]) TOOL_AFTER[sub](params); };
const crumbHtml = () => `<div class="breadcrumb"><a href="#/tools">${t("Tools & Games")}</a></div>`;
const TOOL_PAGES = {}, TOOL_AFTER = {};

/* syllable counter */
TOOL_PAGES.syllables = () => `${crumbHtml()}<h1>${t("Syllable counter")}</h1>
  <div class="card"><div class="filters">${langSelect("sy-lang")}</div>
  <textarea id="sy-text" placeholder="${esc(t("Type or paste your lines here…"))}"></textarea>
  <div id="sy-out" class="mt"></div><p class="small muted">${t("Counts are approximate: they follow spelling rules, not pronunciation.")}</p></div>`;
TOOL_AFTER.syllables = () => {
  const go=()=>{ const lang=$("#sy-lang").value, lines=$("#sy-text").value.split("\n");
    const counts=lines.map(l=>l.trim()?sylLine(l,lang):null);
    const nonEmpty=counts.filter(c=>c!==null);
    const haiku = nonEmpty.length===3 ? (nonEmpty.join("-")==="5-7-5" ? `<p class="ok">✓ ${t("Perfect 5-7-5 haiku pattern.")}</p>` : `<p class="muted">${t("Haiku pattern: {got} (target 5-7-5)",{got:nonEmpty.join("-")})}</p>`) : "";
    $("#sy-out").innerHTML = nonEmpty.length ? `<table class="lines">${lines.map((l,i)=>l.trim()?`<tr><td class="num">${counts[i]}</td><td>${esc(l)}</td></tr>`:`<tr><td></td><td>&nbsp;</td></tr>`).join("")}</table>
      <p><b>${tn(nonEmpty.reduce((a,b)=>a+b,0),"{n} syllable","{n} syllables")}</b> · ${tn(nonEmpty.length,"{n} line","{n} lines")}</p>${haiku}` : ""; };
  $("#sy-text").addEventListener("input",go); $("#sy-lang").addEventListener("change",go);
};

/* rhyme finder */
TOOL_PAGES.rhymes = (params) => `${crumbHtml()}<h1>${t("Rhyme finder")}</h1>
  <div class="card"><form id="rh-form" class="filters"><input id="rh-word" required maxlength="40" placeholder="${esc(t("A word, e.g. moon / lună"))}" value="${esc(params.get("w")||"")}">${langSelect("rh-lang")}<button>${t("Find rhymes")}</button></form>
  <div id="rh-out"></div><p class="small muted">${t("Rhymes come from words that already appear in poems published on POETIO, so the list grows with the community.")}</p></div>`;
TOOL_AFTER.rhymes = () => {
  const f=$("#rh-form");
  const go=async()=>{ const w=$("#rh-word").value.trim(); if(!w) return;
    try{ const r=await api("GET",`/tools/rhymes?w=${enc(w)}&lang=${$("#rh-lang").value}`);
      const list=a=>a.length?`<div class="pill-row">${a.map(x=>`<span class="tag">${esc(x)}</span>`).join("")}</div>`:`<p class="muted small">${t("Nothing found yet.")}</p>`;
      $("#rh-out").innerHTML=`<h3>${t("Rhymes")}</h3>${list(r.rhymes)}<h3>${t("Near rhymes")}</h3>${list(r.near)}`;
    }catch(e){ P.toast(e.message); } };
  f.onsubmit=e=>{ e.preventDefault(); go(); };
  if($("#rh-word").value) go();
};

/* writing prompts */
TOOL_PAGES.prompts = () => `${crumbHtml()}<h1>${t("Writing prompts")}</h1><div class="card center" id="pr-box"></div>`;
TOOL_AFTER.prompts = () => {
  const draw=()=>{ const lang=P.lang==="ro"?"ro":"en"; const pr=pick(PN.prompts[lang]), f=pick(PN.forms), w=pick(PN.magnet[lang]);
    $("#pr-box").innerHTML=`<p class="lead">“${esc(pr)}”</p><p>${t("Form")}: <a href="#/form/${f.id}"><b>${esc(L(f,"name"))}</b></a> · ${t("Use the word")}: <b>${esc(w)}</b></p>
      <p><button id="pr-new" class="btn-ghost">🎲 ${t("Another prompt")}</button> <a class="btn" href="#/write?form=${enc(f.name)}" id="pr-write">✍ ${t("Write it")}</a></p>`;
    $("#pr-new").onclick=draw;
    $("#pr-write").onclick=()=>sessionStorage.setItem("poetio_draft","");
  };
  draw();
};

/* poem analysis (Premium) */
TOOL_PAGES.analysis = () => {
  const allowed = P.ME && (P.ME.premium || P.isStaff());
  if(!allowed) return `${crumbHtml()}<h1>${t("Poem analysis")} <span class="badge-premium">★ Premium</span></h1>
    <div class="card center"><p class="lead">${t("Syllables per line, rhyme scheme and likely form — for Premium members.")}</p><a class="btn" href="#/premium">${t("Discover Premium")}</a></div>`;
  return `${crumbHtml()}<h1>${t("Poem analysis")} <span class="badge-premium">★ Premium</span></h1>
  <div class="card"><div class="filters">${langSelect("an-lang")}</div><textarea id="an-text" placeholder="${esc(t("Paste a poem…"))}"></textarea><div id="an-out" class="mt"></div>
  <p class="small muted">${t("Counts are approximate: they follow spelling rules, not pronunciation.")}</p></div>`;
};
TOOL_AFTER.analysis = () => {
  const ta=$("#an-text"); if(!ta) return;
  const go=()=>{
    const lang=$("#an-lang").value, lines=ta.value.split("\n"), real=lines.filter(l=>l.trim());
    if(!real.length){ $("#an-out").innerHTML=""; return; }
    const keys={}; let next=0;
    const rows=lines.map(l=>{ if(!l.trim()) return null; const k=rhymeKey(lastWord(l),lang); if(!(k in keys)) keys[k]=String.fromCharCode(65+(next++%26)); return {l,s:sylLine(l,lang),r:keys[k]}; });
    const scheme=rows.filter(Boolean).map(x=>x.r).join("");
    const syl=rows.filter(Boolean).map(x=>x.s);
    const guess=[];
    if(real.length===14) guess.push(t("Sonnet (14 lines)"));
    if(real.length===3 && syl.join("-")==="5-7-5") guess.push(t("Haiku (5-7-5)"));
    if(real.length===5 && /^AABBA$/.test(scheme)) guess.push(t("Limerick (AABBA)"));
    if(real.length===5 && syl.join("-")==="2-4-6-8-2") guess.push(t("Cinquain (2-4-6-8-2)"));
    if(real.length===5 && syl.join("-")==="5-7-5-7-7") guess.push(t("Tanka (5-7-5-7-7)"));
    if(real.length===19) guess.push(t("Villanelle (19 lines)"));
    const avg=(syl.reduce((a,b)=>a+b,0)/syl.length).toFixed(1);
    $("#an-out").innerHTML=`<table class="lines"><tr><th>${t("Syl.")}</th><th>${t("Rhyme")}</th><th></th></tr>${rows.map(x=>x?`<tr><td class="num">${x.s}</td><td class="num rh">${x.r}</td><td>${esc(x.l)}</td></tr>`:`<tr><td></td><td></td><td>&nbsp;</td></tr>`).join("")}</table>
      <p>${t("Rhyme scheme")}: <code>${esc(scheme)}</code> · ${t("Average syllables per line")}: <b>${avg}</b> · ${tn(real.length,"{n} line","{n} lines")}</p>
      <p>${t("Likely form")}: <b>${guess.length?esc(guess.join(", ")):t("free or mixed form")}</b></p>`;
  };
  ta.addEventListener("input",go); $("#an-lang").addEventListener("change",go);
};

/* ---------- games ---------- */
let classics=null;
async function getClassics(){ if(!classics){ const r=await api("GET","/poems?type=famous&limit=60&full=1"); classics=r.items; } return classics; }
const score={verse:[0,0],author:[0,0]};
pages.game = async (params, id) => {
  const g=GAMES.find(x=>x[0]===id); if(!g) return P.notFound();
  if(id!=="magnetic") await getClassics();
  return `${crumbHtml()}<h1>${g[1]} ${t(g[2])}</h1><div class="card" id="game"></div>`;
};
pages.game.after = (params, id) => ({verse:verseGame, author:authorGame, magnetic:magnetGame}[id]||(()=>{}))();

function scoreLine(k){ const [ok,tot]=score[k]; return `<p class="small muted">${t("Score")}: <b>${ok}</b> / ${tot}</p>`; }
function answer(k, correct, btn, box, okText){
  score[k][1]++; if(correct) score[k][0]++;
  $$(".choice",box).forEach(b=>{ b.disabled=true; if(b.dataset.ok==="1") b.classList.add("right"); });
  if(!correct) btn.classList.add("wrong");
  $("#feedback").innerHTML = (correct?`<b class="ok">✓ ${t("Correct!")}</b>`:`<b class="bad">✕ ${t("Not quite.")}</b>`)+" "+okText+`<p><button id="next-q">${t("Next")} →</button></p>`;
  $("#next-q").onclick=()=>({verse:verseGame,author:authorGame})[k]();
}
function verseGame(){
  const box=$("#game");
  const pool=[];
  for(const p of classics) p.body.split("\n").forEach((l,i)=>{ const ws=words(l).filter(w=>w.length>=4); if(words(l).length>=4&&ws.length) pool.push({p,l,ws}); });
  const q=pick(pool); const w=pick(q.ws);
  const others=shuffle([...new Set(classics.filter(p=>p.lang===q.p.lang).flatMap(p=>words(p.body)).filter(x=>x.length>=4&&x.toLowerCase()!==w.toLowerCase()))]).slice(0,3);
  const opts=shuffle([w,...others]);
  // find the word in the raw line, then escape the parts around it (escaping first breaks words with apostrophes)
  const mm=new RegExp("(^|[^\\p{L}])"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![\\p{L}])","u").exec(q.l);
  const shown=mm ? esc(q.l.slice(0,mm.index+mm[1].length))+'<span class="blank">_____</span>'+esc(q.l.slice(mm.index+mm[0].length)) : esc(q.l);
  box.innerHTML=`<p class="muted small">${t("From")} <i>${esc(q.p.title)}</i> — ${esc(q.p.poet_name)}</p><p class="lead quiz-line" lang="${esc(q.p.lang)}">${shown}</p>
    <div class="choices">${opts.map(o=>`<button class="btn-ghost choice" data-ok="${o===w?1:0}">${esc(o)}</button>`).join("")}</div><div id="feedback"></div>${scoreLine("verse")}`;
  $$(".choice",box).forEach(b=>b.onclick=()=>answer("verse", b.dataset.ok==="1", b, box, `<span class="muted">“${esc(q.l)}”</span> <a href="#/poem/${esc(q.p.id)}">${t("Read the poem")}</a>`));
}
function authorGame(){
  const box=$("#game");
  const p=pick(classics);
  const ls=p.body.split("\n").filter(l=>l.trim());
  const i=Math.floor(Math.random()*Math.max(1,ls.length-1));
  const poets=[...new Set(classics.map(x=>x.poet_name))];
  const opts=shuffle([p.poet_name,...shuffle(poets.filter(n=>n!==p.poet_name)).slice(0,3)]);
  box.innerHTML=`<p class="lead quiz-line" lang="${esc(p.lang)}">${esc(ls[i])}<br>${esc(ls[i+1]||"")}</p><p class="muted small">${t("Who wrote these lines?")}</p>
    <div class="choices">${opts.map(o=>`<button class="btn-ghost choice" data-ok="${o===p.poet_name?1:0}">${esc(o)}</button>`).join("")}</div><div id="feedback"></div>${scoreLine("author")}`;
  $$(".choice",box).forEach(b=>b.onclick=()=>answer("author", b.dataset.ok==="1", b, box, `<i>${esc(p.title)}</i> — ${esc(p.poet_name)}. <a href="#/poem/${esc(p.id)}">${t("Read the poem")}</a>`));
}
let board=[];
function magnetGame(){
  const box=$("#game");
  const lang=P.lang==="ro"?"ro":"en";
  const tiles=shuffle(PN.magnet[lang]).slice(0,48);
  const draw=()=>{ $("#mg-board").innerHTML = board.length ? board.map((w,i)=>w==="\n"?"<br>":`<button class="tile on" data-i="${i}">${esc(w)}</button>`).join("") : `<span class="muted">${t("Click words to place them here.")}</span>`;
    $$("#mg-board .tile").forEach(b=>b.onclick=()=>{ board.splice(+b.dataset.i,1); draw(); }); };
  box.innerHTML=`<div id="mg-board" class="mg-board"></div>
    <p><button class="btn-sm btn-ghost" id="mg-nl">↵ ${t("New line")}</button> <button class="btn-sm btn-ghost" id="mg-shuffle">🎲 ${t("New words")}</button> <button class="btn-sm btn-ghost" id="mg-clear">${t("Clear")}</button> <button class="btn-sm" id="mg-use">✍ ${t("Turn it into a poem")}</button></p>
    <div class="tiles">${tiles.map(w=>`<button class="tile" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>`;
  $$(".tiles .tile",box).forEach(b=>b.onclick=()=>{ board.push(b.dataset.w); draw(); });
  $("#mg-nl").onclick=()=>{ board.push("\n"); draw(); };
  $("#mg-shuffle").onclick=magnetGame;
  $("#mg-clear").onclick=()=>{ board=[]; draw(); };
  $("#mg-use").onclick=()=>{ const txt=board.join(" ").replace(/ ?\n ?/g,"\n").trim(); if(!txt) return P.toast(t("Place some words first.")); sessionStorage.setItem("poetio_draft",txt); location.hash="#/write"; };
  draw();
}
})();
