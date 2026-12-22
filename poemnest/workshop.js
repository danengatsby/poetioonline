'use strict';
// Original examples for POETIO. The printable classroom sheets and video transcripts
// use the same content as the reader in both languages.
const lessons = {
  ro: [
    [
      'Clasele I–IV',
      'Sunetele ploii',
      'Ploaia bate la fereastră,\nStrop cu strop, pe glastră.',
      'Recunoaște sunetul repetat și rima de la final.',
      'Citește versurile de două ori. Ce cuvinte rimează?',
      'Scrie două versuri despre un sunet din curtea școlii.',
      'Autoevaluare · 1 punct pentru rimă și 1 pentru o imagine sonoră proprie.',
    ],
    [
      'Clasele V–VIII',
      'Imaginea poetică',
      'Pe gardul ud, o vrabie\nscutură orașul din aripi.',
      'Distinge un detaliu observabil de o imagine inventată.',
      'Subliniază un detaliu real și explică ce sugerează „scutură orașul”.',
      'Alege un obiect de pe stradă. Scrie patru versuri în care obiectul schimbă orașul.',
      'Autoevaluare · 1 punct pentru observație, 1 pentru interpretare și 1 pentru imaginea proprie.',
    ],
    [
      'Clasele IX–XII',
      'Pauza de vers',
      'Am lăsat cheia\nsub ultima lumină\na trenului.',
      'Explică felul în care locul pauzei modifică sensul.',
      'Mută prima pauză după „lăsat”. Ce aștepți acum la capătul versului?',
      'Scrie două versiuni ale aceleiași fraze. Justifică alegerea unei variante.',
      'Autoevaluare · 1 punct pentru fiecare variantă și 2 pentru explicarea efectului.',
    ],
  ],
  en: [
    [
      'Grades 1–4',
      'Sounds of rain',
      'A raindrop taps the windowpane,\nA little drum begins again.',
      'Recognise repeated sounds and end rhymes.',
      'Read the couplet twice. Which words rhyme?',
      'Write two lines about a sound in your schoolyard.',
      'Self-assessment · 1 point for rhyme and 1 for an original sound image.',
    ],
    [
      'Grades 5–8',
      'A poetic image',
      'On a wet fence, a sparrow\nshakes the city from its wings.',
      'Distinguish a visible detail from an imagined one.',
      'Underline one real detail. Explain what happens when the bird shakes the city.',
      'Choose an object in a street. Write four lines in which it changes the city.',
      'Self-assessment · 1 point each for observation, interpretation and an original image.',
    ],
    [
      'Grades 9–12',
      'Line breaks',
      'I left the key\nunder the last light\nof the train.',
      'Explain how a line ending changes meaning.',
      'Move the first break after “left”. What do you expect at the end of that line?',
      'Write two versions of one sentence. Explain which arrangement you prefer.',
      'Self-assessment · 1 point per version and 2 for explaining the effect.',
    ],
  ],
};
const clips = {
  ro: {
    image: [
      ['O imagine în 30 de secunde', 'Cum arată liniștea?'],
      ['1   Alege un loc', 'În bucătărie e liniște.'],
      ['2   Apropie privirea', 'O ceașcă albă. Un ceas oprit.'],
      ['3   Lasă un gest să vorbească', 'În ceașca albă\nse răcește o oră.'],
      ['Acum scrie tu', 'Arată trecerea timpului\nfolosind un obiect din cameră.'],
    ],
    pause: [
      ['Ce face pauza de vers?', 'Citește aceeași frază de două ori.'],
      ['Prima lectură', 'În prag așteaptă mama\ncu scrisoarea în mână.'],
      ['A doua lectură', 'În prag așteaptă\nmama cu scrisoarea în mână.'],
      ['Ascultă diferența', 'Al doilea vers întârzie răspunsul\nla întrebarea „Cine?”.'],
      ['Acum scrie tu', 'Mută o pauză în propriul poem.\nCe se schimbă?'],
    ],
  },
  en: {
    image: [
      ['An image in 30 seconds', 'What does silence look like?'],
      ['1   Choose a place', 'The kitchen is quiet.'],
      ['2   Look closer', 'A white cup. A stopped clock.'],
      ['3   Let an action speak', 'In the white cup\nan hour is cooling.'],
      ['Your turn', 'Show time passing\nwith an object in the room.'],
    ],
    pause: [
      ['What does a line break do?', 'Read one sentence twice.'],
      ['First reading', 'At the door my mother waits\nwith a letter in her hand.'],
      ['Second reading', 'At the door\nmy mother waits with a letter in her hand.'],
      ['Listen to the difference', 'The second version makes us wait\nto learn who is there.'],
      ['Your turn', 'Move one break in your poem.\nWhat changes?'],
    ],
  },
};
const cliches = {
  ro: [
    'inimă frântă',
    'suflet pereche',
    'ochi ca două stele',
    'de dorul tău',
    'lacrimi de cristal',
    'glas de înger',
    'până la stele',
    'înger păzitor',
    'iubire eternă',
    'dragoste la prima vedere',
    'inima mea',
    'timpul vindecă',
    'ploaie de stele',
    'ultima suflare',
    'focul iubirii',
    'în adâncul sufletului',
    'până la capătul lumii',
    'liniște de mormânt',
    'totul sau nimic',
    'aripi de vis',
  ],
  en: [
    'broken heart',
    'soul mate',
    'eyes like stars',
    'heart of gold',
    'crystal tears',
    'voice of an angel',
    'over the moon',
    'guardian angel',
    'eternal love',
    'love at first sight',
    'my heart',
    'time heals all wounds',
    'a sea of tears',
    'last breath',
    'flames of love',
    'deep in my soul',
    'end of the world',
    'dead of night',
    'all or nothing',
    'spread my wings',
  ],
};
const homonyms = {
  ro: [
    'lac · întindere de apă / soluție de acoperire',
    'broască · amfibian / mecanism de încuiere',
    'bancă · scaun lung / instituție financiară',
    'leu · animal / unitate monetară',
    'mai · lună din an / unealtă de bătut',
    'mare · întindere de apă / de dimensiuni ridicate',
    'vin · băutură / eu sosesc',
    'cer · bolta deasupra noastră / eu solicit',
    'nouă · numeral / care nu a fost folosită',
    'somn · stare de odihnă / pește',
    'râs · animal / manifestare a veseliei',
    'sare · condiment / face un salt',
  ],
  en: [
    'bat · flying mammal / sports equipment',
    'bank · river edge / financial institution',
    'bark · tree covering / sound a dog makes',
    'bear · animal / carry',
    'can · metal container / be able to',
    'date · fruit / day on a calendar',
    'fan · admirer / device moving air',
    'match · contest / stick for lighting a fire',
    'mole · animal / spot on skin',
    'ring · circular band / sound a bell',
    'seal · marine mammal / close securely',
    'spring · season / coil',
  ],
};
const homophones = {
  ro: [
    'sau / s-au · Ceai sau apă? Păsările s-au întors.',
    'ia / i-a · Ia cartea pe care i-a dat-o.',
    'la / l-a · La ușă, Ana l-a văzut.',
    'sa / s-a · Prietena sa s-a oprit.',
    'mai / m-ai · În mai m-ai căutat.',
    'neam / ne-am · Ne-am întâlnit cu un neam.',
    'nai / n-ai · N-ai cântat la nai.',
    'iar / i-ar · Iar i-ar plăcea să plece.',
    'odată / o dată · A fost odată. Alege o dată.',
    'va / v-a · El va veni. Ce v-a spus?',
    'ia / ea · Ea ia trenul.',
    'cel / ce-l · Cel de acolo e omul ce-l caut.',
  ],
  en: [
    'their / there / they’re · Their friends are there and they’re singing.',
    'see / sea · See the sea at dusk.',
    'night / knight · A knight rides at night.',
    'write / right · Write on the right page.',
    'hear / here · I hear a bell here.',
    'flower / flour · A flower fell into the flour.',
    'one / won · Only one team won.',
    'two / too / to · Two friends came to sing too.',
    'plain / plane · A plane crossed the plain.',
    'pair / pear · A pair of pear trees.',
    'rain / reign · Rain fell during her reign.',
    'sail / sale · A white sail is for sale.',
  ],
};
const grammar = {
  ro: [
    ['Acordul', 'Subiectul și verbul se potrivesc în număr și persoană. „Eu scriu”, „noi scriem”, „ei scriu”.'],
    ['Cratima', '„S-a întors” marchează două cuvinte rostite împreună. „Cartea sa” exprimă posesia.'],
    ['Adresarea directă', 'Desparte prin virgulă persoana căreia îi vorbești. „Vino, mamă, să vezi.”'],
    [
      'Pauza de vers',
      'Schimbarea rândului poate continua aceeași propoziție. Urmărește sensul înainte să introduci o virgulă.',
    ],
    ['Exercițiu', 'Rescrie „Noi merge la râu iar el sa oprit.”'],
    ['O soluție', 'Noi mergem la râu, iar el s-a oprit.'],
  ],
  en: [
    ['Agreement', 'Match the subject and verb. “I write”, “she writes”, “we write”.'],
    ['Contractions', '“It’s” means “it is” or “it has”. “Its” marks possession, as in “the tree lost its leaves”.'],
    ['Direct address', 'Set off the name of the person being addressed with commas. “Look, Sam, the first snow!”'],
    ['Line breaks', 'A line ending can fall inside a clause. Read for sense before adding punctuation.'],
    ['Exercise', 'Rewrite “They is standing by a tree and its raining.”'],
    ['One solution', 'They are standing by a tree and it’s raining.'],
  ],
};
function workshop({ qa, he }) {
  return (key, ro, ui) => {
    const lang = ro ? 'ro' : 'en',
      { l, link, items, section } = ui;
    const r = (slug, text) => link('/resources/' + slug, text);
    const para = (t) => `<p>${t}</p>`;
    const panel = (name, t) => section(name, para(t));
    const write = link('/write', l('Scrie o poezie', 'Write a poem'));
    const verse = (t) => `<blockquote class="res-poem">${he(t)}</blockquote>`;
    const pdf = (name, caption) =>
      `<a class="btn btn-sm" download href="/learn/${name}-${lang}.pdf">${he(caption)} ↓ PDF</a>`;
    const result = '<div class="res-output" role="status" aria-live="polite"></div>';
    const searchable = (values, heading) =>
      `<label class="res-filter">${heading}<input type="search" id="list-filter"></label><p role="status" id="res-status"></p><ul class="res-gloss">${values.map((v) => '<li>' + he(v) + '</li>').join('')}</ul>`;
    const form = (inside, action, attrs = '') =>
      `<form class="res-tool" autocomplete="off" ${attrs}>${inside}<button type="submit">${action}</button>${result}</form>`;
    const example = (t, body) => section(t, verse(body));
    const fold = (head, body) => `<details class="res-faq"><summary>${head}</summary>${body}</details>`;
    const phrase = l('Caută în listă', 'Search this list');
    if (key === 'teachers') {
      const cards = lessons[lang].map(
        ([level, title, poem, goal, q1, q2, rubric], i) => `<article class="res-panel" id="lesson-${i + 1}">
        <div class="res-label">${level} · 30 min</div><h2>${title}</h2><p>${goal}</p>${verse(poem)}
        <p><b>5 min</b> · ${l('Citește textul în gând, apoi cu voce tare.', 'Read silently, then aloud.')}</p>
        <p><b>10 min</b> · ${q1}</p><p><b>15 min</b> · ${q2}</p><p>${rubric}</p>
        ${pdf('lesson' + (i + 1), l('Fișă de lucru', 'Worksheet'))}
        </article>`,
      );
      return [
        l(
          'Alege nivelul clasei. Fiecare lecție include un text original, două exerciții și o grilă de evaluare.',
          'Choose a grade level. Each lesson includes an original example, two activities and a scoring guide.',
        ),
        '<nav class="res-nav">' +
          lessons[lang].map(([level], i) => link('#lesson-' + (i + 1), level)).join('') +
          '</nav>' +
          cards.join('') +
          r('videos', l('Vezi lecțiile video', 'Watch the videos')),
      ];
    }
    if (key === 'videos') {
      return [
        l(
          'Două lecții de câte 30 de secunde, cu text pe ecran, fără sunet. Încearcă exercițiul de la final.',
          'Two silent 30-second lessons with on-screen text. Try the closing exercise.',
        ),
        '<div class="res-two">' +
          Object.entries(clips[lang])
            .map(([course, slides]) =>
              section(
                slides[0][0],
                `<video controls playsinline preload="metadata" aria-label="${he(slides[0][0])}" src="/learn/${course}-${lang}.mp4"></video>` +
                  fold(
                    l('Transcriere', 'Transcript'),
                    items(slides.map(([heading, s]) => '<b>' + heading + '</b> · ' + s)),
                  ) +
                  `<a download href="/learn/${course}-${lang}.mp4">${l('Descarcă', 'Download')} MP4</a>`,
              ),
            )
            .join('') +
          '</div>',
      ];
    }
    if (key === 'store') {
      const products = [
        [
          'draft',
          l('De la imagine la poem', 'From image to poem'),
          l('Plan pentru prima versiune a unui text.', 'A plan for your first draft.'),
        ],
        [
          'journal',
          l('Jurnal de lectură', 'Reading journal'),
          l('Întrebări pentru fiecare poem citit.', 'Questions for each poem you read.'),
        ],
        ...lessons[lang].map(([lev, title], i) => ['lesson' + (i + 1), title, lev]),
      ];
      return [
        l(
          'Materiale digitale gratuite pentru cititori și profesori. Descarcă o fișă sau întregul pachet în limba paginii.',
          'Free digital products for readers and teachers. Download one sheet or the entire bundle in the page language.',
        ),
        `<p>${pdf('pack', l('Toate cele 5 fișe', 'All 5 worksheets'))}</p><div class="res-two">${products.map(([id, n, desc]) => section(n, para(desc) + para('<strong>' + l('Gratuit', 'Free') + '</strong> · A4') + pdf(id, l('Descarcă', 'Download')))).join('')}</div>`,
      ];
    }
    if (key === 'advertising') {
      return [
        l(
          'Promovează o carte, un festival sau un atelier printr-un mesaj sponsorizat pe pagina principală. Oferta se stabilește individual, înaintea aprobării.',
          'Promote a book, festival or workshop with a sponsored message on the homepage. Terms are agreed individually before approval.',
        ),
        panel(
          l('Publicitate comercială', 'Commercial advertising'),
          l(
            'Pentru un festival, un atelier sau o lansare de carte, descrie organizația, perioada, publicul și activitatea propusă. Lasă o adresă de răspuns în formularul de contact.',
            'For a festival, workshop or book launch, describe the organiser, dates, audience and proposed activity. Include a reply address in the contact form.',
          ) +
            ' ' +
            link('/sponsors',l('Propune un mesaj sponsorizat','Propose a sponsored message'))+' · '+link('/contact?topic=partnership',l('Cere o ofertă','Request a quote')),
        ) +
          panel(
            l('Anunțurile comunității', 'Community announcements'),
            l(
              'Publicarea nu este garantată. Nu vindem date despre cititori. Pentru noutăți literare ale membrilor, consultă regulile înainte de publicare.',
              'Publication is not guaranteed. We do not sell reader data. Check the rules before posting member news.',
            ) +
              ' ' +
              link('/terms', l('Reguli', 'Rules')) +
              ' · ' +
              link('/forum/classifieds', l('Anunțuri', 'Classifieds')),
          ),
      ];
    }
    if (key === 'features') {
      const live = [
        ['/resources/teachers', 'Fișe pentru profesori', 'Teaching worksheets'],
        ['/my/messages', 'Conversații private', 'Private conversations'],
        ['/my/unread', 'Poezii necitite', 'Unread poems'],
        ['/resources/top-classics', 'Topul clasicilor', 'Classics ranking'],
        ['/resources/spelling', 'Ortografie', 'Spelling'],
      ];
      return [
        l(
          'Consultă funcțiile disponibile și ideile aflate în evaluare. Poți propune o îmbunătățire echipei.',
          'Explore available features and ideas under consideration. Send the team a suggestion.',
        ),
        section(l('Disponibile acum', 'Available now'), items(live.map(([url, r, e]) => link(url, l(r, e))))) +
          section(
            l('Idei în evaluare, fără termen stabilit', 'Under consideration, no dates set'),
            items([
              l('Dueluri online între două conturi', 'Online duels between two accounts'),
              l('Arhivă separată a rezultatelor concursurilor', 'Dedicated contest result archive'),
              l('Selecție de poezii noi, câte una pentru fiecare membru', 'Latest poems, one per member'),
            ]),
          ) +
          link('/contact', l('Trimite o idee', 'Send a suggestion')),
      ];
    }
    if (key === 'faq') {
      const faqs = [
        [
          'Cum public o poezie?',
          'How do I publish?',
          'Intră în cont, alege „Publică”, completează titlul și textul, apoi verifică limba și forma.',
          'Sign in, choose Submit, enter the title and text, then check the language and form.',
          '/write',
        ],
        [
          'Cum modific un text?',
          'How do I edit a poem?',
          'Alege poezia din lista proprie și deschide editorul.',
          'Choose a poem from your own list, then open the editor.',
          '/my/poems',
        ],
        [
          'Cum recuperez accesul?',
          'How can I recover access?',
          'Începe recuperarea cu numele de utilizator. Dacă ai nevoie de ajutor, contactează echipa.',
          'Start recovery with your username. Contact the team if you need help.',
          '/recover',
        ],
        [
          'Cum mă înscriu la un concurs?',
          'How do I enter a contest?',
          'Deschide un concurs activ, citește regulile și alege o poezie proprie eligibilă.',
          'Open an active contest, read the rules and choose an eligible poem of your own.',
          '/contests',
        ],
        [
          'Cum apar în lista online?',
          'How can I appear online?',
          'Vizibilitatea este opțională. Verifică preferințele și vizibilitatea profilului.',
          'Visibility is optional. Check your preferences and profile visibility.',
          '/my/online',
        ],
        [
          'Cum caut texte în altă limbă?',
          'How do I find work in another language?',
          'În catalog, schimbă limba textului. Meniurile RO și EN controlează limba interfeței.',
          'Use the text language filter. RO and EN set the language of the interface.',
          '/poems',
        ],
        [
          'Cum trimit un mesaj?',
          'How can I send a message?',
          'Autentifică-te și deschide profilul unui membru care permite mesaje.',
          'Sign in and open the profile of a member who allows messages.',
          '/my/messages',
        ],
        [
          'Unde semnalez o problemă?',
          'How do I report a problem?',
          'Folosește raportarea din pagina textului sau trimite adresa acestuia echipei.',
          'Report the content on its page or send the link to the team.',
          '/contact',
        ],
      ];
      return [
        l(
          'Ajutor pentru publicare, lectură, cont și activitatea în comunitate.',
          'Help with publishing, reading, your account and the community.',
        ),
        faqs
          .map(([q, e, a, b, url]) =>
            fold(l(q, e), para(l(a, b) + ' ' + link(url, l('Deschide pagina', 'Open page') + ' →'))),
          )
          .join(''),
      ];
    }
    if (key === 'publishing') {
      return [
        l(
          'Pregătește manuscrisul și consultă cerințele fiecărei edituri înainte de a trimite texte.',
          'Prepare a manuscript and check each publisher’s guidelines before submitting.',
        ),
        section(
          l('Listă de verificare', 'Manuscript checklist'),
          items([
            l(
              'Alege tema volumului. Pune la început o poezie care dă tonul întregii cărți.',
              'Choose a theme. Open with a poem that sets the tone for the collection.',
            ),
            l(
              'Verifică titlurile, diacriticele, cuprinsul și numerele de pagină. Citește cu voce tare ultima versiune.',
              'Check titles, accents, contents and pagination. Read the final draft aloud.',
            ),
            l(
              'Pregătește o prezentare scurtă și notează unde au mai apărut textele.',
              'Prepare a short introduction and record any earlier publication of these poems.',
            ),
            l(
              'Consultă formatul, perioada și metoda de trimitere. Păstrează evidența răspunsurilor.',
              'Check submission format, dates and method. Keep a record of responses.',
            ),
          ]),
        ) +
          section(
            l('Edituri și instrucțiuni', 'Presses and submission guidelines'),
            items([
              link('https://edituratracusarte.ro/editare-manuscrise/', 'Tracus Arte · RO ↗'),
              link('https://cartier.md/manuscrise-pentru-cartier-conditii-de-prezentare/', 'Cartier · RO ↗'),
              link('https://www.carcanet.co.uk/submissions/', 'Carcanet · EN ↗'),
            ]),
          ) +
          link('/books/new', l('Creează o carte pe POETIO', 'Create a book on POETIO')),
      ];
    }
    if (key === 'grammar') {
      const rules = grammar[lang];
      return [
        l(
          'Reguli de bază pentru revizuirea versurilor, urmate de un exercițiu cu răspuns.',
          'Revise your lines with four grammar notes and a short exercise with a sample answer.',
        ),
        rules
          .slice(0, 5)
          .map(([h, s]) => panel(h, s))
          .join('') +
          fold(rules[5][0], para(rules[5][1])) +
          r('grammar-check', l('Verifică un text', 'Check a draft')),
      ];
    }
    if (key === 'homophones' || key === 'homonyms') {
      const same = key === 'homophones';
      const desc = same
        ? l(
            'Cuvinte cu aceeași pronunțare și grafie diferită. Compară fiecare pereche în context.',
            'Words with the same pronunciation and different spellings. Read each pair in context.',
          )
        : l(
            'Aceeași formă poate avea sensuri diferite. Alege o pereche și scrie un vers cu fiecare sens.',
            'A single form can carry distinct meanings. Pick a pair and write a line for each meaning.',
          );
      return [
        desc,
        searchable(
          (same ? homophones : homonyms)[lang].slice().sort((a, b) => a.localeCompare(b, lang)),
          phrase,
        ),
      ];
    }
    if (key === 'cliches')
      return [
        l(
          'Expresii des întâlnite. Încearcă să înlocuiești o formulare previzibilă cu un detaliu concret.',
          'Familiar expressions. Replace a predictable turn of phrase with a concrete detail.',
        ),
        para(r('cliche-finder', l('Caută expresiile într-un text', 'Scan your text'))) +
          searchable(cliches[lang], phrase),
      ];
    if (key === 'frequent-words') {
      const freq = new Map();
      const rows = qa(
        `SELECT p.body FROM poems p JOIN users u ON u.id=p.user_id WHERE u.famous=1 AND u.banned=0 AND u.hide_dir=0 AND p.lang=?`,
        lang,
      );
      for (const row of rows)
        for (const w of row.body
          .toLowerCase()
          .replace(/<\/?(?:i|b|center)>/g, '')
          .match(/\p{L}+(?:[-'’]\p{L}+)*/gu) || [])
          freq.set(w, (freq.get(w) || 0) + 1);
      const common = [...freq].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], lang)).slice(0, 100);
      return [
        l(
          'Cele mai folosite 100 de cuvinte din cele ' +
            rows.length +
            ' texte clasice în română din bibliotecă. Compară-le cu propriile versuri.',
          'The 100 most common words in our ' +
            rows.length +
            ' English classics. Compare them with your own verse.',
        ),
        form(
          `<label>${l('Textul tău', 'Your text')}<textarea maxlength="12000" required rows="4"></textarea></label>`,
          l('Numără cuvintele', 'Count words'),
        ) +
          searchable(
            common.map(([w, n], i) => i + 1 + '. ' + w + ' · ' + n),
            phrase,
          ),
      ];
    }
    if (key === 'anagrams') {
      const ex = l('car', 'listen');
      return [
        l(
          'Găsește alte cuvinte cu aceleași litere în lexiconul POETIO. Diacriticele contează.',
          'Find words in the POETIO lexicon that use the same letters. Accents matter.',
        ),
        form(
          `<label>${l('Cuvânt', 'Word')}<input maxlength="24" required minlength="2" value="${ex}"></label>`,
          l('Caută anagrame', 'Find anagrams'),
        ),
      ];
    }
    const checks = {
      spelling: l(
        'Verifică ortografia cu dicționarul limbii selectate. Procesarea are loc în browser. Numele proprii și unele flexiuni pot fi semnalate.',
        'Check spelling with a dictionary for the selected language. Processing is local to your browser. Names and inflections can be flagged.',
      ),
      'cliche-finder': l(
        'Compară versurile cu lista locală de expresii. O potrivire poate fi și o alegere stilistică intenționată.',
        'Compare your lines against a local phrase list. A match can be an intentional choice.',
      ),
      'grammar-check': l(
        'Verifică local câteva tipare de acord, confuzii frecvente, repetiții și punctuația. Revizuiește sugestiile în context.',
        'Check common agreement patterns, word confusions, repeated words and punctuation locally. Review suggestions in context.',
      ),
      similarity: l(
        'Textul este trimis la POETIO pentru comparație cu poeziile publice eligibile și traducerile lor. Nu este salvat. Comparăm secvențe de cinci cuvinte, fără căutare pe internet.',
        'Text is sent to POETIO for comparison with eligible public poems and translations. It is not saved. We compare sequences of five words without searching the web.',
      ),
    };
    if (checks[key]) {
      const compare = key === 'similarity',
        spelling = key === 'spelling';
      const note = compare
        ? para(
            l(
              'Coincidențele pot proveni din citate sau expresii comune. Rezultatul singur nu stabilește dacă există plagiat.',
              'Matches can come from quotations or common phrases. A match alone cannot establish plagiarism.',
            ),
          )
        : key === 'cliche-finder'
          ? r('cliches', l('Vezi lista folosită', 'View the phrase list'))
          : spelling
            ? para(
                link('/learn/spelling.license.txt', 'nspell') +
                  ' · ' +
                  link('/learn/' + lang + '.license.txt', l('Dicționar RO', 'US dictionary')) +
                  (ro ? ' · ' + link('/learn/MPL-1.1.txt', 'MPL 1.1') : ''),
              )
            : r('grammar', l('Consultă regulile', 'Read the guide'));
      return [
        checks[key],
        form(
          `<label>${l('Text în', 'Text in')} ${compare ? l('orice limbă', 'any language') : l('română', 'English')}<textarea lang="${lang}" rows="7" maxlength="6000" required spellcheck="false"></textarea></label>`,
          compare ? l('Compară cu biblioteca', 'Compare with library') : l('Verifică textul', 'Check text'),
          key === 'cliche-finder' ? 'data-phrases="' + he(JSON.stringify(cliches[lang])) + '"' : '',
        ) + note,
      ];
    }

    if (key === 'love-poem' || key === 'cards') {
      const card = key === 'cards';
      const desc = card
        ? l(
            'Scrie o urare, alege un fundal și descarcă felicitarea ca imagine PNG. Textul rămâne pe dispozitiv.',
            'Write a greeting, choose a background and download a PNG card. The text stays on your device.',
          )
        : l(
            'Alege un nume, un loc și o stare. Combină versuri originale pentru a crea o dedicație pe care o poți modifica.',
            'Choose a name, a place and a mood. Combine original lines into a dedication you can edit.',
          );
      const inside = card
        ? `<label>${l('Mesaj', 'Message')}<textarea maxlength="180" rows="3" required>${l('Pentru tine, o primăvară între pagini.', 'For you, a springtime between pages.')}</textarea></label>
        <label>${l('Semnătură', 'Signature')}<input maxlength="36" placeholder="${l('Numele tău', 'Your name')}"></label><label>${l('Fundal', 'Background')}<select>${['love', 'ocean', 'spring', 'winter'].map((id, i) => '<option value="' + id + '">' + (ro ? ['Iubire', 'Ocean', 'Primăvară', 'Iarnă'] : ['Love', 'Ocean', 'Spring', 'Winter'])[i] + '</option>').join('')}</select></label>
        <label>${l('Sau alege o fotografie de pe dispozitiv', 'Or choose a picture on your device')}<input type="file" id="card-photo" accept="image/jpeg,image/png,image/webp"></label>
        <canvas width="1200"  height="850" aria-label="${l('Previzualizare felicitare', 'Greeting card preview')}"></canvas>`
        : `<label>${l('Pentru cine?', 'For whom?')}<input required maxlength="40" value="${l('Ana', 'Alex')}"></label>
        <label>${l('Unde?', 'Where?')}<input required maxlength="60" value="${l('pe malul mării', 'by the sea')}"></label>
        <label>${l('Stare', 'Mood')}<select><option>${l('Tandrețe', 'Tenderness')}</option><option>${l('Dor', 'Longing')}</option><option>${l('Bucurie', 'Joy')}</option></select></label>`;
      return [
        desc,
        form(inside, card ? l('Descarcă felicitarea', 'Download card') : l('Generează versuri', 'Generate a poem')),
      ];
    }
    if (key === 'new-forms') {
      const rows = ro
        ? [
            [
              'Fereastra',
              'Patru versuri. Primul și ultimul conțin același substantiv. În mijloc, treci de la exterior la interior.',
              'Ploaia trece prin gară.\nPe geam, două lumini.\nÎn palmă țin biletul.\nAre mirosul tău, ploaia.',
            ],
            [
              'Ecoul dublu',
              'Scrie trei versuri. Ultimul cuvânt al fiecăruia devine primul cuvânt al următorului.',
              'Strada duce la mare.\nMare cât o zi e drumul.\nDrumul duce la noi.',
            ],
            [
              'Un pas înapoi',
              'Construiește o strofă cu 4, 3, 2 și 1 cuvinte pe vers.',
              'Aștept pe peronul gol.\nUn bec tremură.\nSe stinge.\nDimineață.',
            ],
          ]
        : [
            [
              'The window',
              'Four lines. Repeat one noun in the first and last. Move from outdoors to indoors in between.',
              'Rain crosses the station.\nTwo lights on the glass.\nI hold my ticket close.\nIt smells of rain.',
            ],
            [
              'Double echo',
              'Write three lines. The last word of each begins the next.',
              'The road runs to the sea.\nSea winds call me home.\nHome is an open door.',
            ],
            [
              'A step back',
              'Build a stanza with 4, 3, 2 and 1 words per line.',
              'An empty station platform.\nA light shivers.\nGoes out.\nDawn.',
            ],
          ];
      return [
        l(
          'Trei constrângeri de scriere propuse în atelier. Încearcă un model sau descrie propria formă în forum.',
          'Three workshop constraints. Try a pattern or share your own in the forum.',
        ),
        rows.map(([n, rule, poem]) => section(n, para(rule) + verse(poem))).join('') +
          write +
          ' · ' +
          link('/forum/craft', l('Tehnică și forme', 'Craft and forms')),
      ];
    }
    if (key === 'art') {
      const gallery = ro
        ? [
            [
              'ocean',
              'Linia orizontului',
              'Marea își desface scrisorile\npe treptele reci ale portului.',
              'Scrie o scrisoare de la mare către un pescar.',
            ],
            [
              'autumn',
              'Lecție de zbor',
              'O frunză învață încet\ncât de lung e drumul până jos.',
              'Descrie căderea fără cuvântul „toamnă”.',
            ],
            [
              'city',
              'Fereastra aprinsă',
              'Pe ultima stradă,\no fereastră mai ține orașul treaz.',
              'Spune povestea celui care încă nu doarme.',
            ],
          ]
        : [
            [
              'ocean',
              'Horizon',
              'The sea opens its letters\non the cold steps of the harbour.',
              'Write a letter from the sea to a fisher.',
            ],
            [
              'autumn',
              'Flight lesson',
              'A leaf learns slowly\nhow far away the ground is.',
              'Describe a falling leaf without naming the season.',
            ],
            [
              'city',
              'A lighted window',
              'At the end of the street\none window keeps the city awake.',
              'Tell the story of someone still awake.',
            ],
          ];
      return [
        l(
          'O galerie de imagini și poeme scurte. Pornește de la o imagine și scrie propria interpretare.',
          'A gallery of pictures and short poems. Pick an image and write your own interpretation.',
        ),
        '<div class="res-two">' +
          gallery
            .map(([name, t, s, q]) =>
              section(
                t,
                `<img alt="${he(t)}" loading="lazy" src="/images/poems-${name}.webp">` + verse(s) + para(q) + write,
              ),
            )
            .join('') +
          '</div>',
      ];
    }
    if (key === 'lyrics') {
      const songs = ro
        ? [
            [
              'Tramvaiul albastru',
              'Strofa 1\nȚi-am lăsat un loc la geam,\ncu orașul pe un ram.\n\nRefren\nDu-ne, tramvai albastru,\npână la ultimul astru.\n\nStrofa 2\nPe sub plopii încă verzi,\nîți fac semn să nu mă pierzi.',
            ],
            [
              'Seara în grădină',
              'Strofa 1\nPeste gardul vechi de nuc\nnorii vin și iar se duc.\n\nRefren\nLasă poarta doar puțin,\nsă aud pașii cum vin.\n\nStrofa 2\nPe o bancă, lângă tei,\nte așteaptă ochii mei.',
            ],
          ]
        : [
            [
              'Blue tram',
              'Verse 1\nI saved a window seat for you,\nthe street a thread of silver blue.\n\nChorus\nCarry us, tram, carry us far,\nover the hill to the last bright star.\n\nVerse 2\nBeyond the row of poplar trees,\nyour scarf unfurls into the breeze.',
            ],
            [
              'Garden song',
              'Verse 1\nAbove a gate of weathered pine\nthe clouds are walking in a line.\n\nChorus\nLeave it open, let me hear\nfootsteps drawing near, my dear.\n\nVerse 2\nUnderneath the linden tree\nthe empty bench keeps room for me.',
            ],
          ];
      return [
        l(
          'Două cântece originale pentru atelier. Citește strofele și încearcă o melodie diferită pentru refren.',
          'Two original workshop songs. Read the verses and try a different melody for the chorus.',
        ),
        `<label class="res-filter">${l('Caută în versuri', 'Search lyrics')}<input type="search" id="lyrics-filter" maxlength="80"></label><p role="status" id="res-status"></p>` +
          '<div class="res-two res-songs">' +
          songs.map(([n, t]) => example(n, t)).join('') +
          '</div>' +
          section(
            l('Versuri clasice pe Wikisource', 'Classic lyrics on Wikisource'),
            items([
              link(
                'https://ro.wikisource.org/wiki/R%C4%83sunet_%28Mure%C8%99anu%29',
                'Andrei Mureșanu · Răsunet ↗',
              ),
              link(
                'https://en.wikisource.org/wiki/Burns%27_Popular_Songs%2FAuld_Lang_Syne',
                'Robert Burns · Auld Lang Syne ↗',
              ),
            ]),
          ),
      ];
    }
    if (key === 'bible') {
      const gateway = (q) =>
        'https://www.biblegateway.com/passage/?search=' +
        encodeURIComponent(ro ? q.replace(/^Psalm /, 'Psalmi ') : q) +
        '&version=' +
        l('NTLR', 'KJV');
      const books = [
        ['Geneza', 'Genesis'],
        ['Exodul', 'Exodus'],
        ['Leviticul', 'Leviticus'],
        ['Numeri', 'Numbers'],
        ['Deuteronomul', 'Deuteronomy'],
        ['Iosua', 'Joshua'],
        ['Judecători', 'Judges'],
        ['Rut', 'Ruth'],
        ['1 Samuel', '1 Samuel'],
        ['2 Samuel', '2 Samuel'],
        ['1 Regi', '1 Kings'],
        ['2 Regi', '2 Kings'],
        ['1 Cronici', '1 Chronicles'],
        ['2 Cronici', '2 Chronicles'],
        ['Ezra', 'Ezra'],
        ['Neemia', 'Nehemiah'],
        ['Estera', 'Esther'],
        ['Iov', 'Job'],
        ['Psalmii', 'Psalms'],
        ['Proverbe', 'Proverbs'],
        ['Eclesiastul', 'Ecclesiastes'],
        ['Cântarea cântărilor', 'Song of Solomon'],
        ['Isaia', 'Isaiah'],
        ['Ieremia', 'Jeremiah'],
        ['Plângerile lui Ieremia', 'Lamentations'],
        ['Ezechiel', 'Ezekiel'],
        ['Daniel', 'Daniel'],
        ['Osea', 'Hosea'],
        ['Ioel', 'Joel'],
        ['Amos', 'Amos'],
        ['Obadia', 'Obadiah'],
        ['Iona', 'Jonah'],
        ['Mica', 'Micah'],
        ['Naum', 'Nahum'],
        ['Habacuc', 'Habakkuk'],
        ['Țefania', 'Zephaniah'],
        ['Hagai', 'Haggai'],
        ['Zaharia', 'Zechariah'],
        ['Maleahi', 'Malachi'],
        ['Matei', 'Matthew'],
        ['Marcu', 'Mark'],
        ['Luca', 'Luke'],
        ['Ioan', 'John'],
        ['Faptele Apostolilor', 'Acts'],
        ['Romani', 'Romans'],
        ['1 Corinteni', '1 Corinthians'],
        ['2 Corinteni', '2 Corinthians'],
        ['Galateni', 'Galatians'],
        ['Efeseni', 'Ephesians'],
        ['Filipeni', 'Philippians'],
        ['Coloseni', 'Colossians'],
        ['1 Tesaloniceni', '1 Thessalonians'],
        ['2 Tesaloniceni', '2 Thessalonians'],
        ['1 Timotei', '1 Timothy'],
        ['2 Timotei', '2 Timothy'],
        ['Tit', 'Titus'],
        ['Filimon', 'Philemon'],
        ['Evrei', 'Hebrews'],
        ['Iacov', 'James'],
        ['1 Petru', '1 Peter'],
        ['2 Petru', '2 Peter'],
        ['1 Ioan', '1 John'],
        ['2 Ioan', '2 John'],
        ['3 Ioan', '3 John'],
        ['Iuda', 'Jude'],
        ['Apocalipsa', 'Revelation'],
      ];
      const contents = (rows) =>
        '<div class="resource-links">' +
        rows.map(([n, e]) => link(gateway(e + ' 1'), l(n, e) + ' ↗')).join('') +
        '</div>';
      const readings = [
        [
          'Psalm 23',
          'Psalmul 23',
          'Psalm 23',
          'Urmărește imaginile cărării și apei. Cum se schimbă tonul când vocea trece de la povestire la adresare directă?',
          'Follow the images of path and water. How does the tone shift when narration turns to direct address?',
        ],
        [
          'Psalm 121',
          'Psalmul 121',
          'Psalm 121',
          'Găsește întrebarea de la început. Ce repetiții susțin răspunsul?',
          'Identify the opening question. Which repetitions support the answer?',
        ],
        [
          'Song of Solomon 2',
          'Cântarea cântărilor 2',
          'Song of Songs 2',
          'Identifică două imagini ale primăverii și descrie legătura lor cu vocea îndrăgostită.',
          'Find two images of spring. How do they relate to the voice of the lover?',
        ],
        [
          'Ecclesiastes 3',
          'Eclesiastul 3',
          'Ecclesiastes 3',
          'Alege două perechi de imagini opuse și imită ritmul într-o strofă proprie.',
          'Choose two pairs of contrasts. Echo their rhythm in a stanza of your own.',
        ],
      ];
      return [
        l(
          'Ghid de lectură literară. Textele biblice integrale se deschid pe Bible Gateway în traducerea NTLR.',
          'A literary reading guide. Full scripture opens on Bible Gateway in the King James Version.',
        ),
        `<div class="res-panel"><label>${l('Caută o referință biblică', 'Find a Bible passage')}<input value="Psalm 23" maxlength="80" id="bible-query" type="search"></label>
        <a class="btn" id="bible-link" href="${he(gateway('Psalm 23'))}">${l('Deschide pasajul', 'Open passage')} ↗</a></div>` +
          fold(l('Vechiul Testament', 'Old Testament'), contents(books.slice(0, 39))) +
          fold(l('Noul Testament', 'New Testament'), contents(books.slice(39))) +
          '<h2>' +
          l('Patru lecturi pentru atelier', 'Four readings for the workshop') +
          '</h2>' +
          readings.map(([q, n, e, p, a]) => panel(link(gateway(q), l(n, e) + ' ↗'), l(p, a))).join(''),
      ];
    }
    throw new Error('Resource not implemented');
  };
}
module.exports = workshop;
module.exports.lessons = lessons;
module.exports.clips = clips;
