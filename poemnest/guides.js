'use strict';
module.exports = ({ k, L, panel, paragraph, line, nav, area, input, select, anchor }) => {
  let desc = '',
    body = '';
  const button = (key, label) => `<button type="button" class="btn" data-tool="${key}">${label}</button>`;
  const writing = area('text', L('Textul tău', 'Your text'), 100000);
  if (k === 'counter') {
    desc = L(
      'Lipește textul sau scrie aici. Calculele se fac în browser. Spațiile și trecerile la rând sunt incluse în numărul total de caractere.',
      'Type or paste text. Counting runs in your browser. The total character count includes spaces and line breaks.',
    );
    body =
      writing +
      '<output id="pt-count" aria-live="polite"></output>' +
      button('clear', L('Șterge textul', 'Clear text'));
  } else if (k === 'words') {
    desc = L(
      'Alege o temă, câte cuvinte dorești și, opțional, prima literă. Vei obține cuvinte diferite la fiecare extragere, în limita listei.',
      'Choose a theme, number of words and optional initial letter. Each draw uses distinct words from the available list.',
    );
    body =
      select('theme', L('Temă', 'Theme'), [
        ['', L('Toate', 'All')],
        ['nature', L('Natură', 'Nature')],
        ['city', L('Oraș', 'City')],
        ['feeling', L('Stări', 'Feelings')],
      ]) +
      input('amount', L('Număr de cuvinte', 'Number of words'), 2, 6, 'type="number" min="1" max="30"') +
      input('initial', L('Începe cu', 'Starts with'), 1, '', '') +
      input(
        'letters',
        L('Număr minim de litere', 'Minimum letters'),
        2,
        1,
        'type="number" min="1" max="25"',
      ) +
      input(
        'syllables',
        L('Silabe estimate (opțional)', 'Estimated syllables (optional)'),
        1,
        '',
        'type="number" min="1" max="9"',
      ) +
      select('part', L('Parte de vorbire', 'Part of speech'), [
        ['', L('Toate', 'All')],
        ['noun', L('Substantiv', 'Noun')],
        ['verb', L('Verb', 'Verb')],
        ['adj', L('Adjectiv', 'Adjective')],
      ]) +
      button('draw', L('Generează', 'Generate')) +
      button('download', L('Descarcă TXT', 'Download TXT')) +
      '<output id="pt-words" aria-live="polite"></output>';
  } else if (k === 'studio') {
    desc = L(
      'Transformă un poem scurt într-o caligramă. Versurile se așază în formă de romb, clepsidră sau val. Descarcă imaginea pe dispozitiv.',
      'Turn a short poem into a calligram. The lines take the shape of a diamond, hourglass or wave. Download the image to your device.',
    );
    body =
      area(
        'text',
        L('Cuvinte', 'Words'),
        350,
        L(
          'Luna se ridică peste oraș, ferestrele păstrează o clipă de lumină.',
          'Above the city the moon rises, windows hold a moment of light.',
        ),
      ) +
      select('shape', L('Formă', 'Shape'), [
        ['diamond', L('Romb', 'Diamond')],
        ['hourglass', L('Clepsidră', 'Hourglass')],
        ['wave', L('Val', 'Wave')],
        ['free', L('Desen și cuvinte mobile', 'Drawing and movable words')],
      ]) +
      line(L('Cerneală', 'Ink'), '<input name="ink" type="color" value="#193c67">') +
      '<canvas width="1000" height="1000" id="pt-image" aria-label="' +
      L('Caligramă', 'Calligram') +
      '"></canvas>' +
      '<div id="free-tools" hidden><p>' +
      L(
        'Mută cuvintele direct pe pânză. În modul desen poți adăuga linii cu degetul sau cu mouse-ul. Schimbarea textului reașază cuvintele.',
        'Drag words on the canvas. Switch to drawing to add lines with a finger or mouse. Editing the text resets word positions.',
      ) +
      '</p>' +
      button('mode', L('Desenează', 'Draw')) +
      button('undo', L('Anulează linia', 'Undo stroke')) +
      button('clear', L('Șterge desenul', 'Clear drawing')) +
      '</div>' +
      button('save', L('Descarcă PNG', 'Download PNG')) +
      nav([['/resources/cards', L('Felicitări', 'Cards')]]);
  } else if (k === 'search' || k === 'hangman') {
    desc =
      k === 'search'
        ? L(
            'Găsește cele cinci cuvinte. Alege prima și ultima literă, pe orizontală, verticală sau diagonală.',
            'Find five words. Pick the first and last letters horizontally, vertically or diagonally.',
          )
        : L(
            'Ghicește cuvântul literă cu literă. Ai șase încercări greșite.',
            'Guess the word one letter at a time. You have six misses.',
          );
    body =
      '<div id="pt-puzzle"><p aria-live="polite"></p><div id="pt-board"></div><output aria-live="polite"></output></div>' +
      button('restart', L('Joc nou', 'New game'));
  } else if (k === 'writing') {
    desc = L(
      'De la o observație la o poezie revizuită. Încearcă exercițiile în ordine, cu aceeași imagine.',
      'Move from observation to a revised poem. Try the steps in order, keeping the same image.',
    );
    const steps = [
      [
        L('Observă', 'Observe'),
        L(
          'Alege un loc pe care îl cunoști. Notează trei detalii concrete, de exemplu o cheie udă, o treaptă ciobită și un bec care pâlpâie.',
          'Choose a place you know. Note three details, such as a wet key, a chipped step and a flickering light.',
        ),
      ],
      [
        L('Alege vocea', 'Choose a voice'),
        L(
          'Cine ține cheia? Scrie o propoziție din perspectiva acelei persoane și apoi din perspectiva celui care așteaptă în casă.',
          'Who holds the key? Write one sentence in that voice, then another in the voice of someone waiting inside.',
        ),
      ],
      [
        L('Găsește ritmul', 'Find the rhythm'),
        L(
          'Scrie șase versuri. Rupe o propoziție înaintea cuvântului important și citește-o cu voce tare. Ce sugerează pauza?',
          'Write six lines. Break a sentence before its most important word and read it aloud. What does the pause suggest?',
        ),
      ],
      [
        L('Schimbă direcția', 'Introduce a turn'),
        L(
          'Lasă un sunet sau un gest să schimbe sensul imaginii. Ce s-ar întâmpla dacă ușa ar fi deja deschisă?',
          'Let a sound or gesture alter the image. What if the door were already open?',
        ),
      ],
      [
        L('Revizuiește', 'Revise'),
        L(
          'Taie o explicație, înlocuiește un verb vag și citește din nou fără ultimul vers. Păstrează finalul care spune mai mult.',
          'Cut an explanation, replace a vague verb and read again without the last line. Keep the more revealing ending.',
        ),
      ],
      [
        L('Alege titlul', 'Choose a title'),
        L(
          'Încearcă un titlu care adaugă un indiciu. Cere unui cititor să îți spună ce imagine a reținut.',
          'Try a title that adds a clue. Ask a reader which image stayed with them.',
        ),
      ],
    ];
    body =
      steps.map(([t, s], i) => panel(i + 1 + '. ' + t, paragraph(s))).join('') +
      nav([
        ['/forms', L('Forme poetice', 'Poetry forms')],
        ['/write', L('Scrie o poezie', 'Write a poem')],
        'words',
      ]);
  } else if (k === 'copyright') {
    desc = L(
      'Repere pentru publicarea poeziilor, traducerilor și imaginilor. Pentru un caz concret consultă legislația aplicabilă și un specialist.',
      'Guidance on publishing poems, translations and images. For a specific dispute consult applicable law and a professional.',
    );
    body =
      panel(
        L('Înainte de publicare', 'Before publication'),
        paragraph(
          L(
            'În UE, o operă originală este protejată automat prin dreptul de autor. Păstrează manuscrisul și versiunile datate. Verifică termenii POETIO pentru a înțelege cum este afișată opera.',
            'In the EU an original work receives automatic copyright protection. Keep dated drafts and review the POETIO terms on displaying your work.',
          ),
        ),
      ) +
      panel(
        L('Citate și traduceri', 'Quotations and translations'),
        paragraph(
          L(
            'Verifică licența, permisiunea sau excepția legală aplicabilă înainte de a reproduce un text. Indicarea autorului singură nu îți acordă permisiunea. Verifică separat traducerea, ilustrația și înregistrarea.',
            'Check the licence, permission or applicable exception before reproducing a text. Naming the author alone does not grant permission. Check translations, images and recordings separately.',
          ),
        ),
      ) +
      panel(
        L('Raportează o copie', 'Report a copy'),
        paragraph(
          L(
            'Trimite prin Contact adresa originalului, adresa copiei și informații despre drepturile pe care le deții. Evită publicarea datelor personale.',
            'Use Contact to send the original URL, the copy URL and evidence of your rights. Keep personal details private.',
          ),
        ),
      ) +
      paragraph(
        anchor('https://www.wipo.int/en/web/copyright/faq-copyright', 'WIPO') +
          ' · ' +
          anchor(
            'https://europa.eu/youreurope/business/growing/protecting-intellectual-property/copyright/index_' +
              L('ro', 'en') +
              '.htm',
            'Your Europe',
          ),
      ) +
      nav([
        ['/terms#copyright', L('Termeni', 'Terms')],
        ['/contact', 'Contact'],
      ]);
  } else {
    desc = L(
      'Cum aplicăm regulile comunității și unde poți semnala probleme.',
      'How community rules are applied and where to report a problem.',
    );
    body =
      panel(
        L('Participarea', 'Participation'),
        paragraph(
          L(
            'Critică textul cu exemple. Evită atacurile personale, hărțuirea, reclamele repetate, plagiatul și publicarea datelor private. Regulile se aplică și în dueluri sau concursuri.',
            'Give feedback on the writing with examples. Avoid personal attacks, harassment, repeated advertising, plagiarism and sharing private details. These rules also apply to duels and contests.',
          ),
        ),
      ) +
      panel(
        L('Sesizări', 'Reports'),
        paragraph(
          L(
            'Folosește opțiunea de raportare a conținutului sau scrie prin Contact. Include adresa paginii, numărul duelului dacă e cazul și o descriere scurtă. Pentru mesaje nedorite poți bloca expeditorul.',
            'Use the report control or Contact. Include the page URL, duel number if applicable and a short explanation. You can block an unwanted message sender.',
          ),
        ),
      ) +
      panel(
        L('Verificare și reanalizare', 'Review and reconsideration'),
        paragraph(
          L(
            'Redacția verifică sesizarea în context. Măsurile pot include închiderea discuției, eliminarea conținutului sau suspendarea contului. Dacă dorești o reanalizare, trimite detalii prin Contact.',
            'Editors review the report in context. Measures can include locking a discussion, removing content or suspending an account. Send details via Contact to request another review.',
          ),
        ),
      ) +
      nav([['/terms', L('Termeni', 'Terms')], ['/contact', 'Contact'], 'copyright']);
  }
  if (['counter', 'words', 'studio', 'search', 'hangman'].includes(k))
    body = '<section class="res-tool pt-tool">' + body + '</section>';
  return { body, desc };
};
