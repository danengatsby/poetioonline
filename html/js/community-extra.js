(() => {
  'use strict';
  const { api, pages, esc: h, enc, $, $$ } = P;
  const l = (a, b) => (P.lang === 'ro' ? a : b);
  const login = (p) => `<p><a class="btn" href="${P.loginLink(p)}">${l('Intră în cont', 'Sign in')}</a></p>`;
  const reset = () => P.route({ keepScroll: true });
  function act(btn, fn) {
    btn.onclick = async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await fn();
      } catch (err) {
        P.toast(err.message);
      } finally {
        btn.disabled = false;
      }
    };
  }
  P.promotions = ({
    sponsor: s,
    selection: w,
  }) => `${w ? `<section class="extra-pick"><span>★ ${l('Alegerea autorului', 'Author’s choice')}</span><a href="/poem/${enc(w.slug)}">${h(w.title)}</a> · ${h(w.pen_name)}</section>` : ''}
${s ? `<section class="extra-ad"><small>${l('Sponsorizat de', 'Sponsored by')} ${h(s.brand)}</small><h3><a href="${h(s.link)}" target="_blank" rel="noopener noreferrer sponsored nofollow">${h(s.title)} ↗</a></h3><p>${h(s.body)}</p><a href="/sponsors">${l('Despre publicitate', 'About advertising')}</a></section>` : ''}`;
  P.artPanel = (kind, slug, media = {}, mine, staff, selected = false) => {
    const cover = kind === 'cover',
      { revision, caption, video } = media,
      can = mine && P.ME?.premium;
    if (!mine && !revision && !video) return '';
    const name = cover
      ? l('Coperta profilului', 'Profile cover')
      : l('Imagine și videoclip', 'Image and video');
    const id = cover ? 'profile-cover' : 'poem-images';
    return `<section class="extra-art" id="${id}" data-art="${kind}" data-slug="${h(slug)}">
 ${revision ? `<figure><img class="extra-${kind}" src="/api/art/${kind}/${enc(slug)}?v=${enc(revision)}" alt="${h(caption || '')}">${caption ? `<figcaption>${h(caption)}</figcaption>` : ''}</figure>` : ''}
 ${video ? `<div><button class="btn-ghost" data-player="${h(video)}">▶ ${l('Încarcă videoclipul de pe YouTube', 'Load video from YouTube')}</button> <a class="small" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/watch?v=${h(video)}">YouTube ↗</a></div>` : ''}
 ${
   mine || (staff && (revision || video))
     ? `<details class="extra"><summary>${name} · ★ Premium</summary>
 ${
   can
     ? `<form class="extra-form">
 <label>${l('Imagine proprie · JPG, PNG sau WebP, max. 8 MB', 'Your image · JPG, PNG or WebP, up to 8 MB')}
 <input name="file" type="file" accept="image/jpeg,image/png,image/webp" ${cover ? 'required' : ''}></label>
 <small>${cover ? l('Imaginea se decupează central în format 3:1.', 'The image is centre-cropped to 3:1.') : l('Fotografia apare lângă textul publicat.', 'The image appears with the published poem.')}</small>
 ${
   cover
     ? ''
     : `<label>${l('Descrierea imaginii', 'Picture description')}<input name="caption" maxlength="160" value="${h(caption || '')}"></label>
 ${revision ? `<label><input type="checkbox" name="clear"> ${l('Elimină fotografia', 'Remove picture')}</label>` : ''}
 <label>${l('Adresă YouTube', 'YouTube URL')}<input name="video" type="url" maxlength="500" placeholder="https://www.youtube.com/watch?v=…" value="${video ? 'https://www.youtube.com/watch?v=' + h(video) : ''}"></label>`
 }
 <button>${l('Salvează', 'Save')}</button><output role="status"></output></form>`
     : mine
       ? `<a href="/premium">${l('Solicită acces gratuit', 'Request free access')}</a>`
       : ''
 }
 ${revision || video ? `<button class="btn-ghost" data-clear-art>${l('Elimină materialele', 'Remove media')}</button>` : ''}
 </details>`
     : ''
 }
 ${mine && !cover && (can || selected) ? `<button class="btn-ghost btn-sm" data-selection="${selected ? 1 : 0}">${selected ? l('Retrage din rotația de pe pagina principală', 'Remove from homepage rotation') : l('Alege pentru rotația Premium de pe pagina principală', 'Select for the Premium homepage rotation')}</button>` : ''}
 </section>`;
  };
  async function resize(file, cover) {
    if (
      !file.size ||
      file.size > 8 * 1024 * 1024 ||
      !['image/jpeg', 'image/webp', 'image/png'].includes(file.type)
    )
      throw Error(l('Verifică formatul și dimensiunea.', 'Check file type and size.'));
    const bitmap = await createImageBitmap(file);
    try {
      const w = bitmap.width,
        he = bitmap.height,
        cw = cover ? Math.min(w, he * 3) : w,
        ch = cover ? cw / 3 : he;
      const c = document.createElement('canvas'),
        ctx = c.getContext('2d');
      for (let scale = Math.min(1, 1440 / Math.max(cw, ch)); ; scale *= 0.76) {
        c.width = Math.max(1, Math.round(cw * scale));
        c.height = Math.max(1, Math.round(ch * scale));
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bitmap, (w - cw) / 2, (he - ch) / 2, cw, ch, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', 0.84).split(',')[1];
        if (data.length < 93000) return data;
        if (c.width < 120) throw Error(l('Alege o imagine mai mică.', 'Use a smaller image.'));
      }
    } finally {
      bitmap.close();
    }
  }
  P.setupArt = () => {
    const el = $('[data-art]');
    if (!el) return;
    const { art, slug } = el.dataset,
      endpoint = '/me/art/' + art + '/' + enc(slug),
      form = $('form', el);
    const play = $('[data-player]', el);
    if (play)
      play.onclick = () => {
        const frame = document.createElement('iframe');
        frame.src = 'https://www.youtube-nocookie.com/embed/' + enc(play.dataset.player);
        frame.title = l('Videoclipul autorului', 'Author video');
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        play.replaceWith(frame);
      };
    if (form)
      form.onsubmit = async (e) => {
        e.preventDefault();
        const b = $('button', form),
          o = $('output', form);
        if (b.disabled) return;
        b.disabled = true;
        o.textContent = l('Se salvează…', 'Saving…');
        try {
          const fd = new FormData(form),
            f = fd.get('file'),
            image = f.size ? await resize(f, art === 'cover') : null;
          await api('POST', endpoint, {
            image,
            clear: fd.has('clear'),
            caption: fd.get('caption'),
            video: fd.get('video')?.trim(),
          });
          if (el.isConnected) reset();
        } catch (err) {
          o.textContent = err.message;
        } finally {
          b.disabled = false;
        }
      };
    const remove = $('[data-clear-art]', el);
    if (remove)
      remove.onclick = () =>
        P.confirmDo(l('Elimini materialele publicate?', 'Remove the published media?'), async () => {
          await api('POST', endpoint, { action: 'remove' });
          reset();
        });
    const selection = $('[data-selection]', el);
    if (selection)
      act(selection, async () => {
        await api('POST', '/me/spotlight/' + enc(slug), { remove: selection.dataset.selection === '1' });
        if (el.isConnected) reset();
      });
  };
  for (const key of ['collections', 'quote', 'rewards', 'sponsors']) {
    pages[key] = async (params, id) => {
      const query = new URLSearchParams(params);
      query.delete('id');
      query.set('ui', P.lang);
      if (id) query.set('id', id);
      const r = await api('GET', '/extra/' + key + '?' + query);
      if (r.vote) {
        const button = P.ME
          ? `<button id="quote-vote">♥ ${r.vote.n} · ${r.vote.mine ? l('Retrage votul', 'Withdraw vote') : l('Votează', 'Vote')}</button>`
          : `♥ ${r.vote.n} ${login('/quote/' + id)}`;
        return r.html.replace(
          '<div id="quote-actions"></div>',
          () => `<div id="quote-actions">${button}${P.shareLinks('/quote/' + id, r.title, true)}</div>`,
        );
      }
      return r.html;
    };
  }
  pages.quote.after = (params, id) => {
    const b = $('#quote-vote');
    if (b)
      act(b, async () => {
        await api('POST', '/me/portal/quote', { key: 'c' + (Number(id) - 1) });
        if (b.isConnected) reset();
      });
  };
  pages.collections.after = () => {
    const form = $('#rankings');
    form.onsubmit = (e) => {
      e.preventDefault();
      const q = new URLSearchParams(new FormData(form));
      for (const k of Array.from(q.keys())) if (!q.get(k)) q.delete(k);
      P.go('/collections?' + q);
    };
  };
  pages.sponsors.after = () => {
    const box = $('#sponsor-panel');
    if (!P.ME) {
      box.innerHTML = login('/sponsors');
      return;
    }
    api('GET', '/me/sponsors')
      .then(({ rows, staff, today }) => {
        if (!box.isConnected) return;
        const field = (k, label, max, type = 'text') =>
          `<label>${label}<input required name="${k}" type="${type}" ${type === 'date' ? `min="${today}" value="${today}"` : `maxlength="${max}"`}></label>`;
        const status = {
          pending: l('În analiză', 'In review'),
          approved: l('Aprobat', 'Approved'),
          rejected: l('Refuzat', 'Declined'),
          stopped: l('Oprit', 'Stopped'),
        };
        box.innerHTML = `<form class="extra-form" id="offer">
 <h2>${l('Propune un mesaj', 'Propose a message')}</h2>
 ${field('brand', l('Organizație', 'Organisation'), 80)}${field('title', l('Titlu', 'Title'), 100)}
 <label>${l('Text public', 'Public message')}<textarea maxlength="260" name="body" required rows="3"></textarea></label>
 ${field('link', l('Pagină HTTPS', 'HTTPS page'), 450, 'url')}
 <div class="extra-row">${field('starts', l('Început', 'Start'), 0, 'date')}${field('ends', l('Sfârșit', 'End'), 0, 'date')}</div>
 <small>${l('1–90 de zile. Datele de contact se comunică separat. Mesajele aprobate apar prin rotație.', '1–90 days. Share contact information separately. Approved messages rotate on the homepage.')}</small>
 <button>${l('Trimite spre aprobare', 'Submit for review')}</button><output role="status"></output></form>
 <h2>${staff ? l('Moderare', 'Moderation') : l('Propunerile mele', 'My proposals')}</h2>
 ${
   rows
     .map(
       (x) => `<article class="extra-ad" data-campaign="${x.id}"><b>${status[x.status]} · ${h(x.brand)}</b>
 <h3>${h(x.title)}</h3><p>${h(x.body)}</p><a href="${h(x.link)}" rel="noopener noreferrer nofollow sponsored" target="_blank">${h(x.link)}</a>
 <p>${x.starts} – ${x.ends} ${x.ends < today ? l('· Expirat', '· Ended') : ''} · <a href="/poet/${enc(x.slug)}">${h(x.slug)}</a></p>
 ${x.mine ? `<button data-review="withdraw">${l('Retrage', 'Withdraw')}</button>` : ''}
 ${staff && x.status === 'pending' && !x.mine ? `${x.ends >= today ? `<button data-review="approved">${l('Aprobă', 'Approve')}</button>` : ''} <button data-review="rejected">${l('Respinge', 'Decline')}</button>` : ''}
 ${staff && x.status === 'approved' ? `<button data-review="stopped">${l('Oprește', 'Stop')}</button>` : ''}</article>`,
     )
     .join('') || l('Nicio propunere.', 'No proposals yet.')
 }`;
        const form = $('#offer', box);
        form.onsubmit = async (e) => {
          e.preventDefault();
          const b = $('button', form);
          b.disabled = true;
          try {
            await api('POST', '/me/sponsors', Object.fromEntries(new FormData(form)));
            if (box.isConnected) {
              P.toast(l('Propunere înregistrată', 'Proposal received'));
              reset();
            }
          } catch (err) {
            $('output', form).textContent = err.message;
          } finally {
            b.disabled = false;
          }
        };
        for (const b of $$('[data-review]', box))
          act(b, () =>
            P.confirmDo(l('Confirmi acțiunea?', 'Confirm action?'), async () => {
              await api('POST', '/me/sponsors', {
                id: b.closest('article').dataset.campaign,
                action: b.dataset.review,
              });
              if (box.isConnected) reset();
            }),
          );
      })
      .catch((e) => (box.textContent = e.message));
  };
  pages.rewards.after = () => {
    const box = $('#daily-quiz');
    const leaderboard = (chart) => ` <h2>${l('Top 100 · ultimele 7 zile', 'Top 100 · last 7 days')}</h2>
 <ol class="extra-rank">${chart.map((x) => `<li><a href="/poet/${enc(x.slug)}">${h(x.pen_name)}</a> · ${x.points}</li>`).join('') || '<li>' + l('Prima rundă încheiată deschide clasamentul.', 'Finish a round to open the leaderboard.') + '</li>'}</ol>`;
    if (!P.ME) {
      box.innerHTML =
        `<p>${l('Cinci sau zece întrebări despre forme poetice, imagini sau interpretare. Câștigă insigne pentru prima rundă, un scor perfect, șapte zile de joc și 100 de puncte.', 'Five or ten questions on forms, imagery or close reading. Unlock badges for a first round, a perfect score, seven days of play and 100 points.')}</p>` +
        login('/rewards');
      api('GET', '/quiz/leaderboard')
        .then(({ chart }) => {
          if (box.isConnected) box.insertAdjacentHTML('beforeend', leaderboard(chart));
        })
        .catch((e) => P.toast(e.message));
      return;
    }
    const show = ({ topics, game: g, chart, totals: t, day, why, correct }) => {
      if (!box.isConnected) return;
      const badges = [
        t.games > 0 && l('Prima rundă', 'First round'),
        t.perfect > 0 && l('Rundă perfectă', 'Perfect round'),
        t.games >= 7 && l('7 zile de joc', '7 days played'),
        t.points >= 100 && l('100 de puncte', '100 points'),
      ].filter(Boolean);
      box.innerHTML = `<div class="reward-strip"><b>${t.points} ${l('puncte', 'points')} · ${t.games} ${l('runde', 'rounds')}</b>
 ${badges.map((b) => `<span>★ ${b}</span>`).join('')}</div>
 <div aria-live="polite">${why ? `<p><b>${correct ? l('Corect.', 'Correct.') : l('Mai încearcă.', 'Not quite.')}</b> ${h(why)}</p>` : ''}</div>
 ${
   !g
     ? `<form class="extra-form"><label>${l('Temă', 'Topic')}<select name="topic">${topics.map(([id, n]) => `<option value="${id}">${h(n)}</option>`).join('')}</select></label>
 <label>${l('Întrebări', 'Questions')}<select name="count"><option>5</option><option>10</option></select></label>
 <button>${l('Începe runda', 'Start quiz')}</button></form>`
     : `<h2>${h(g.topic)} · ${g.done ? g.score : g.at + 1} / ${g.count}</h2>
 ${
   g.done
     ? `<p>${l('Punctajul a fost salvat. Revino mâine pentru o nouă rundă.', 'Score saved. Come back tomorrow for a new round.')}</p>`
     : `<h3 tabindex="-1">${h(g.question)}</h3><div class="extra-row">${g.answers.map((v, i) => `<button class="btn-ghost" data-answer="${i}">${h(v)}</button>`).join('')}</div>`
 }`
 }
${leaderboard(chart)}`;
      const post = async (data) => {
        const buttons = $$('button', box);
        buttons.forEach((b) => (b.disabled = true));
        try {
          show(await api('POST', '/me/quiz?ui=' + P.lang, data));
          $('h3', box)?.focus({ preventScroll: true });
        } catch (err) {
          P.toast(err.message);
          if (box.isConnected) reset();
        }
      };
      if (!g)
        $('form', box).onsubmit = (e) => {
          e.preventDefault();
          post({ topic: e.target.elements.topic.value, count: +e.target.elements.count.value });
        };
      else
        for (const b of $$('[data-answer]', box))
          b.onclick = () => post({ answer: +b.dataset.answer, step: g.at, day });
    };
    api('GET', '/me/quiz')
      .then(show)
      .catch((e) => (box.textContent = e.message));
  };
})();
