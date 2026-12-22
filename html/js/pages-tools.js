/* POETIO writing tools, poetry quizzes and local writing games */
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
const langSelect = (id,lang=P.lang,label="Language") => `<select id="${id}" aria-label="${esc(t(label))}"><option value="ro" ${lang==="ro"?"selected":""}>Română</option><option value="en" ${lang==="en"?"selected":""}>English</option></select>`;
const shuffle = a => { a=[...a]; for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random()*a.length)];

/* ---------- hub ---------- */
const TOOLS = [
  ["syllables","🔢","Syllable counter","Count syllables line by line and check a haiku's 5-7-5."],
  ["rhymes","🎵","Rhyme finder","Find rhymes among the words used in POETIO poems."],
  ["prompts","💡","Writing prompts","Get a random prompt, form and word to start writing."],
  ["analysis","📐","Poem analysis","Syllables per line, rhyme scheme and likely form.",true],
];
P.homeGames = [
  ["trivia","🧠","Poetry Trivia","Test your knowledge of poetry. Choose an easy, medium or hard quiz."],
  ["duel","🎭","Poetry Duel","Two poets, one prompt. Take turns writing on the same device."],
  ["magnetic","🧲","Weekly Magnetic Poetry","Drag words onto the board and arrange them into a poem."],
  ["blackout","🖤","Blackout Poetry","Find a poem in a paragraph by hiding the words you leave out."],
  ["challenge","🏆","Weekly Poetry Challenge","Try a new writing challenge every week."],
  ["wheel","🎡","Weekly Poetry Wheel","Spin the wheel for a theme and write your poem."],
];
const GAMES = [
  ...P.homeGames.filter(game=>game[0]!=="challenge"),
  ["verse","🧩","Complete the verse","Guess the missing word in a classic poem."],
  ["author","🎭","Who wrote it?","Read two lines and guess the poet."],
];
pages.tools = (params, sub) => {
  if(sub && TOOL_PAGES[sub]) return TOOL_PAGES[sub](params);
  const tile=(base,[id,ic,title,desc,prem])=>`<a class="card tool-tile" href="#/${base}/${id}"><span class="tool-icon">${ic}</span><h3>${t(title)} ${prem?`<span class="badge-premium">★ Premium</span>`:""}</h3><p class="small muted">${t(desc)}</p></a>`;
  return `<h1>${t("Tools & Games")}</h1><p class="muted">${t("Helpers for writing and a few games for poetry lovers.")}</p>
  <nav class="member-nav"><a href="/rewards">${P.lang==="ro"?"Jocul zilei și recompense":"Daily quiz and rewards"}</a><a href="/resources">${P.lang==="ro"?"Resurse pentru profesori":"Teacher resources"}</a>${PN.resources.links(P.lang==="ro","writing").map(([u,n])=>`<a href="${u}">${esc(n)}</a>`).join("")}</nav>
  <h2>${t("Tools for poets")}</h2><div class="cards">${TOOLS.map(x=>tile("tools",x)).join("")}
    <a class="card tool-tile" href="/dictionary"><span class="tool-icon" aria-hidden="true">A–Z</span><h3>${t("Dictionary")}</h3><p class="small muted">${t("Look up poetic terms in English and Romanian.")}</p></a>
    <a class="card tool-tile" href="#/forms"><span class="tool-icon">📖</span><h3>${t("Poetic Forms")}</h3><p class="small muted">${t("Definitions and examples of the most popular forms.")}</p></a>
    <a class="card tool-tile" href="#/quotes"><span class="tool-icon">❝</span><h3>${t("Poetry Quotes")}</h3><p class="small muted">${t("What poets have said about poetry.")}</p></a></div>
  <h2 class="mt">${t("Games")}</h2><div class="cards">${GAMES.map(x=>tile("game",x)).join("")}</div>`;
};
pages.tools.after = (params, sub) => { if(sub && TOOL_AFTER[sub]) TOOL_AFTER[sub](params); };
const crumbHtml = () => `<div class="breadcrumb"><a href="#/tools">${t("Tools & Games")}</a></div>`;
const TOOL_PAGES = {}, TOOL_AFTER = {};

P.estimateSyllables=sylLine;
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

/* Poetry dictionary: accepted searches have their own URL. Keep unfinished input
   with the current visit so Back also restores what was typed before a lookup. */
const wordLanguage = params => ["ro","en"].includes(params.get("lang")) ? params.get("lang") : P.lang;
const wordKey = s => PN.searchKey(s).trim().replace(/\s+/g," ");
const termPath = d => "/dictionary/"+d.id+"#definition";
const exactTerm = key => PN.dictionary.find(d=>PN.dictionaryKeys(d).includes(key));
const rhymePath = (w,lang) => "/tools/rhymes?"+new URLSearchParams({w,lang});
const countPath = (q,lang) => "/dictionary?"+new URLSearchParams({q,mode:"syllables",lang})+"#definition";
const oneWord = w => /^[\p{L}'’-]{1,40}$/u.test(w) && /\p{L}/u.test(w);

const relationMode = mode => mode==="synonyms" || mode==="antonyms";
const relationPath = (q,lang,mode) => "/dictionary?"+new URLSearchParams({q,lang,mode})+"#definition";
const relationLink = (q,lang,mode) => `<a href="${esc(relationPath(q,lang,mode))}">${t(mode==="synonyms"?"Synonyms":"Antonyms")}</a>`;
const sourceNote = () => `<details class="dict-source"><summary>${t("Word sources and licences")}</summary>
  <p>${t("Romanian")} · <a href="https://www.racai.ro/p/llod/index_en.html">Romanian Wordnet 3.0</a> (RoWN), RACAI, Dan Tufiș &amp; Verginica Barbu Mititelu · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p>
  <p>${t("English")} · <a href="https://en-word.net/">Open English Wordnet 2024</a>, Open English Wordnet Community / Princeton WordNet · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
  <p>${t("POETIO normalised spelling, shortened sense labels and added editorial groups. The adapted word data is available under")} <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p></details>`;
function relationResults(q,lang,mode,data){
  const pos={n:"Noun",a:"Adjective",v:"Verb",r:"Adverb"};
  const groups=[],shown=new Set();
  for(const sense of data.senses){
    const list=sense[mode];
    const signatures=list.map(w=>[sense.word,sense.pos,w].join("|"));
    if(!list.length || signatures.every(key=>shown.has(key))) continue;
    signatures.forEach(key=>shown.add(key));
    const label=pos[sense.pos]?t(pos[sense.pos]):"";
    const links=list.map(w=>`<a href="${esc(relationPath(w,lang,mode))}">${esc(w)}</a>`);
    groups.push(`<li><div class="dict-sense"><b>${esc(sense.word)}</b> · ${label} ${sense.meaning?`<span lang="${lang}">— ${esc(sense.meaning)}</span>`:""}</div><div class="dict-more" lang="${lang}">${links.join("")}</div></li>`);
  }
  const other=mode==="synonyms"?"antonyms":"synonyms";
  const term=exactTerm(wordKey(q));
  const results=groups.length?`<ol class="dict-senses">${groups.join("")}</ol>`:
    `<p>${t(mode==="synonyms"?"No synonyms found for this spelling.":"No antonyms found for this spelling.")} ${t("Try the base form or check the word language.")}</p>`;
  return `${results}<div class="dict-more">
    ${relationLink(q,lang,other)}
    ${term?`<a href="${termPath(term)}">${t("Find definition")}</a>`:""}
    ${oneWord(q)?`<a href="${esc(rhymePath(q,lang))}">${t("Find rhymes")}</a>`:""}
    <a href="${esc(countPath(q,lang))}">${t("Count syllables")}</a></div>${sourceNote()}`;
}

function dictionaryResult(term,q,mode,lang,data){
  if(!term && !q) return "";
  let heading,body;
  if(term){
    const name=L(term,"name"), other=P.lang==="ro"?term.name:term.name_ro, example=L(term,"example");
    heading=esc(name)+(name!==other?` <small>· ${esc(other)}</small>`:"");
    body=`<p>${esc(L(term,"def"))}</p>
      ${example?`<blockquote>${esc(example)}</blockquote>`:""}
      <div class="dict-more">
        ${term.form?`<a href="/form/${term.form}">${t("Guide and poems")}</a>`:""}
        <a href="/poems?q=${enc(name)}&amp;lang=${P.lang}">${t("Search poems")}</a>
        ${relationLink(name,P.lang,"synonyms")}${relationLink(name,P.lang,"antonyms")}
        <a href="${esc(countPath(name,P.lang))}">${t("Count syllables")}</a>
        ${oneWord(name)?`<a href="${esc(rhymePath(name,P.lang))}">${t("Find rhymes")}</a>`:""}
      </div>`;
  } else if(relationMode(mode)){
    heading=t(mode==="synonyms"?"Synonyms for “{q}”":"Antonyms for “{q}”",{q})+` <small>· ${esc(P.langName(lang))}</small>`;
    body=data.error?`<p role="alert">${esc(data.error)}</p>`:relationResults(q,lang,mode,data);
  } else if(mode==="syllables"){
    heading=esc(q);
    const count=sylLine(q,lang);
    body=`<p>${t("Estimate")} · ${esc(P.langName(lang))} · <b>${tn(count,"{n} syllable","{n} syllables")}</b></p>`;
  } else {
    const key=wordKey(q);
    const matches=PN.dictionaryTerms(P.lang==="ro").map(d=>{
      const hits=PN.dictionaryKeys(d).filter(n=>n.includes(key));
      return {d,rank:Math.min(...hits.map(n=>n.indexOf(key)*100+n.length))};
    }).filter(row=>Number.isFinite(row.rank)).sort((a,b)=>a.rank-b.rank).map(row=>row.d);
    heading=t(matches.length?"Matches for “{q}”":"No definition for “{q}”",{q});
    body=matches.length
      ? `<div class="dict-more">${matches.map(d=>`<a href="${termPath(d)}">${esc(L(d,"name"))}</a>`).join("")}</div>`
      : `<p>${t("Try “metaphor”, “sonnet” or a term from the list below.")}</p>`;
    body+=`<div class="dict-more">${relationLink(q,lang,"synonyms")}${relationLink(q,lang,"antonyms")}</div>`;
  }
  return `<section id="definition" aria-labelledby="dict-heading"><a class="dict-close" href="/dictionary">${t("Close")}</a>
    <h2 id="dict-heading">${heading}</h2>${body}</section>`;
}

pages.dictionary = async (params,id,extra,view) => {
  const q=(params.get("q")||"").trim().slice(0,70);
  const mode=!id && ["syllables","synonyms","antonyms"].includes(params.get("mode"))?params.get("mode"):"def";
  const lang=wordLanguage(params);
  const relations=q && relationMode(mode) ? view.words || api("GET","/tools/words?"+new URLSearchParams({w:q,lang})).catch(e=>({error:e.message})) : null;
  try { await PN.loadGlossary(); } catch { throw new Error(P.tText("Network error — check your connection.")); }
  const data=await relations;
  if(data && !data.error) view.words=data;
  const term=id?PN.dictionary.find(d=>d.id===id):mode==="def"&&q?exactTerm(wordKey(q)):null;
  if(extra || (id && !term)) return P.notFound();
  const draft=view.lookup || {word:term?L(term,"name"):q,mode,lang};
  return `<div class="grid dict-page"><section class="dictionary">
    <div class="breadcrumb-box"><a href="/">${t("Home")}</a> » ${term?`<a href="/dictionary">${t("Dictionary")}</a> » ${esc(L(term,"name"))}`:t("Dictionary")}</div>
    <h1>${t("Poetry Dictionary (Glossary)")}</h1>
    <p class="intro">${t("Explore {n} poetry terms in English and Romanian. Choose a term, look up synonyms, antonyms and rhymes, or count syllables.",{n:PN.dictionary.length})}</p>
    <form id="dict-form" action="/dictionary" method="get">
      <label for="dict-word">${t("Word")}</label>
      <input id="dict-word" type="search" name="q" maxlength="70" required value="${esc(draft.word)}">
      <select id="dict-mode" name="mode" aria-label="${esc(t("Search type"))}">
        ${[["def","Find definition"],["synonyms","Find synonyms"],["antonyms","Find antonyms"],["rhymes","Find rhymes"],["syllables","Count syllables"]].map(([m,title])=>`<option value="${m}"${m===draft.mode?" selected":""}>${t(title)}</option>`).join("")}
      </select>
      <button type="submit">${t("Search")}</button>
      <div id="dict-options"${draft.mode==="def"?" hidden":""}>
        <label for="dict-lang">${t("Word language")}</label> ${langSelect("dict-lang",draft.lang,"Word language")}
      </div>
    </form>
    ${dictionaryResult(term,q,mode,lang,data)}
    ${PN.dictionaryIndex(P.lang==="ro",term?.id,esc)}
  </section><aside class="side">${P.premiumNote()}${P.poemPromos()}</aside></div>`;
};

pages.dictionary.after = (params,id,extra,view) => {
  const form=$("#dict-form");
  if(!form) return;
  const word=$("#dict-word"), mode=$("#dict-mode"), lang=$("#dict-lang");
  const save=()=>{
    word.setCustomValidity("");
    $("#dict-options").hidden=mode.value==="def";
    view.lookup={word:word.value,mode:mode.value,lang:lang.value};
  };
  form.oninput=form.onchange=save;
  form.onsubmit=e=>{
    e.preventDefault();
    save();
    const q=word.value.trim().normalize("NFC");
    if(!/\p{L}/u.test(q) || (mode.value==="rhymes" && !oneWord(q))){
      word.setCustomValidity(P.tText(mode.value==="rhymes"?"Type a single word of up to 40 letters.":"Enter a word."));
      word.reportValidity();
      return;
    }
    if(relationMode(mode.value)) return P.go(relationPath(q,lang.value,mode.value));
    if(mode.value==="rhymes") return P.go(rhymePath(q,lang.value));
    if(mode.value==="syllables") return P.go(countPath(q,lang.value));
    const term=exactTerm(wordKey(q));
    P.go(term?termPath(term):"/dictionary?q="+enc(q)+"#definition");
  };
};


/* A submitted word and its language are part of the address, so the router
   can restore the results on Back and on a direct visit. */
TOOL_PAGES.rhymes = async params => {
  const word=(params.get("w")||"").trim().slice(0,40), lang=wordLanguage(params);
  let result="";
  if(word) {
    try {
      const r=await api("GET",`/tools/rhymes?w=${enc(word)}&lang=${lang}`);
      const list=a=>a.length?`<div class="pill-row">${a.map(x=>`<span class="tag">${esc(x)}</span>`).join("")}</div>`:`<p class="muted small">${t("Nothing found yet.")}</p>`;
      result=`<h3>${t("Rhymes")}</h3>${list(r.rhymes)}<h3>${t("Near rhymes")}</h3>${list(r.near)}`;
    } catch(e) { result=`<p role="alert">${esc(e.message)}</p>`; }
  }
  return `${crumbHtml()}<h1>${t("Rhyme finder")}</h1>
    <div class="card"><form id="rh-form" class="filters"><input id="rh-word" aria-label="${t("Word")}" required maxlength="40" placeholder="${esc(t("A word, e.g. moon / lună"))}" value="${esc(word)}">${langSelect("rh-lang",lang)}<button>${t("Find rhymes")}</button></form>
    <div id="rh-out">${result}</div><p class="small muted">${t("Rhymes come from words that already appear in poems published on POETIO, so the list grows with the community.")}</p></div>`;
};
TOOL_AFTER.rhymes = () => {
  const word=$("#rh-word");
  word.oninput=()=>word.setCustomValidity("");
  $("#rh-form").onsubmit=e=>{
    e.preventDefault();
    const w=word.value.trim().normalize("NFC");
    if(!oneWord(w)){
      word.setCustomValidity(P.tText("Type a single word of up to 40 letters."));
      word.reportValidity();
      return;
    }
    P.go(rhymePath(w,$("#rh-lang").value));
  };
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
let classics=null, classicsLang="";
async function getClassics(){
  const lang=P.lang;
  if(!classics || classicsLang!==lang){
    const r=await api("GET","/poems?type=famous&limit=60&full=1");
    if(lang===P.lang){ classics=r.items; classicsLang=lang; }
  }
  return classics;
}
const score={verse:[0,0],author:[0,0]};
pages.game = async (params, id) => {
  const g=GAMES.find(x=>x[0]===id); if(!g) return P.notFound();
  if(id==="verse"||id==="author") await getClassics();
  return `<div class="writing-game">${crumbHtml()}<h1><span aria-hidden="true">${g[1]}</span> ${t(g[2])}</h1><div class="card" id="game"></div></div>`;
};
pages.game.after = (params, id) => {
  if(!$("#game")) return;
  const play={verse:verseGame,author:authorGame,magnetic:magnetGame,trivia:triviaGame,blackout:blackoutGame,duel:duelGame,wheel:wheelGame};
  if(Object.hasOwn(play,id)) play[id]();
};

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

/* Local writing exercises. Only a deliberate trip to the submission page can post a poem. */
const language=()=>P.lang==="ro"?"ro":"en";
const weekIndex=()=>Math.floor((Date.parse(P.today()+"T00:00:00Z")/86400000+3)/7);
function saveWriting(name, text){
  const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url; link.download=name+".txt"; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function triviaGame(){
  const game=$("#game");
  const levels=[
    ["Easy",["haiku","sonnet","acrostic","couplet","limerick","quatrain","ode","epic"]],
    ["Medium",["elegy","ballad","cinquain","tanka","prose-poetry","lyric","villanelle","free-verse"]],
    ["Hard",["sestina","pantoum","ghazal","diamante","blank-verse","rubaiyat","ekphrasis","senryu"]]
  ];
  game.innerHTML=`<p><a href="/rewards">${P.lang==='ro'?'Runda cu puncte și insigne':'Play for points and badges'}</a></p><h2>${t("Choose your level")}</h2><p>${t("Can you identify five poetic forms from their descriptions?")}</p>
    <div class="choices">${levels.map(([label],i)=>`<button data-level="${i}">${t(label)}</button>`).join("")}</div>`;
  const progressKey='poetio_trivia_v1_'+(P.ME?.id||'guest');
  let saved=null;
  try {
    const s=JSON.parse(localStorage.getItem(progressKey));
    if(s&&Number.isInteger(s.level)&&levels[s.level]&&Array.isArray(s.questions)&&s.questions.length===5&&
      s.questions.every(x=>levels[s.level][1].includes(x))&&Number.isInteger(s.at)&&s.at>=0&&s.at<5&&
      Number.isInteger(s.correct)&&s.correct>=0&&s.correct<=s.at)saved=s;
  }catch{}
  if(saved)game.insertAdjacentHTML('beforeend',`<p><button id="trivia-resume">${P.lang==='ro'?'Continuă partida':'Resume game'} · ${saved.at+1} / 5</button></p>`);
  if(saved)$('#trivia-resume',game).onclick=()=>start(saved.level,saved);
  $$("[data-level]",game).forEach(btn=>btn.onclick=()=>start(Number(btn.dataset.level)));
  function start(level,previous){
    const [label,ids]=levels[level];
    const questions=previous?.questions||shuffle(ids).slice(0,5);
    let at=previous?.at||0, correct=previous?.correct||0;
    function save(){
      try{
        if(at===questions.length)localStorage.removeItem(progressKey);
        else localStorage.setItem(progressKey,JSON.stringify({level,questions,at,correct}));
      }catch{}
    }
    save();
    const name=id=>L(PN.forms.find(f=>f.id===id),"name");
    function question(){
      const id=questions[at], guide=PN.formGuide.find(g=>g.id===id);
      const others=shuffle(ids.filter(i=>i!==id)).slice(0,level+1);
      game.innerHTML=`<div class="game-meta">${t(label)} · ${at+1} / ${questions.length} · ${t("Score")} ${correct}</div>
        <h2 tabindex="-1">${t("Which poetic form is this?")}</h2><p class="lead">${esc(L(guide,"d"))}</p>
        <div class="choices">${shuffle([id,...others]).map(answer=>`<button class="btn-ghost choice" data-form="${answer}">${esc(name(answer))}</button>`).join("")}</div>
        <div id="feedback" aria-live="polite"></div>`;
      $("h2",game).focus({preventScroll:true});
      const buttons=$$(".choice",game);
      buttons.forEach(button=>button.onclick=()=>{
        const ok=button.dataset.form===id;
        if(ok)correct++;
        buttons.forEach(b=>{b.disabled=true; if(b.dataset.form===id)b.classList.add("right")});
        if(!ok)button.classList.add("wrong");
        at++;
        const last=at===questions.length;
        save();
        $(".game-meta",game).textContent=t(label)+" · "+at+" / "+questions.length+" · "+t("Score")+" "+correct;
        $("#feedback",game).innerHTML=`<p><b class="${ok?"ok":"bad"}">${ok?t("Correct!"):t("Not quite.")}</b>
          <a href="#/form/${id}">${esc(name(id))}</a></p>
          ${last?`<h3>${t("Score")} ${correct} / ${questions.length}</h3>`:""}
          <button id="next-q">${last?t("Play again"):t("Next")} →</button>`;
        $("#next-q",game).onclick=last?triviaGame:question;
        $("#next-q",game).focus({preventScroll:true});
      });
    }
    question();
  }
}

function duelGame(){
  const game=$("#game"), prompts=PN.prompts[language()];
  const poets=[t("First poet"),t("Second poet")], entries=["",""];
  let topic="";
  game.innerHTML=`<h2>${t("One theme, two poems")}</h2>
    <a href="/my/duels">${t("Duel history")}</a>
    <p>${t("Play on one device. Choose a prompt and take turns writing in private. At the end, read both poems side by side.")}</p>
    <form id="duel-start"><label for="duel-prompt">${t("Choose a prompt or write your own")}</label>
    <textarea id="duel-prompt" rows="2" maxlength="160" required>${esc(pick(prompts))}</textarea>
    <div class="choices"><button type="button" class="btn-ghost" id="duel-draw">${t("Another prompt")}</button><button>${t("Begin")}</button></div></form>`;
  const prompt=$("#duel-prompt",game);
  $("#duel-draw",game).onclick=()=>prompt.value=pick(prompts.filter(s=>s!==prompt.value));
  $("#duel-start",game).onsubmit=e=>{
    e.preventDefault(); topic=prompt.value.trim();
    if(!topic){prompt.focus();return;}
    compose(0);
  };
  function compose(i){
    game.innerHTML=`<p class="game-meta">${poets[i]} · ${i+1} / 2</p><h2>${esc(topic)}</h2>
      <form><label for="duel-text">${t("Write your lines")}</label><textarea id="duel-text" maxlength="4000" required>${esc(entries[i])}</textarea>
      <p><button>${i?t("Reveal the poems"):t("Hide my poem and pass the device")}</button></p></form>`;
    const area=$("#duel-text",game);
    area.focus({preventScroll:true});
    $("form",game).onsubmit=e=>{
      e.preventDefault(); entries[i]=area.value.trim();
      if(!entries[i]){area.focus();return;}
      if(i===1){reveal();return;}
      game.innerHTML=`<h2>${t("Second poet")}</h2><p>${t("The first poem is hidden. It’s your turn.")}</p><button id="duel-next">${t("Write my poem")}</button>`;
      $("#duel-next",game).onclick=()=>compose(1);
    };
  }
  function reveal(){
    game.innerHTML=`<h2>${esc(topic)}</h2><div class="duel-pair">${entries.map((text,i)=>`<article>
      <h3>${poets[i]}</h3><div lang="${language()}">${esc(text)}</div></article>`).join("")}</div>
      <div class="choices"><button id="duel-save">${t("Save both poems")}</button>
      ${P.ME?`<button id="duel-history">${t("Save to duel history")}</button> <a href="/my/duels">${t("Duel history")}</a>`:""}
      <button id="duel-reset" class="btn-ghost">${t("Play again")}</button></div>`;
    $("#duel-reset",game).onclick=duelGame;
    const historyButton=$("#duel-history",game);
    if(historyButton) historyButton.onclick=()=>P.confirmDo(t("Save both texts to your private history with both poets’ permission?"),async()=>{
      historyButton.disabled=true;
      try{
        await api("POST","/me/duels",{prompt:topic,first:entries[0],second:entries[1]});
        historyButton.textContent=t("Saved");
      }catch(err){historyButton.disabled=false;throw err;}
    });
    $("#duel-save",game).onclick=()=>saveWriting("Poetio-duel",[topic,...entries.map((v,i)=>poets[i]+"\n"+v)].join("\n\n"));
  }
}

function blackoutGame(){
  const game=$("#game");
  const source=t("At dawn I opened the window. The bakery across the street was still asleep. A bicycle carried the first light down the hill and the river hummed a name I had forgotten. Somewhere a blackbird dropped a single note into the silence of the kitchen.");
  game.innerHTML=`<h2>${t("Find the poem hidden in a paragraph")}</h2>
    <p>${t("Select the words to keep, in any order. Hide the rest to read your poem. Tap a word again to change it.")}</p>
    <details><summary>${t("Use my own text")}</summary><form>
      <label for="ink-source">${t("Paste a paragraph")}</label><textarea required maxlength="1500" id="ink-source"></textarea>
      <p><button>${t("Use this text")}</button></p></form></details>
    <div class="ink-page" id="ink-page"></div>
    <div class="choices"><button id="ink-toggle" aria-pressed="false">${t("Hide other words")}</button>
      <button id="ink-clear" class="btn-ghost">${t("Clear")}</button></div>
    <p id="ink-text" class="lead" aria-live="polite"></p><button id="ink-save" hidden>${t("Save poem as text")}</button>`;
  const page=$("#ink-page",game), toggle=$("#ink-toggle",game), out=$("#ink-text",game), save=$("#ink-save",game);
  const draw=()=>{
    out.textContent=$$('[aria-pressed="true"]',page).map(el=>el.textContent).join(" ");
    save.hidden=toggle.disabled=!out.textContent;
    if(!out.textContent) page.classList.remove("ink-applied");
    const ink=page.classList.contains("ink-applied");
    toggle.setAttribute("aria-pressed",String(ink));
    toggle.textContent=ink?t("Show all words"):t("Hide other words");
  };
  const load=text=>{
    page.innerHTML=text.trim().split(/\s+/).map(w=>`<button aria-pressed="false">${esc(w)}</button>`).join(" ");
    page.classList.remove("ink-applied");
    draw();
  };
  page.onclick=e=>{
    const word=e.target.closest("button"); if(!word)return;
    word.setAttribute("aria-pressed",String(word.getAttribute("aria-pressed")!=="true"));draw();
  };
  $("form",game).onsubmit=e=>{
    e.preventDefault(); const text=$("#ink-source",game).value.trim();
    if(!text)return;
    load(text); $("details",game).open=false;
  };
  toggle.onclick=()=>{page.classList.toggle("ink-applied");draw()};
  $("#ink-clear",game).onclick=()=>{$$("button",page).forEach(w=>w.setAttribute("aria-pressed","false"));draw()};
  save.onclick=()=>saveWriting("Poetio",out.textContent);
  load(source);
}

function wheelGame(){
  const game=$("#game");
  // These short labels correspond to PN.prompts in each language.
  const themes={
    en:["Door","Home","Love","Moon","Loss","Coat","Scent","Steps","Snow","Letter","Hands","Sky","Sounds","Kindness","Fire","Bridge"],
    ro:["Ușă","Acasă","Iubire","Lună","Trecut","Haină","Miros","Pași","Zăpadă","Plic","Mâini","Cer","Sunete","Gest","Foc","Pod"]
  };
  const labels=themes[language()], offset=weekIndex()*5;
  const slots=Array.from({length:8},(_,i)=>(i+offset)%labels.length);
  game.innerHTML=`<div class="wheel-game">
    <div class="wheel-frame" aria-hidden="true"><div class="prompt-wheel">
      ${slots.map((id,i)=>`<span style="--angle:${i*45}deg">${esc(labels[id])}</span>`).join("")}
    </div></div>
    <div><h2>${t("A theme for your next poem")}</h2><p>${t("Spin for one of this week’s eight writing prompts.")}</p>
      <button id="spin">${t("Spin the wheel")}</button><div id="wheel-result" aria-live="polite"></div></div></div>`;
  const wheel=$(".prompt-wheel",game), spin=$("#spin",game), result=$("#wheel-result",game);
  let previous=-1, angle=0;
  spin.onclick=async()=>{
    spin.disabled=true;
    result.innerHTML="";
    const index=pick(slots.map((_,i)=>i).filter(i=>i!==previous));
    const next=1080+(360-45*index)%360;
    if(wheel.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches){
      await wheel.animate([{transform:`rotate(${angle}deg)`},{transform:`rotate(${next}deg)`}],
        {duration:1850,easing:"cubic-bezier(.16,.76,.25,1)"}).finished.catch(()=>{});
    }
    if(!game.isConnected) return;
    previous=index;
    angle=next%360;
    wheel.style.transform=`rotate(${angle}deg)`;
    spin.disabled=false;
    const id=slots[index];
    result.innerHTML=`<h3>${esc(labels[id])}</h3><p>${esc(PN.prompts[language()][id])}</p>
      <a href="#/write?prompt=${id}">${t("Write a Poem")} →</a>`;
  };
}

const boards={ro:[],en:[]};
function magnetGame(){
  const game=$("#game"), lang=language(), board=boards[lang], bank=PN.magnet[lang];
  game.innerHTML=`<p>${t("Drag or tap a word to add it. Drag a word on the board to move it, or tap to remove it.")}</p>
    <div id="mg-board" class="mg-board" aria-live="polite"></div>
    <div class="choices"><button class="btn-sm btn-ghost" id="mg-nl">↵ ${t("New line")}</button>
      <button class="btn-sm btn-ghost" id="mg-undo">${t("Undo")}</button>
      <button class="btn-sm btn-ghost" id="mg-shuffle">🎲 ${t("New words")}</button>
      <button class="btn-sm btn-ghost" id="mg-clear">${t("Clear")}</button>
      <button class="btn-sm" id="mg-use">✍ ${t("Turn it into a poem")}</button></div>
    <div class="tiles"></div>`;
  const surface=$("#mg-board",game), tray=$(".tiles",game), undo=$("#mg-undo",game);
  const history=[];
  function draw(){
    surface.innerHTML=board.length ? board.map((w,i)=>w==="\n"?"<br>":`<button class="tile on" draggable="true" data-i="${i}">${esc(w)}</button>`).join("") : `<span>${t("Click words to place them here.")}</span>`;
    undo.disabled=!history.length;
  }
  function change(edit){
    if(history.length===40) history.shift();
    history.push([...board]);edit();draw();
  }
  function fill(tiles){
    tray.innerHTML=tiles.map(w=>`<button class="tile" draggable="true">${esc(w)}</button>`).join("");
  }
  fill(Array.from({length:Math.min(48,bank.length)},(_,i)=>bank[(weekIndex()*13+i)%bank.length]));
  tray.onclick=e=>{
    const word=e.target.closest(".tile"); if(word) change(()=>board.push(word.textContent));
  };
  surface.onclick=e=>{
    const word=e.target.closest(".tile"); if(word) change(()=>board.splice(+word.dataset.i,1));
  };
  let dragged=null;
  game.ondragstart=e=>{
    dragged=e.target.closest(".tile");
    if(dragged) e.dataTransfer.setData("text/plain",dragged.textContent);
  };
  game.ondragend=()=>{dragged=null;surface.classList.remove("dropping")};
  surface.ondragover=e=>{if(dragged){e.preventDefault();surface.classList.add("dropping")}};
  surface.ondragleave=e=>{if(!surface.contains(e.relatedTarget))surface.classList.remove("dropping")};
  surface.ondrop=e=>{
    e.preventDefault();surface.classList.remove("dropping");
    if(!dragged)return;
    const target=e.target.closest(".tile"), from=dragged.dataset.i;
    let to=target?Number(target.dataset.i):board.length;
    if(target&&e.clientX>target.getBoundingClientRect().left+target.offsetWidth/2)to++;
    const word=dragged.textContent;
    change(()=>{
      if(from!==undefined){board.splice(+from,1);if(+from<to)to--;}
      board.splice(to,0,word);
    });
    dragged=null;
  };
  $("#mg-nl",game).onclick=()=>{if(board.length&&board.at(-1)!=="\n")change(()=>board.push("\n"))};
  $("#mg-shuffle",game).onclick=()=>fill(shuffle(bank).slice(0,48));
  $("#mg-clear",game).onclick=()=>{if(board.length)change(()=>board.length=0)};
  undo.onclick=()=>{board.splice(0,board.length,...history.pop());draw()};
  $("#mg-use",game).onclick=()=>{
    const text=board.join(" ").replace(/ ?\n ?/g,"\n").trim();
    if(!text)return P.toast(t("Place some words first."));
    sessionStorage.setItem("poetio_draft",text);P.go("/write?from=magnetic");
  };
  draw();
}
})();
