'use strict';
// Insert only. Readers can compare the two new translations to the Japanese originals.
module.exports = ({ q1, run, additional = false }) => {
  const authors = additional
    ? [
        [
          'edward-lear',
          'Edward Lear',
          '1812–1888',
          'England',
          'English poet and illustrator.',
          'Poet și ilustrator englez.',
          'Limerick',
          'Humor',
          'There Was an Old Man with a Beard',
          'There was an Old Man with a beard,\nWho said, “It is just as I feared!—\nTwo Owls and a Hen,\nFour Larks and a Wren,\nHave all built their nests in my beard!”',
          'Bătrânul cu barbă',
          'Un bătrân cu o barbă stufoasă\nSpuse trist „Ce pățanie groasă!\nDouă bufnițe, o găină,\nPatru ciocârlii și-o pitulice vecină\nȘi-au făcut în barba mea casă!”',
          'https://www.poetryfoundation.org/poems/45755/there-was-an-old-man-with-a-beard',
          '',
        ],
        [
          'catullus',
          'Gaius Valerius Catullus',
          'c. 84–54 BCE',
          'Italy',
          'Latin poet of the late Roman Republic. In his short poems, the speaking voice can change from tenderness to anger in a single line.',
          'Poet latin din perioada târzie a Republicii Romane. În poemele lui scurte, vocea poate trece de la tandrețe la furie în același vers.',
          'Epigram',
          'Love',
          'Poem 85 · Odi et amo',
          'I hate and I love. Perhaps you ask me why I do this.\nI do not know. I feel it happening, and it tears me apart.',
          'Poemul 85 · Odi et amo',
          'Urăsc și iubesc. Poate mă întrebi de ce o fac.\nNu știu. Simt doar că se întâmplă și mă sfâșie.',
          'https://beta.perseus.tufts.edu/urn%3Acts%3AlatinLit%3Aphi0472.phi001.perseus-eng3%3A85/',
          'Odi et amo. Quare id faciam fortasse requiris.\nNescio, sed fieri sentio et excrucior.',
        ],
      ]
    : [
        [
          'matsuo-basho',
          'Matsuo Bashō',
          '1644–1694',
          'Japan',
          'A travelling Japanese poet, Bashō brought a keen ear for everyday sounds to the opening verse of linked poetry.',
          'Poet călător japonez, Bashō a surprins sunetele vieții de zi cu zi în versurile de deschidere ale poemelor înlănțuite.',
          'Haiku',
          'Nature',
          'The old pond',
          'An old pond —\na frog leaps in.\nThe sound of water.',
          'Iazul vechi',
          'Un iaz vechi —\no broască sare în el.\nSunetul apei.',
          'https://ja.wikisource.org/wiki/芭蕉俳句全集',
          '古池や 蛙飛び込む 水の音',
        ],
        [
          'kobayashi-issa',
          'Kobayashi Issa',
          '1763–1828',
          'Japan',
          'Issa wrote about fragile creatures and small domestic encounters. His address to a snail brings Mount Fuji down to the scale of a garden.',
          'Issa a scris despre făpturi fragile și întâmplări mărunte. Adresându-se unui melc, aduce muntele Fuji la scara unei grădini.',
          'Haiku',
          'Nature',
          'Snail',
          'Little snail,\nclimb slowly, slowly up\nMount Fuji.',
          'Melcul',
          'Melcule,\nurcă încet, încet\npe muntele Fuji.',
          'https://www.carlsensei.com/classical/index.php/text/view/167',
          '蝸牛 そろそろ登れ 富士の山',
        ],
        [
          'adelaide-crapsey',
          'Adelaide Crapsey',
          '1878–1914',
          'United States',
          'An American poet who developed the five-line American cinquain. Her November scene opens with a sound before revealing its source.',
          'Poetă americană care a dezvoltat varianta americană a formei cinquain. În tabloul ei de noiembrie auzim întâi sunetul și abia apoi îi aflăm sursa.',
          'Cinquain',
          'Nature',
          'November Night',
          'Listen …\nWith faint dry sound,\nLike steps of passing ghosts,\nThe leaves, frost-crisp’d, break from the trees\nAnd fall.',
          'Noapte de noiembrie',
          'Ascultă …\nUn foșnet sec, abia auzit,\nCa pașii unor umbre în trecere,\nFrunzele, asprite de ger, se desprind din copaci\nȘi cad.',
          'https://poets.org/poem/november-night',
          '',
        ],
      ];
  for (const [
    slug,
    name,
    years,
    country,
    bio,
    ro,
    form,
    category,
    title,
    body,
    translated,
    verses,
    url,
    original,
  ] of authors) {
    const author = q1('SELECT id,famous FROM users WHERE slug=?', slug);
    if (author && !author.famous) throw Error('Reserved classic poet path unavailable');
    const uid =
      author?.id ||
      run(
        `INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`,
        slug,
        name,
        years,
        country,
        bio,
        ro,
      ).lastInsertRowid;
    const note = original
      ? original + '\nTraduceri libere / Free translations · POETIO'
      : 'Traducere în română / Romanian translation · POETIO';
    const id = run(
      `INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,notes,created_at)
      VALUES(?,?,?,?,'en',?,?,?,?,?,'2020-01-01 12:00:00')`,
      slug + '-' + form.toLowerCase(),
      uid,
      title,
      body,
      category,
      form,
      new URL(url).href,
      body.split('\n').length,
      note,
    ).lastInsertRowid;
    run(
      "INSERT INTO poem_translations(poem_id,lang,title,body,lines) VALUES(?,'ro',?,?,?)",
      id,
      translated,
      verses,
      verses.split('\n').length,
    );
  }
};
