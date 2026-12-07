import { scenes, notebooks } from './scenes.mjs?v=1';

const REVEAL_DELAY = 10000;
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const chapterKey = index => String(index + 1).padStart(2, '0');

function sceneNotes(index, caption) {
  const content = [element('p', caption)];
  const notebook = notebooks[index + 1];
  if (!notebook) return content;
  if (notebook.heading) content.push(element('h3', notebook.heading, 'notebook-heading'));
  if (notebook.stops) {
    const timeline = element('ol', '', 'scene-timeline');
    notebook.stops.forEach(([location, detail]) => {
      const row = element('li');
      row.append(element('strong', location), element('span', detail));
      timeline.append(row);
    });
    content.push(timeline);
  }
  if (notebook.cards) {
    const cards = element('div', '', 'notebook-cards');
    notebook.cards.forEach(([title, detail, href]) => {
      const card = element('section', '', 'notebook-card');
      card.append(element('h3', title), element('p', detail));
      if (href) {
        const link = element('a', '回看這一章 →');
        link.href = href;
        card.append(link);
      }
      cards.append(card);
    });
    content.push(cards);
  }
  if (notebook.note) content.push(element('p', notebook.note, 'scene-editor-note'));
  return content;
}

export function setupImmersion(settings, saveSettings, announce) {
  const get = id => document.getElementById(id);
  const rails = get('scene-rails');
  if (!rails) return { bind() {}, refresh() {} };
  const artworkButton = get('show-scene-art');
  const soundButton = get('show-scene-notes');
  const preview = get('scene-preview');
  const caption = get('scene-preview-caption');
  const dialog = get('chapter-scene-dialog');
  const art = get('chapter-scene-art');
  const notes = get('chapter-scene-notes');
  const audio = get('chapter-scene-audio');
  const mode = get('immersive-mode');
  const autoSound = get('immersive-audio');
  const playerLabel = get('chapter-scene-sound-title');
  const jump = get('jump-to-scene');
  const stopSoundButton = get('stop-scene-audio');
  function updateAudioControl() {
    const playing = !audio.paused && !audio.ended;
    stopSoundButton.hidden = !playing;
    jump.hidden = playing;
  }
  for (const event of ['play', 'pause', 'ended', 'emptied']) {
    audio.addEventListener(event, updateAudioControl);
  }
  let active = null;
  let available = false;
  let timer = 0;
  let frame = 0;

  function stopTimer() {
    clearTimeout(timer);
    timer = 0;
  }

  function stopAudio() {
    audio.pause();
    if (audio.readyState > 0) audio.currentTime = 0;
  }

  function withinReadingArea() {
    if (!active?.anchor.isConnected || document.hidden) return false;
    const visibleHeight = window.visualViewport?.height ?? innerHeight;
    const top = get('reader')?.querySelector('.reader-bar')?.getBoundingClientRect().bottom ?? 0;
    const bottom = visibleHeight - (innerWidth <= 1100 ? 100 : 38);
    const rect = active.anchor.getBoundingClientRect();
    const visible = Math.min(rect.bottom, bottom) - Math.max(rect.top, top + 10);
    return visible >= Math.min(45, rect.height * 0.55) && rect.height > 0;
  }

  function ensureSound() {
    const url = './sound-' + active.cue.sound + '.mp3';
    if (audio.getAttribute('src') !== url) audio.src = url;
    playerLabel.textContent = active.cue.listen;
  }

  function unlock(automatic) {
    if (available || !active) return;
    available = true;
    stopTimer();
    rails.dataset.revealed = 'true';
    preview.src = './scene-' + chapterKey(active.index) + '.webp';
    preview.hidden = false;
    caption.textContent = active.cue.title;
    caption.hidden = false;
    if (automatic && settings.sceneAutoAudio) {
      ensureSound();
      audio.volume = 0.42;
      audio.play().catch(() => {});
    }
  }

  function tick() {
    frame = 0;
    const eligible = active && !available && settings.immersion === 'auto' &&
      !document.querySelector('dialog[open]') && withinReadingArea();
    if (!eligible) {
      stopTimer();
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = 0;
        if (active && settings.immersion === 'auto' &&
            !document.querySelector('dialog[open]') && withinReadingArea()) unlock(true);
      }, REVEAL_DELAY);
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function locate() {
    active.anchor.focus({ preventScroll: true });
    active.anchor.scrollIntoView({ block: 'center', behavior: 'instant' });
    announce('已移到這一章的場景段落。');
    schedule();
  }

  function openPanel(kind) {
    if (!active || settings.immersion === 'off') return;
    if (!available && !withinReadingArea()) {
      locate();
      return;
    }
    unlock(false);
    get('chapter-scene-title').textContent = active.cue.title;
    art.hidden = kind !== 'art';
    notes.hidden = kind !== 'notes';
    if (kind === 'art') {
      const image = art.querySelector('img');
      image.src = preview.src;
      image.alt = active.cue.title + ' · 章節插畫';
      art.querySelector('figcaption').textContent = active.cue.caption;
    } else {
      get('chapter-scene-note-body').replaceChildren(...sceneNotes(active.index, active.cue.caption));
      ensureSound();
    }
    dialog.showModal();
  }

  function refresh() {
    mode.value = settings.immersion;
    autoSound.checked = settings.sceneAutoAudio;
    autoSound.disabled = settings.immersion !== 'auto';
    const show = Boolean(active && settings.immersion !== 'off');
    rails.hidden = !show;
    document.body.classList.toggle('has-scene-rails', show);
    if (!show || !settings.sceneAutoAudio) stopAudio();
    schedule();
  }

  mode.addEventListener('change', () => {
    settings.immersion = mode.value;
    saveSettings();
    refresh();
  });
  autoSound.addEventListener('change', () => {
    settings.sceneAutoAudio = autoSound.checked;
    saveSettings();
    refresh();
  });
  artworkButton.addEventListener('click', () => openPanel('art'));
  soundButton.addEventListener('click', () => openPanel('notes'));
  jump.addEventListener('click', () => { if (active) locate(); });
  stopSoundButton.addEventListener('click', stopAudio);
  dialog.addEventListener('close', stopAudio);
  dialog.addEventListener('click', event => {
    if (event.target.closest('a[href^="#read/"]')) dialog.close();
  });
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAudio();
    schedule();
  });
  const modalObserver = new MutationObserver(schedule);
  document.querySelectorAll('dialog').forEach(modal => {
    modalObserver.observe(modal, { attributes: true, attributeFilter: ['open'] });
  });

  function bind(index, chapter, blocks) {
    stopTimer();
    stopAudio();
    audio.removeAttribute('src');
    audio.load();
    if (dialog.open) dialog.close();
    active = null;
    available = false;
    rails.dataset.revealed = 'false';
    preview.hidden = true;
    preview.removeAttribute('src');
    caption.hidden = true;
    caption.textContent = '';
    const cue = scenes[index];
    if (cue) {
      const position = chapter.blocks.findIndex(([tag, text]) => tag === 'p' && text.startsWith(cue.anchor));
      if (position >= 0) {
        const anchor = blocks[position];
        anchor.tabIndex = -1;
        anchor.dataset.sceneAnchor = 'true';
        active = { index, cue, anchor };
      }
    }
    refresh();
  }

  return { bind, refresh };
}
