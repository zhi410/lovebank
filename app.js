// 默契挑戰網頁：出題 → 傳連結 → 對方猜 → 結果。題庫在 questions.js（由 tool/make_quiz_bank.py 產生）。
// 對方的答案只有在猜完那一題之後，伺服器才會給。
(() => {
  const API = 'https://btikbuqjawtryznwoehx.supabase.co/functions/v1/quiz';
  const SITE = 'https://zhi410.github.io/lovebank/';
  const STORE = {
    ios: 'https://apps.apple.com/app/id6835877857',
    android: 'https://play.google.com/store/apps/details?id=com.lovebank.couple.app',
  };
  const $ = document.getElementById('m');
  const mem = {};
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
    set: (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); } catch { /* 無痕模式 */ } },
  };
  const params = new URLSearchParams(location.search);
  let en = (params.get('lang') || store.get('lang') || navigator.language || 'zh').toLowerCase().slice(0, 2) !== 'zh';
  const t = (zh, e) => (en ? e : zh);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 出題：qs／ans／extra；猜題：play（伺服器回傳的內容）
  const S = { view: 'load', name: store.get('name') || '', qs: [], ans: [], step: 0, code: null, token: null, owner: null, play: null, plays: [], err: '' };
  let busy = false;

  /** 題目文字：n 沒給＝自己填答案。英文暱稱放進中文句子時補上空格。 */
  function question(id, n) {
    const q = QUIZ_BANK[id - 1];
    if (!q) return '';
    if (n == null) return en ? q[1] : q[0].replace('{n}', '我');
    return en ? q[2].split('{n}').join(n) : mix(q[0], n);
  }
  /** 把暱稱放進中文句子：英文或數字的前後補空格，句首和標點後面不補。 */
  function mix(text, n) {
    const pad = /^[\x21-\x7e]/.test(n) ? ' ' : '', tail = /[\x21-\x7e]$/.test(n) ? ' ' : '';
    return text.replace(/(^|，)?\{n\}/, (_, b) => (b === undefined ? pad : b) + n + tail);
  }
  const option = (id, i) => (QUIZ_BANK[id - 1] || [])[en ? 4 : 3]?.[i] ?? '';
  const praise = (n) => t(
    ['重新認識一次也不錯', '還有很多可以聊', '還有很多可以聊', '有在認真聽', '很懂，差一點點', '全對，真的很熟'],
    ['Time to get to know each other', 'Plenty left to talk about', 'Plenty left to talk about', 'You’ve been listening', 'So close to perfect', 'Perfect. You really know them'])[n];

  async function api(action, body) {
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...body }) });
    return r.json();
  }
  const errText = (e) => ({
    name: t('請填一個暱稱', 'Please enter a nickname'),
    limit: t('今天玩的人太多了，明天再試試看', 'Too many quizzes today. Please try again tomorrow'),
    full: t('這份題目已經有很多人猜過，不能再猜了', 'This quiz has reached its limit of players'),
  }[e] || t('沒有連上，請檢查網路再按一次', 'Couldn’t connect. Check your network and try again'));

  // ───── 愛心：一片＝一題。hit 歸位、miss 歪在旁邊、wait 還沒猜、out 散開 ─────
  const P = 'M150 262C62 200 14 150 14 90 14 46 48 14 88 14c26 0 49 14 62 37 13-23 36-37 62-37 40 0 74 32 74 76 0 60-48 110-136 172Z';
  const CUT = [8, 62, 112, 160, 208, 268], OFF = [-34, 30, -26, 36, -30];
  const tilt = (i) => (i > 0 && i < 5 ? (i % 2 ? 9 : -9) : 0);
  const slice = (i) => `M-60 ${CUT[i] + (i ? 2 : -20)}L360 ${CUT[i] + (i ? 2 : -20) + tilt(i)}V${CUT[i + 1] - 2 + tilt(i + 1)}L-60 ${CUT[i + 1] - 2}Z`;
  const shift = (s, i) => (s === 'miss' || s === 'out' ? OFF[i] : 0);
  function heart(st, cls = '', label = '') {
    return `<svg class="heart ${cls}" viewBox="0 0 300 276" role="img" aria-label="${esc(label || t('切成五片的愛心', 'A heart cut into five slices'))}"><defs>${
      st.map((_, i) => `<clipPath id="h${i}"><path d="${slice(i)}"/></clipPath>`).join('')}</defs>${
      st.map((s, i) => `<g class="${s}" style="transform:translateX(${shift(s, i)}px)"><path d="${P}" clip-path="url(#h${i})"/></g>`).join('')}</svg>`;
  }
  const slices = (p) => [0, 1, 2, 3, 4].map((i) => (p.guesses[i] == null ? 'wait' : p.guesses[i] === p.answers[i] ? 'hit' : 'miss'));

  // ───── 畫面 ─────
  const top = (right) => `<div class="top"><div class="brand"><img src="icon.png" alt="">LoveBank</div>${right || `<button class="link" data-do="lang">${en ? '繁體中文' : 'English'}</button>`}</div>`;
  const nameField = (hint) => `<label for="n">${t('你的暱稱', 'Your nickname')}</label><input id="n" maxlength="8" autocomplete="nickname" value="${esc(S.name)}"><p class="small">${hint}</p><div class="err" role="alert">${esc(S.err)}</div>`;
  const rows = (p, owner) => p.questions.map((q, i) => {
    const ok = p.guesses[i] === p.answers[i];
    return `<div class="row"><b>${esc(question(q, owner))}</b><span class="${ok ? 'y' : 'n'}">${ok ? t('猜對了：', 'Correct: ') : t('答案是：', 'Answer: ')}${esc(option(q, p.answers[i]))}</span>${ok ? '' : `<span>${t('猜了：', 'Guessed: ')}${esc(option(q, p.guesses[i]))}</span>`}</div>`;
  }).join('');
  const ua = navigator.userAgent, isIos = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1), isAndroid = /Android/.test(ua);
  const download = () => `<div class="box"><div class="dl"><img src="icon.png" alt=""><div><b>${t('每天一題，慢慢變懂', 'One question a day')}</b><p>${t('LoveBank 每天出一題給你們兩個，都回答了才看得到對方的答案。', 'LoveBank asks you both a question every day. You see each other’s answer once you’ve both replied.')}</p></div></div>${
    isAndroid ? '' : `<a class="btn" href="${STORE.ios}">${t('到 App Store 免費下載', 'Get it on the App Store')}</a>`}${
    isIos ? '' : `<a class="btn" href="${STORE.android}">${t('到 Google Play 免費下載', 'Get it on Google Play')}</a>`}</div>`;
  const foot = () => `<p class="foot">${t('30 天後自動刪除', 'Deleted after 30 days')}・<a href="https://zhi410.github.io/lovebank-legal/privacy.html?lang=${en ? 'en' : 'zh'}">${t('隱私權政策', 'Privacy')}</a></p>`;
  const OUT = ['out', 'out', 'out', 'out', 'out'];

  const V = {
    load: () => `${top()}<p class="load" role="status">${t('讀取中…', 'Loading…')}</p>`,
    home: () => `${top()}<h1>${t('TA 有多懂你？', 'How well do they know you?')}</h1><p>${t('選 5 題，先填你的答案，再把連結傳給另一半猜。不用註冊，也不用下載。', 'Answer 5 questions about yourself, then send the link and see if they can guess. No sign-up, no download.')}</p>${heart(OUT)}<div class="push"><button class="btn" data-do="name">${t('開始出題', 'Make my quiz')}</button></div>${foot()}`,
    name: () => `${top()}<h2>${t('對方會看到誰出的題？', 'Who should they see this from?')}</h2>${nameField(t('最多 8 個字，只有拿到連結的人看得到。', 'Up to 8 characters. Only people with the link can see it.'))}<div class="push"><button class="btn" data-do="ask">${t('下一步', 'Next')}</button></div>`,
    ask: () => { const q = S.qs[S.step]; return `<div class="top"><span class="bar">${t(`第 ${S.step + 1} 題，共 5 題`, `Question ${S.step + 1} of 5`)}</span><button class="link" data-do="swap">${t('換一題', 'Swap')}</button></div><h2>${esc(question(q))}</h2><p>${t('選你自己的答案', 'Pick your own answer')}</p><div class="opts">${[0, 1, 2, 3].map((i) => `<button class="opt" data-ans="${i}">${esc(option(q, i))}</button>`).join('')}</div><div class="push">${S.step ? `<button class="link" data-do="back">${t('上一題', 'Back')}</button>` : ''}</div>`; },
    save: () => `${top()}<h2>${t('5 題都選好了', 'All 5 answered')}</h2>${heart(['wait', 'wait', 'wait', 'wait', 'wait'])}<div class="err" role="alert">${esc(S.err)}</div><div class="push"><button class="btn" data-do="create">${t('產生連結', 'Create the link')}</button></div>`,
    share: () => `${top()}<h2>${t('出好了，傳給 TA 猜', 'Ready. Send it over')}</h2>${heart(['wait', 'wait', 'wait', 'wait', 'wait'])}<div class="box"><div class="url">${esc(link())}</div></div><p class="small">${t('連結 30 天內有效。TA 猜完，你用這支手機打開同一個連結就能看結果。', 'The link works for 30 days. Open it again on this device to see the results.')}</p><div class="push"><button class="btn" data-do="send">${t('傳給 TA', 'Send it')}</button><button class="btn sub" data-do="copy">${t('複製連結', 'Copy link')}</button></div>`,
    owner: () => `${top()}<h1>${S.plays.length ? t(`${S.plays.length} 個人猜過你的題目`, S.plays.length === 1 ? '1 person has guessed' : `${S.plays.length} people have guessed`) : t('還沒有人猜', 'No guesses yet')}</h1>${S.plays.length ? `<div class="box">${S.plays.map((p, i) => `<details class="row"${i ? '' : ' open'}><summary>${esc(p.name)}<b>${p.score} / 5</b></summary>${rows({ ...p, questions: S.owner.questions, answers: S.owner.answers }, null)}</details>`).join('')}</div>` : `<p>${t('把連結傳出去，猜完就會出現在這裡。', 'Send the link. Results will show up here.')}</p>${heart(['wait', 'wait', 'wait', 'wait', 'wait'])}`}<div class="push"><button class="btn" data-do="send">${t('再傳給別人', 'Send it to someone')}</button><button class="btn sub" data-do="again">${t('出一份新的', 'Make a new one')}</button></div>${download()}${foot()}`,
    open: () => { const n = esc(S.owner.owner_name); return `${top()}<h1>${t(esc(mix('{n}想知道你有多懂 TA', S.owner.owner_name)), `How well do you know ${n}?`)}</h1><p>${t(esc(mix('5 題，猜猜{n}選了哪個答案。猜對一題，愛心就補回一片。', S.owner.owner_name)), `Guess what ${n} picked in 5 questions. Each right answer puts a slice of the heart back.`)}</p>${heart(OUT)}<div class="push">${nameField(t(esc(mix('讓{n}知道是誰猜的，最多 8 個字。', S.owner.owner_name)), `So ${n} knows it was you. Up to 8 characters.`))}<button class="btn" data-do="start">${t('開始猜', 'Start guessing')}</button></div>${foot()}`; },
    guess: () => {
      const p = S.play, i = S.step, q = p.questions[i], g = p.guesses[i], done = g != null, n = esc(p.owner_name);
      return `<div class="top"><span class="bar">${t(`第 ${i + 1} 題，共 5 題`, `Question ${i + 1} of 5`)}</span><span class="bar">${t(`猜對 ${p.score} 題`, `${p.score} right`)}</span></div>${heart(slices(p), 'mini', t(`猜對 ${p.score} 題`, `${p.score} right`))}<h2>${esc(question(q, p.owner_name))}</h2><div class="opts" aria-live="polite">${[0, 1, 2, 3].map((o) => `<button class="opt ${done ? (o === p.answers[i] ? 'right' : o === g ? 'wrong' : '') : ''}" data-guess="${o}"${done ? ' disabled' : ''}>${esc(option(q, o))}${done && o === p.answers[i] ? `<small>${o === g ? t('猜對了', 'Correct') : t(esc(mix('{n}的答案', p.owner_name)), `${n}’s answer`)}</small>` : done && o === g ? `<small>${t('你猜的', 'Your guess')}</small>` : ''}</button>`).join('')}</div><div class="err" role="alert">${esc(S.err)}</div>${done ? `<div class="push"><button class="btn" data-do="next">${i < 4 ? t('下一題', 'Next') : t('看結果', 'See the result')}</button></div>` : ''}`;
    },
    result: () => { const p = S.play; return `${top()}<div class="head"><h1>${praise(p.score)}</h1><div class="score">${p.score}<small> / 5</small></div></div>${heart(slices(p), '', t(`五題猜對 ${p.score} 題`, `${p.score} of 5 right`))}<button class="btn" data-do="again">${t('換我出題給 TA', 'My turn to make one')}</button><button class="btn sub" data-do="picture">${t('存成圖片分享', 'Share as a picture')}</button><div class="box">${rows(p, p.owner_name)}</div>${download()}${foot()}`; },
    gone: () => `${top()}<h1>${t('這個連結已經失效', 'This link no longer works')}</h1><p>${t('可能超過 30 天，或出題的人收回了。你也可以自己出一份。', 'It may be over 30 days old, or its owner removed it. You can make your own instead.')}</p>${heart(['miss', 'miss', 'miss', 'miss', 'miss'])}<div class="push"><button class="btn" data-do="again">${t('換我出題', 'Make my own')}</button></div>`,
    offline: () => `${top()}<h1>${t('沒有連上', 'Couldn’t connect')}</h1><p>${t('請檢查網路，再試一次。', 'Check your network and try again.')}</p><div class="push"><button class="btn" data-do="reload">${t('再試一次', 'Try again')}</button></div>`,
  };
  const link = () => `${SITE}?c=${S.code}`;

  function draw() {
    document.documentElement.lang = en ? 'en' : 'zh-Hant';
    document.title = t('默契挑戰｜TA 有多懂你？', 'How well do they know you? | LoveBank');
    $.innerHTML = V[S.view]();
  }
  function go(view) { S.view = view; S.err = ''; draw(); scrollTo(0, 0); $.focus({ preventScroll: true }); }
  function fail(e) { S.err = errText(e); draw(); }

  /** 5 題不重複的隨機題目。 */
  function pick() {
    const all = QUIZ_BANK.map((_, i) => i + 1);
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    S.qs = all.slice(0, 5); S.pool = all.slice(5); S.ans = []; S.step = 0;
  }
  function readName() {
    const v = document.getElementById('n').value.trim().slice(0, 8);
    S.name = v;
    if (!v) { fail('name'); document.getElementById('n').focus(); return false; }
    store.set('name', v);
    return true;
  }

  async function load() {
    const code = (params.get('c') || '').toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code)) return go(params.has('c') ? 'gone' : 'home');
    S.code = code;
    S.view = 'load'; draw();
    try {
      const saved = store.get(`play:${code}`);
      if (saved) {
        const p = await api('play', { play: saved });
        if (p.id) { S.play = p; S.step = Math.min(p.guesses.length, 4); return go(p.finished_at ? 'result' : 'guess'); }
      }
      const token = store.get(`own:${code}`);
      const r = await api('open', { code, ...(token ? { token } : {}) });
      if (r.error === 'not_found') return go('gone');
      if (r.error) return go('offline');
      S.owner = r;
      if (r.role === 'owner') { S.plays = r.plays; return go('owner'); }
      go('open');
    } catch { go('offline'); }
  }

  async function once(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); } catch { fail('net'); } finally { busy = false; }
  }

  const DO = {
    lang() { const n = document.getElementById('n'); if (n) S.name = n.value; en = !en; store.set('lang', en ? 'en' : 'zh'); draw(); },
    name() { go('name'); },
    ask() { if (readName()) { pick(); go('ask'); } },
    swap() { const old = S.qs[S.step]; S.qs[S.step] = S.pool.shift(); S.pool.push(old); draw(); },
    back() { S.step--; go('ask'); },
    create: () => once(async () => {
      const r = await api('create', { name: S.name, questions: S.qs, answers: S.ans });
      if (r.error) return fail(r.error);
      S.code = r.code; S.token = r.token;
      store.set(`own:${r.code}`, r.token);
      history.replaceState(null, '', `?c=${r.code}`);
      go('share');
    }),
    async send() {
      const text = t('5 題猜猜看，你有多懂我？', 'Can you guess my answers to these 5 questions?');
      if (navigator.share) { try { await navigator.share({ text, url: link() }); } catch { /* 使用者取消 */ } return; }
      DO.copy();
    },
    async copy() {
      let ok = true;
      try { await navigator.clipboard.writeText(link()); } catch { ok = false; }
      const b = $.querySelector('[data-do=copy]') || $.querySelector('[data-do=send]');
      if (b) b.textContent = ok ? t('已複製', 'Copied') : t('請長按上面的連結複製', 'Press and hold the link to copy it');
    },
    start: () => once(async () => {
      if (!readName()) return;
      const r = await api('start', { code: S.code, name: S.name });
      if (r.error === 'not_found') return go('gone');
      if (r.error) return fail(r.error);
      store.set(`play:${S.code}`, r.id);
      S.play = r; S.step = 0; go('guess');
    }),
    next() { if (S.step < 4) { S.step++; go('guess'); } else go('result'); },
    again() { history.replaceState(null, '', location.pathname); S.code = S.owner = S.play = null; go(S.name ? 'name' : 'home'); },
    reload() { load(); },
    picture: () => once(picture),
    closepic() { document.querySelector('.pic')?.remove(); },
  };

  $.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.do) return DO[b.dataset.do]();
    if (b.dataset.ans) {
      if (busy) return;
      busy = true;
      S.ans[S.step] = +b.dataset.ans;
      b.classList.add('on');
      setTimeout(() => { busy = false; if (S.step < 4) { S.step++; go('ask'); } else go('save'); }, 240);
    } else if (b.dataset.guess) {
      once(async () => {
        const i = S.step;
        b.classList.add('on');
        let r;
        try { r = await api('guess', { play: S.play.id, index: i, choice: +b.dataset.guess }); } catch (x) { b.classList.remove('on'); throw x; }
        if (r.error === 'not_found') return go('gone');
        if (r.error) return fail(r.error);
        S.play.guesses[i] = r.guess; S.play.answers[i] = r.answer; S.play.score = r.score; S.err = '';
        draw();
        // 這一片從旁邊滑進來
        const g = $.querySelectorAll('.heart g')[i], to = g.style.transform;
        g.style.transition = 'none'; g.style.transform = `translateX(${OFF[i] * 2.4}px)`; g.getBoundingClientRect(); g.style.transition = ''; g.style.transform = to;
        $.querySelector('[data-do=next]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    }
  });
  $.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'n') { e.preventDefault(); $.querySelector('.push .btn')?.click(); } });

  // ───── 結果圖（1080×1350） ─────
  async function picture() {
    const p = S.play, c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 1080; c.height = 1350;
    const font = (s) => `600 ${s}px -apple-system,"PingFang TC","Noto Sans TC",sans-serif`;
    const text = (v, y, size, color, max = 940) => { let s = size; do { x.font = font(s); s -= 2; } while (x.measureText(v).width > max && s > 24); x.fillStyle = color; x.fillText(v, 540, y); };
    x.fillStyle = '#a9bcfb'; x.fillRect(0, 0, 1080, 1350);
    x.textAlign = 'center';
    text(t(mix(`${S.play.name}${/[\x21-\x7e]$/.test(S.play.name) ? ' ' : ''}猜{n}`, p.owner_name).trim(), `${S.play.name} guessing ${p.owner_name}`), 130, 46, '#40507f');
    text(praise(p.score), 222, 76, '#1b264f');
    const shape = new Path2D(P);
    slices(p).forEach((s, i) => {
      x.save(); x.translate(540 - 150 * 2.25 + shift(s, i) * 2.25, 290); x.scale(2.25, 2.25);
      x.clip(new Path2D(slice(i))); x.fillStyle = s === 'hit' ? '#e8457a' : '#f7b3c8'; x.fill(shape); x.restore();
    });
    text(`${p.score} / 5`, 1050, 130, '#1b264f');
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect ? x.roundRect(70, 1130, 940, 150, 36) : x.rect(70, 1130, 940, 150); x.fill();
    const icon = new Image(); icon.src = 'icon.png'; await icon.decode().catch(() => {});
    if (icon.naturalWidth) x.drawImage(icon, 100, 1155, 100, 100);
    x.textAlign = 'left';
    x.fillStyle = '#1b264f'; x.font = font(40); x.fillText(t('LoveBank 默契挑戰', 'LoveBank couple quiz'), 230, 1198);
    x.fillStyle = '#40507f'; x.font = font(30); x.fillText(t('App Store／Google Play 搜尋 LoveBank', 'Search LoveBank on the App Store or Google Play'), 230, 1246, 750);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'lovebank-quiz.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    // LINE、IG 內建瀏覽器不能直接存 → 顯示圖片讓人長按
    const box = document.createElement('div');
    box.className = 'pic';
    box.innerHTML = `<img alt="${esc(t('結果圖', 'Result picture'))}" src="${c.toDataURL('image/png')}"><p>${t('長按圖片就能儲存', 'Press and hold the picture to save it')}</p><button class="btn sub" data-do="closepic">${t('關閉', 'Close')}</button>`;
    $.appendChild(box);
  }

  load();
})();
