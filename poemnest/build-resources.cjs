// Build only: Playwright, Chromium, ffmpeg and pdfunite. Recreates the printable materials and silent lessons.
const { chromium } = require('playwright'),
  fs = require('fs'),
  { spawn } = require('child_process');
const lessons = require('./workshop').lessons;
const out = require('node:path').resolve(__dirname, '../html/learn') + '/';
fs.mkdirSync(out, { recursive: true });
async function movies(page, lang, course, slides) {
  const cmd = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      '1/6',
      '-i',
      '-',
      '-vf',
      'fps=20,fade=t=in:st=0:d=0.4,fade=t=out:st=29.4:d=0.6',
      '-an',
      '-vcodec',
      'libx264',
      '-preset',
      'veryfast',
      '-movflags',
      '+faststart',
      '-pix_fmt',
      'yuv420p',
      out + course + '-' + lang + '.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = new Promise((res, rej) => cmd.on('exit', (c) => (c ? rej(c) : res())));
  for (const [i, [heading, line]] of slides.entries()) {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#0b3254;color:white;font:600 24px Arial;display:grid;place-items:center;height:100vh}
    main{width:85%;display:flex;flex-direction:column;justify-content:center;height:100%;position:relative}
    header{position:absolute;top:44px;width:100%;display:flex;justify-content:space-between;color:#efbc82;letter-spacing:4px}
    h2{font-size:35px;color:#ffcb86;margin-bottom:26px}p{font:normal 54px/1.26 Georgia,'DejaVu Serif',serif;white-space:pre-line;margin:0}
    footer{position:absolute;bottom:55px;display:flex;width:100%;gap:8px}i{height:6px;flex:1;background:#43617f}i:nth-child(-n+${i + 1}){background:#ffcb86}</style>
    <main><header>POETIO <span>0${i + 1} / 05</span></header><h2>${heading}</h2><p>${line}</p><footer><i></i><i></i><i></i><i></i><i></i></footer></main>`);
    cmd.stdin.write(await page.screenshot({ type: 'png' }));
  }
  cmd.stdin.end();
  await done;
}
(async () => {
  let b = await chromium.launch();
  try {
    let page = await b.newPage({ viewport: { width: 1280, height: 720 } });
    for (const lang of ['ro', 'en']) {
      const ro = lang === 'ro',
        L = (r, e) => (ro ? r : e);
      const pdf = async (name, title, content) => {
        await page.setContent(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${title}</title><style>
  @page{size:A4;margin:18mm}body{margin:0;color:#153a54;font:17px/1.45 Arial,sans-serif}
  header{display:flex;justify-content:space-between;border-bottom:3px solid #c67528;padding-bottom:13px;font-size:13px;font-weight:bold;letter-spacing:1.75px}
  h1{font:700 33px Georgia;margin-bottom:12px}h2{font-size:18px;margin:18px 0 7px}blockquote{padding:18px;color:#12304c;background:#eef5fa;border-left:4px solid #1c6183;white-space:pre-line;margin:14px 0;font:22px/1.5 Georgia} .lines{margin-bottom:20px}i{display:block;height:35px;border-bottom:1px solid #92aec1}small{font-size:14px}footer{margin-top:22px;border-top:2px solid #c67528;padding-top:10px;font-size:14px} </style>
  <header>POETIO &nbsp; / &nbsp; ${L('ATELIER DE POEZIE', 'POETRY WORKSHOP')} <span>${lang.toUpperCase()}</span></header><h1>${title}</h1>
  ${L('Nume', 'Name')} __________________________ &nbsp; ${L('Data', 'Date')} ______________
  ${content}<footer>poetio.online/resources &nbsp; · &nbsp; ${L('Fișă de lucru', 'Printable worksheet')}</footer></html>`);
        console.log(name, lang, await page.evaluate(() => document.body.scrollHeight));
        await page.pdf({ path: out + name + '-' + lang + '.pdf', preferCSSPageSize: true, printBackground: true });
      };
      const lines = (n) => '<div class="lines">' + '<i></i>'.repeat(n) + '</div>';
      for (const [i, [level, title, poem, goal, q1, q2, rubric]] of lessons[lang].entries()) {
        await pdf(
          'lesson' + (i + 1),
          title,
          `<h2>${level}</h2>${goal}<blockquote>${poem}</blockquote><b>1. ${q1}</b>${lines(3)}<b>2. ${q2}</b>${lines(5)}<small>${rubric}</small>`,
        );
      }
      await pdf(
        'journal',
        L('Jurnal de lectură', 'Reading journal'),
        [
          L('Poemul, autorul și sursa', 'Poem, author and source'),
          L('Versul pe care vreau să-l țin minte', 'The line I want to remember'),
          L('O imagine pe care am văzut-o altfel la a doua lectură', 'An image that changed on a second reading'),
          L('O întrebare pentru autor', 'A question for the writer'),
          L('Patru versuri pe care le-aș scrie ca răspuns', 'Four lines I would write in reply'),
        ]
          .map((s, i) => '<h2>' + s + '</h2>' + lines([2, 2, 3, 2, 4][i]))
          .join(''),
      );
      await pdf(
        'draft',
        L('De la imagine la poem', 'From image to poem'),
        [
          L('Notează trei detalii ale unui loc.', 'Write three details of a place.'),
          L('Alege un verb pentru fiecare detaliu.', 'Choose a verb for each detail.'),
          L('Scrie o primă versiune în șase versuri.', 'Draft a poem in six lines.'),
          L('Taie o explicație și scrie un final nou.', 'Remove an explanation and write a new ending.'),
        ]
          .map((s, i) => '<h2>' + s + '</h2>' + lines([2, 2, 6, 3][i]))
          .join(''),
      );
      require('node:child_process').execFileSync('pdfunite', [
        ...['journal', 'draft', 'lesson1', 'lesson2', 'lesson3'].map((name) => out + name + '-' + lang + '.pdf'),
        out + 'pack-' + lang + '.pdf',
      ]);
      for (const [course, slides] of Object.entries(require('./workshop').clips[lang]))
        await movies(page, lang, course, slides);
    }
  } finally {
    await b.close();
  }
})();
