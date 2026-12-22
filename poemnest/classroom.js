'use strict';
// Each item has parallel prompts and choices, followed by a zero-based key and an explanation.
const sets = [
  [
    '1-4',
    'I–IV',
    '1–4',
    ['Sunetele ploii', 'Rain sounds'],
    [
      [
        'Ce cuvânt rimează cu „nor”?',
        'Which word rhymes with “rain”?',
        'cer|dor|foc',
        'sky|train|sun',
        1,
        'Nor și dor au același sunet final.',
        'Rain and train share an ending sound.',
      ],
      [
        'Câte silabe are „ploaie”?',
        'How many syllables are in “rainy”?',
        '1|2|3',
        '1|2|3',
        1,
        'Rostește rar cuvântul în două părți, ploa-ie.',
        'Say rain-y slowly in two beats.',
      ],
      [
        'Care vers te ajută să auzi ploaia?',
        'Which line helps you hear rain?',
        'Pic, pic pe geam|Cerul e gri|Un nor rotund',
        'Tap, tap on the glass|The sky is grey|A round cloud',
        0,
        'Repetiția imită sunetul picăturilor.',
        'The repeated sound imitates raindrops.',
      ],
      [
        'Care imagine dă unui obiect o însușire omenească?',
        'Which image gives an object a human trait?',
        'Umbrela albastră|Apa rece|Umbrela zâmbește',
        'A blue umbrella|Cold water|The umbrella smiles',
        2,
        'Zâmbetul umbrelei este o personificare.',
        'The smile personifies the umbrella.',
      ],
      [
        'Cum numim un rând dintr-o poezie?',
        'What is one row of a poem called?',
        'Vers|Strofă|Titlu',
        'Line|Stanza|Title',
        0,
        'O strofă poate cuprinde mai multe versuri.',
        'Several lines can form a stanza.',
      ],
    ],
  ],
  [
    '5-8',
    'V–VIII',
    '5–8',
    ['Imagini și ritm', 'Imagery and rhythm'],
    [
      [
        'Ce procedeu apare în „luna ca un ban”?',
        'Which device appears in “the moon like a coin”?',
        'Metaforă|Comparație|Aliterație',
        'Metaphor|Simile|Alliteration',
        1,
        'Cuvântul „ca” exprimă asemănarea.',
        'The word “like” makes the comparison explicit.',
      ],
      [
        'Ce schemă au finalurile dor, mare, nor, zare?',
        'What pattern do light, sea, night, tree form?',
        'AABB|ABBA|ABAB',
        'AABB|ABBA|ABAB',
        2,
        'Rimează primul cu al treilea și al doilea cu al patrulea.',
        'Lines one and three rhyme, as do two and four.',
      ],
      [
        'Cum se numește o strofă de patru versuri?',
        'What is a four-line stanza called?',
        'Catren|Distih|Terțină',
        'Quatrain|Couplet|Tercet',
        0,
        'Catrenul are patru versuri.',
        'A quatrain has four lines.',
      ],
      [
        'În „vântul vâjâie prin vii”, ce sunet inițial se repetă?',
        'Which initial sound repeats in “wild winds whistle”?',
        'f|v|s',
        'f|w|s',
        1,
        'Repetiția consoanei la început de cuvânt este aliterație.',
        'The repeated initial consonant creates alliteration.',
      ],
      [
        'Ce imagine este tactilă?',
        'Which image evokes touch?',
        'Ecou îndepărtat|Abur alb|Scoarță aspră',
        'Distant echo|White mist|Rough bark',
        2,
        'Asprimea se simte prin atingere.',
        'Roughness is felt by touch.',
      ],
    ],
  ],
  [
    '9-12',
    'IX–XII',
    '9–12',
    ['Lectură atentă', 'Close reading'],
    [
      [
        'Ce relație există între ură și iubire în poemul 85 al lui Catul?',
        'How do hatred and love relate in Catullus 85?',
        'Se exclud|Coexistă|Se succed cronologic',
        'They exclude each other|They coexist|One follows the other',
        1,
        'Ambele verbe sunt la prezent și au același subiect.',
        'Both verbs are in the present and share a subject.',
      ],
      [
        'Ce numește eul liric?',
        'What does the lyric speaker refer to?',
        'Vocea construită de text|Cititorul ideal|Editorul',
        'The voice created in the text|The ideal reader|The editor',
        0,
        'Vocea textului poate diferi de persoana biografică.',
        'The textual voice may differ from the biographical author.',
      ],
      [
        'Ce este ingambamentul?',
        'What is enjambment?',
        'O rimă interioară|O strofă scurtă|Continuarea sintaxei peste capătul versului',
        'Internal rhyme|A short stanza|Syntax continuing over a line break',
        2,
        'Fraza continuă în versul următor fără pauză sintactică majoră.',
        'The sentence continues across the line break.',
      ],
      [
        'În sonet, ce este volta?',
        'What is a volta in a sonnet?',
        'O schimbare de perspectivă|O silabă accentuată|Repetarea titlului',
        'A turn in thought|A stressed syllable|Repeating the title',
        0,
        'Volta schimbă direcția ideii sau a emoției.',
        'The turn redirects the thought or emotion.',
      ],
      [
        'Ce susține o interpretare literară?',
        'What supports a literary interpretation?',
        'Numărul cititorilor|Un detaliu textual explicat|Doar titlul',
        'The number of readers|An explained textual detail|The title alone',
        1,
        'Argumentul leagă un detaliu observabil de sensul propus.',
        'An argument connects evidence to the proposed meaning.',
      ],
    ],
  ],
];
const topics = require('./assessments');
module.exports = ({ L, h, q }) => {
  const selected = topics.find((x) => x[0] === q.get('level'));
  const [key, ro, en, title, items] = selected
    ? [selected[0], '10 întrebări', '10 questions', selected.slice(1, 3), selected[5]]
    : sets.find((s) => s[0] === q.get('level')) || sets[0];
  return (
    '<nav class="res-nav">' +
    sets
      .map(
        ([id, r, e]) =>
          `<a href="/poetry/tests?level=${id}" ${id === key ? 'aria-current="page"' : ''}>${L('Clasele ' + r, 'Grades ' + e)}</a>`,
      )
      .join('') +
    `</nav><nav class="res-nav">${topics.map(([id, r, e]) => `<a href="/poetry/tests?level=${id}" ${id === key ? 'aria-current="page"' : ''}>${L(r, e)}</a>`).join('')}</nav>
 ${selected ? `<aside class="lesson-brief"><h2>${L('Atelier · 30 min', 'Workshop · 30 min')}</h2><p>${h(L(selected[3], selected[4]))}</p></aside>` : ''}
 <div class="pt-actions"><button data-print="paper">${L('Tipărește testul', 'Print test')}</button><button class="btn-ghost" data-print="key">${L('Tipărește baremul', 'Print key')}</button></div>
 <form id="assessment" class="pt-exam"><h2>${L(...title)} · ${L(ro, en)}</h2>
 <p class="pt-print">${L('Nume', 'Name')} ____________________ &nbsp; ${L('Data', 'Date')} __________</p>
 ${items
   .map(
     (
       [a, b, c, d, correct, r, e],
       i,
     ) => `<fieldset data-answer="${correct}"><legend>${i + 1}. ${h(L(a, b))}</legend>
 ${L(c, d)
   .split('|')
   .map(
     (answer, n) =>
       `<label><input type="radio" name="q${i}" value="${n}" required> ${String.fromCharCode(65 + n)}. ${h(answer)}</label>`,
   )
   .join('')}
 <p hidden>${L('Răspuns', 'Answer')} ${String.fromCharCode(65 + correct)}. ${h(L(r, e))}</p></fieldset>`,
   )
   .join('')}
 <div class="pt-actions"><button>${L('Verifică răspunsurile', 'Check answers')}</button><button type="reset" class="btn-ghost">${L('Încearcă din nou', 'Try again')}</button><output aria-live="polite"></output></div></form>`
  );
};
