/* POETIO static content (bilingual). Poets, poems, contests, forum, blog and library live in the database (served by /api). */
// Shared with the HTML renderer so a direct visit and an in-app visit use the same text.
(function(PN){
'use strict';
/* Shared text primitives — the single source used by BOTH the browser shell
   (core.js P.esc/P.plainPoem) and the SSR renderer (server.js he/plainPoem).
   poemFormat differs: the server throws on malformed markup (write path), the
   browser only strips. Keep the two strip/escape helpers byte-identical here. */
PN.escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
PN.plainPoem = s => String(s).replace(/<\/?(?:b|i|center)>/g, '');
PN.searchKey = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
// Two-letter words such as 'și' must not match 'since' or 'music'.
PN.searchContains = (text, key) => {
  const value = PN.searchKey(text);
  if (!key || !value.includes(key)) return false;
  return !/^[a-z]{2}$/.test(key) || new RegExp(`\\b${key}\\b`).test(value);
};
PN.homeLead = (poem, ro, escape) => {
  const welcome = ro ? `<h1 class="welcome">Bun venit pe POETIO</h1>
    <p class="welcome-intro">POETIO este o casă pentru poeți și cititori de pretutindeni. Poți publica poeme în orice limbă, îi poți urmări pe poeții preferați și poți discuta despre meșteșug pe forum.</p>
    <p class="welcome-intro">În fiecare săptămână apare o nouă provocare de scris, iar în fiecare lună se deschid concursuri noi. Biblioteca adună cărțile membrilor și antologiile alcătuite de editori.</p>
    <p class="welcome-intro">Interfața este disponibilă în română și engleză — schimbi limba din partea de sus a oricărei pagini. Bun venit și spor la scris!</p>`
    : `<h1 class="welcome">Welcome to POETIO</h1>
    <p class="welcome-intro">POETIO is a home for poets and readers from everywhere. You can publish poems in any language, follow the poets you love and talk about craft in the forum.</p>
    <p class="welcome-intro">Every week there is a new writing challenge, and every month new contests open. Our library collects members' books and anthologies curated by the editors.</p>
    <p class="welcome-intro">The interface is available in English and Romanian — switch at the top of any page. Welcome, and happy writing!</p>`;
  if (!poem) return welcome;
  const href = '/poem/' + encodeURIComponent(poem.id);
  const verse = poem.body.replace(/<\/?(?:b|i|center)>/g,'').trim().split(/\r?\n\s*\r?\n/,1)[0].split(/\r?\n/,4).join('\n');
  return welcome + `<article class="potd-plain" aria-labelledby="daily-title">
    <div class="daily-info">
      <h2 class="daily-label"><a href="/potd">${ro ? 'Poezia zilei' : 'Poem of the Day'}</a></h2>
      <h3 id="daily-title"><a href="${href}">${escape(poem.title)}</a></h3>
      <p>${ro ? 'de' : 'by'} <a href="/poet/${encodeURIComponent(poem.poet)}">${escape(poem.poet_name)}</a></p>
    </div>
    <div class="daily-verse"><blockquote class="poem-excerpt" lang="${escape(poem.lang)}">${escape(verse)}</blockquote></div>
    <a class="daily-read" href="${href}">${ro ? 'Citește poezia întreagă' : 'Read the full poem'} <span aria-hidden="true">→</span></a>
  </article>`;
};


PN.categories = ["Love","Nature","Life","Death","Hope","Friendship","Loss","Seasons","Family","Inspirational","Night","City","Humor","Time"];
// Reading collections are matched in the title and verse, independently of author-assigned categories.
PN.readingTopics = {
  Autumn:     {en:"autumn autumnal", ro:"toamnă toamna toamnei toamne"},
  Home:       {en:"home homes", ro:"acasă"},
  Winter:     {en:"winter winters", ro:"iarnă iarna iernii ierni"},
  Spring:     {en:"spring springtime", ro:"primăvară primăvara primăverii primăveri"},
  Summer:     {en:"summer summers", ro:"vară vara verii veri"},
  Stars:      {en:"star stars starlight", ro:"stea steaua stele stelele stelelor"},
  Darkness:   {en:"dark darkness", ro:"întuneric întunericul întunericului beznă"},
  Ocean:      {en:"ocean oceans", ro:"ocean oceanul oceanului oceane oceanele"},
  Peace:      {en:"peace peaceful", ro:"pace pacea păcii"},
  Flower:     {en:"flower flowers blossom blossoms", ro:"floare floarea florii flori florile florilor"},
  Bird:       {en:"bird birds", ro:"pasăre pasărea păsări păsările păsărilor"},
  Music:      {en:"music melody melodies", ro:"muzică muzica muzicii melodie melodia melodii"},
  Freedom:    {en:"freedom liberty", ro:"libertate libertatea libertății"},
  Butterfly:  {en:"butterfly butterflies", ro:"fluture fluturele fluturi fluturii"},
  Tree:       {en:"tree trees", ro:"copac copacul copacului copaci copacii copacilor arbore arbori"},
  Loneliness: {en:"lonely loneliness solitude", ro:"singurătate singurătatea singurătății solitudine"},
  Sadness:    {en:"sad sadness sorrow", ro:"tristețe tristețea tristeții mâhnire"}
};
PN.langs = ["en","ro","fr","de","es","it","other"];

PN.forms = [
  {id:"sonnet", name:"Sonnet", name_ro:"Sonet", lines:"14 lines", lines_ro:"14 versuri",
   def:"A 14-line poem usually in iambic pentameter. The Shakespearean sonnet rhymes ABAB CDCD EFEF GG and ends in a couplet; the Petrarchan sonnet has an octave (ABBAABBA) and a sestet (CDECDE or CDCDCD), with a turn, or volta, between them.",
   def_ro:"Poezie de 14 versuri, de obicei în pentametru iambic. Sonetul shakespearian rimează ABAB CDCD EFEF GG și se încheie cu un distih; sonetul petrarchian are o octavă (ABBAABBA) și o sextină (CDECDE sau CDCDCD), cu o întoarcere (volta) între ele.",
   example:"See \"Sonnet 18\" by William Shakespeare or \"Harbour Sonnet\" by Tobias Reed.", example_ro:"Vezi „Sonetul 18” de William Shakespeare sau „Harbour Sonnet” de Tobias Reed."},
  {id:"haiku", name:"Haiku", name_ro:"Haiku", lines:"3 lines", lines_ro:"3 versuri",
   def:"A Japanese form traditionally of 17 sound units in a 5-7-5 pattern, focused on a single moment in nature, often with a seasonal word (kigo) and a cut (kireji) that juxtaposes two images.",
   def_ro:"Formă japoneză de 17 silabe în tiparul 5-7-5, concentrată pe un singur moment din natură, adesea cu un cuvânt de anotimp (kigo) și o tăietură (kireji) care alătură două imagini.",
   example:"winter rain—\nthe old dog walks\nhis own slow road", example_ro:"ceață pe Someș—\nun pescar își aruncă\nundița în nor"},
  {id:"free-verse", name:"Free Verse", name_ro:"Vers liber", lines:"Any length", lines_ro:"Orice lungime",
   def:"Poetry without a regular meter or rhyme scheme. It relies on natural speech rhythms, line breaks, imagery and repetition to create music and meaning.",
   def_ro:"Poezie fără metru regulat sau schemă de rimă. Se sprijină pe ritmul vorbirii, pe tăietura versului, pe imagini și repetiții pentru a crea muzică și sens.",
   example:"See \"Kitchen Light\" by Mara Ellison.", example_ro:"Vezi „Ceai de tei” de Ana Ilie."},
  {id:"limerick", name:"Limerick", name_ro:"Limerick", lines:"5 lines", lines_ro:"5 versuri",
   def:"A humorous five-line poem with an AABBA rhyme scheme. Lines 1, 2 and 5 are longer (three stresses); lines 3 and 4 are shorter (two stresses).",
   def_ro:"Poezie umoristică de cinci versuri, cu rima AABBA. Versurile 1, 2 și 5 sunt mai lungi (trei accente), iar 3 și 4 mai scurte (două accente).",
   example:"A poet who lived on a hill\nwrote verses with exquisite skill;\nbut the wind, being rude,\nstole the best of his mood,\nand his notebook is blowing there still.", example_ro:"Un poet dintr-un sat de pe deal\nscria versuri cu stil magistral;\ndar vântul, hoinar,\ni-a furat un caiet rar,\nși-acum zboară poemu-i final."},
  {id:"villanelle", name:"Villanelle", name_ro:"Vilanelă", lines:"19 lines", lines_ro:"19 versuri",
   def:"Five tercets and a closing quatrain, using only two rhymes (ABA). The first and third lines of the opening stanza return alternately as refrains and appear together as the final couplet.",
   def_ro:"Cinci terține și un catren final, cu doar două rime (ABA). Primul și al treilea vers al strofei de început revin alternativ ca refren și apar împreună în finalul poeziei.",
   example:"Refrain pattern: A1 b A2 / a b A1 / a b A2 / a b A1 / a b A2 / a b A1 A2", example_ro:"Schema refrenelor: A1 b A2 / a b A1 / a b A2 / a b A1 / a b A2 / a b A1 A2"},
  {id:"acrostic", name:"Acrostic", name_ro:"Acrostih", lines:"Varies", lines_ro:"Variabil",
   def:"A poem in which the first letter of each line spells out a word, name or phrase when read vertically.",
   def_ro:"Poezie în care primele litere ale versurilor, citite de sus în jos, formează un cuvânt, un nume sau o expresie.",
   example:"See \"HOPE\" by Sam Okafor.", example_ro:"Vezi „HOPE” de Sam Okafor."},
  {id:"cinquain", name:"Cinquain", name_ro:"Cinquain", lines:"5 lines", lines_ro:"5 versuri",
   def:"The American cinquain, developed by Adelaide Crapsey, has five unrhymed lines of 2, 4, 6, 8 and 2 syllables.",
   def_ro:"Cinquainul american, creat de Adelaide Crapsey, are cinci versuri fără rimă, de 2, 4, 6, 8 și 2 silabe.",
   example:"Dusk falls—\nthe swallows stitch\nthe last light to the barn,\nthen the whole field forgets their names.\nSilence.", example_ro:"Amurg—\nrândunelele\ncos lumina de șură,\napoi câmpul le uită numele.\nLiniște."},
  {id:"tanka", name:"Tanka", name_ro:"Tanka", lines:"5 lines", lines_ro:"5 versuri",
   def:"A Japanese form of 31 syllables in a 5-7-5-7-7 pattern. The first three lines present an image; the last two turn toward personal feeling.",
   def_ro:"Formă japoneză de 31 de silabe în tiparul 5-7-5-7-7. Primele trei versuri dau o imagine, ultimele două se întorc spre trăirea personală.",
   example:"the kettle whistles\nin the apartment next door—\nall winter I learned\nthe shape of your loneliness\nfrom the sounds you made at dawn", example_ro:""},
  {id:"ghazal", name:"Ghazal", name_ro:"Ghazel", lines:"5–15 couplets", lines_ro:"5–15 distihuri",
   def:"An Arabic and Persian form of independent couplets. Both lines of the first couplet end with a refrain (radif), which then closes the second line of every couplet; the last couplet often names the poet.",
   def_ro:"Formă arabă și persană din distihuri independente. Ambele versuri ale primului distih se termină cu un refren (radif), care încheie apoi al doilea vers al fiecărui distih; ultimul distih numește adesea poetul.",
   example:"See \"Ghazal of the Open Door\" by Leila Haddad.", example_ro:"Vezi „Ghazal of the Open Door” de Leila Haddad."},
  {id:"ode", name:"Ode", name_ro:"Odă", lines:"Varies", lines_ro:"Variabil",
   def:"A lyric poem of praise or celebration addressed to a person, object or idea, often elevated in tone and elaborate in structure.",
   def_ro:"Poezie lirică de laudă adresată unei persoane, unui obiect sau unei idei, adesea cu ton înalt și structură elaborată.",
   example:"Keats's great odes (\"To Autumn\", \"Ode to a Nightingale\") are classic examples.", example_ro:"Marile ode ale lui Keats („Toamnei”, „Odă unei privighetori”) sunt exemple clasice."},
  {id:"elegy", name:"Elegy", name_ro:"Elegie", lines:"Varies", lines_ro:"Variabil",
   def:"A poem of mourning or reflection on death and loss, often moving from grief toward consolation.",
   def_ro:"Poezie de doliu sau de meditație asupra morții și pierderii, care trece adesea de la durere la consolare.",
   example:"\"Remember\" by Christina Rossetti carries an elegiac tone.", example_ro:"„Remember” de Christina Rossetti are un ton elegiac."},
  {id:"ballad", name:"Ballad", name_ro:"Baladă", lines:"Quatrains", lines_ro:"Catrene",
   def:"A narrative poem in quatrains, typically alternating lines of four and three stresses and rhyming ABCB, rooted in folk song.",
   def_ro:"Poezie narativă în catrene, de obicei cu versuri alternante de patru și trei accente și rima ABCB, cu rădăcini în cântecul popular.",
   example:"Emily Dickinson often used ballad (common) meter.", example_ro:"Emily Dickinson folosea des metrul baladei."},
  {id:"couplet", name:"Couplet", name_ro:"Distih", lines:"2-line stanzas", lines_ro:"Strofe de 2 versuri",
   def:"Two successive lines, usually rhyming and of the same meter. A poem may be written entirely in couplets.",
   def_ro:"Două versuri succesive, de obicei rimate și cu același metru. O poezie poate fi scrisă în întregime în distihuri.",
   example:"See \"There Will Come Soft Rains\" by Sara Teasdale.", example_ro:"Vezi „There Will Come Soft Rains” de Sara Teasdale."},
  {id:"rhyme", name:"Rhyme", name_ro:"Poezie cu rimă", lines:"Any", lines_ro:"Orice",
   def:"Any poem organized around a regular rhyme scheme, such as ABAB or AABB, without belonging to a fixed form.",
   def_ro:"Orice poezie construită pe o schemă regulată de rimă, precum ABAB sau AABB, fără să aparțină unei forme fixe.",
   example:"See \"The Road Not Taken\" by Robert Frost (ABAAB).", example_ro:"Vezi „Și dacă...” de Mihai Eminescu (ABAB)."},
  {id:"senryu", name:"Senryu", name_ro:"Senryu", lines:"3 lines", lines_ro:"3 versuri",
   def:"Structurally like a haiku, but focused on human nature, often with irony or humor rather than nature imagery.",
   def_ro:"Construit ca un haiku, dar centrat pe natura umană, adesea cu ironie sau umor în loc de imagini din natură.",
   example:"job interview—\nI describe myself\nas someone else", example_ro:"interviu—\nmă descriu\nca pe altcineva"}
];

// Append only. Existing votes and quote links use the position in this list.
PN.quotes = [
  {text:"Poetry is the spontaneous overflow of powerful feelings: it takes its origin from emotion recollected in tranquillity.", text_ro:"Poezia este revărsarea spontană a unor sentimente puternice: își are originea în emoția rememorată în liniște.", by:"William Wordsworth", src:"Preface to Lyrical Ballads", topic:"Poetry"},
  {text:"If I feel physically as if the top of my head were taken off, I know that is poetry.", text_ro:"Dacă simt fizic de parcă mi s-ar fi luat creștetul capului, știu că aceea e poezie.", by:"Emily Dickinson", src:"Letter to T. W. Higginson", topic:"Poetry"},
  {text:"A thing of beauty is a joy for ever.", text_ro:"Un lucru frumos e o bucurie pentru totdeauna.", by:"John Keats", src:"Endymion", topic:"Beauty"},
  {text:"Beauty is truth, truth beauty,—that is all / Ye know on earth, and all ye need to know.", text_ro:"Frumusețea e adevăr, adevărul frumusețe — asta e tot / ce știți pe pământ și tot ce trebuie să știți.", by:"John Keats", src:"Ode on a Grecian Urn", topic:"Beauty"},
  {text:"Poetry is the record of the best and happiest moments of the happiest and best minds.", text_ro:"Poezia este cronica celor mai bune și mai fericite clipe ale celor mai fericite și mai bune minți.", by:"Percy Bysshe Shelley", src:"A Defence of Poetry", topic:"Poetry"},
  {text:"Poets are the unacknowledged legislators of the world.", text_ro:"Poeții sunt legiuitorii nerecunoscuți ai lumii.", by:"Percy Bysshe Shelley", src:"A Defence of Poetry", topic:"Poetry"},
  {text:"Poetry: the best words in the best order.", text_ro:"Poezia: cele mai bune cuvinte în cea mai bună ordine.", by:"Samuel Taylor Coleridge", src:"Table Talk", topic:"Writing"},
  {text:"A poem begins in delight and ends in wisdom.", text_ro:"Un poem începe în încântare și se încheie în înțelepciune.", by:"Robert Frost", src:"The Figure a Poem Makes", topic:"Writing"},
  {text:"Genuine poetry can communicate before it is understood.", text_ro:"Poezia adevărată poate comunica înainte de a fi înțeleasă.", by:"T. S. Eliot", src:"Dante", topic:"Poetry"},
  {text:"Poetry is the journal of a sea animal living on land, wanting to fly in the air.", text_ro:"Poezia este jurnalul unui animal marin care trăiește pe uscat și vrea să zboare.", by:"Carl Sandburg", src:"Tentative (First Model) Definitions of Poetry", topic:"Poetry"},
  {text:"Tell all the truth but tell it slant —", text_ro:"Spune tot adevărul, dar spune-l pieziș —", by:"Emily Dickinson", src:"Poem 1263", topic:"Truth"},
  {text:"To see a World in a Grain of Sand / And a Heaven in a Wild Flower.", text_ro:"Să vezi o lume într-un fir de nisip / Și un cer într-o floare sălbatică.", by:"William Blake", src:"Auguries of Innocence", topic:"Nature"},
  {text:"So long as men can breathe or eyes can see, / So long lives this, and this gives life to thee.", text_ro:"Cât oamenii vor respira și ochii vor vedea, / Cât timp trăiește asta, îți dă viață ție.", by:"William Shakespeare", src:"Sonnet 18", topic:"Love"},
  {text:"Two roads diverged in a wood, and I— / I took the one less traveled by, / And that has made all the difference.", text_ro:"Două drumuri se despărțeau în pădure, iar eu — / Am ales pe cel mai puțin umblat, / Și asta a făcut toată diferența.", by:"Robert Frost", src:"The Road Not Taken", topic:"Life"},
  {text:"Nothing gold can stay.", text_ro:"Nimic din aur nu rămâne.", by:"Robert Frost", src:"Nothing Gold Can Stay", topic:"Time"},
  {text:"Better by far you should forget and smile / Than that you should remember and be sad.", text_ro:"Mai bine să uiți și să zâmbești / Decât să-ți amintești și să fii trist.", by:"Christina Rossetti", src:"Remember", topic:"Love"},
  {text:"Let Nature be your teacher.",text_ro:"Lasă natura să-ți fie dascăl.",by:"William Wordsworth",src:"The Tables Turned",topic:"Inspiration"},
  {text:"Knowledge comes, but wisdom lingers",text_ro:"Cunoașterea vine, dar înțelepciunea întârzie",by:"Alfred, Lord Tennyson",src:"Locksley Hall",topic:"Wisdom"},
  {text:"I am the master of my fate",text_ro:"Eu sunt stăpânul sorții mele",by:"William Ernest Henley",src:"Invictus",topic:"Motivation"},
  {text:"But if the while I think on thee, dear friend",text_ro:"Dar dacă în răstimp mă gândesc la tine, drag prieten",by:"William Shakespeare",src:"Sonnet 30",topic:"Friendship"},
];

/* writing prompts for the prompt generator */
PN.prompts = {
  en: ["Write about a door you never opened.","Describe your hometown to someone who will never see it.","Write a love poem without the word love.","A conversation between the moon and a streetlamp.","The last thing you lost, and where it might be now.","Write from the point of view of an old coat.","Write about the smell of a room you miss.","A poem that is also a set of instructions.","What the snow covers.","A letter you will never send.","Write about your hands.","An argument with the weather.","The sound of a language you don't speak.","A small kindness from a stranger.","What you would save from a fire.","Write about a bridge, literally or not."],
  ro: ["Scrie despre o ușă pe care n-ai deschis-o niciodată.","Descrie-ți orașul natal cuiva care nu-l va vedea niciodată.","Scrie un poem de dragoste fără cuvântul „dragoste”.","O conversație între lună și un felinar.","Ultimul lucru pe care l-ai pierdut și unde ar putea fi acum.","Scrie din perspectiva unei haine vechi.","Scrie despre mirosul unei camere care îți lipsește.","Un poem care e și o listă de instrucțiuni.","Ce acoperă zăpada.","O scrisoare pe care n-o vei trimite niciodată.","Scrie despre mâinile tale.","O ceartă cu vremea.","Sunetul unei limbi pe care n-o vorbești.","O mică bunătate de la un străin.","Ce ai salva dintr-un incendiu.","Scrie despre un pod, la propriu sau la figurat."]
};

/* word tiles for magnetic poetry */
PN.magnet = {
  en: "the a of and in my your our moon sea light dark night morning river stone bread salt window door wind snow rain fire heart hand voice song silence slowly softly again never always still almost under over between through home road city field bird tree leaf winter summer dream remember forget hold open close sing burn fall rise wait carry whisper break return gold blue grey small quiet old new we you I is was will".split(" "),
  ro: "și în de pe cu la sub peste lângă între lună mare lumină întuneric noapte dimineață râu piatră pâine sare fereastră ușă vânt zăpadă ploaie foc inimă mână voce cântec liniște încet iar niciodată mereu încă aproape acasă drum oraș câmp pasăre copac frunză iarnă vară vis amintire uitare țin deschid închid cânt ard cad urc aștept duc șoptesc rup întorc aur albastru gri mic tăcut vechi nou noi tu eu este era va".split(" ")
};

/* Forms added 2026-12-06 for the Types of Poems page (/forms). The server accepts these names too (MORE_FORMS in server.js). */
PN.forms.push(
  {id:"quatrain", name:"Quatrain", name_ro:"Catren", lines:"4-line stanzas", lines_ro:"Strofe de 4 versuri",
   def:"A stanza or a whole poem of four lines. It is the most common stanza in poetry and can rhyme AABB, ABAB, ABBA or ABCB, or not rhyme at all.",
   def_ro:"O strofă sau o poezie întreagă de patru versuri. Este cea mai folosită strofă în poezie și poate rima AABB, ABAB, ABBA sau ABCB, ori poate să nu rimeze deloc.", example:"", example_ro:""},
  {id:"lyric", name:"Lyric", name_ro:"Poezie lirică", lines:"Any length", lines_ro:"Orice lungime",
   def:"A poem that speaks in a personal voice about a feeling, a perception or a state of mind, instead of telling a full story. Most short poems written today are lyric poems.",
   def_ro:"O poezie în care o voce personală vorbește despre un sentiment, o impresie sau o stare, fără să spună o poveste întreagă. Cele mai multe poezii scurte scrise azi sunt lirice.", example:"", example_ro:""},
  {id:"narrative", name:"Narrative", name_ro:"Poem narativ", lines:"Any length", lines_ro:"Orice lungime",
   def:"A poem that tells a story, with characters, a setting and events that move from a beginning to an end. It can rhyme or be written in free verse.",
   def_ro:"O poezie care spune o poveste, cu personaje, un loc și întâmplări care merg de la un început la un sfârșit. Poate avea rimă sau poate fi scrisă în vers liber.", example:"", example_ro:""},
  {id:"epic", name:"Epic", name_ro:"Epopee", lines:"Book-length", lines_ro:"Cât o carte",
   def:"A long narrative poem about heroes, journeys, wars or the beginnings of a people, told in an elevated style and usually divided into books or cantos.",
   def_ro:"Un poem narativ lung despre eroi, călătorii, războaie sau începuturile unui popor, scris într-un stil înalt și împărțit de obicei în cărți sau cânturi.", example:"", example_ro:""},
  {id:"blank-verse", name:"Blank Verse", name_ro:"Vers alb", lines:"Any length", lines_ro:"Orice lungime",
   def:"Unrhymed lines in a regular meter, in English usually iambic pentameter (ten syllables, five stresses). Much of Shakespeare's drama and Milton's Paradise Lost are written in it.",
   def_ro:"Versuri fără rimă, dar cu metru regulat; în engleză, de obicei pentametru iambic (zece silabe, cinci accente). O mare parte din teatrul lui Shakespeare și „Paradisul pierdut” al lui Milton sunt scrise astfel.", example:"", example_ro:""},
  {id:"epigram", name:"Epigram", name_ro:"Epigramă", lines:"2–8 lines", lines_ro:"2–8 versuri",
   def:"A very short, polished poem that ends with a witty or surprising point. Epigrams often rhyme and are often satirical.",
   def_ro:"O poezie foarte scurtă și șlefuită, care se încheie cu o poantă ingenioasă sau neașteptată. Epigramele rimează de obicei și sunt adesea satirice.", example:"", example_ro:""},
  {id:"concrete", name:"Concrete", name_ro:"Poezie concretă", lines:"Any length", lines_ro:"Orice lungime",
   def:"A poem whose shape on the page is part of its meaning: the lines may form a picture of the subject, or the spacing may show movement, silence or breaking.",
   def_ro:"O poezie a cărei formă pe pagină face parte din sens: versurile pot desena subiectul, iar spațiile pot arăta mișcare, tăcere sau ruptură.", example:"", example_ro:""},
  {id:"diamante", name:"Diamante", name_ro:"Diamant", lines:"7 lines", lines_ro:"7 versuri",
   def:"A seven-line poem shaped like a diamond that moves from one subject to its opposite: noun; two adjectives; three -ing words; four nouns; three -ing words; two adjectives; noun.",
   def_ro:"O poezie de șapte versuri în formă de romb, care trece de la un subiect la opusul lui: substantiv; două adjective; trei gerunzii; patru substantive; trei gerunzii; două adjective; substantiv.", example:"", example_ro:""},
  {id:"prose-poetry", name:"Prose Poetry", name_ro:"Poem în proză", lines:"Paragraphs", lines_ro:"Paragrafe",
   def:"Poetry written in sentences and paragraphs instead of lines, but with the density, imagery and music of a poem.",
   def_ro:"Poezie scrisă în fraze și paragrafe în loc de versuri, dar cu densitatea, imaginile și muzicalitatea unei poezii.", example:"", example_ro:""},
  {id:"found-poetry", name:"Found Poetry", name_ro:"Poezie găsită", lines:"Any length", lines_ro:"Orice lungime",
   def:"A poem made from words taken from another text (a newspaper, a manual, a timetable, a letter), selected, cut and rearranged so that they say something new. Name your source.",
   def_ro:"O poezie făcută din cuvinte luate dintr-un alt text (un ziar, un manual, un mers al trenurilor, o scrisoare), alese, tăiate și rearanjate ca să spună ceva nou. Numește sursa.", example:"", example_ro:""},
  {id:"spoken-word", name:"Spoken Word", name_ro:"Spoken word", lines:"Any length", lines_ro:"Orice lungime",
   def:"Poetry written to be performed aloud, where voice, rhythm, repetition and the presence of an audience matter as much as the text. Slam poetry is spoken word performed in competitions.",
   def_ro:"Poezie scrisă pentru a fi spusă cu voce tare, în care vocea, ritmul, repetiția și publicul contează la fel de mult ca textul. Poezia slam este spoken word recitat în concursuri.", example:"", example_ro:""},
  {id:"sestina", name:"Sestina", name_ro:"Sestină", lines:"39 lines", lines_ro:"39 de versuri",
   def:"Six stanzas of six lines and a final stanza of three lines (the envoi). The same six end-words return in every stanza in a fixed, rotating order: 123456, 615243, 364125, 532614, 451362, 246531.",
   def_ro:"Șase strofe de câte șase versuri și o strofă finală de trei versuri (envoi). Aceleași șase cuvinte de la final de vers revin în fiecare strofă, într-o ordine fixă care se rotește: 123456, 615243, 364125, 532614, 451362, 246531.", example:"", example_ro:""},
  {id:"pantoum", name:"Pantoum", name_ro:"Pantum", lines:"Quatrains", lines_ro:"Catrene",
   def:"A poem of quatrains in which the second and fourth lines of each stanza become the first and third lines of the next. In the last stanza the first and third lines of the poem often return, so it ends where it began.",
   def_ro:"O poezie în catrene în care versurile al doilea și al patrulea din fiecare strofă devin primul și al treilea în strofa următoare. În ultima strofă revin adesea primul și al treilea vers ale poeziei, așa că se încheie de unde a început.", example:"", example_ro:""},
  {id:"ekphrasis", name:"Ekphrasis", name_ro:"Ecfrază", lines:"Any length", lines_ro:"Orice lungime",
   def:"A poem about a work of art (a painting, a statue, a photograph, a vase) that describes it, speaks to it or imagines the life inside it.",
   def_ro:"O poezie despre o operă de artă (un tablou, o statuie, o fotografie, o vază) care o descrie, i se adresează sau își imaginează viața din interiorul ei.", example:"", example_ro:""},
  {id:"pastoral", name:"Pastoral", name_ro:"Pastorală", lines:"Any length", lines_ro:"Orice lungime",
   def:"A poem about country life, shepherds, fields and seasons, often idealized and set against the noise of the city or the court.",
   def_ro:"O poezie despre viața la țară, păstori, câmpuri și anotimpuri, adesea idealizată și pusă în contrast cu zgomotul orașului sau al curții.", example:"", example_ro:""},
  {id:"rubaiyat", name:"Rubaiyat", name_ro:"Rubaiyat", lines:"Quatrains", lines_ro:"Catrene",
   def:"A poem made of rubais, Persian quatrains that rhyme AABA, each a small complete thought about love, wine, time or fate. In a rubaiyat stanza the unrhymed third line can set the rhyme of the next quatrain.",
   def_ro:"O poezie alcătuită din rubai, catrene persane care rimează AABA, fiecare fiind un mic gând întreg despre iubire, vin, timp sau soartă. Versul al treilea, fără rimă, poate da rima catrenului următor.", example:"", example_ro:""}
);

/* Types of Poems page: 30 popular forms in display order, with a short definition, length, rhyme or meter and a famous
   example. All examples are in the public domain; where there is none, an example written by the POETIO team (own:true). */
PN.formGuide = [
  {id:"haiku", d:"A short Japanese form that catches one moment, usually in nature, by setting two images side by side.", d_ro:"O formă japoneză scurtă care prinde un singur moment, de obicei din natură, punând două imagini una lângă alta.",
   len:"Three lines, traditionally of 5, 7 and 5 sound units.", len_ro:"Trei versuri, tradițional de 5, 7 și 5 silabe.",
   rm:"No rhyme. A seasonal word (kigo) and a cut (kireji) between the two images are traditional.", rm_ro:"Fără rimă. Tradițional are un cuvânt de anotimp (kigo) și o tăietură (kireji) între cele două imagini.",
   ex:{t:"The old pond (1686)", by:"Matsuo Bashō", lines:"furu ike ya\nkawazu tobikomu\nmizu no oto", note:"An old pond / a frog jumps in / the sound of water", note_ro:"Un iaz vechi / o broască sare / sunetul apei"}},
  {id:"sonnet", d:"A fourteen-line poem that develops one idea or feeling and usually turns, near the end, to see it in a new light.", d_ro:"O poezie de paisprezece versuri care dezvoltă o idee sau un sentiment și, de obicei, spre final, face o întoarcere și îl vede altfel.",
   len:"Fourteen lines.", len_ro:"Paisprezece versuri.",
   rm:"Usually iambic pentameter. Shakespearean: ABAB CDCD EFEF GG. Petrarchan: ABBAABBA, then CDECDE or CDCDCD.", rm_ro:"De obicei pentametru iambic. Shakespearian: ABAB CDCD EFEF GG. Petrarchian: ABBAABBA, apoi CDECDE sau CDCDCD.",
   ex:{t:"Sonnet 18", by:"William Shakespeare", lines:"Shall I compare thee to a summer's day?\nThou art more lovely and more temperate:"}},
  {id:"limerick", d:"A comic poem of five lines with a bouncing rhythm that builds to a punch line.", d_ro:"O poezie comică de cinci versuri, cu un ritm săltăreț, care duce spre o poantă.",
   len:"Five lines: lines 1, 2 and 5 are long, lines 3 and 4 short.", len_ro:"Cinci versuri: 1, 2 și 5 sunt lungi, 3 și 4 sunt scurte.",
   rm:"AABBA, in a skipping anapestic rhythm (da-da-DUM).", rm_ro:"AABBA, într-un ritm anapestic săltăreț (ta-ta-TAM).",
   ex:{t:"A Book of Nonsense", by:"Edward Lear", lines:"There was an Old Man with a beard,\nWho said, 'It is just as I feared!'"}},
  {id:"free-verse", d:"Poetry without a fixed meter or rhyme scheme, shaped by the rhythms of speech and by where the poet breaks the line.", d_ro:"Poezie fără metru sau rimă fixă, modelată de ritmul vorbirii și de locul în care poetul rupe versul.",
   len:"Any length.", len_ro:"Orice lungime.",
   rm:"None required. Sound, repetition and line breaks do the work of meter.", rm_ro:"Nu sunt obligatorii. Sunetul, repetiția și ruptura versului țin locul metrului.",
   ex:{t:"Song of Myself", by:"Walt Whitman", lines:"I celebrate myself, and sing myself,\nAnd what I assume you shall assume,"}},
  {id:"acrostic", d:"A poem in which the first letters of the lines, read downwards, spell a word, a name or a message.", d_ro:"O poezie în care primele litere ale versurilor, citite de sus în jos, formează un cuvânt, un nume sau un mesaj.",
   len:"As many lines as there are letters in the hidden word.", len_ro:"Atâtea versuri câte litere are cuvântul ascuns.",
   rm:"Free; it may rhyme or not.", rm_ro:"Liberă; poate rima sau nu.",
   ex:{t:"A boat beneath a sunny sky (spells ALICE PLEASANCE LIDDELL)", t_ro:"A boat beneath a sunny sky (formează ALICE PLEASANCE LIDDELL)", by:"Lewis Carroll", lines:"A boat beneath a sunny sky,\nLingering onward dreamily\nIn an evening of July —"}},
  {id:"villanelle", d:"A strict French form in which two lines return again and again as refrains, so that the poem circles an obsession.", d_ro:"O formă franceză strictă în care două versuri revin mereu ca refren, iar poezia se rotește în jurul unei obsesii.",
   len:"Nineteen lines: five tercets and a final quatrain.", len_ro:"Nouăsprezece versuri: cinci terține și un catren final.",
   rm:"Only two rhymes: ABA in each tercet, ABAA in the quatrain. Lines 1 and 3 alternate as refrains and close the poem together.", rm_ro:"Doar două rime: ABA în fiecare terțină, ABAA în catren. Versurile 1 și 3 alternează ca refren și încheie împreună poezia.",
   ex:{t:"The House on the Hill", by:"Edwin Arlington Robinson", lines:"They are all gone away,\nThe House is shut and still,\nThere is nothing more to say."}},
  {id:"elegy", d:"A poem of mourning for a person, a place or a time that is gone, which often moves from grief toward consolation.", d_ro:"O poezie de doliu pentru un om, un loc sau o vreme care s-au dus, care trece adesea de la durere la consolare.",
   len:"Any length.", len_ro:"Orice lungime.",
   rm:"No fixed scheme; traditional elegies use a slow, formal meter.", rm_ro:"Nicio schemă fixă; elegiile tradiționale folosesc un metru lent și solemn.",
   ex:{t:"Elegy Written in a Country Churchyard", by:"Thomas Gray", lines:"The curfew tolls the knell of parting day,\nThe lowing herd wind slowly o'er the lea,"}},
  {id:"ode", d:"A poem of praise addressed to a person, an object, a season or an idea, often in an elevated tone.", d_ro:"O poezie de laudă adresată unei persoane, unui obiect, unui anotimp sau unei idei, adesea pe un ton înalt.",
   len:"Any length, usually several long stanzas.", len_ro:"Orice lungime, de obicei câteva strofe lungi.",
   rm:"No single scheme; classic odes use patterned stanzas and formal meter.", rm_ro:"Nicio schemă unică; odele clasice folosesc strofe cu tipar și metru solemn.",
   ex:{t:"To Autumn", by:"John Keats", lines:"Season of mists and mellow fruitfulness,\nClose bosom-friend of the maturing sun;"}},
  {id:"ballad", d:"A song-like poem that tells a story, often of love, death, adventure or the supernatural, in plain and memorable language.", d_ro:"O poezie ca un cântec care spune o poveste, adesea despre iubire, moarte, aventură sau supranatural, într-o limbă simplă și ușor de ținut minte.",
   len:"Any length, in quatrains.", len_ro:"Orice lungime, în catrene.",
   rm:"Ballad stanza: lines of four and three stresses rhyming ABCB or ABAB, often with a refrain.", rm_ro:"Strofa de baladă: versuri de patru și trei accente care rimează ABCB sau ABAB, adesea cu refren.",
   ex:{t:"The Rime of the Ancient Mariner", by:"Samuel Taylor Coleridge", lines:"It is an ancient Mariner,\nAnd he stoppeth one of three."}},
  {id:"tanka", d:"A Japanese form, older than haiku, that moves from an image to a personal feeling or reflection.", d_ro:"O formă japoneză, mai veche decât haiku, care trece de la o imagine la un sentiment sau o reflecție personală.",
   len:"Five lines, traditionally of 5, 7, 5, 7 and 7 sound units.", len_ro:"Cinci versuri, tradițional de 5, 7, 5, 7 și 7 silabe.",
   rm:"No rhyme. The third line often turns from the image to the feeling.", rm_ro:"Fără rimă. Al treilea vers face adesea trecerea de la imagine la sentiment.",
   ex:{t:"Hyakunin Isshu, poem 9", by:"Ono no Komachi", lines:"hana no iro wa\nutsurinikeri na\nitazura ni\nwaga mi yo ni furu\nnagame seshi ma ni", note:"The colour of the flowers has faded while I gazed out idly, as the long rains fell on my passing life.", note_ro:"Culoarea florilor s-a stins cât am privit fără rost, în vreme ce ploile lungi cădeau peste viața mea care trece."}},
  {id:"cinquain", d:"A five-line poem that builds one sharp image with very few syllables, invented by the American poet Adelaide Crapsey.", d_ro:"O poezie de cinci versuri care construiește o singură imagine clară din foarte puține silabe, inventată de poeta americană Adelaide Crapsey.",
   len:"Five lines of 2, 4, 6, 8 and 2 syllables.", len_ro:"Cinci versuri de 2, 4, 6, 8 și 2 silabe.",
   rm:"Usually unrhymed, with a light iambic beat.", rm_ro:"De obicei fără rimă, cu un ritm iambic ușor.",
   ex:{t:"November Night", by:"Adelaide Crapsey", lines:"Listen...\nWith faint dry sound,\nLike steps of passing ghosts,\nThe leaves, frost-crisp'd, break from the trees\nAnd fall."}},
  {id:"couplet", d:"Two lines that belong together, usually rhyming, either as a whole poem or as the building block of a longer one.", d_ro:"Două versuri care merg împreună, de obicei cu rimă, fie ca poezie întreagă, fie ca piesă a uneia mai lungi.",
   len:"Two lines, or a poem made of two-line stanzas.", len_ro:"Două versuri sau o poezie făcută din strofe de câte două versuri.",
   rm:"AA. The heroic couplet uses rhymed iambic pentameter.", rm_ro:"AA. Distihul eroic folosește pentametru iambic cu rimă.",
   ex:{t:"An Essay on Man", by:"Alexander Pope", lines:"Hope springs eternal in the human breast:\nMan never is, but always to be blest."}},
  {id:"quatrain", d:"A stanza or poem of four lines, the most common unit in poetry.", d_ro:"O strofă sau o poezie de patru versuri, cea mai folosită unitate din poezie.",
   len:"Four lines, alone or as a stanza of a longer poem.", len_ro:"Patru versuri, singure sau ca strofă dintr-o poezie mai lungă.",
   rm:"Often AABB, ABAB, ABBA or ABCB; meter can be regular or free.", rm_ro:"Adesea AABB, ABAB, ABBA sau ABCB; metrul poate fi regulat sau liber.",
   ex:{t:"\"Hope\" is the thing with feathers", by:"Emily Dickinson", lines:"\"Hope\" is the thing with feathers -\nThat perches in the soul -\nAnd sings the tune without the words -\nAnd never stops - at all -"}},
  {id:"lyric", d:"A poem in a personal voice that expresses a feeling or a moment rather than telling a story.", d_ro:"O poezie cu o voce personală care exprimă un sentiment sau un moment, nu o poveste.",
   len:"Any length; usually short.", len_ro:"Orice lungime; de obicei scurtă.",
   rm:"No fixed scheme, though music and concentrated language are typical.", rm_ro:"Nicio schemă fixă, dar muzicalitatea și limbajul concentrat sunt tipice.",
   ex:{t:"A Red, Red Rose", by:"Robert Burns", lines:"O my Luve is like a red, red rose\nThat's newly sprung in June;"}},
  {id:"narrative", d:"A poem that tells a story through characters, events and often dialogue.", d_ro:"O poezie care spune o poveste prin personaje, întâmplări și adesea dialog.",
   len:"Any length.", len_ro:"Orice lungime.",
   rm:"Varies: narrative poems may be formal and rhymed or written in free verse.", rm_ro:"Variază: poemele narative pot fi în formă fixă, cu rimă, sau în vers liber.",
   ex:{t:"Paul Revere's Ride", by:"Henry Wadsworth Longfellow", lines:"Listen, my children, and you shall hear\nOf the midnight ride of Paul Revere,"}},
  {id:"epic", d:"A long narrative poem about heroic deeds, great journeys or events that shaped a people.", d_ro:"Un poem narativ lung despre fapte eroice, călătorii mari sau întâmplări care au format un popor.",
   len:"Usually book-length, in books or cantos.", len_ro:"De obicei cât o carte, în cărți sau cânturi.",
   rm:"An elevated, regular meter: dactylic hexameter in Homer, blank verse in Milton.", rm_ro:"Un metru înalt și regulat: hexametru dactilic la Homer, vers alb la Milton.",
   ex:{t:"Paradise Lost", by:"John Milton", lines:"Of Man's first disobedience, and the fruit\nOf that forbidden tree whose mortal taste"}},
  {id:"blank-verse", d:"Unrhymed poetry in a regular meter, the voice of English drama and of many long poems.", d_ro:"Poezie fără rimă, în metru regulat, vocea teatrului englez și a multor poeme lungi.",
   len:"Any length; no fixed stanzas.", len_ro:"Orice lungime; fără strofe fixe.",
   rm:"No rhyme. In English, usually iambic pentameter: five stresses per line.", rm_ro:"Fără rimă. În engleză, de obicei pentametru iambic: cinci accente pe vers.",
   ex:{t:"Ulysses", by:"Alfred, Lord Tennyson", lines:"It little profits that an idle king,\nBy this still hearth, among these barren crags,"}},
  {id:"ghazal", d:"A form from Arabic, Persian and Urdu poetry made of independent couplets about love and longing, held together by a repeated word or phrase.", d_ro:"O formă din poezia arabă, persană și urdu, făcută din distihuri independente despre iubire și dor, legate de un cuvânt sau o expresie care se repetă.",
   len:"Usually five to fifteen couplets.", len_ro:"De obicei între cinci și cincisprezece distihuri.",
   rm:"Both lines of the first couplet, and the second line of each later couplet, end with the same rhyme and refrain (AA BA CA…). The poet often names himself in the last couplet.", rm_ro:"Ambele versuri ale primului distih și al doilea vers al fiecărui distih următor se termină cu aceeași rimă și același refren (AA BA CA…). Poetul își spune adesea numele în ultimul distih.",
   ex:{t:"Hazāroñ ḳhvāhisheñ aisī", by:"Mirza Ghalib", lines:"hazāroñ ḳhvāhisheñ aisī ki har ḳhvāhish pe dam nikle\nbahut nikle mire armān lekin phir bhī kam nikle", note:"Thousands of desires, each worth dying for; many of my wishes came true, and still too few.", note_ro:"Mii de dorințe, fiecare de murit pentru ea; multe mi s-au împlinit, și totuși prea puține."}},
  {id:"senryu", d:"Built like a haiku, but about people instead of nature, usually with irony or gentle humor.", d_ro:"Construit ca un haiku, dar despre oameni în loc de natură, de obicei cu ironie sau umor blând.",
   len:"Three short lines.", len_ro:"Trei versuri scurte.",
   rm:"No rhyme and no seasonal word needed.", rm_ro:"Fără rimă și fără cuvânt de anotimp.",
   ex:{own:true, lines:"family photo —\neveryone smiling\nexcept the one who took it", lines_ro:"poza de familie —\ntoți zâmbesc\nmai puțin cel care a făcut-o"}},
  {id:"epigram", d:"A brief, polished poem that ends with a witty or memorable point.", d_ro:"O poezie scurtă și șlefuită care se încheie cu o poantă ingenioasă sau memorabilă.",
   len:"Usually two to eight lines.", len_ro:"De obicei între două și opt versuri.",
   rm:"No fixed meter; rhyme and balanced phrasing are common.", rm_ro:"Fără metru fix; rima și echilibrul frazei sunt frecvente.",
   ex:{t:"What is an Epigram?", by:"Samuel Taylor Coleridge", lines:"What is an Epigram? a dwarfish whole,\nIts body brevity, and wit its soul."}},
  {id:"concrete", d:"A poem whose shape on the page is part of what it means.", d_ro:"O poezie a cărei formă pe pagină face parte din sensul ei.",
   len:"Any length; the lines form a shape or visual pattern.", len_ro:"Orice lungime; versurile formează o figură sau un desen.",
   rm:"None required; spacing and placement carry part of the meaning.", rm_ro:"Nu sunt obligatorii; spațiile și așezarea poartă o parte din sens.",
   ex:{t:"Easter Wings", by:"George Herbert", lines:"Lord, who createdst man in wealth and store,\nThough foolishly he lost the same,"}},
  {id:"diamante", d:"A seven-line, diamond-shaped poem that travels from one subject to its opposite.", d_ro:"O poezie de șapte versuri, în formă de romb, care călătorește de la un subiect la opusul lui.",
   len:"Seven lines of 1, 2, 3, 4, 3, 2 and 1 words.", len_ro:"Șapte versuri de 1, 2, 3, 4, 3, 2 și 1 cuvinte.",
   rm:"Unrhymed. The words follow a pattern of nouns, adjectives and -ing words.", rm_ro:"Fără rimă. Cuvintele urmează un tipar de substantive, adjective și gerunzii.",
   ex:{own:true, center:true, lines:"Winter\nWhite, still\nFreezing, waiting, sleeping\nSnow, silence, buds, birdsong\nMelting, waking, growing\nGreen, loud\nSpring", lines_ro:"Iarnă\nAlbă, tăcută\nÎnghețând, așteptând, dormind\nZăpadă, liniște, muguri, cântec\nTopind, trezind, crescând\nVerde, gălăgioasă\nPrimăvară"}},
  {id:"prose-poetry", d:"Poetry written in sentences and paragraphs that keeps the compression, imagery and rhythm of verse.", d_ro:"Poezie scrisă în fraze și paragrafe, care păstrează concentrarea, imaginile și ritmul versului.",
   len:"One or more paragraphs, with no line breaks.", len_ro:"Unul sau mai multe paragrafe, fără rupere de vers.",
   rm:"None required; the rhythm of the sentence replaces meter.", rm_ro:"Nu sunt obligatorii; ritmul frazei ține locul metrului.",
   ex:{t:"Enivrez-vous (Le Spleen de Paris)", by:"Charles Baudelaire", lines:"Il faut être toujours ivre. Tout est là : c'est l'unique question.", note:"You must always be drunk. That is everything: the only question.", note_ro:"Trebuie să fii mereu beat. Asta e totul: singura întrebare."}},
  {id:"found-poetry", d:"A poem made by choosing and rearranging words from an existing text.", d_ro:"O poezie făcută alegând și rearanjând cuvintele unui text care există deja.",
   len:"Any length. The words come from the source; the poet adds little or nothing.", len_ro:"Orice lungime. Cuvintele vin din sursă; poetul adaugă puțin sau nimic.",
   rm:"None required; form comes from selection, order, spacing and what is left out.", rm_ro:"Nu sunt obligatorii; forma vine din alegere, ordine, spații și din ce lași deoparte.",
   ex:{own:true, lines:"(found in a railway timetable)\nThis train does not stop\nat intermediate stations.\nPassengers for all other destinations\nplease wait.", lines_ro:"(găsită într-un mers al trenurilor)\nAcest tren nu oprește\nîn stațiile intermediare.\nCălătorii pentru celelalte destinații\nsunt rugați să aștepte."}},
  {id:"spoken-word", d:"Poetry written to be performed, where voice, pace and the audience are part of the poem.", d_ro:"Poezie scrisă pentru a fi spusă în fața publicului, în care vocea, ritmul și ascultătorii fac parte din poezie.",
   len:"No fixed length; slam competitions usually allow about three minutes.", len_ro:"Fără lungime fixă; în concursurile slam se acordă de obicei cam trei minute.",
   rm:"None required. Repetition, internal rhyme and strong rhythm are common.", rm_ro:"Nu sunt obligatorii. Repetiția, rima interioară și ritmul puternic sunt frecvente.",
   ex:{none:true, note:"Spoken word and slam are recent forms (slam began in Chicago in the 1980s), so there is no public-domain example. Listen to recordings of live readings, or read your own poem aloud.", note_ro:"Spoken word și slam sunt forme recente (slamul a început la Chicago în anii 1980), așa că nu există un exemplu intrat în domeniul public. Ascultă înregistrări de la lecturi live sau citește-ți propria poezie cu voce tare."}},
  {id:"sestina", d:"A demanding form in which six end-words return in every stanza in a changing order.", d_ro:"O formă pretențioasă în care șase cuvinte de final revin în fiecare strofă, într-o ordine care se schimbă.",
   len:"Thirty-nine lines: six six-line stanzas and a three-line envoi.", len_ro:"Treizeci și nouă de versuri: șase strofe de câte șase versuri și un envoi de trei versuri.",
   rm:"No rhyme needed; the six end-words rotate in a fixed order. The envoi uses all six.", rm_ro:"Rima nu e necesară; cele șase cuvinte de final se rotesc într-o ordine fixă. Envoi-ul le folosește pe toate șase.",
   ex:{t:"Sestina of the Tramp-Royal", by:"Rudyard Kipling", lines:"Speakin' in general, I 'ave tried 'em all —\nThe 'appy roads that take you o'er the world."}},
  {id:"pantoum", d:"A braided form in which lines return in the next stanza, so that their meaning shifts with each new context.", d_ro:"O formă împletită în care versurile revin în strofa următoare, iar sensul lor se schimbă în fiecare context nou.",
   len:"Any number of quatrains.", len_ro:"Oricâte catrene.",
   rm:"Often ABAB. Lines 2 and 4 of each stanza become lines 1 and 3 of the next.", rm_ro:"Adesea ABAB. Versurile 2 și 4 din fiecare strofă devin versurile 1 și 3 în următoarea.",
   ex:{t:"Harmonie du soir", by:"Charles Baudelaire", lines:"Voici venir les temps où vibrant sur sa tige\nChaque fleur s'évapore ainsi qu'un encensoir;", note:"A free variation on the pantoum.", note_ro:"O variație liberă pe tiparul pantumului."}},
  {id:"ekphrasis", d:"A poem that describes, addresses or imagines its way into a work of visual art.", d_ro:"O poezie care descrie o operă de artă vizuală, i se adresează sau intră cu imaginația în ea.",
   len:"No fixed length.", len_ro:"Fără lungime fixă.",
   rm:"None required.", rm_ro:"Nu sunt obligatorii.",
   ex:{t:"Ode on a Grecian Urn", by:"John Keats", lines:"Thou still unravish'd bride of quietness,\nThou foster-child of silence and slow time,"}},
  {id:"pastoral", d:"A poem about country life, shepherds and nature, often as a setting for love or a longing for simplicity.", d_ro:"O poezie despre viața la țară, păstori și natură, adesea ca decor pentru iubire sau pentru dorul de simplitate.",
   len:"No fixed length.", len_ro:"Fără lungime fixă.",
   rm:"No single scheme; many classic pastorals rhyme in couplets or quatrains.", rm_ro:"Nicio schemă unică; multe pastorale clasice rimează în distihuri sau catrene.",
   ex:{t:"The Passionate Shepherd to His Love", by:"Christopher Marlowe", lines:"Come live with me and be my love,\nAnd we will all the pleasures prove,"}},
  {id:"rubaiyat", d:"A sequence of rubais, Persian quatrains that each hold a complete thought about love, fate, time or death.", d_ro:"Un șir de rubai, catrene persane care cuprind fiecare un gând întreg despre iubire, soartă, timp sau moarte.",
   len:"One or more independent four-line stanzas.", len_ro:"Una sau mai multe strofe independente de patru versuri.",
   rm:"AABA in each quatrain.", rm_ro:"AABA în fiecare catren.",
   ex:{t:"Rubáiyát of Omar Khayyám", t_ro:"Rubáiyát de Omar Khayyám", by:"Omar Khayyám, trans. Edward FitzGerald", by_ro:"Omar Khayyám, trad. Edward FitzGerald", lines:"Awake! for Morning in the Bowl of Night\nHas flung the Stone that puts the Stars to Flight:"}}
];

/* Complete A–Z guide: other forms without their own page (the forms in PN.forms are added by the page itself). */
PN.formsAZ = [
  ["Abecedarian","Abecedar","A poem whose lines or stanzas begin with the letters of the alphabet in order.","O poezie ale cărei versuri sau strofe încep cu literele alfabetului, în ordine."],
  ["Aubade","Aubadă","A morning poem about lovers parting at dawn, or about daybreak itself.","O poezie a dimineții despre îndrăgostiți care se despart în zori sau despre ivirea zilei."],
  ["Ballade","Baladă franceză","A French form of three eight-line stanzas and a short envoi, all ending with the same refrain.","O formă franceză din trei strofe de opt versuri și un envoi scurt, toate încheiate cu același refren."],
  ["Clerihew","Clerihew","A comic four-line biography of a famous person, rhyming AABB, with the person's name in the first line.","O biografie comică în patru versuri despre un om celebru, cu rima AABB și numele lui în primul vers."],
  ["Doina","Doină","A Romanian lyric folk song of longing, sorrow, love or the forest, sung freely and slowly.","Un cântec liric popular românesc de dor, jale, iubire sau codru, cântat liber și rar."],
  ["Dramatic Monologue","Monolog dramatic","A poem spoken by a character to a silent listener, revealing more than the speaker intends.","O poezie rostită de un personaj către un ascultător tăcut, care dezvăluie mai mult decât vrea vorbitorul."],
  ["Etheree","Etheree","Ten unrhymed lines that grow from one syllable to ten, one syllable more in every line.","Zece versuri fără rimă care cresc de la o silabă la zece, cu câte o silabă în plus la fiecare vers."],
  ["Glosa","Glosă","A poem that takes four lines from another poet and ends each of its four stanzas with one of them.","O poezie care împrumută patru versuri de la alt poet și încheie fiecare dintre cele patru strofe cu unul dintre ele."],
  ["Haibun","Haibun","Short prose, often a travel journal, followed or interrupted by haiku.","Proză scurtă, adesea un jurnal de călătorie, urmată sau întreruptă de haiku."],
  ["Kyrielle","Kyrielle","A French form of rhymed quatrains with eight syllables per line, each ending with the same refrain.","O formă franceză în catrene rimate de câte opt silabe pe vers, fiecare încheiat cu același refren."],
  ["Masnavi","Masnavi","A Persian form of rhyming couplets (AA BB CC…), used for long stories and spiritual teaching, as in Rumi.","O formă persană în distihuri rimate (AA BB CC…), folosită pentru povești lungi și învățătură spirituală, ca la Rumi."],
  ["Nonet","Nonet","Nine lines that shrink from nine syllables to one.","Nouă versuri care scad de la nouă silabe la una."],
  ["Ottava Rima","Ottava rima","An Italian eight-line stanza rhyming ABABABCC, used by Ariosto and Byron.","O strofă italiană de opt versuri cu rima ABABABCC, folosită de Ariosto și Byron."],
  ["Renga","Renga","A Japanese chain poem written by several poets taking turns with linked stanzas of 5-7-5 and 7-7.","Un poem-lanț japonez scris de mai mulți poeți, pe rând, în strofe legate de 5-7-5 și 7-7."],
  ["Rondeau","Rondeau","A French form of thirteen or fifteen lines on two rhymes, with the opening words returning as a refrain.","O formă franceză de treisprezece sau cincisprezece versuri pe două rime, cu primele cuvinte revenind ca refren."],
  ["Sapphic Stanza","Strofă safică","A Greek stanza of three long lines and one short line in a fixed meter, named after Sappho.","O strofă grecească din trei versuri lungi și unul scurt, într-un metru fix, numită după Sappho."],
  ["Sijo","Sijo","A Korean form of three long lines (about 14–16 syllables each) with a twist in the last line.","O formă coreeană din trei versuri lungi (cam 14–16 silabe fiecare), cu o întorsătură în ultimul vers."],
  ["Terza Rima","Terza rima","Linked tercets rhyming ABA BCB CDC…, the form of Dante's Divine Comedy.","Terține legate cu rima ABA BCB CDC…, forma „Divinei Comedii” a lui Dante."],
  ["Triolet","Triolet","An eight-line French form on two rhymes in which the first line appears three times.","O formă franceză de opt versuri pe două rime în care primul vers apare de trei ori."],
];

/* Bilingual poetry glossary. Form definitions come from the same guides as /forms.
   Public URLs use one stable English slug regardless of the interface language. */
const poeticTerms = [
  ["Alliteration", "Aliterație",
    "The same consonant sound begins nearby words. Here the repeated s suggests a rustling sound.",
    "Repetarea unei consoane la începutul mai multor cuvinte apropiate. În versul de mai jos, sunetul „s” sugerează foșnetul.",
    "Softly the sails slide south.", "Sub sălcii se scutură seara."],
  ["Anaphora", "Anaforă",
    "The same word or phrase opens several lines or clauses in succession.",
    "Reluarea unui cuvânt sau a unui grup de cuvinte la începutul unor versuri ori propoziții succesive.",
    "Here I hid a letter.\nHere I forgot to grow.", "Aici am ascuns o scrisoare.\nAici am uitat să cresc."],
  ["Antithesis", "Antiteză",
    "Opposing ideas are set side by side so that each sharpens the other.",
    "Apropierea unor idei opuse pentru a scoate în relief contrastul dintre ele.",
    "You count the days until you leave,\nI count the days until you return.", "Tu numeri zilele până la plecare,\neu număr zilele până te întorci."],
  ["Assonance", "Asonanță",
    "A vowel sound echoes through nearby words, often on stressed syllables. Listen for the long o in the example.",
    "Repetarea unor sunete vocalice apropiate, mai ales în silabe accentuate. Ascultă cum revine „o” în exemplu.",
    "A low boat floats home.", "Somn rotund în podul gol."],
  ["Caesura", "Cezură",
    "A pause within a line of verse that divides its rhythm into parts. Read the line aloud to hear the break.",
    "Pauză în interiorul unui vers, care îi desparte ritmul în două. O poți auzi când citești cu voce tare.",
    "I shut the window. The rain stayed.", "Am închis fereastra. Ploaia a rămas."],
  ["Simile", "Comparație",
    "An explicit comparison that uses a word such as “like” or “as” to suggest a shared quality.",
    "Apropierea explicită a două lucruri printr-o însușire comună, cu ajutorul unor cuvinte precum „ca” sau „precum”.",
    "The lake trembles like an eyelid.", "Lacul tremură ca o pleoapă."],
  ["Consonance", "Consonanță",
    "A consonant sound recurs in nearby words, including in the middle or at the end of words.",
    "Reapariția unor consoane în cuvinte apropiate, inclusiv în interiorul sau la sfârșitul lor.",
    "The cold field held its breath.", "Un vânt mărunt, un pas pe podul ud."],
  ["Hyperbole", "Hiperbolă",
    "A deliberate exaggeration that makes a feeling or an image more vivid.",
    "O exagerare intenționată prin care poetul face mai intensă o imagine sau o emoție.",
    "I waited a thousand winters for you.", "Te-am așteptat o mie de ierni."],
  ["Iamb", "Iamb",
    "A metrical foot in which a light syllable leads into a stressed one. Capitals mark the stress.",
    "Picior metric în care o silabă neaccentuată este urmată de una accentuată. Majusculele indică accentul.",
    "a-WAKE · at-LAST", "u-ȘOR · pă-ȘESC"],
  ["Imagery", "Imagine poetică",
    "Language that brings a sensory experience to mind, from the feel of a surface to a sound or a smell.",
    "Cuvinte care trezesc o senzație în mintea cititorului. Poate fi o culoare, un gust, un miros, un sunet sau o atingere.",
    "The cool stickiness of plums on my fingers.", "Pe degete, răcoarea lipicioasă a prunelor."],
  ["Enjambment", "Ingambament",
    "A phrase or sentence carries on across a line break without a natural pause at the end of the line.",
    "Continuarea unei construcții sintactice în versul următor, fără pauza pe care o așteptăm la capătul rândului.",
    "On the step I found a\nleaf older than the house.", "Pe prag am găsit o\nfrunză mai veche decât casa."],
  ["Metaphor", "Metaforă",
    "An image that gives one thing the name or qualities of another. Here, the shape of the moon and its light on the water bring a silver coin to mind.",
    "O imagine prin care un lucru capătă numele sau însușirile altuia. Aici, forma lunii și lumina ei pe apă ne fac să vedem un ban de argint.",
    "The moon is a silver coin\nleft in the well.", "Luna e un ban de argint\nuitat în fântână."],
  ["Onomatopoeia", "Onomatopee",
    "A word whose sound imitates the noise made by a creature, an object or an action.",
    "Un cuvânt care imită prin sunete zgomotul unei ființe, al unui obiect sau al unei acțiuni.",
    "Drip, drip, drip in the empty pail.", "Pic, pic, pic pe fundul găleții."],
  ["Oxymoron", "Oximoron",
    "Two apparently contradictory terms are brought together to suggest a new meaning.",
    "Alăturarea a doi termeni care par să se contrazică și care, împreună, sugerează un înțeles nou.",
    "You write from a deafening silence.", "Îmi scrii dintr-o liniște asurzitoare."],
  ["Personification", "Personificare",
    "Giving human thoughts, feelings or gestures to an object, a natural force or an idea.",
    "Atribuirea unor gesturi, gânduri sau sentimente omenești unui obiect, unui fenomen ori unei idei.",
    "Morning searches the fog for her glasses.", "Dimineața își caută ochelarii prin ceață."],
  ["Refrain", "Refren",
    "A phrase or line that returns at intervals in a poem, often at the end of each stanza.",
    "Un vers sau un grup de cuvinte care revine în mai multe locuri dintr-o poezie, adesea la sfârșitul strofelor.",
    "The cranes depart.\nKeep the lamp lit.\n\nThe frost sets in.\nKeep the lamp lit.", "Se duc cocorii.\nMai ține lampa aprinsă.\n\nSe lasă gerul.\nMai ține lampa aprinsă."],
  ["Rhythm", "Ritm",
    "The movement we hear as stresses, syllables and pauses follow one another in a line.",
    "Mișcarea pe care o auzim într-un vers când se succed accente, silabe și pauze.",
    "Step by step, then all at once, I run.", "Pas cu pas, apoi deodată, fug."],
  ["Synesthesia", "Sinestezie",
    "An image combines experiences from different senses. Here a sound takes on a colour.",
    "O imagine care reunește senzații percepute prin simțuri diferite. Aici, un sunet primește o culoare.",
    "A blue chime fell from the tower.", "Din turn cobora un dangăt albastru."],
  ["Stanza", "Strofă",
    "A group of lines that forms a unit within a poem, often separated from the next group by a blank line.",
    "Grup de versuri care formează o unitate în poezie, adesea despărțit printr-un rând liber de grupul următor.",
    "A bird flies past.\nIts shadow stays on the wall.", "O pasăre trece.\nUmbra ei rămâne pe zid."],
  ["Trochee", "Troheu",
    "A metrical foot that begins on a stressed syllable and ends on a light one. Capitals mark the stress.",
    "Picior metric alcătuit dintr-o silabă accentuată urmată de una neaccentuată. Majusculele indică accentul.",
    "FALL-ing · WA-ter", "LU-nă · PLI-nă"],
  ["Line", "Vers",
    "A single row of words in a poem. Where it ends can change the pace or the meaning of what follows.",
    "Un rând de poezie. Locul unde se termină poate schimba ritmul sau sensul cuvintelor care urmează.",
    "A boat unties its knot of light.", "O barcă își desface nodul de lumină."],
  ["Volta", "Voltă",
    "The moment a poem changes direction, tone or perspective. This turn is especially noticeable in many sonnets.",
    "Punctul în care un poem își schimbă direcția, tonul sau perspectiva. Este ușor de urmărit în multe sonete.",
    "I thought the road ended here.\nThis is where the sea begins.", "Credeam că drumul se sfârșește aici.\nAbia de-aici începe marea."],
];
PN.dictionary = [
  ...PN.forms.map(f=>{
    // The form guide describes rhymed poetry. The glossary explains the device itself.
    if(f.id==="rhyme") return {id:f.id, form:f.id, name:"Rhyme", name_ro:"Rimă",
      def:"The echo of sounds in two or more words, often at the ends of lines. In the example, “light” rhymes with “night”.",
      def_ro:"Potrivire de sunete, de obicei la sfârșitul unor versuri, începând de la ultima vocală accentuată. În exemplu, „lună” rimează cu „bună”.",
      example:"The windows fill with light\nas day gives way to night.",
      example_ro:"Pe o felie de lună\nîți trimit o veste bună."};
    const guide=PN.formGuide.find(g=>g.id===f.id);
    return {id:f.id, form:f.id, name:f.name, name_ro:f.name_ro, def:guide?.d||f.def, def_ro:guide?.d_ro||f.def_ro};
  }),
  ...[...PN.formsAZ,...poeticTerms].map(([name,name_ro,def,def_ro,example,example_ro])=>({
    id:name.toLowerCase().replaceAll(" ","-"),name,name_ro,def,def_ro,example,example_ro
  }))
];
// Load the full glossary only where it is used. Node serves the same rows to
// direct visitors, search, link previews and the sitemap.
const addTerms = rows => {
  for(const [id,name,name_ro,def,def_ro] of rows) PN.dictionary.push({id,name,name_ro,def,def_ro});
};
if(typeof module==="object" && module.exports) addTerms(require("./glossary.json"));
else {
  let glossary;
  PN.loadGlossary = () => glossary ||= fetch("/js/glossary.json?v=lex1")
    .then(res=>{if(!res.ok) throw new Error();return res.json()})
    .then(addTerms).catch(error=>{glossary=null;throw error});
}
// Alternate spellings and traditional names point to the same entry in both languages.
const alternateNames = {
  "abecedarian":["ABC","Abecedarius","Abcedarius"],
  "slant-rhyme":["half rhyme","near rhyme","imperfect rhyme","off rhyme","rimă imperfectă"],
  "perfect-rhyme":["full rhyme","true rhyme","rimă exactă"],"alternate-rhyme":["cross rhyme"],
  "paired-rhyme":["couplet rhyme"],"enclosed-rhyme":["envelope rhyme"],
  "feminine-rhyme":["double rhyme"],"triple-rhyme":["dactylic rhyme"],
  "eye-rhyme":["spelling rhyme"],"head-rhyme":["initial rhyme"],"rhyme":["rime","poezie cu rimă"],
  "enjambment":["run-on line","run-on","enjambement","încălecare"],"caesura":["cesura"],
  "quintain":["quintet","quintain (English)"],"tercet":["terțet"],"septet":["heptastich"],
  "sestet":["hexastich"],"quatrain":["tetrastich"],"sestina":["sestină poetică"],
  "petrarchan-sonnet":["Italian sonnet","sonet italian"],"shakespearean-sonnet":["English sonnet","sonet englez"],
  "dactyl":["dactylic meter"],"trochee":["trochaic meter"],"anapest":["anapaest","anapestic meter"],
  "amphibrach":["amphibrachic meter"],"cretic":["amphimacer","amphimacer meter"],
  "iamb":["iambic","iambic meter"],"spondee":["spondaic"],"pyrrhic":["pyrrhic meter"],
  "meter":["metre","metru poetic"],"free-verse":["vers libre"],"concrete":["concrete poetry"],
  "ghazal":["gazel"],"prose-poetry":["prose poem","poezie în proză"],"synesthesia":["synaesthesia"],
  "epistrophe":["epiphora"],"transferred-epithet":["hypallage"],"blackout-poetry":["blackout poem"],
  "pseudonym":["pen name","pen-name","nom de plume","nume de condei"],"poetic-licence":["poetic license"],
  "poetic-image":["image"],"diction":["poetic vocabulary"],"lyric":["lyric poetry","lirică"],
  "apostrophe":["apostrofă"],"simile":["comparație poetică"],"rhetorical-question":["întrebare retorică"]
};
PN.dictionaryKeys = d => [d.name,d.name_ro,...(alternateNames[d.id]||[])].map(PN.searchKey);
const dictionaries=new Map();
PN.dictionaryTerms = ro => {
  const key=ro?"name_ro":"name";
  if(dictionaries.get(key)?.length!==PN.dictionary.length){
    const collator=new Intl.Collator(ro?"ro":"en");
    dictionaries.set(key,[...PN.dictionary].sort((a,b)=>collator.compare(a[key],b[key])));
  }
  return dictionaries.get(key);
};
PN.dictionaryIndex = (ro,selected,escape,ui="") => {
  const letters=new Set();
  const items=PN.dictionaryTerms(ro).map(item=>{
    const label=ro?item.name_ro:item.name;
    const letter=PN.searchKey(label)[0].toUpperCase();
    const first=!letters.has(letter);
    letters.add(letter);
    return `<a href="/dictionary/${item.id}${ui}#definition"${first?' id="dict-letter-'+letter+'"':""}${item.id===selected?' aria-current="page"':""}>${escape(label)}</a>`;
  });
  const az=[...letters].map(l=>`<a href="#dict-letter-${l}">${l}</a>`).join("");
  return `<h2>${ro?"Termeni poetici":"Poetry Terminology"}</h2><nav class="dict-alphabet" aria-label="A–Z">${az}</nav><div class="dict-terms">${items.join("")}</div>`;
};

})(typeof module === "object" && module.exports ? module.exports : (window.PN = {}));
