'use strict';
// A curated bibliography of published writers. Never infer identity, background
// or life events from a member profile. Only explicitly mapped classic IDs link locally.
const bibliography = [
  ['Allen Ginsberg', 'https://www.poetryfoundation.org/poets/allen-ginsberg'],
  ['Gregory Corso', 'https://www.poetryfoundation.org/poets/gregory-corso'],
  ['Diane di Prima', 'https://www.poetryfoundation.org/poets/diane-di-prima'],
  ['Mahadevi Varma', 'https://www.penguin.co.in/book_author/mahadevi-varma/'],
  ['Harivansh Rai Bachchan', 'https://www.hindwi.org/poets/harivanshrai-bachchan/profile'],
  ['Kabir', 'https://www.poetryfoundation.org/poets/kabir'],
  ['Amrita Pritam', 'https://www.sahapedia.org/amrita-pritam-first-modern-punjabi-poet'],
  ['Shiv Kumar Batalvi', 'https://www.rekhta.org/poets/shiv-kumar-batalvi/profile'],
  ['Bulleh Shah', 'https://auqaf.punjab.gov.pk/baba-bulleh-shah'],
  ['Faiz Ahmed Faiz', 'https://poets.org/poet/faiz-ahmed-faiz'],
  ['Mirza Ghalib', 'https://www.rekhta.org/poets/mirza-ghalib/profile'],
  ['Parveen Shakir', 'https://www.rekhta.org/poets/parveen-shakir/profile'],
  ['Ada Limón', 'https://poets.org/poet/ada-limon'],
  ['Joy Harjo', 'https://poets.org/poet/joy-harjo'],
  ['Ocean Vuong', 'https://poets.org/poet/ocean-vuong'],
  ['Sylvia Plath', 'https://poets.org/book/ariel'],
  ['Anne Sexton', 'https://www.harvardsquarelibrary.org/cambridge-harvard/anne-sexton/'],
  ['Vladimir Mayakovsky', 'https://poets.org/poet/vladimir-mayakovsky'],
  ['Emma Lazarus', 'https://www.nps.gov/stli/learn/historyculture/emma-lazarus.htm'],
  ['Heinrich Heine', 'https://www.poetryfoundation.org/poets/heinrich-heine'],
  ['Paul Celan', 'https://www.poetryfoundation.org/poets/paul-celan'],
  ['Claude McKay', 'https://www.poetryfoundation.org/poets/claude-mckay'],
  ['Paul Laurence Dunbar', 'https://www.poetryfoundation.org/poets/paul-laurence-dunbar'],
  ['Frances Ellen Watkins Harper', 'https://www.poetryfoundation.org/poets/frances-ellen-watkins-harper'],
  ['Wilfred Owen', 'https://war.site.ox.ac.uk/fwwpda/poets/wilfred-owen'],
  ['John McCrae', 'https://guelphmuseums.ca/collections-research/john-mccrae/'],
  ['Rupert Brooke', 'https://warpoets.org/conflicts/great-war/rupert-brooke-1887-1915/'],
  ['Robert Frost', 'https://poets.org/poet/robert-frost'],
  ['Emily Dickinson', 'https://poets.org/poet/emily-dickinson'],
  ['W. B. Yeats', 'https://poets.org/poet/w-b-yeats'],
  ['Sara Teasdale', 'https://www.poetryfoundation.org/poets/sara-teasdale'],
  ['Elizabeth Barrett Browning', 'https://poets.org/poet/elizabeth-barrett-browning'],
  ['William Shakespeare', 'https://www.rsc.org.uk/shakespeares-sonnets'],
];
// Suggested entry points are editorial prompts, not texts copied from the sources.
const guides = [
  [
    'Howl',
    'Citește prima secvență cu voce tare. Unde te obligă fraza să iei aer?',
    'Read the opening aloud. Where does the sentence make you breathe?',
  ],
  [
    'Gasoline',
    'Alege un poem scurt. Ce schimbă o glumă în vocea celui care vorbește?',
    'Choose a short poem. What does a joke do to the speaker’s voice?',
  ],
  [
    'Revolutionary Letters',
    'Cui i-ar putea fi adresată una dintre aceste scrisori?',
    'Who might be the recipient of one of these letters?',
  ],
  [
    'Yama',
    'Urmărește felul în care un element din natură exprimă o emoție.',
    'Follow a natural detail as it comes to express an emotion.',
  ],
  [
    'Madhushala',
    'Compară două strofe și observă ce nuanță capătă refrenul a doua oară.',
    'Compare two stanzas. How does the refrain change the second time?',
  ],
  [
    'Doha',
    'Într-un cuplet, caută surpriza pe care o aduce al doilea vers.',
    'Look at a couplet. What surprise does its second line bring?',
  ],
  [
    'Ajj Aakhaan Waris Shah Nu',
    'Cum devine adresarea către un poet din trecut o mărturie despre împărțirea Punjabului?',
    'How does addressing an earlier poet become a way of bearing witness to Partition in Punjab?',
  ],
  [
    'Loona',
    'Încearcă să povestești un episod din perspectiva altui personaj.',
    'Try retelling an episode through another character’s eyes.',
  ],
  [
    'Kafi',
    'Ascultă o interpretare cântată și observă când reapare refrenul.',
    'Listen to a sung version and trace the return of its refrain.',
  ],
  [
    'Naqsh-e-Faryadi',
    'Caută o imagine care trece de la experiența personală la cea colectivă.',
    'Find an image that moves from personal experience to collective life.',
  ],
  [
    'Ghazal',
    'Citește un cuplet izolat, apoi poemul întreg. Ce sens se adaugă?',
    'Read a couplet on its own, then in the whole poem. What meaning is added?',
  ],
  [
    'Khushbu',
    'Ce amintiri poate aduce în prezent o imagine olfactivă?',
    'What memories can a scent bring into the present?',
  ],
  [
    'The Carrying',
    'Urmărește o întâlnire între un om și lumea vie din jurul său.',
    'Trace an encounter between a person and the living world around them.',
  ],
  [
    'An American Sunrise',
    'Ce urme ale istoriei rămân în locurile descrise?',
    'What traces of history remain in the places described?',
  ],
  [
    'Night Sky with Exit Wounds',
    'Cum unește o singură imagine două generații?',
    'How might a single image bring two generations together?',
  ],
  [
    'Ariel',
    'Observă cum se schimbă ritmul când versurile se scurtează.',
    'Listen for changes of rhythm as the lines grow shorter.',
  ],
  [
    'Live or Die',
    'Alege o imagine domestică și urmărește-i transformarea într-un poem.',
    'Choose a domestic image and track its transformation within a poem.',
  ],
  [
    'A Cloud in Trousers',
    'Cum se schimbă vocea atunci când se adresează mulțimii?',
    'How does the speaker’s voice change when addressing a crowd?',
  ],
  null,
  null,
  [
    'Todesfuge',
    'Urmărește repetițiile și felul în care se întretaie vocile.',
    'Follow the repetitions and listen for the interplay of voices.',
  ],
];

const local = {
  18: 'emma-lazarus',
  19: 'heinrich-heine',
  21: 'claude-mckay',
  22: 'paul-laurence-dunbar',
  23: 'frances-ellen-watkins-harper',
  24: 'wilfred-owen',
  25: 'john-mccrae',
  26: 'rupert-brooke',
  27: 'robert-frost',
  28: 'emily-dickinson',
  29: 'wb-yeats',
  30: 'sara-teasdale',
  31: 'elizabeth-barrett-browning',
  32: 'william-shakespeare',
};
const shelves = {
  beat: [
    [0, 1, 2],
    'Citește versul cu voce tare. Urmărește cum ritmul conversației schimbă lungimea rândurilor și locul pauzelor.',
    'Read aloud. Notice how conversational rhythms change line length and the placement of pauses.',
  ],
  hindi: [
    [3, 4, 5],
    'Descoperă de la cupletele lui Kabir până la lirica modernă în hindi. Ascultă felul în care revine o imagine.',
    'Explore the path from Kabir’s couplets to modern Hindi verse. Listen for an image returning.',
  ],
  punjabi: [
    [6, 7, 8],
    'Trei voci ale poeziei în punjabi. Urmărește felul în care dorul și despărțirea capătă o voce personală sau colectivă.',
    'Three voices in Punjabi poetry. Trace how longing and separation become personal or collective.',
  ],
  urdu: [
    [9, 10, 11],
    'Într-un gazel, fiecare cuplet își poate spune propria poveste. Caută legătura dintre refren și sens în poezia urdu.',
    'A ghazal couplet can tell a story of its own. Look for connections between refrain and meaning in Urdu poetry.',
  ],
  living: [
    [12, 13, 14],
    'Trei voci contemporane. Compară locul pe care îl ocupă natura, memoria și familia în scrisul lor.',
    'Three contemporary voices. Compare the place of nature, memory and family in their writing.',
  ],
  remembrance: [
    [15, 16, 17],
    'Aceste portrete literare ale unor poeți care au murit prin suicid se concentrează pe opera lor. Unele biografii abordează teme sensibile.',
    'These literary portraits of poets who died by suicide focus on their work. Some biographies discuss sensitive themes.',
  ],
  jewish: [
    [18, 19, 20],
    'Trei destine literare din tradiții de limbă engleză și germană. Observă cum se schimbă sensul cuvântului „acasă”.',
    'Three writers from English and German literary traditions. Consider how the meaning of home changes in their work.',
  ],
  'african-american': [
    [23, 22, 21],
    'Urmărește istoria poeziei afro-americane prin trei autori și citește operele lor în biblioteca POETIO.',
    'Explore African American poetry through three writers and read their work in the POETIO library.',
  ],
  modern: [
    [27, 29, 21],
    'Încearcă trei intrări în poezia modernă în limba engleză, de la peisaj la tensiunea vieții urbane.',
    'Three ways into modern poetry in English, from rural landscapes to the tensions of city life.',
  ],
  war: [
    [24, 25, 26],
    'Poeți ai Primului Război Mondial. Compară mărturia, doliul și idealurile din versurile lor.',
    'Poets of the First World War. Compare testimony, grief and ideals in their verse.',
  ],
};
module.exports = ({ qa, he }) =>
  function reading(key, ro, ui) {
    const { link, l, items, section } = ui;
    const eligible = 'u.banned=0 AND u.hide_dir=0';
    const classical = eligible + ' AND u.famous=1';
    const actual = 'u.username IS NOT NULL AND u.famous=0';
    const author = (u) => link('/poet/' + encodeURIComponent(u.slug), u.pen_name);
    const title = (p) =>
      link('/poem/' + encodeURIComponent(p.slug), p.title) + ' <small>' + he(p.lang.toUpperCase()) + '</small>';
    const works = (a) => items(a.map((p) => title(p)));
    if (Object.hasOwn(shelves, key)) {
      const [ids, intro, introEn] = shelves[key];
      const cards = ids.map((i) => {
        const [name, url] = bibliography[i];
        const guide = guides[i];
        const prompt = guide ? '<p><b>' + he(guide[0]) + '</b> · ' + he(guide[ro ? 1 : 2]) + '</p>' : '';
        const slug = local[i];
        const u =
          slug &&
          qa(`SELECT u.slug,u.pen_name,u.bio,u.bio_ro FROM users u WHERE ${classical} AND u.slug=?`, slug)[0];
        const poems = u
          ? qa(
              `SELECT p.slug,p.lang,p.title FROM poems p JOIN users u ON p.user_id=u.id WHERE ${classical} AND u.slug=? ORDER BY p.lang=? DESC,p.title LIMIT 3`,
              slug,
              ro ? 'ro' : 'en',
            )
          : [];
        return section(
          he(name),
          `${u ? '<p>' + he((ro ? u.bio_ro : u.bio) || u.bio) + '</p>' + works(poems) : prompt}
        <p class="res-by">${u ? author(u) + ' · ' : ''}${link(url, l('Sursă și lecturi', 'Source and reading') + ' ↗')} · ${he(new URL(url).hostname.replace(/^www\./, ''))}</p>`,
        );
      });
      const extra =
        key === 'african-american'
          ? link(
              '/resources/african-american-poems',
              l('Toate poeziile din selecție', 'All poems in this collection'),
            )
          : '';
      return [ro ? intro : introEn, extra + cards.join('')];
    }
    if (key === 'love' || key === 'african-american-poems') {
      const love = key === 'love';
      const rows = qa(
        `SELECT u.slug AS poet,u.pen_name,p.slug,p.title,p.lang FROM poems p
      JOIN users u ON u.id=p.user_id WHERE ${classical} AND ${love ? "p.category='Love'" : "u.slug IN ('claude-mckay','frances-ellen-watkins-harper','paul-laurence-dunbar')"}
      ORDER BY u.pen_name,p.lang=? DESC,p.title`,
        ro ? 'ro' : 'en',
      );
      const groups = Object.groupBy(rows, (p) => p.poet);
      const desc = love
        ? l(
            'Descoperă autorii prin poeziile de dragoste din bibliotecă. Alege un titlu pentru a citi textul integral.',
            'Discover the writers behind the love poems in our library. Pick a title to read the full text.',
          )
        : l(
            'De la vocea publică la confesiune, citește aceste poezii în original și descoperă profilul fiecărui autor.',
            'Read these poems in the original, from public address to personal reflection. Follow a poet’s name to their profile.',
          );
      return [
        desc,
        Object.entries(groups)
          .map(([slug, poems]) => section(author({ slug, pen_name: poems[0].pen_name }), works(poems)))
          .join(''),
      ];
    }
    if (key === 'new-poets' || key === 'top-classics') {
      const fresh = key === 'new-poets';
      const desc = fresh
        ? l(
            'Membri înscriși în ultimele 30 de zile care au publicat poezii. Ordonăm după aprecierile altor membri, apoi după numărul de poezii și data înscrierii.',
            'Members who joined in the last 30 days and published poems. Ranked by likes from other members, then by poem count and sign-up date.',
          )
        : l(
            'Primele 100 de opere clasice după aprecierile membrilor. La egalitate folosim citirile, apoi titlul. Textele sunt disponibile în limba indicată.',
            'The top 100 classics by member likes. Ties are resolved by views, then title. The language is shown next to each work.',
          );
      const likes = `(SELECT count(*) FROM likes l JOIN users v ON l.user_id=v.id WHERE l.poem_id=p.id
      AND v.id<>p.user_id AND v.banned=0 AND v.famous=0 AND v.username IS NOT NULL)`;
      const rows = fresh
        ? qa(`SELECT u.slug,u.pen_name,count(*) AS poems,sum(${likes}) AS n FROM users u
      JOIN poems p ON p.user_id=u.id WHERE ${eligible} AND ${actual}
      AND u.created_at BETWEEN datetime('now','-30 days') AND datetime('now')
      GROUP BY u.id ORDER BY n DESC,poems DESC,u.created_at DESC,u.id LIMIT 100`)
        : qa(`SELECT p.slug,p.title,p.lang,p.views,u.slug AS poet,u.pen_name,${likes} AS n
        FROM poems p JOIN users u ON u.id=p.user_id WHERE ${classical}
        ORDER BY n DESC,p.views DESC,p.title COLLATE NOCASE,p.id LIMIT 100`);
      const list = rows.map(
        (
          row,
        ) => `<li><div>${fresh ? author(row) : title(row) + ' · ' + author({ slug: row.poet, pen_name: row.pen_name })}
      <small>${l('Aprecieri', 'Likes')} · ${row.n} &nbsp; ${fresh ? l('Poezii', 'Poems') + ' · ' + row.poems : l('Citiri', 'Views') + ' · ' + row.views}</small></div></li>`,
      );
      return [
        desc,
        list.length
          ? '<ol class="res-rank">' + list.join('') + '</ol>'
          : '<p>' +
            l('Nu există încă rezultate în această perioadă.', 'No results in this period yet.') +
            ' ' +
            link('/poets', l('Descoperă poeți', 'Explore poets')) +
            '</p>',
      ];
    }
  };
