'use strict';
// Each note is an editorial reading of a specific poem. Do not generate notes for member poems.
const readings = {
  'dickinson-im-nobody': [
    [
      'Două persoane își împărtășesc bucuria de a rămâne anonime. Întrebarea adresată la început îl face pe cititor complice.',
      'Two people share the pleasure of being unknown. The opening question invites the reader into their confidence.',
    ],
    [
      'Broasca își repetă numele într-o mlaștină. În această mică scenă comică, publicul admirativ nu răspunde niciodată. Vizibilitatea riscă să devină un monolog.',
      'A frog announces its name to a bog. In this comic scene the admiring audience never answers. Public attention can turn into a monologue.',
    ],
    [
      'Prima strofă trece repede de la întrebare la avertisment. În a doua, exclamațiile și comparația prelungită încetinesc vocea, ca și cum ar imita recitalul broaștei.',
      'The first stanza hurries from question to warning. In the second, exclamations and an extended comparison slow the voice as if imitating the frog’s recital.',
    ],
    [
      'Într-o epocă în care publicarea făcea un nume vizibil, Dickinson a împărtășit multe poeme prin scrisori. Dialogul intim din prima strofă se poate citi și ca o formă de circulație a poeziei.',
      'In an age when print made a name public, Dickinson shared many poems in letters. The intimate exchange in the first stanza suggests another way poetry circulates.',
    ],
    [
      'Cine ascultă mai atent, cititorul căruia i se vorbește în șoaptă sau mlaștina care admiră broasca?',
      'Who listens more closely, the reader addressed in confidence or the bog admiring the frog?',
    ],
  ],
  'hope-is-the-thing-with-feathers': [
    [
      'Speranța capătă un corp mic și viu. Pasărea cântă și atunci când omul nu găsește cuvinte.',
      'Hope takes on a small living body. The bird sings even when language fails.',
    ],
    [
      'Furtuna scoate în relief cântecul. Ultima firimitură, un gest minim de hrană, pune în lumină generozitatea păsării.',
      'The storm makes the song stand out. A crumb, the smallest offering of food, measures the bird’s generosity.',
    ],
    [
      'Definiția de la început lasă treptat loc mărturiei personale. Pauzele întrerup fraza în timp ce cântecul descris continuă.',
      'The opening definition gradually gives way to personal testimony. Pauses interrupt the sentence while the song it describes continues.',
    ],
    [
      'Cele trei catrene folosesc alternanțe de versuri lungi și scurte care amintesc de imnurile cântate.',
      'The three quatrains alternate longer and shorter lines in a pattern reminiscent of a sung hymn.',
    ],
    [
      'Cum schimbă ultima strofă sensul verbului a cere?',
      'How does the final stanza change what it means to ask?',
    ],
  ],
  'matsuo-basho-haiku': [
    [
      'O singură mișcare schimbă felul în care ascultăm un loc vechi.',
      'One movement changes how we listen to an old place.',
    ],
    [
      'Iazul rămâne în cadru. Saltul broaștei ne mută atenția de la ce vedem la ce auzim.',
      'The pond stays in view. The leap redirects attention from what we see to what we hear.',
    ],
    [
      'Pauza de după imaginea iazului lasă cititorului timp să își imagineze tăcerea dinaintea saltului.',
      'The break after the pond gives the reader time to imagine the silence before the leap.',
    ],
    [
      'În tradiția japoneză a haikuului, broasca poate indica primăvara. Anotimpul intră în scenă printr-un animal.',
      'In Japanese haiku a frog can suggest spring. A season enters the scene through an animal.',
    ],
    [
      'Ce s-ar schimba dacă poemul ar începe cu sunetul apei?',
      'What would change if the poem began with the sound of water?',
    ],
  ],
  'catullus-epigram': [
    [
      'Cele două sentimente opuse coexistă în aceeași voce.',
      'Two opposing feelings coexist in a single voice.',
    ],
    [
      'În final, contradicția abstractă devine durere fizică.',
      'The abstract contradiction turns into physical pain at the end.',
    ],
    [
      'Întrebarea ocupă primul vers. Răspunsul din al doilea schimbă direcția de la acțiune la ceea ce i se întâmplă vorbitorului.',
      'The first line poses a question. The reply shifts from what the speaker does to what happens to him.',
    ],
    [
      'În originalul latin, distihul se deschide cu două verbe scurte și se încheie cu unul care exprimă suferința.',
      'In the Latin original the couplet opens with two short verbs and closes with one expressing pain.',
    ],
    [
      'Ce știe vorbitorul despre sine după ce admite că nu are o explicație?',
      'What does the speaker know about himself after admitting he has no explanation?',
    ],
  ],
  'edward-lear-limerick': [
    [
      'O teamă ridicolă se adeverește până la ultima pasăre.',
      'An absurd fear comes true down to the last bird.',
    ],
    [
      'Barba devine o casă comună. Enumerarea exactă dă credibilitate unei imagini imposibile.',
      'The beard becomes a shared home. A precise inventory makes the impossible picture sound credible.',
    ],
    [
      'Cele două versuri scurte grăbesc numărătoarea. Ultimul revine la imaginea din primul.',
      'The two short lines speed up the count. The last line returns to the opening image.',
    ],
    [
      'Forma engleză de limerick alternează două familii de rime, AABBA. Traducerea liberă mută accentele.',
      'The English limerick alternates two rhyme families, AABBA. The free translation shifts the stresses.',
    ],
    [
      'De ce e comic faptul că omul părea să se aștepte tocmai la această întâmplare?',
      'Why is it funny that the man seems to have expected exactly this event?',
    ],
  ],
  'the-new-colossus-lazarus': [
    [
      'Poemul imaginează cum ar putea o statuie întâmpina călătorii obosiți.',
      'The poem imagines how a statue might welcome weary travelers.',
    ],
    [
      'Torța devine o lumină lăsată aprinsă la intrarea într-o casă. Imaginea ușii schimbă scara portului.',
      'The torch becomes a light left on at a threshold. The doorway changes the scale of the harbor.',
    ],
    [
      'După descrierea statuii, o voce preia poemul și se adresează direct lumii de dincolo de ocean.',
      'After the description of the statue a voice takes over, addressing the world across the ocean.',
    ],
    [
      'Sonetul a fost scris pentru strângerea de fonduri destinată piedestalului Statuii Libertății.',
      'The sonnet was written to raise funds for the pedestal of the Statue of Liberty.',
    ],
    [
      'Cui i se adresează vocea statuii și cine este invitat să intre?',
      'Whom does the statue address and who is invited inside?',
    ],
  ],
};
const labels = [
  ['Tema', 'Theme'],
  ['Imagini și simboluri', 'Imagery and symbols'],
  ['Voce și ritm', 'Voice and rhythm'],
  ['Context', 'Context'],
  ['Întrebare de lectură', 'Reading question'],
];
function render(slug, ro, h) {
  if (!Object.hasOwn(readings, slug)) return '';
  const lang = ro ? 0 : 1;
  return `<section id="analysis" class="pt-analysis" lang="${ro ? 'ro' : 'en'}"><h2>${ro ? 'Analiză literară' : 'Literary analysis'}</h2>${readings[slug].map((p, i) => `<h3>${labels[i][lang]}</h3><p>${h(p[lang])}</p>`).join('')}<a href="/poetry/analyses">${ro ? 'Alte analize' : 'More readings'} →</a></section>`;
}
module.exports = { readings, render };
