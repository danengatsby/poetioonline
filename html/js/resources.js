/* Shared inventory used by SSR, the site directory and the resource pages. */
(function (out) {
  'use strict';
  const groups = [
    [
      'school',
      'În clasă și în atelier',
      'Classroom & workshop',
      [
        ['teachers', 'Resurse pentru profesori', 'Teaching resources'],
        ['grammar', 'Gramatică și limbă', 'Grammar and language'],
        ['new-forms', 'Forme poetice noi', 'New poetic forms'],
        ['publishing', 'Publicare și edituri', 'Publishing and presses'],
        ['videos', 'Videoclipuri despre poezie', 'Poetry videos'],
        ['art', 'Artă inspirată din poezie', 'Poetry-inspired art'],
        ['lyrics', 'Versuri de cântece', 'Song lyrics'],
        ['bible', 'Biblia în poezie', 'Bible and poetry'],
      ],
    ],
    [
      'writing',
      'Unelte și vocabular',
      'Writing and vocabulary',
      [
        ['anagrams', 'Anagrame', 'Anagrams'],
        ['cliche-finder', 'Detectarea clișeelor', 'Cliché finder'],
        ['cliches', 'Lista clișeelor poetice', 'Poetry clichés'],
        ['frequent-words', 'Cuvinte frecvente', 'Common words'],
        ['grammar-check', 'Verificare gramaticală', 'Grammar check'],
        ['spelling', 'Verificare ortografică', 'Spell check'],
        ['similarity', 'Verificarea plagiatului', 'Plagiarism check'],
        ['homonyms', 'Omonime', 'Homonyms'],
        ['homophones', 'Omofone', 'Homophones'],
        ['love-poem', 'Generator de poezii de dragoste', 'Love poem generator'],
        ['cards', 'Creator de felicitări', 'Greeting card maker'],
      ],
    ],
    [
      'reading',
      'Poezii, poeți și curente',
      'Poems, poets and movements',
      [
        ['new-poets', 'Cei mai buni poeți noi', 'Best new poets'],
        ['top-classics', 'Top 100 de poezii celebre', 'Top 100 famous poems'],
        ['african-american-poems', 'Poezii celebre afro-americane', 'Famous African American poems'],
        ['african-american', 'Poeți afro-americani', 'African American poets'],
        ['living', 'Poeți contemporani în viață', 'Living contemporary poets'],
        ['beat', 'Poeții generației Beat', 'Beat poets'],
        ['hindi', 'Poeți de limbă hindi', 'Hindi poets'],
        ['jewish', 'Poeți evrei', 'Jewish poets'],
        ['love', 'Poeți care scriu despre dragoste', 'Love poets'],
        ['modern', 'Poeți moderni', 'Modern poets'],
        ['punjabi', 'Poeți de limbă punjabi', 'Punjabi poets'],
        ['remembrance', 'Poeți care au murit prin suicid', 'Poets who died by suicide'],
        ['urdu', 'Poeți de limbă urdu', 'Urdu poets'],
        ['war', 'Poeți de război', 'War poets'],
      ],
    ],
    [
      'site',
      'Pe platformă',
      'On the site',
      [
        ['features', 'Noutăți și funcții planificate', 'New and planned features'],
        ['store', 'Magazinul POETIO', 'POETIO shop'],
        ['faq', 'Întrebări frecvente', 'Frequently asked questions'],
        ['advertising', 'Publicitate și parteneriate', 'Advertising and partnerships'],
      ],
    ],
  ];
  out.resources = {
    groups,
    items: groups.flatMap((g) => g[3]),
    links: (ro, group) =>
      groups
        .filter((g) => !group || g[0] === group)
        .flatMap((g) => g[3].map((row) => ['/resources/' + row[0], row[ro ? 1 : 2]])),
  };
})(typeof module === 'object' && module.exports ? module.exports : window.PN);
