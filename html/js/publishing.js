// Owner-side book production. The manuscript, cover and downloads stay in this browser.
(() => {
  'use strict';
  const { $, $$, esc } = P,
    l = (a, b) => (P.lang === 'ro' ? a : b);
  const utf = (s) => new TextEncoder().encode(s);
  // Store entries without compression. EPUB requires the mimetype to be first, with no extras.
  const crcTable = Uint32Array.from({ length: 256 }, (_, c) => {
    for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  function zip(entries) {
    let offset = 0;
    const files = [],
      central = [];
    const u16 = (n) => new Uint8Array([n, n >>> 8]);
    const u32 = (n) => new Uint8Array([n, n >>> 8, n >>> 16, n >>> 24]);
    for (const [path, input] of entries) {
      const data = typeof input === 'string' ? utf(input) : input,
        name = utf(path);
      let crc = 0xffffffff;
      for (const v of data) crc = crcTable[(crc ^ v) & 255] ^ (crc >>> 8);
      const fields = [
        u16(20),
        u16(0),
        u16(0),
        u16(0),
        u16(33),
        u32(~crc),
        u32(data.length),
        u32(data.length),
        u16(name.length),
        u16(0),
      ];
      files.push(u32(0x04034b50), ...fields, name, data);
      central.push(u32(0x02014b50), u16(20), ...fields, u16(0), u16(0), u16(0), u32(0), u32(offset), name);
      offset += 30 + name.length + data.length;
    }
    return new Blob(
      [
        ...files,
        ...central,
        u32(0x06054b50),
        u32(0),
        u16(entries.length),
        u16(entries.length),
        u32(central.reduce((a, b) => a + b.length, 0)),
        u32(offset),
        u16(0),
      ],
      { type: 'application/epub+zip' },
    );
  }
  const xml = (s) =>
    esc(
      String(s)
        .toWellFormed()
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''),
    );
  async function epub(meta, cover) {
    const lang = P.lang;
    const documentPage = (title, body) =>
      `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"><head><title>${xml(title)}</title><style>body{font-family:serif;line-height:1.55}h1{font-size:1.45em}img{width:100%;height:auto}.ln{display:block;white-space:pre-wrap;min-height:1.55em}.pc{display:block;text-align:center}li{margin:0.4em}</style></head><body>${body}</body></html>`;
    const files = [
      ['mimetype', 'application/epub+zip'],
      [
        'META-INF/container.xml',
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      ],
      ['EPUB/cover.png', new Uint8Array(await cover.arrayBuffer())],
    ];
    let manifest =
        '<item id="cover-image" href="cover.png" media-type="image/png" properties="cover-image"/>',
      spine = '';
    function page(id, title, body) {
      manifest += `<item id="${id}" href="${id}.xhtml" media-type="application/xhtml+xml"${id === 'nav' ? ' properties="nav"' : ''}/>`;
      spine += `<itemref idref="${id}"/>`;
      files.push(['EPUB/' + id + '.xhtml', documentPage(title, body)]);
    }
    page(
      'cover',
      meta.title,
      `<div epub:type="cover"><img src="cover.png" alt="${xml(meta.title + ' · ' + meta.author)}"/></div>`,
    );
    let toc = '',
      grouped = false;
    for (const [i, p] of meta.poems.entries()) {
      if (p.chapter) {
        if (grouped) toc += '</ol></li>';
        toc += `<li><a href="p${i}.xhtml">${xml(p.chapter)}</a><ol>`;
        grouped = true;
      }
      toc += `<li><a href="p${i}.xhtml#poem">${xml(p.title)}</a></li>`;
    }
    if (grouped) toc += '</ol></li>';
    const contents = l('Cuprins', 'Contents');
    page(
      'nav',
      contents,
      `<h1>${xml(meta.title)}</h1><p>${xml(meta.subtitle)}</p><p>${xml(meta.author)}</p>
    <nav epub:type="toc" id="toc"><h2>${contents}</h2><ol>${toc}</ol></nav>`,
    );
    for (const [i, p] of meta.poems.entries()) {
      page(
        'p' + i,
        p.title,
        `${p.chapter ? '<h2>' + xml(p.chapter) + '</h2>' : ''}<section id="poem" xml:lang="${p.lang}" lang="${p.lang}"><h1>${xml(p.title)}</h1><p><i>${xml(p.author)}</i></p><div>${p.body}</div></section>`,
      );
    }
    files.push([
      'EPUB/book.opf',
      `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
   <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${xml(meta.title)}</dc:title><dc:language>${lang}</dc:language><dc:creator>${xml(meta.author)}</dc:creator><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata>
   <manifest>${manifest}</manifest><spine>${spine}</spine></package>`,
    ]);
    return zip(files);
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function paint(c, meta, print) {
    const pad = print ? Math.round((meta.spine * 300) / 25.4) : 0,
      front = print ? 1800 : 1600,
      height = print ? 2700 : 2560;
    c.width = print ? front * 2 + pad : front;
    c.height = height;
    const ctx = c.getContext('2d');
    const bg = { navy: '#102d45', forest: '#123c36', ink: '#302137' }[meta.ink] || '#102d45';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, height);
    ctx.textAlign = 'center';
    function words(value, y, size, maxLines, italic = false) {
      let lines;
      do {
        ctx.font = (italic ? 'italic ' : '') + size + 'px Georgia, serif';
        lines = [''];
        for (const word of value.split(/\s+/)) {
          const candidate = (lines.at(-1) + ' ' + word).trim();
          if (ctx.measureText(candidate).width > front * 0.78 && lines.at(-1)) lines.push(word);
          else lines[lines.length - 1] = candidate;
        }
        if (lines.length <= maxLines || size <= 28) break;
        size -= 4;
      } while (true);
      lines.forEach((v, i) =>
        ctx.fillText(v, front / 2, y + (i - (lines.length - 1) / 2) * size * 1.14, front * 0.8),
      );
    }
    if (print) {
      ctx.fillStyle = '#e2bc7e';
      words('P O E T I O', height * 0.83, 56, 1);
      ctx.fillStyle = '#fff7e2';
      words(meta.author, height * 0.49, 72, 3, true);
      words(meta.title, height * 0.62, 65, 4);
      ctx.fillStyle = '#0003';
      ctx.fillRect(front, 0, pad, height);
      if (pad >= 60) {
        ctx.save();
        ctx.translate(front + pad / 2, height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#f0daae';
        ctx.font = '40px Georgia';
        ctx.fillText(meta.title, 0, 12, height * 0.82);
        ctx.restore();
      }
      ctx.translate(front + pad, 0);
    }
    ctx.strokeStyle = '#e2bc7e';
    ctx.lineWidth = 3;
    ctx.strokeRect(70, 70, front - 140, height - 140);
    ctx.fillStyle = '#e2bc7e';
    words('P O E T I O', height * 0.105, 50, 1);
    for (let j = 0; j < 12; j++) {
      const y = height * 0.24 + j * 15;
      ctx.beginPath();
      ctx.moveTo(front * 0.29, y);
      ctx.bezierCurveTo(front * 0.43, y - 240, front * 0.57, y + 240, front * 0.71, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff7e2';
    words(meta.title, height * 0.51, 144, 4);
    ctx.fillStyle = '#efd2a1';
    words(meta.subtitle, height * 0.725, 70, 3, true);
    ctx.fillStyle = '#fff7e2';
    words(meta.author, height * 0.89, 77, 3);
  }
  P.editionControls = ({
    book,
    poems,
  }) => `<div id="edition" class="extra" data-author="${esc(book.author_name)}">
  <details><summary>${l('Capitole opționale', 'Optional chapters')}</summary><p>${l('Introdu un titlu acolo unde începe un capitol. Se aplică acestei ediții.', 'Add a title where a chapter starts. Applies to this edition.')}</p>
  ${poems.map((p, i) => `<label>${i + 1}. ${esc(p.title)}<input maxlength="90" data-chapter="${i}" placeholder="${l('Titlu de capitol', 'Chapter title')}"></label>`).join('')}</details>
  <canvas id="cover-preview" aria-label="${l('Copertă', 'Cover')}"></canvas>
  <div class="extra-row"><button data-produce="epub">EPUB 3 ↓</button><button data-produce="ebook" class="btn-ghost">${l('Copertă digitală', 'eBook cover')} · PNG ↓</button></div>
  <label>${l('Cotor în milimetri (1–50)', 'Spine in millimetres (1–50)')}<input type="number" id="spine" required step="0.1" min="1" max="50" value="10"></label>
  <button data-produce="spread" class="btn-ghost">${l('Copertă desfășurată', 'Full print cover')} · PNG ↓</button>
  <small>${l('Format 6 × 9 in, 1.800 × 2.700 px pe față, fără margine de tăiere. Verifică dimensiunea cotorului la tipografie.', '6 × 9 in, 1,800 × 2,700 px per side, no bleed. Confirm spine width with your printer.')}</small>
  <output role="status"></output></div>`;
  P.updateChapters = () => {
    $$('[data-chapter-heading]').forEach((n) => n.remove());
    const toc = $$('.print-volume ol li');
    for (const input of $$('[data-chapter]')) {
      const value = input.value.trim(),
        index = input.dataset.chapter;
      if (!value) continue;
      for (const parent of [toc[index], $('#bk-' + index)]) {
        const heading = document.createElement('strong');
        heading.dataset.chapterHeading = '';
        heading.textContent = value;
        parent.prepend(heading);
      }
    }
  };
  P.setupEdition = (id) => {
    const preview = $('#cover-preview'),
      box = $('#edition'),
      out = $('output', box);
    function metadata() {
      return {
        title: $('.pt-cover h2').textContent,
        author: box.dataset.author,
        subtitle: $('#book-subtitle').value,
        spine: $('#spine').valueAsNumber,
        ink: $('#book-color').value,
      };
    }
    const update = () => paint(preview, metadata(), false);
    $('#book-subtitle').onchange = $('#book-color').onchange = update;
    $('.pt-binding').ontoggle = () => {
      if ($('.pt-binding')?.open) update();
    };
    for (const b of $$('[data-produce]', box))
      b.onclick = async () => {
        const type = b.dataset.produce,
          print = type === 'spread';
        if (print && !$('#spine').reportValidity()) return;
        const meta = metadata();
        out.textContent = l('Se pregătește…', 'Preparing…');
        b.disabled = true;
        try {
          const chapters = $$('[data-chapter]', box);
          meta.poems = $$('.reader-page').map((el, i) => {
            const body = $('.poem-full', el);
            // Preserve only the line spans and formatting generated by poemHtml.
            const markup = (node) => {
              if (node.nodeType === 3) return xml(node.data);
              const tag = node.localName;
              if (!['span', 'b', 'i'].includes(tag)) return '';
              const cls = ['ln', 'pc'].includes(node.className) ? ' class="' + node.className + '"' : '';
              return '<' + tag + cls + '>' + Array.from(node.childNodes, markup).join('') + '</' + tag + '>';
            };
            return {
              chapter: chapters[i].value.trim(),
              title: $('h2', el).textContent,
              author: $('.small a', el).textContent,
              lang: /^[a-z]{2,3}$/.test(body.lang) ? body.lang : 'und',
              body: Array.from(body.childNodes, markup).join(''),
            };
          });
          const canvas = document.createElement('canvas');
          paint(canvas, meta, print);
          const png = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
          if (!png) throw Error();
          const blob = type === 'epub' ? await epub(meta, png) : png;
          download(blob, id + (type === 'epub' ? '.epub' : print ? '-print.png' : '-cover.png'));
          out.textContent = l('Fișier pregătit.', 'File ready.');
        } catch {
          out.textContent = l(
            'Export nereușit. Reîncarcă pagina și încearcă din nou.',
            'Export failed. Reload the page and retry.',
          );
        } finally {
          b.disabled = false;
        }
      };
  };
})();
