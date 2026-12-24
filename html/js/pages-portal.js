(function () {
  'use strict';
  const { api, pages, $, $$, esc, enc } = P;
  const { titles, genres, names } = PN.portal;
  const l = (ro, en) => (P.lang === 'ro' ? ro : en);
  const local = (pair) => l(...pair);
  P.listingFields = (cat) => {
    if (!Object.hasOwn(genres, cat)) return '';
    return (
      `<label>${l('Categorie', 'Category')}<select id="th-genre">${['other', ...genres[cat].slice(0, -1)].map((name) => `<option value="${name}">${local(names[name])}</option>`).join('')}</select></label>` +
      (cat === 'classifieds'
        ? `<label>${l('Ultima zi de afișare (implicit 30 de zile)', 'Last day listed (default 30 days)')}<input type="date" id="th-expires"></label>`
        : '')
    );
  };
  let timer;
  P.portalNav = (app, name, sub, extra) => {
    clearTimeout(timer);
    if (extra || name === 'poetry' || (name === 'blog' && sub)) return;
    const targets = {
      links: '',
      resources: '',
      contests: 'contests results winners',
      contest: 'results',
      challenges: 'challenges points',
      challenge: 'challenges',
      library: 'books anthology',
      book: 'books anthology',
      forum: 'articles stories classifieds quotes',
      community: 'online points memorial',
      blog: 'articles stories',
      premium: 'gifts',
      account: 'online gifts',
      my: 'duels online anthology gifts promote',
      admin: 'anthology memorial results',
      featured: 'weekly member classic',
      potd: 'weekly subscriptions daily read',
      poems: 'read member classic english haiku jewish map analyses',
      poets: 'map biographies popular volume points',
      explore: 'biographies popular women romantic metaphysical spanish',
      forms: 'writing haiku',
      tools: 'counter words studio search hangman',
      write: 'counter writing copyright',
      quotes: 'quotes people',
      terms: 'copyright moderation',
      about: 'promote moderation',
    };
    const sections = {
      'resources/teachers': 'tests analyses',
      'resources/jewish': 'jewish',
      'resources/features': 'ideas',
      'resources/art': 'studio',
      'my/duels': 'duels',
      'my/online': 'online duels',
      'my/unread': 'read',
      'explore/memorial': 'memorial',
      'explore/winners': 'winners results',
      'explore/recent': 'monthly volume points',
      'forum/quotes': 'quotes',
      'forum/articles': 'articles',
      'forum/stories': 'stories',
      'forum/classifieds': 'classifieds',
      'forum/memorial': 'memorial',
      'explore/haiku': 'haiku',
      'tools/prompts': 'words',
      'explore/women': 'women',
      'explore/movements': 'metaphysical romantic spanish',
    };
    const keys =
      sections[name + '/' + sub] ??
      (Object.hasOwn(targets, name) && (!sub || ['contest', 'challenge', 'book', 'explore'].includes(name))
        ? targets[name]
        : null);
    if (keys === null) return;
    const html = keys
      .split(' ')
      .map((key) => `<a href="/poetry${key ? '/' + key : ''}">${local(titles[key])}</a>`)
      .join('');
    $('h1', app)?.insertAdjacentHTML(
      'afterend',
      `<nav class="pt-context" aria-label="${local(titles[''])}">${html}</nav>`,
    );
  };
  pages.poetry = async (params, key, extra) => {
    if (extra || !Object.hasOwn(titles, key || '')) return P.notFound();
    const q = new URLSearchParams(params);
    q.set('ui', P.lang);
    return (await api('GET', '/portal/' + enc(key || 'index') + '?' + q)).html;
  };
  pages.poetry.after = (params, key) => {
    const root = $('#app .pt-page');
    if (!root) return;
    const zoom=$('#atlas-zoom',root);
    if(zoom)zoom.onclick=()=>{
      const atlas=$('.pt-atlas',root);
      const active=atlas.classList.toggle('magnified');
      zoom.setAttribute('aria-pressed',String(active));
      zoom.textContent=active?l('Arată toată harta','Show full map'):l('Mărește harta','Zoom in');
      atlas.scrollLeft=(atlas.scrollWidth-atlas.clientWidth)/2;
    };
    const exam = $('#assessment', root);
    if (exam) {
      const rows = $$('fieldset', exam),
        result = $('output', exam);
      exam.oninput = exam.onreset = () => {
        result.textContent = '';
        for (const row of rows) {
          $('p', row).hidden = true;
          delete row.dataset.mark;
        }
      };
      exam.onsubmit = (e) => {
        e.preventDefault();
        let correct = 0;
        for (const row of rows) {
          const ok = $('input:checked', row)?.value === row.dataset.answer;
          if (ok) correct++;
          row.dataset.mark = ok ? 'right' : 'wrong';
          $('p', row).hidden = false;
        }
        result.textContent = l('Punctaj', 'Score') + ' · ' + correct + ' / ' + rows.length;
      };
      for (const print of $$('[data-print]', root))
        print.onclick = () => {
          exam.dataset.printout = print.dataset.print;
          window.print();
          delete exam.dataset.printout;
        };
    }
    const get = (name) => $('[name="' + name + '"]', root);
    const filter = $('.pt-filter', root);
    const items = $$('[data-item]', root);
    const apply = (update = false) => {
      const words = PN.searchKey(get('query').value).trim().split(/\s+/);
      const fields = $$('select', filter);
      let count = 0;
      for (const row of items) {
        const text = PN.searchKey(row.textContent);
        row.hidden =
          !words.every((w) => text.includes(w)) ||
          fields.some((f) => f.value && row.dataset[f.name] !== f.value);
        if (!row.hidden && key==='quotes' && get('type')?.value && count>=50) row.hidden=true;
        if (!row.hidden) count++;
      }
      $('output', filter).textContent = count + ' / ' + items.length;
      $('#pt-no-results', root).hidden = count > 0;
      if (update) {
        const url = new URL(location.href);
        for (const f of $$('input,select', filter)) {
          if (f.value) url.searchParams.set(f.name, f.value);
          else url.searchParams.delete(f.name);
        }
        history.replaceState(history.state, '', url);
      }
    };
    if (filter) {
      filter.insertAdjacentHTML(
        'beforeend',
        `<button type="button" class="btn-ghost" data-reset>${l('Resetează', 'Reset')}</button>`,
      );
      filter.insertAdjacentHTML(
        'afterend',
        `<p id="pt-no-results" hidden role="status">${l('Niciun rezultat. Modifică filtrele sau resetează selecția.', 'No results. Change or reset the filters.')}</p>`,
      );
      for (const f of $$('input,select', filter)) {
        const val = params.get(f.name);
        if (!val) continue;
        if (f.tagName === 'SELECT' && ![...f.options].some((o) => o.value === val))
          f.add(new Option(val, val));
        f.value = val;
      }
      filter.oninput = () => apply(true);
      $('[data-reset]', filter).onclick = () => {
        for (const f of $$('input,select', filter)) f.value = '';
        apply(true);
      };
      apply();
    }
    for (const f of $$('form[data-action]', root)) {
      f.onsubmit = async (e) => {
        e.preventDefault();
        const btn = $('button', f),
          out = $('output', f),
          data = Object.fromEntries(new FormData(f));
        if (btn.disabled) return;
        btn.disabled = true;
        out.textContent = '';
        try {
          const result = await api('POST', '/me/portal/' + f.dataset.action + '?ui=' + P.lang, data);
          if (!root.isConnected) return;
          if (result.to) return P.go(result.to);
          P.toast(l('Salvat', 'Saved'));
          P.route({ keepScroll: true });
        } catch (err) {
          out.textContent = err.message;
          btn.disabled = false;
        }
      };
    }
    for (const btn of $$('[data-copy]', root))
      btn.onclick = async () => {
        const field = $('textarea', btn.parentNode);
        try {
          await navigator.clipboard.writeText(field.value);
          btn.textContent = l('Copiat', 'Copied');
        } catch {
          field.select();
          P.toast(l('Copiază selecția', 'Copy the selection'));
        }
      };
    const reader = $('[data-read]', root);
    if (reader) {
      const record = async (on) => {
        reader.disabled = true;
        try {
          await api(on ? 'POST' : 'DELETE', '/me/reads/' + enc(reader.dataset.read));
          reader.textContent = on
            ? l('Marchează ca necitită', 'Mark unread')
            : l('Marchează ca citită', 'Mark read');
          reader.onclick = () => record(!on);
        } catch (e) {
          P.toast(e.message);
          reader.onclick = () => record(on);
        } finally {
          reader.disabled = false;
        }
      };
      record(true);
    }
    if (key === 'online' || key === 'duels') {
      const update = async () => {
        if (!root.isConnected) return;
        if (!document.hidden) {
          if (key === 'duels') {
            if (
              !$('textarea:focus,input:focus', root) &&
              !$$('input:not([type=hidden]),textarea', root).some((i) => i.value !== i.defaultValue)
            ) {
              P.route({ keepScroll: true });
              return;
            }
          } else {
            try {
              const html = await pages.poetry(params, key);
              if (!root.isConnected) return;
              const updated = new DOMParser().parseFromString(html, 'text/html').getElementById('pt-online');
              if (updated) $('#pt-online', root).replaceWith(updated);
            } catch {}
          }
        }
        if (root.isConnected) timer = setTimeout(update, 30000);
      };
      timer = setTimeout(update, 30000);
    }
    if ($('.pt-tool', root)) tool(key, root, get);
  };
  const vocabulary = {
    ro: {
      nature:
        'lumină vânt iarbă ploaie tei zori brad lac ramură scoică frunză stea soare lună nisip piatră brumă floare nor izvor ceață râu apus stejar fluture',
      city: 'stradă geam lampă gară trotuar ceas pod tren parc piață poartă carte ușă casă tramvai alee clopot balcon peron grădină bilet',
      feeling:
        'dor pace uimire vis tăcere mirare teamă curaj speranță candoare avânt dorință umbră zâmbet neliniște jale bucurie iubire tristețe',
    },
    en: {
      nature:
        'sunlight wind grass rain tree dawn pine lake branch shell leaf star sun moon sand stone frost flower cloud spring mist river sunset oak snow',
      city: 'street window lamp station pavement clock bridge train park square gate book door house tram alley bell balcony platform garden ticket',
      feeling:
        'longing peace wonder dream silence awe fear courage hope candour desire shadow smile unrest grief joy love sadness sorrow grace',
    },
  };
  const shuffled = (words) => {
    const a = [...words];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  function tool(key, root, get) {
    const data = vocabulary[P.lang] || vocabulary.ro;
    const all = Object.values(data).join(' ').split(' ');
    const click = (name, fn) => {
      $('[data-tool="' + name + '"]', root).onclick = fn;
    };
    if (key === 'counter') {
      const field = get('text');
      const count = () => {
        const s = field.value;
        const words = (s.match(/[\p{L}\p{N}][\p{M}\p{N}\p{L}]*(?:[-’'][\p{L}\p{M}\p{N}]+)*/gu) || []).length;
        const seg = new Intl.Segmenter(P.lang, { granularity: 'grapheme' });
        let chars = 0,
          compact = 0;
        for (const { segment } of seg.segment(s)) {
          chars++;
          if (segment.trim()) compact++;
        }
        const lines = s.split('\n').filter((x) => x.trim()).length;
        $('#pt-count', root).textContent = l(
          `${words} cuvinte · ${chars} caractere · ${compact} fără spații · ${lines} rânduri cu text`,
          `${words} words · ${chars} characters · ${compact} excluding whitespace · ${lines} non-empty lines`,
        );
      };
      field.oninput = count;
      click('clear', () => {
        field.value = '';
        count();
        field.focus();
      });
      count();
    } else if (key === 'words') {
      const more = {
        nature: [
          l('înflorește plouă ninge răsare crește curge adie', 'bloom rain snow rise grow flow drift'),
          l('verde argintiu limpede rece cald aspru senin', 'green silver clear cold warm rough bright'),
        ],
        city: [
          l(
            'traversează construiește aleargă pornește așteaptă merge urcă',
            'cross build run start wait walk climb',
          ),
          l('pustiu luminat îngust gri aglomerat înalt vechi', 'empty bright narrow grey crowded tall old'),
        ],
        feeling: [
          l(
            'iubește speră uită tresare visează râde îndrăznește',
            'love hope forget tremble dream laugh dare',
          ),
          l(
            'fericit singur vesel curios trist blând mirat',
            'happy lonely cheerful curious sad gentle surprised',
          ),
        ],
      };
      let matches = [];
      const draw = () => {
        const part = get('part').value,
          theme = get('theme').value;
        const words = new Set(
          (theme ? [theme] : Object.keys(data)).flatMap((k) =>
            [data[k], ...more[k]]
              .filter((_, i) => !part || part === ['noun', 'verb', 'adj'][i])
              .join(' ')
              .split(' '),
          ),
        );
        const initial = PN.searchKey(get('initial').value);
        const amount = Math.max(1, Math.min(30, Math.floor(+get('amount').value || 1)));
        get('amount').value = amount;
        const letters = +get('letters').value || 1,
          syllables = +get('syllables').value;
        matches = shuffled(
          [...words].filter(
            (w) =>
              PN.searchKey(w).startsWith(initial) &&
              w.length >= letters &&
              (!syllables || !P.estimateSyllables || P.estimateSyllables(w, P.lang) === syllables),
          ),
        ).slice(0, amount);
        $('[data-tool="download"]', root).disabled = !matches.length;
        $('#pt-words', root).textContent =
          matches.join(' · ') || l('Niciun cuvânt găsit.', 'No matching words.');
      };
      draw();
      click('draw', draw);
      click('download', () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([matches.join('\n')], { type: 'text/plain;charset=utf-8' }));
        a.download = 'poetio-' + P.lang + '.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      });
    } else if (key === 'studio') {
      const canvas = $('canvas', root),
        ctx = canvas.getContext('2d');
      let tokens = [],
        strokes = [],
        last = '',
        drawing = false,
        drag = null;
      function free(text) {
        ctx.font = '38px Georgia, serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        if (text !== last) {
          let x = 40,
            y = 70;
          tokens = text.split(' ').map((word) => {
            const w = Math.min(900, ctx.measureText(word).width);
            if (x + w > 960) {
              x = 40;
              y += 52;
            }
            const t = { x, y, w, word };
            x += w + 20;
            return t;
          });
          last = text;
        }
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const stroke of strokes) {
          ctx.beginPath();
          ctx.strokeStyle = stroke.ink;
          for (const [x, y] of stroke.points) ctx.lineTo(x, y);
          ctx.stroke();
        }
        for (const t of tokens) ctx.fillText(t.word, t.x, t.y, 900);
      }
      const coords = (e) => {
        const box = canvas.getBoundingClientRect();
        return [((e.clientX - box.left) * 1000) / box.width, ((e.clientY - box.top) * 1000) / box.height];
      };
      canvas.onpointerdown = (e) => {
        if (get('shape').value !== 'free' || drag || !e.isPrimary) return;
        const [x, y] = coords(e);
        if (drawing) {
          drag = {
            points: [
              [x, y],
              [x + 0.1, y],
            ],
            ink: get('ink').value,
          };
          strokes.push(drag);
        } else {
          const token = tokens.findLast((t) => x >= t.x - 8 && x < t.x + t.w + 8 && Math.abs(t.y - y) <= 26);
          if (!token) return;
          drag = { token, dx: x - token.x, dy: y - token.y };
        }
        canvas.setPointerCapture(e.pointerId);
        render();
      };
      canvas.onpointermove = (e) => {
        if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
        const [x, y] = coords(e);
        if (drag.points) drag.points.push([x, y]);
        else {
          drag.token.x = Math.max(4, Math.min(x - drag.dx, 995 - drag.token.w));
          drag.token.y = Math.max(25, Math.min(y - drag.dy, 975));
        }
        render();
      };
      canvas.onlostpointercapture = () => {
        drag = null;
      };
      click('mode', () => {
        drawing = !drawing;
        $('[data-tool=mode]', root).textContent = drawing
          ? l('Mută cuvinte', 'Move words')
          : l('Desenează', 'Draw');
      });
      click('undo', () => {
        strokes.pop();
        render();
      });
      click('clear', () => {
        strokes = [];
        render();
      });
      const render = () => {
        ctx.fillStyle = '#fffbef';
        ctx.fillRect(0, 0, 1000, 1000);
        ctx.fillStyle = get('ink').value;
        const text = get('text').value.trim().replace(/\s+/g, ' '),
          shape = get('shape').value;
        $('#free-tools', root).hidden = shape !== 'free';
        canvas.style.touchAction = shape === 'free' ? 'none' : 'auto';
        if (shape === 'free') return free(text);
        const weights = Array.from({ length: 13 }, (_, i) => {
          const d = Math.abs(6 - i);
          return shape === 'wave' ? 5 + 3 * Math.sin(i * 0.8) : shape === 'diamond' ? 8 - d : d + 2;
        });
        const total = weights.reduce((a, b) => a + b, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '44px Georgia, serif';
        let line = 0,
          offset = 0;
        for (const [i, w] of weights.entries()) {
          line += w;
          let stop = Math.round((text.length * line) / total);
          if (stop < text.length && stop > 0 && text[stop] !== ' ') {
            const before = text.lastIndexOf(' ', stop),
              after = text.indexOf(' ', stop);
            stop = before >= offset && stop - before < 5 ? before : after >= 0 ? after : text.length;
          }
          if (stop <= offset) continue;
          const s = text.slice(offset, stop).trim();
          offset = stop;
          ctx.fillText(s, 500, 110 + i * 65, Math.min(870, w * 120));
        }
        ctx.font = '20px Georgia, serif';
        ctx.fillText('P O E T I O', 500, 960);
      };
      for (const f of $$('textarea,input,select', root)) f.oninput = render;
      render();
      click('save', () => {
        const a = document.createElement('a');
        a.download = 'poetio.png';
        a.href = canvas.toDataURL();
        a.click();
      });
    } else {
      const restart = () => puzzle(key, all, root);
      click('restart', restart);
      restart();
    }
  }
  function puzzle(key, all, root) {
    const board = $('#pt-board', root),
      msg = $('#pt-puzzle output', root),
      hint = $('#pt-puzzle p', root);
    const alphabet = l('AĂÂBCDEFGHIÎJKLMNOPQRSȘTȚUVWXYZ', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    const pool = shuffled(all.filter((x) => x.length <= 8 && x.length >= 4)).map((x) =>
      x.toLocaleUpperCase(P.lang),
    );
    board.replaceChildren();
    msg.textContent = '';
    const cell = (letter, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = letter;
      b.onclick = () => fn(b);
      board.appendChild(b);
      return b;
    };
    if (key === 'hangman') {
      const word = pool[0],
        found = new Set();
      let remaining = 6;
      const refresh = () => {
        const masked = [...word].map((x) => (found.has(x) ? x : '_')).join(' ');
        hint.textContent = masked;
        const won = !masked.includes('_');
        msg.textContent = won
          ? l('Ai câștigat!', 'You won!')
          : remaining
            ? l('Încercări rămase · ', 'Attempts left · ') + remaining
            : l('Cuvântul era ', 'The word was ') + word;
        if (won || !remaining) for (const btn of board.children) btn.disabled = true;
      };
      for (const c of alphabet)
        cell(c, (b) => {
          b.disabled = true;
          found.add(c);
          if (!word.includes(c)) remaining--;
          refresh();
        });
      refresh();
      return;
    }
    const grid = Array(100).fill(''),
      words = [],
      found = new Set();
    // Separate rows always provide a fallback even if diagonal placements fail.
    for (const word of pool) {
      let placed = false;
      for (const [dx, dy] of shuffled([
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ])) {
        for (const start of shuffled(grid.keys())) {
          const x = start % 10,
            y = Math.floor(start / 10),
            n = word.length - 1;
          if (x + n * dx > 9 || y + n * dy > 9 || y + n * dy < 0) continue;
          const ids = [...word].map((c, i) => start + i * (dx + dy * 10));
          if (ids.some((id, i) => grid[id] && grid[id] !== word[i])) continue;
          ids.forEach((id, i) => (grid[id] = word[i]));
          words.push(word);
          placed = true;
          break;
        }
        if (placed) break;
      }
      if (words.length === 5) break;
    }
    if (words.length < 5) {
      grid.fill('');
      words.splice(0, words.length, ...pool.slice(0, 5));
      shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
        .slice(0, 5)
        .forEach((row, i) => {
          const offset = row * 10 + Math.floor(Math.random() * (11 - words[i].length));
          Array.from(words[i]).forEach((letter, j) => (grid[offset + j] = letter));
        });
    }
    let start = null;
    const refresh = () => {
      hint.textContent = words.map((w) => (found.has(w) ? '✓ ' : '') + w).join(' · ');
      msg.textContent =
        found.size === words.length
          ? l('Ai găsit toate cuvintele!', 'You found all the words!')
          : found.size + ' / ' + words.length;
    };
    grid.forEach((letter, i) => {
      grid[i] = letter || alphabet[Math.floor(Math.random() * alphabet.length)];
      cell(grid[i], (b) => {
        if (start === null) {
          start = i;
          b.classList.add('pt-picked');
          return;
        }
        board.children[start].classList.remove('pt-picked');
        const dx = (i % 10) - (start % 10),
          dy = Math.floor(i / 10) - Math.floor(start / 10),
          n = Math.max(Math.abs(dx), Math.abs(dy));
        if (n && (!dx || !dy || Math.abs(dx) === Math.abs(dy))) {
          const ids = Array.from({ length: n + 1 }, (_, j) => start + (j * (i - start)) / n);
          const value = ids.map((id) => grid[id]).join(''),
            match = words.find((w) => w === value || w === [...value].reverse().join(''));
          if (match) {
            found.add(match);
            ids.forEach((id) => board.children[id].classList.add('pt-found'));
          }
        }
        start = null;
        refresh();
      });
    });
    refresh();
  }
})();
