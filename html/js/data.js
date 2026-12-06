/* POETIO static content (bilingual). Poets, poems, contests, forum, blog and library live in the database (served by /api). */
window.PN = {};

PN.categories = ["Love","Nature","Life","Death","Hope","Friendship","Loss","Seasons","Family","Inspirational","Night","City","Humor","Time"];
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
  {text:"Better by far you should forget and smile / Than that you should remember and be sad.", text_ro:"Mai bine să uiți și să zâmbești / Decât să-ți amintești și să fii trist.", by:"Christina Rossetti", src:"Remember", topic:"Love"}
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
