/* The API and first paint share one public renderer. Draft tools run in
   this tab, except for the explicitly requested comparison with the library. */
(function () {
  'use strict';
  const { pages, api, $, $$, esc, enc } = P;
  const words = (text) =>
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/\p{L}+(?:['’-]\p{L}+)*/gu) || [];
  const folded = (s) =>
    PN.searchKey(s)
      .replace(/[^\p{L}]+/gu, ' ')
      .trim();
  const lang = () => (P.lang === 'ro' ? 'ro' : 'en');
  const l = (ro, en) => (lang() === 'ro' ? ro : en);
  pages.resources = async (q, key, extra) => {
    if (extra || key === 'index') return P.notFound();
    return (await api('GET', '/resources/' + enc(key || 'index') + '?ui=' + lang())).html;
  };
  function filterPage(input, which) {
    const entries = $$(which);
    input.oninput = () => {
      const query = folded(input.value);
      let shown = 0;
      for (const entry of entries) {
        entry.hidden = !folded(entry.textContent).includes(query);
        if (!entry.hidden) shown++;
      }
      for (const group of $$('.res-body .res-group')) group.hidden = !group.querySelector('a:not([hidden])');
      $('#res-status').textContent = query ? l('Rezultate', 'Results') + ' · ' + shown : '';
    };
  }
  function grammar(text) {
    const checks =
      lang() === 'ro'
        ? [
            [/\beu\s+(este|sunt[e]m|ești)\b/giu, 'eu sunt'],
            [/\bnoi\s+(este|sunt|ești)\b/giu, 'noi suntem'],
            [/\b(ei|ele)\s+(este|suntem|ești)\b/giu, 'ei / ele sunt'],
            [/\b(el|ea)\s+(sunt|suntem)\b/giu, 'el / ea este'],
            [/\bnoi\s+(merge|merg)\b/giu, 'noi mergem'],
            [/\bei\s+merge\b/giu, 'ei merg'],
            [/\b(ei|ele)\s+are\b/giu, 'ei / ele au'],
            [/\b(el|ea)\s+au\b/giu, 'el / ea are'],
            [/\bsa\s+(dus|oprit|întors|pierdut|trezit|schimbat)\b/giu, 's-a + participiu'],
            [/\bsau\s+(dus|oprit|întors|trezit|schimbat)\b/giu, 'verifică dacă trebuie „s-au”'],
            [/\bnu\s+fii\b/giu, 'nu fi'],
            [/\bmiar\b/giu, 'mi-ar'],
            [/\bvroiam\b/giu, 'voiam'],
          ]
        : [
            [/\bi\s+(is|are)\b/gi, 'I am'],
            [/\b(he|she|it)\s+(are|am)\b/gi, 'he / she / it is'],
            [/\b(we|you|they)\s+(is|am)\b/gi, 'we / you / they are'],
            [/\b(he|she|it)\s+have\b/gi, 'he / she / it has'],
            [/\b(i|we|you|they)\s+has\b/gi, 'I / we / you / they have'],
            [/\b(he|she|it)\s+don['’]t\b/gi, 'he / she / it doesn’t'],
            [/\b(they|we|you)\s+was\b/gi, 'they / we / you were'],
            [/\bits\s+(raining|snowing)\b/gi, 'it’s + verb'],
            [/\bcould of\b/gi, 'could have'],
            [/\b(an)\s+(book|poem|writer|line)\b/gi, 'a + noun'],
            [/\ba\s+(apple|egg|image|idea|ocean|umbrella)\b/gi, 'an + vowel sound'],
          ];
    checks.push(
      [/(?<!\p{L})(\p{L}+)[ \t]+\1(?!\p{L})/giu, l('cuvânt repetat', 'repeated word')],
      [/[ \t]+[,.!?]/g, l('elimină spațiul dinaintea semnului', 'remove the space before punctuation')],
      [/[,!?](?=\p{L})/gu, l('verifică spațiul de după semn', 'check the space after punctuation')],
    );
    const out = [];
    for (const [i, line] of text.split('\n').entries()) {
      for (const [rx, hint] of checks)
        for (const m of line.matchAll(rx)) {
          out.push(l('Rândul ', 'Line ') + (i + 1) + ' · “' + m[0] + '” → ' + hint);
          if (out.length >= 40) return out;
        }
    }
    return out;
  }
  function spellcheck(text) {
    const tokens = text.normalize('NFC').match(/\p{L}+(?:['’-]\p{L}+)*/gu) || [];
    const unique = [...new Set(tokens.map((w) => w.replace(/’/g, "'")))];
    return new Promise((resolve, reject) => {
      const worker = new Worker('/js/spell-worker.js?v=studio1');
      const finish = (data) => {
        worker.terminate();
        clearTimeout(timer);
        if (data?.errors)
          resolve(data.errors.map(({ word, hints }) => word + (hints.length ? ' → ' + hints.join(', ') : '')));
        else reject(Error(l('Dicționarul nu s-a putut încărca.', 'Unable to load the dictionary.')));
      };
      const timer = setTimeout(() => finish(null), 25000);
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = () => finish(null);
      worker.postMessage({ words: unique, lang: lang() });
    });
  }
  function lovePoem(f) {
    const [name, place] = $$('input', f).map((i) => i.value.trim());
    const mood = $('select', f).selectedIndex;
    const lines =
      lang() === 'ro'
        ? [
            [
              'lumina se așază între noi',
              'aștept un pas pe care îl cunosc',
              'azi râsul tău deschide porți de vară',
            ],
            [
              'Pe marginea unei căni rămâne soare,',
              'O vrabie adună cerul de pe drum,',
              'Pe masa noastră înfloresc hârtii,',
              'Păstrez o frunză în caietul vechi,',
            ],
            [
              'iar clipa își găsește locul lângă tine.',
              'iar tot ce n-am spus încă poartă numele tău.',
              'iar dimineața ne încape în palme.',
              'iar timpul merge în același pas cu noi.',
            ],
          ]
        : [
            ['the light settles between us', 'I wait for a familiar step', 'your laughter opens summer’s gate'],
            [
              'Sun lingers on the rim of a cup,',
              'A sparrow gathers sky along the road,',
              'On our table paper flowers bloom,',
              'I keep a leaf inside my notebook,',
            ],
            [
              'and the moment finds its place beside you.',
              'and every word unsaid still bears your name.',
              'and morning fits inside our palms.',
              'and time keeps pace with us.',
            ],
          ];
    const variant = ((Number(f.dataset.variant) || 0) + 1) % 16;
    f.dataset.variant = variant;
    return (
      name +
      ', ' +
      place +
      ',\n' +
      lines[0][mood] +
      '.\n' +
      lines[1][variant % 4] +
      '\n' +
      lines[2][Math.floor(variant / 4)]
    );
  }
  function download(href, name) {
    const a = document.createElement('a');
    a.download = name;
    a.href = href;
    a.click();
  }
  function greeting(f) {
    const canvas = $('canvas', f),
      ctx = canvas.getContext('2d');
    const message = $('textarea', f),
      signature = $('input', f),
      bg = $('select', f),
      button = $('button', f);
    let img;
    function paint() {
      if (!img?.width) return;
      const w = 1200,
        h = 850,
        scale = Math.max(w / img.width, h / img.height);
      ctx.drawImage(
        img,
        (w - img.width * scale) / 2,
        (h - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      );
      ctx.fillStyle = 'rgba(6,35,59,.66)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffdc9d';
      ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, 1120, 770);
      ctx.fillStyle = 'white';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let size = 66,
        lines;
      for (; size >= 24; size -= 2) {
        ctx.font = size + 'px Georgia,serif';
        lines = [];
        for (const row of message.value.trim().split(/\n+/).slice(0, 14)) {
          let line = '';
          for (const word of row.trim().split(/\s+/)) {
            if (line && ctx.measureText(line + ' ' + word).width > 980) {
              lines.push(line);
              line = '';
            }
            line += (line ? ' ' : '') + word;
          }
          lines.push(line);
        }
        if (lines.length * size * 1.35 < 555) break;
      }
      const start = (signature.value ? 370 : 425) - (lines.length - 1) * size * 0.68;
      lines.forEach((s, i) => ctx.fillText(s, 600, start + i * size * 1.36, 990));
      ctx.fillStyle = '#ffdeab';
      ctx.font = 'italic 42px Georgia,serif';
      ctx.fillText(signature.value, 600, 712, 970);
    }
    function load() {
      button.disabled = true;
      if (img?.close) img.close();
      const next = new Image();
      img = next;
      next.onload = () => {
        if (next === img) {
          button.disabled = false;
          paint();
        }
      };
      next.onerror = () => {
        $('.res-output', f).textContent = l('Imagine indisponibilă.', 'Image unavailable.');
      };
      next.src = '/images/poems-' + bg.value + '.webp';
    }
    f.oninput = (e) => {
      if (e.target !== bg) paint();
    };
    const photo = $('#card-photo', f),
      status = $('.res-output', f);
    bg.onchange = () => {
      photo.value = '';
      status.textContent = '';
      load();
    };
    photo.onchange = async () => {
      const file = photo.files[0];
      if (!file) {
        load();
        return;
      }
      const previous = img;
      button.disabled = true;
      try {
        if (file.size > 10 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
          throw Error();
        const bitmap = await createImageBitmap(file, { resizeWidth: 1400 });
        if (photo.files[0] !== file) {
          bitmap.close();
          return;
        }
        if (previous?.close) previous.close();
        img = bitmap;
        status.textContent = '';
        paint();
      } catch {
        status.textContent = l(
          'Alege o imagine JPG, PNG sau WebP sub 10 MB.',
          'Choose a JPG, PNG or WebP under 10 MB.',
        );
        photo.value = '';
        load();
      } finally {
        if (img?.width) button.disabled = false;
      }
    };
    load();
    f.onsubmit = (e) => {
      e.preventDefault();
      if (!message.value.trim()) {
        message.focus();
        return;
      }
      if (message.value.trim().split(/\n+/).length > 14) {
        $('.res-output', f).textContent = l('Folosește cel mult 14 rânduri.', 'Use up to 14 lines.');
        return;
      }
      paint();
      download(canvas.toDataURL('image/png'), 'POETIO.png');
      $('.res-output', f).textContent = l('Felicitarea este pregătită.', 'Your card is ready.');
    };
  }
  pages.resources.after = (q, key) => {
    if ($('#res-filter')) filterPage($('#res-filter'), '.res-body .resource-links a');
    if ($('#lyrics-filter')) filterPage($('#lyrics-filter'), '.res-songs .res-panel');
    if ($('#list-filter')) filterPage($('#list-filter'), '.res-gloss li');
    const bible = $('#bible-query');
    if (bible) {
      bible.oninput = () =>
        ($('#bible-link').href =
          'https://www.biblegateway.com/passage/?search=' +
          enc(bible.value.trim() || 'Psalm 23') +
          '&version=' +
          l('NTLR', 'KJV'));
      bible.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          $('#bible-link').click();
        }
      };
    }
    const f = $('.res-tool');
    if (!f) return;
    if (key === 'cards') return greeting(f);
    const out = $('.res-output', f),
      button = $('button[type=submit]', f);
    const list = (a) => '<ul class="res-list">' + a.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    const none = l('Nicio potrivire pentru regulile folosite.', 'No matches for the rules checked.');
    const input = $('textarea,input', f);
    let revision = 0;
    f.addEventListener('input', (e) => {
      if (!out.contains(e.target)) {
        revision++;
        out.textContent = '';
      }
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const text = input.value.trim(),
        start = revision;
      if (!text) {
        out.textContent = l('Introdu un text.', 'Enter a text.');
        return;
      }
      const show = (html) => {
        if (f.isConnected && revision === start) out.innerHTML = html;
      };
      button.disabled = true;
      out.textContent = l('Se verifică…', 'Working…');
      try {
        if (key === 'love-poem') {
          show(`<label>${l('Poemul tău', 'Your poem')}<textarea rows="6">${esc(lovePoem(f))}</textarea></label>
          <button type="button" class="btn-sm">${l('Descarcă textul', 'Download text')}</button>`);
          $('button', out).onclick = () =>
            download('data:text/plain;charset=utf-8,' + enc($('textarea', out).value), 'poetio.txt');
        } else if (key === 'anagrams') {
          if (!/^\p{L}{2,24}$/u.test(text.normalize('NFC'))) {
            show(l('Scrie între 2 și 24 de litere.', 'Use 2 to 24 letters.'));
            return;
          }
          const data = await api('GET', '/resources-anagrams?lang=' + lang() + '&word=' + enc(text));
          show(
            data.words.length
              ? list(data.words)
              : l('Nu am găsit anagrame în lexicon.', 'No anagrams in the lexicon.'),
          );
        } else if (key === 'similarity') {
          const data = await api('POST', '/resources-compare', { text });
          if (data.short) {
            show(l('Scrie cel puțin cinci cuvinte.', 'Enter at least five words.'));
            return;
          }
          show(
            `<p>${l('Texte verificate', 'Texts checked')} · ${data.checked} &nbsp; ${l('Potriviri', 'Matches')} · ${data.total}</p>` +
              data.hits
                .map(
                  (v) =>
                    `<p><a href="/poem/${enc(v.slug)}?lang=${enc(v.lang)}">${esc(v.title)}</a> · ${v.count}/${data.words} ${l('cuvinte în secvențe comune', 'words in matching sequences')}</p>`,
                )
                .join(''),
          );
        } else if (key === 'frequent-words') {
          const counts = new Map();
          for (const w of words(text)) counts.set(w, (counts.get(w) || 0) + 1);
          show(
            counts.size
              ? list(
                  [...counts]
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 50)
                    .map(([word, n]) => word + ' · ' + n),
                )
              : none,
          );
        } else {
          let result;
          if (key === 'spelling') {
            result = await spellcheck(text);
            const title = l('Cuvinte de verificat (maximum 30)', 'Words to review (up to 30)');
            show(result.length ? '<strong>' + title + '</strong>' + list(result) : none);
          } else if (key === 'grammar-check') {
            result = grammar(text);
            show(result.length ? list(result) : none);
          } else if (key === 'cliche-finder') {
            const val = ' ' + folded(text) + ' ';
            result = JSON.parse(f.dataset.phrases).filter((s) => val.includes(' ' + folded(s) + ' '));
            show(result.length ? list(result) : none);
          }
        }
      } catch (error) {
        show(esc(error.message));
      } finally {
        button.disabled = false;
      }
    };
  };
})();
