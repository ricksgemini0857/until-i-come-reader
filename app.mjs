import { sample } from './sample.mjs';
import { readEpub } from './epub.mjs';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const namespace = 'until-i-come.v1.';
const volumes = [
  ['第一卷', '跟隨', '第 1–16 章'], ['第二卷', '見證', '第 17–25 章'],
  ['第三卷', '傳承', '第 26–35 章'], ['第四卷', '啟示', '第 36–44 章']
];
const world = {
  people: [
    ['約翰', '加利利漁夫西庇太的兒子，雅各的弟弟。在漁船上醒來後，他開始注意到自己熟悉的動作裡藏著說不清的異樣。'],
    ['雅各', '約翰的哥哥。嘴上催補漁網，手裡仍留著半塊麥餅給弟弟。'],
    ['安得烈', '和約翰同樣來自伯賽大。兩人跟隨施洗約翰，並在河邊一起聽見他指認耶穌。']
  ],
  places: [
    ['加利利海北岸', '漁船、麻繩、淺淺的船底積水。第一章從漁家的清晨開始。'],
    ['約旦河外伯大尼', '施洗約翰在此活動。小說第一章由加利利漁船轉到這處河畔。'],
    ['拔摩海島', '第四卷的重要場景。詳情可在讀到該卷後，對照書末考據附錄。']
  ],
  notes: [
    ['小說與經文', '本書以聖經事件為骨架。穿越、現代記憶及回歸屬小說的架空設定。'],
    ['第一章經文錨點', '約翰福音 1:35–42，馬可福音 1:19–20。未具名門徒在本小說中採約翰的推定。'],
    ['如何閱讀附錄', '全文 EPUB 書末收有作者後記及考據附錄，可查看經文明載、歷史推定、教會傳統與小說補白的區別。']
  ]
};
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(namespace + key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(namespace + key, JSON.stringify(value)); return true; }
  catch { return false; }
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function announce(text) {
  const region = $('#status');
  region.textContent = text;
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => { region.textContent = ''; }, 5200);
}

let book = load('book', null);
let marks = load('marks', {});
let progress = load('progress', {});
let settings = { size: 20, space: '2.1', theme: 'paper', ...load('settings', {}) };
let active = null;
let restoring = false;
let persistTimer;
const route = (id, n) => `#read/${id}/${n}`;
const source = id => book?.id === id ? book : id === 'sample' ? sample : null;
function chapterLink(text, id, n) {
  const a = element('a', text);
  a.href = route(id, n);
  return a;
}
function button(text, action) {
  const node = element('button', text);
  node.type = 'button';
  if (action) node.addEventListener('click', action);
  return node;
}

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
function setupMotion(toggle) {
  const hero = $('#home');
  let paused = load('motion-paused', false);
  function updateMotion() {
    const reduced = motionPreference.matches || navigator.connection?.saveData;
    hero.classList.toggle('motion-playing', !reduced && !paused && !document.hidden);
    toggle.hidden = Boolean(reduced);
    toggle.textContent = paused ? '播放背景動態' : '暫停背景動態';
  }
  toggle.addEventListener('click', () => {
    paused = !paused;
    save('motion-paused', paused);
    updateMotion();
  });
  motionPreference.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', updateMotion);
  updateMotion();
}
const motionToggle = $('#motion-toggle');
if (motionToggle) setupMotion(motionToggle);

function renderDirectory() {
  const onStory = book?.title === sample.title;
  const items = volumes.map(([label, name, range], i) => {
    const details = element('details', undefined, 'volume');
    const header = element('summary');
    header.append(element('small', label), element('strong', name), element('small', range));
    const body = element('div', undefined, 'volume-content');
    if (onStory) {
      book.chapters.forEach((ch, n) => {
        if (ch.volume.startsWith(label)) body.append(chapterLink(ch.title, book.id, n));
      });
    } else if (i === 0) body.append(chapterLink('第 1 章：約旦河畔的凝望（選段）', 'sample', 0));
    if (!body.children.length) body.append(button('匯入 EPUB 後閱讀本卷', chooseFile));
    details.append(header, body);
    return details;
  });
  if (book) {
    const extra = book.chapters.map((ch, n) => ({ ch, n })).filter(({ch}) =>
      !onStory || !volumes.some(([label]) => ch.volume.startsWith(label)));
    if (extra.length) {
      const other = element('details', undefined, 'volume');
      const header = element('summary');
      header.append(element('strong', onStory ? '書末資料' : book.title));
      const list = element('div', undefined, 'volume-content');
      extra.forEach(({ch, n}) => list.append(chapterLink(ch.title, book.id, n)));
      other.append(header, list);
      items.push(other);
    }
  }
  $('#volume-links').replaceChildren(...items);
  $('#edition-note').textContent = book
    ? `已匯入《${book.title}》。電子書儲存在目前的瀏覽器。`
    : '公開試閱提供第一章選段。匯入 EPUB 後可閱讀全書，檔案只保存在這個瀏覽器。';
}
function updateStart() {
  const lastBook = book || sample;
  const last = progress[lastBook.id];
  const landingLink = $('#start-reading');
  landingLink.href = route(lastBook.id, last?.index ?? 0);
  landingLink.firstChild.textContent = last ? '繼續閱讀 ' : book ? '開啟電子書 ' : '開始試閱 ';
  const label = $('#resume-label');
  label.hidden = !last;
  if (last) label.textContent = lastBook.chapters[last.index]?.title || '';
}
function renderWorld(key) {
  all('[data-world]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.world === key)));
  $('#world-content').replaceChildren(...world[key].map(([title, copy]) => {
    const card = element('details', undefined, 'card');
    card.append(element('summary', title), element('p', copy));
    return card;
  }));
}

function openWristScene() {
  const dialog = $('#wrist-scene');
  const image = $('.scene-image');
  if (!image.hasAttribute('src')) image.src = image.dataset.src;
  dialog.showModal();
}

function renderReader() {
  const match = /^#read\/([a-z0-9]+)\/(\d+)$/.exec(location.hash);
  const currentBook = match && source(match[1]);
  const index = match ? Number(match[2]) : null;
  const chapter = currentBook?.chapters[index];
  if ($('#library').open) $('#library').close();
  if (!chapter) {
    active = null;
    document.body.dataset.route = 'home';
    $('#reader').hidden = true;
    $('#landing').hidden = false;
    updateStart();
    const target = ['#contents', '#world', '#home'].includes(location.hash) && $(location.hash);
    if (target) requestAnimationFrame(() => target.scrollIntoView());
    else scrollTo({ top: 0, behavior: 'instant' });
    if (match) announce('這個章節需要先匯入對應 EPUB。');
    return;
  }

  const previous = active;
  active = { book: currentBook, index };
  restoring = true;
  document.body.dataset.route = 'reader';
  $('#landing').hidden = true;
  $('#reader').hidden = false;
  $('#chapter-title').textContent = chapter.title;
  $('#chapter-volume').textContent = chapter.volume;
  $('#reader-edition').textContent = currentBook.id === 'sample' ? '公開試閱 · 選段' : currentBook.title;
  const firstChapter = index === 0 && currentBook.title === sample.title;
  const blocks = chapter.blocks.map(([tag, text]) =>
    element(tag === 'p' ? 'p' : ['h2','h3','dt'].includes(tag) ? 'h2' : 'p', text,
      text === '（全文完）' ? 'story-end' : ''));
  if (firstChapter && $('#wrist-scene')) {
    const sceneIndex = chapter.blocks.findIndex(([tag, text]) =>
      tag === 'p' && /盯著[^。]{0,12}左手腕/.test(text));
    if (sceneIndex !== -1) {
      const sceneButton = button('看插畫：空白的左手腕', openWristScene);
      sceneButton.className = 'scene-button';
      sceneButton.setAttribute('aria-haspopup', 'dialog');
      blocks.splice(sceneIndex + 1, 0, sceneButton);
    }
  }
  $('#chapter-body').replaceChildren(...blocks);
  $('#chapter-context').replaceChildren();
  if (firstChapter) {
    const note = element('details', undefined, 'chapter-note');
    note.append(element('summary', '旁註 · 這是哪一段故事？'),
      element('p', '本章從加利利海北岸的漁船出發。經文錨點為約翰福音 1:35–42、馬可福音 1:19–20，主角的異樣記憶是小說設定。'));
    $('#chapter-context').append(note);
  }
  if (currentBook.id === 'sample') {
    const cta = element('div', undefined, 'chapter-note');
    cta.append(element('p', '試閱選段到此。匯入《直到我來》的 EPUB，即可繼續讀正文。'), button('匯入 EPUB', chooseFile));
    $('#chapter-context').append(cta);
  }
  for (const [selector, target] of [['#previous-chapter', index - 1], ['#next-chapter', index + 1]]) {
    const link = $(selector);
    link.hidden = !currentBook.chapters[target];
    if (!link.hidden) link.href = route(currentBook.id, target);
  }
  updateBookmark();
  const position = progress[currentBook.id];
  const offset = position?.index === index && !previous ? position.ratio : 0;
  $('#chapter-title').focus({ preventScroll: true });
  requestAnimationFrame(() => {
    scrollTo({ top: Math.round(Math.max(0, document.documentElement.scrollHeight - innerHeight) * offset), behavior: 'instant' });
    restoring = false;
    track();
  });
}
function track() {
  if (!active || restoring) return;
  const height = document.documentElement.scrollHeight - innerHeight;
  const ratio = height > 0 ? Math.min(1, Math.max(0, scrollY / height)) : 1;
  const p = Math.round(ratio * 100);
  $('#progress').style.width = p + '%';
  $('#progress-track').setAttribute('aria-valuenow', p);
  progress[active.book.id] = { index: active.index, ratio };
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => save('progress', progress), 120);
}
addEventListener('scroll', track, { passive: true });
addEventListener('resize', track);
addEventListener('pagehide', () => save('progress', progress));
addEventListener('hashchange', renderReader);

function updateBookmark() {
  if (!active) return;
  const on = (marks[active.book.id] || []).includes(active.index);
  $('#toggle-bookmark').setAttribute('aria-pressed', String(on));
  $('#toggle-bookmark').textContent = on ? '✓ 已存書籤' : '＋ 書籤';
}
$('#toggle-bookmark').addEventListener('click', () => {
  if (!active) return;
  const { book: { id }, index } = active;
  const selected = new Set(marks[id] || []);
  const had = selected.delete(index);
  if (!had) selected.add(index);
  marks[id] = [...selected];
  const stored = save('marks', marks);
  updateBookmark();
  announce(stored ? had ? '已移除書籤' : '已儲存這一章的書籤' : '這個瀏覽器目前無法保存書籤。');
});
function renderLibrary() {
  const q = $('#search').value.trim().toLocaleLowerCase();
  const books = book ? [book, sample] : [sample];
  const results = [];
  const bookmarks = [];
  for (const b of books) {
    b.chapters.forEach((ch, n) => {
      if (q && (ch.title.toLocaleLowerCase().includes(q) ||
          ch.blocks.some(([, p]) => p.toLocaleLowerCase().includes(q)))) {
        results.push(chapterLink(ch.title + (b.id === 'sample' ? '（選段）' : ''), b.id, n));
      }
    });
    for (const index of marks[b.id] || []) {
      if (!b.chapters[index]) continue;
      const li = element('li');
      li.append(chapterLink(b.chapters[index].title + (b.id === 'sample' ? '（選段）' : ''), b.id, index));
      bookmarks.push(li);
    }
  }
  if (!q) results.push(element('p', book ? `已匯入《${book.title}》` : '目前提供《直到我來》公開選段。', 'muted'));
  else if (!results.length) results.push(element('p', '找不到符合的章節。', 'muted'));
  $('#search-results').replaceChildren(...results.slice(0, 35));
  $('#bookmarks').replaceChildren(...(bookmarks.length ? bookmarks : [element('li', '還沒有書籤', 'muted')]));
}
$('#library').addEventListener('click', event => {
  if (event.target.closest('a')) $('#library').close();
});
$('#search').addEventListener('input', renderLibrary);
all('[data-open]').forEach(node => node.addEventListener('click', () => {
  if (node.dataset.open === 'library') renderLibrary();
  $('#' + node.dataset.open).showModal();
}));
all('[data-world]').forEach(node => node.addEventListener('click', () => renderWorld(node.dataset.world)));
function chooseFile() { $('#epub-input').click(); }
all('[data-import]').forEach(node => node.addEventListener('click', chooseFile));
$('#epub-input').addEventListener('change', async event => {
  const [file] = event.target.files;
  if (!file) return;
  event.target.value = '';
  announce('正在讀取電子書…');
  try {
    book = await readEpub(file);
    const stored = save('book', book);
    renderDirectory();
    renderLibrary();
    updateStart();
    if ($('#library').open) $('#library').close();
    location.hash = route(book.id, progress[book.id]?.index ?? 0);
    announce(stored ? `已匯入《${book.title}》` : '已開啟電子書，目前僅能在本次分頁閱讀。');
  } catch (error) {
    announce(error instanceof RangeError ? '電子書檔案結構不完整。' : (error.message || '匯入失敗，請確認 EPUB 檔案。'));
  }
});

function applySettings() {
  document.body.dataset.theme = settings.theme;
  document.documentElement.style.setProperty('--reading-size', settings.size + 'px');
  document.documentElement.style.setProperty('--reading-space', settings.space);
  $('#font-size').value = settings.size;
  $('#font-label').value = settings.size + ' px';
  $('#line-height').value = settings.space;
  $('#reading-theme').value = settings.theme;
}
for (const [selector, key] of [['#font-size', 'size'], ['#line-height', 'space'], ['#reading-theme', 'theme']]) {
  $(selector).addEventListener('input', event => {
    settings[key] = event.target.value;
    save('settings', settings);
    applySettings();
  });
}
addEventListener('keydown', event => {
  if (!active || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      document.querySelector('dialog[open]') || event.target.matches('input, textarea, select, button, summary, a') ||
      window.getSelection()?.toString()) return;
  const selector = event.key === 'ArrowLeft' ? '#previous-chapter' : event.key === 'ArrowRight' ? '#next-chapter' : null;
  if (selector && !$(selector).hidden) $(selector).click();
});

renderDirectory();
renderWorld('people');
applySettings();
renderReader();
