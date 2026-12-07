import { novel } from './novel.mjs';
import { readEpub } from './epub.mjs';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const namespace = 'until-i-come.v1.';
const volumes = [
  ['第一卷', '跟隨', '第 1–16 章'], ['第二卷', '見證', '第 17–25 章'],
  ['第三卷', '傳承', '第 26–35 章'], ['第四卷', '啟示', '第 36–44 章']
];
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
if (marks.sample && !marks[novel.id]) {
  marks[novel.id] = marks.sample;
  save('marks', marks);
}
let progress = load('progress', {});
let settings = { size: 20, space: '2.1', theme: 'paper', ...load('settings', {}) };
let active = null;
let restoring = false;
let persistTimer;
const route = (id, n) => `#read/${id}/${n}`;
const source = id => {
  if (id === novel.id || id === 'sample') return novel;
  return book?.id === id ? book : null;
};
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
  const film = $('#opening-film');
  film?.addEventListener('playing', () => hero.classList.add('film-ready'));
  film?.addEventListener('error', () => hero.classList.remove('film-ready'));
  let heroVisible = true;
  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    updateMotion();
  }).observe(hero);
  let paused = load('motion-paused', false);
  function updateMotion() {
    const reduced = motionPreference.matches || navigator.connection?.saveData;
    const playing = !reduced && !paused && !document.hidden && heroVisible;
    hero.classList.toggle('motion-playing', playing);
    if (film) {
      if (playing) {
        if (!film.hasAttribute('src')) film.src = film.dataset.src;
        film.play().catch(() => {});
      } else film.pause();
    }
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

function directoryGroup(label, name, range) {
  const details = element('details', undefined, 'volume');
  const header = element('summary');
  if (label) header.append(element('small', label));
  header.append(element('strong', name));
  if (range) header.append(element('small', range));
  const body = element('div', undefined, 'volume-content');
  details.append(header, body);
  return { details, body };
}

function renderDirectory() {
  const items = volumes.map(([label, name, range]) => {
    const { details, body } = directoryGroup(label, name, range);
    novel.chapters.forEach((chapter, index) => {
      if (chapter.volume.startsWith(label)) body.append(chapterLink(chapter.title, novel.id, index));
    });
    return details;
  });
  const backMatter = directoryGroup('', '書末資料');
  novel.chapters.forEach((chapter, index) => {
    if (chapter.volume === '書末資料') backMatter.body.append(chapterLink(chapter.title, novel.id, index));
  });
  items.push(backMatter.details);
  if (book) {
    const local = directoryGroup('已匯入 EPUB', book.title);
    book.chapters.forEach((chapter, index) => local.body.append(chapterLink(chapter.title, book.id, index)));
    items.push(local.details);
  }
  $('#volume-links').replaceChildren(...items);
}
function updateStart() {
  const last = progress[novel.id];
  const landingLink = $('#start-reading');
  landingLink.href = route(novel.id, last?.index ?? 0);
  landingLink.firstChild.textContent = last ? '繼續閱讀 ' : '開始閱讀 ';
  const label = $('#resume-label');
  label.hidden = !last;
  if (last) label.textContent = novel.chapters[last.index]?.title || '';
}
function openWristScene() {
  const dialog = $('#wrist-scene');
  const image = $('.scene-image');
  if (!image.hasAttribute('src')) image.src = image.dataset.src;
  dialog.showModal();
}

function renderBlock([tag, content]) {
  if (tag === 'dl') {
    const list = element('dl', undefined, 'reference-list');
    for (const [term, detail] of content) {
      list.append(element('dt', term), element('dd', detail));
    }
    return list;
  }
  const heading = ['h2', 'h3'].includes(tag) ? tag : tag === 'dt' ? 'h3' : 'p';
  return element(heading, content, content === '（全文完）' ? 'story-end' : '');
}

function renderReader() {
  const match = /^#read\/([a-z0-9]+)\/(\d+)$/.exec(location.hash);
  const currentBook = match && source(match[1]);
  const index = match ? Number(match[2]) : null;
  const chapter = currentBook?.chapters[index];
  if (chapter && match[1] === 'sample') history.replaceState(history.state, '', route(novel.id, index));
  if ($('#library').open) $('#library').close();
  if ($('#story-entry')?.open) $('#story-entry').close();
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
  $('#reader-edition').textContent = currentBook.id === novel.id ? '公開全文' : currentBook.title;
  const firstChapter = index === 0 && currentBook.title === novel.title;
  const blocks = chapter.blocks.map(renderBlock);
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
  const books = book ? [novel, book] : [novel];
  const results = [];
  const bookmarks = [];
  for (const b of books) {
    const fromLibrary = b.id === novel.id ? '' : '（已匯入）';
    const matches = text => text.toLocaleLowerCase().includes(q);
    b.chapters.forEach((ch, n) => {
      if (q && (matches(ch.title) || ch.blocks.some(([tag, value]) =>
        tag === 'dl' ? value.some(pair => pair.some(matches)) : matches(value)))) {
        results.push(chapterLink(ch.title + fromLibrary, b.id, n));
      }
    });
    for (const index of marks[b.id] || []) {
      if (!b.chapters[index]) continue;
      const li = element('li');
      li.append(chapterLink(b.chapters[index].title + fromLibrary, b.id, index));
      bookmarks.push(li);
    }
  }
  if (!q) results.push(element('p', book ? `可搜尋公開全文與已匯入的《${book.title}》。` : '可搜尋《直到我來》四卷 44 章及書末資料。', 'muted'));
  else if (!results.length) results.push(element('p', '找不到符合的章節。', 'muted'));
  $('#search-results').replaceChildren(...results);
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
applySettings();
renderReader();
