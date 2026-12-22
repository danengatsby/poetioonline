'use strict';

// These are editorial selections from the classic library. Never infer a
// member's gender, dates or affiliation from their name or their poems.
const women = new Set([
  'adelaide-crapsey','christina-rossetti','edna-st-vincent-millay','elizabeth-barrett-browning','ella-wheeler-wilcox',
  'emily-bronte','emily-dickinson','emma-lazarus','frances-ellen-watkins-harper','sara-teasdale'
]);
const schools = [
  ['Romanticism','Romantism','william-wordsworth samuel-taylor-coleridge lord-byron john-keats percy-bysshe-shelley william-blake mihai-eminescu victor-hugo gustavo-adolfo-becquer','education/glossary/Romanticism'],
  ['Symbolism','Simbolism','arthur-rimbaud paul-verlaine ion-minulescu alexandru-macedonski','education/glossary/symbolist-Movement'],
  ['Metaphysical poetry','Poezie metafizică','john-donne','poets/john-donne'],
  ['Victorian poetry','Poezie victoriană','alfred-tennyson robert-browning elizabeth-barrett-browning matthew-arnold gerard-manley-hopkins christina-rossetti','education/glossary/victorian'],
  ['Harlem Renaissance','Renașterea din Harlem','claude-mckay','collections/145704/an-introduction-to-the-harlem-renaissance']
];
const labels = {
  classics:['Classic poets A–Z','Poeți celebri de la A la Z'],
  periods:['Poets by period','Poeți după perioadă'],
  movements:['Literary movements','Curente literare'],
  women:['Women poets','Poete celebre'],
  forms:['Poets by form','Autori după forma poetică'],
  winners:['Top 100 contest winners','Top 100 poeți câștigători la concursuri'],
  recent:['Most published poets in the last 14 days','Poeții cu cele mai multe publicări în ultimele 14 zile'],
  memorial:['In memoriam','In memoriam']
};
const pluralForms={sonnet:'sonete',ode:'ode',elegy:'elegii',ballad:'balade',couplet:'distihuri',
  quatrain:'catrene',narrative:'poeme narative',pastoral:'pastorale','free-verse':'versuri libere','blank-verse':'versuri albe'};
const visible = 'u.banned=0 AND u.hide_dir=0 AND (u.famous=1 OR u.username IS NOT NULL)';
const enrolled = 'u.banned=0 AND u.hide_dir=0 AND u.username IS NOT NULL AND u.famous=0';
const slug = encodeURIComponent;
const lastName = name => name.trim().split(/\s+/).at(-1);
const foundation = 'https://www.poetryfoundation.org/';
module.exports = ({qa,PN,he,localized,searchKey,today,poemSource}) => {
  const links = ro=>Object.entries(labels).map(([key,v])=>['/explore/'+key,v[ro?1:0]]);
  function forms(){
    const available=new Set(qa(`SELECT DISTINCT p.form FROM poems p JOIN users u ON u.id=p.user_id WHERE ${visible}`).map(p=>p.form));
    return PN.forms.filter(f=>f.id==='haiku' || available.has(f.name));
  }
  function sections() {
    return [...Object.keys(labels),...forms().map(f=>f.id)];
  }
  function render(key,ro) {
    const l=(en,romanian)=>ro?romanian:en;
    const named=f=>localized(f,'name',ro);
    const form=PN.forms.find(f=>f.id===key);
    if (!form && !Object.hasOwn(labels,key)) return null;
    const title=form ? l(named(form)+' poets','Autori de '+(pluralForms[key]||named(form).toLocaleLowerCase('ro'))) : labels[key][ro?1:0];
    const compact=ro?['A–Z','Secole','Curente','Poete','Forme','Top 100','Publicări recente','In memoriam']
      :['A–Z','Periods','Movements','Women poets','Forms','Top 100','Recent work','In memoriam'];
    const nav=links(ro).map(([url,name],i)=>`<a title="${he(name)}" aria-label="${he(name)}" href="${url}"${url==='/explore/'+(form?'forms':key)?' aria-current="page"':''}>${he(compact[i])}</a>`).join('');
    const author=u=>`<a href="/poet/${slug(u.slug)}">${he(u.pen_name)}</a>`;
    const row=u=>`<li>${author(u)}${u.years?' <small>'+he(u.years)+'</small>':''}</li>`;
    const grid=items=>`<ul class="author-index">${items.map(row).join('')}</ul>`;
    const heading=(t,id)=>`<h2 id="${id}">${he(t)}</h2>`;
    const link=(href,name)=>`<a href="${he(href)}">${he(name)}</a>`;
    const classic=()=>qa(`SELECT u.id,u.slug,u.pen_name,u.years,u.bio,u.bio_ro FROM users u WHERE u.famous=1 AND ${visible}`)
      .sort((a,b)=>lastName(a.pen_name).localeCompare(lastName(b.pen_name),ro?'ro':'en',{sensitivity:'base'}) || a.pen_name.localeCompare(b.pen_name));
    let desc,body='';
    if (key==='classics' || key==='periods' || key==='memorial') {
      const byPeriod=key==='periods', memorial=key==='memorial';
      desc=byPeriod?l('Explore classic poets grouped by century of birth.','Explorează poeții clasici grupați după secolul nașterii.')
        :memorial?l('In memory of poets who have left us. Read their work and share memories in the community tributes.','În memoria poeților care ne-au părăsit. Citește-le opera și împărtășește amintiri în secțiunea de omagii.')
        :l('Browse the classic library by surname. Choose a poet to read their poems and biography.','Caută în biblioteca de poezie clasică după numele de familie. Alege un autor pentru a-i citi poeziile și biografia.');
      const groups=new Map();
      for (const u of classic()) {
        if(byPeriod && u.slug==='catullus'){groups.set(0,[u]);continue;}
        const dates=(u.years||'').match(/\d{4}/g)||[];
        if ((byPeriod && !dates.length) || (memorial && (dates.length!==2 || dates[1]>today().slice(0,4)))) continue;
        const g=byPeriod ? Math.ceil(Number(dates[0])/100) : memorial ? Math.ceil(Number(dates[1])/100)
          : searchKey(lastName(u.pen_name)).charAt(0).toUpperCase();
        if (!groups.has(g)) groups.set(g,[]);
        groups.get(g).push(u);
      }
      const centuries={16:'XVI',17:'XVII',18:'XVIII',19:'XIX',20:'XX',21:'XXI'};
      const groupName=g=>g===0?l('Antiquity','Antichitate'):typeof g==='string'?g:l(g+'th century','Secolul al '+(centuries[g]||g)+'-lea');
      const keys=[...groups.keys()].sort((a,b)=>typeof a==='number' ? (memorial?b-a:a-b) : a.localeCompare(b));
      if (memorial) {
        const tributes=qa(`SELECT t.id,t.title FROM threads t JOIN users u ON u.id=t.user_id
          WHERE t.category='memorial' AND u.banned=0 ORDER BY t.id DESC LIMIT 10`);
        body+=`<section class="tribute"><h2>${link('/forum/memorial',l('Community tributes','Omagii din comunitate'))}</h2>
          ${tributes.map(t=>'<p>'+link('/thread/'+t.id,t.title)+'</p>').join('')}
          <p>${l('Send the editors a tribute via','Propune redacției un omagiu prin')} ${link('/contact',l('the contact form','formularul de contact'))}.</p></section>
          <p>${l('The poets below are grouped by century of death.','Poeții de mai jos sunt grupați după secolul în care s-au stins.')}</p>`;
      }
      if(byPeriod)body+=link('/poetry/analyses',l('Literary analysis','Analize literare'));
      body+=`<nav class="letters">${keys.map(g=>link('#group-'+slug(g),groupName(g))).join('')}</nav>`;
      for(const g of keys) body+=heading(groupName(g),'group-'+slug(g))+grid(groups.get(g));
    } else if (key==='movements') {
      const poets=classic();
      desc=l('An editorial selection of classic poets by literary movement and school.','O selecție de poeți clasici grupați după curente și școli literare.');
      for (const [en,romanian,ids,source] of schools) {
        const group=poets.filter(u=>ids.split(' ').includes(u.slug));
        if (group.length) body+=heading(l(en,romanian),slug(en))+grid(group)+
          `<p class="small">${link(foundation+source,'Poetry Foundation · '+en)}</p>`;
      }
    } else if (key==='women') {
      desc=l('Discover women poets from the classic library through their lives and poetry.','Descoperă poetele din biblioteca de literatură clasică prin biografii și versuri.');
      const poems=qa(`WITH examples AS (
        SELECT p.user_id,p.slug,p.title,p.lang,
          row_number() OVER(PARTITION BY p.user_id ORDER BY (p.lang=?) DESC,p.pinned DESC,p.id) AS position
        FROM ${poemSource(ro?'ro':'en')} p JOIN users u ON u.id=p.user_id WHERE u.famous=1 AND ${visible}
      ) SELECT * FROM examples WHERE position<=2 ORDER BY position`,ro?'ro':'en');
      body='<div class="author-cards">'+classic().filter(u=>women.has(u.slug)).map(u=>{
        const examples=poems.filter(p=>p.user_id===u.id).map(p=>'<li>'+link('/poem/'+slug(p.slug)+'?lang='+slug(p.lang),p.title)+'</li>').join('');
        return `<article><h2>${author(u)}</h2><small>${he(u.years)}</small><p>${he(localized(u,'bio',ro))}</p>
          ${examples?'<ul>'+examples+'</ul>':''}</article>`;
      }).join('')+'</div>';
    } else if (form || key==='forms') {
      desc=form?localized(form,'def',ro):l('Choose a form to discover its authors and read their work.','Alege o formă poetică pentru a-i descoperi autorii și a le citi creațiile.');
      const choices=`<nav class="letters">${forms().map(f=>link('/explore/'+f.id,named(f))).join('')}</nav>`;
      if (form) {
        const authors=qa(`WITH works AS (
          SELECT u.slug,u.pen_name,p.slug AS poem,p.title,p.lang,
            count(*) OVER(PARTITION BY p.user_id) AS n,
            row_number() OVER(PARTITION BY p.user_id ORDER BY p.created_at DESC,p.id DESC) AS position
          FROM ${poemSource(ro?'ro':'en')} p JOIN users u ON p.user_id=u.id WHERE p.form=? AND ${visible}
        ) SELECT * FROM works WHERE position=1 ORDER BY n DESC,pen_name COLLATE NOCASE`,form.name);
        body+='<p>'+link('/form/'+form.id,l('Read the form guide','Citește ghidul formei poetice'))+'</p>';
        if (key==='haiku') body+=`<h2>${l('Japanese haiku masters','Maeștri japonezi de haiku')}</h2>
          <p>${link(foundation+'poets/basho','Matsuo Bashō')} · ${link(foundation+'poets/kobayashi-issa','Kobayashi Issa')} (Poetry Foundation)</p>`;
        body+='<h2>'+l('Authors on POETIO','Autori pe POETIO')+'</h2>';
        body+=authors.length?'<ul class="author-index">'+authors.map(u=>`<li>${author(u)} (${u.n})<br><small>${link('/poem/'+slug(u.poem)+'?lang='+slug(u.lang),u.title)}</small></li>`).join('')+'</ul>'
          :'<p>'+l('No published work in this form yet.','Încă nu există creații publicate în această formă.')+' '+link('/write',l('Write a poem','Scrie o poezie'))+'</p>';
        body+=heading(l('More forms','Alte forme poetice'),'other-forms')+choices;
      } else {
        body+='<div class="author-cards">'+forms().map(f=>`<article><h2>${link('/explore/'+f.id,named(f))}</h2><p>${he(localized(f,'def',ro))}</p></article>`).join('')+'</div>';
      }
    } else {
      const winners=key==='winners';
      desc=winners?l('Ranked by the number of completed contests with a published prize. Each contest counts once per poet.','Clasament după numărul de concursuri încheiate la care poetul a primit un premiu publicat. Fiecare concurs se numără o singură dată.')
        :l('Members ranked by new poems in the past 14 days. Ties are ordered by the most recent publication.','Clasament după numărul de poezii noi din ultimele 14 zile. La egalitate, cea mai recentă publicare are prioritate.');
      const results=winners?qa(`SELECT u.slug,u.pen_name,count(DISTINCT c.id) AS score,max(c.deadline) AS latest
        FROM contests c JOIN json_each(c.winners) w JOIN poems p ON p.slug=w.value
        JOIN users u ON u.id=p.user_id WHERE c.deadline<? AND ${enrolled}
        GROUP BY u.id ORDER BY score DESC,latest DESC,u.pen_name,u.id LIMIT 100`,today())
        :qa(`SELECT u.slug,u.pen_name,count(*) AS score,max(p.created_at) AS latest
          FROM users u JOIN poems p ON p.user_id=u.id WHERE ${enrolled}
          AND p.created_at BETWEEN datetime('now','-14 days') AND datetime('now')
          GROUP BY u.id ORDER BY score DESC,latest DESC,u.pen_name,u.id LIMIT 100`);
      const score=u=>u.score+(ro && (u.score%100>=20 || u.score%100===0)?' de ':' ')+(winners?
        l(u.score===1?'contest':'contests',u.score===1?'concurs':'concursuri'):l(u.score===1?'poem':'poems',u.score===1?'poezie':'poezii'));
      body+=results.length?`<ol class="poet-ranking">${results.map(u=>`<li><div>${author(u)}<small>${he(u.latest.slice(0,10))}</small><b>${score(u)}</b></div></li>`).join('')}</ol>`
        :'<p class="notice">'+(winners?l('The ranking will appear when the first results are published for a closed contest.','Topul va apărea după publicarea primelor rezultate pentru un concurs încheiat.'):l('No new poems in this period.','Nu există poezii noi în această perioadă.'))+'</p>';
      body+='<p>'+link(winners?'/contests':'/poems?sort=new',winners?l('Poetry contests','Concursuri de poezie'):l('Latest poems','Poezii noi'))+'</p>';
    }
    const html=`<div class="explore-page"><a href="/poets">${l('Poets','Poeți')}</a>
      <h1>${he(title)}</h1><p>${he(desc)}</p><nav class="member-nav"><a href="/collections">${l('Rankings','Clasamente')}</a>${nav}</nav>${body}</div>`;
    return {path:'/explore/'+key,title,desc,html};
  }
  return {render,sections,links,women,schools};
};

