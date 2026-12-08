import { scenes, notebooks } from './scenes.mjs?v=1';

const get = id => document.getElementById(id);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function makeNotebook(index) {
  const book = notebooks[index + 1];
  if (!book) return null;
  const shell = element('details', '', 'inline-notebook');
  shell.append(element('summary', book.heading || '場景札記'));
  if (book.stops) {
    const timeline = element('ol', '', 'scene-timeline');
    for (const [location, detail] of book.stops) {
      const row = element('li');
      row.append(element('strong', location), element('span', detail));
      timeline.append(row);
    }
    shell.append(timeline);
  }
  if (book.cards) {
    const cards = element('div', '', 'notebook-cards');
    for (const [title, detail, href] of book.cards) {
      const card = element('section', '', 'notebook-card');
      card.append(element('h3', title), element('p', detail));
      if (href) {
        const link = element('a', '回看這一章 →');
        link.href = href;
        card.append(link);
      }
      cards.append(card);
    }
    shell.append(cards);
  }
  if (book.note) shell.append(element('p', book.note, 'scene-editor-note'));
  return shell;
}

function makeIllustration(index, cue) {
  const figure = element('figure', '', 'inline-scene');
  const picture = element('img', '', 'inline-scene-image');
  picture.width = 720;
  picture.height = 468;
  picture.loading = 'lazy';
  picture.decoding = 'async';
  picture.alt = cue.title + ' · 章節插畫';
  picture.src = './scene-' + String(index + 1).padStart(2, '0') + '.webp';
  const caption = element('figcaption');
  caption.append(element('strong', cue.title), element('span', cue.caption));
  figure.append(picture, caption);
  const notebook = makeNotebook(index);
  if (notebook) figure.append(notebook);
  return figure;
}

export function setupImmersion(settings, saveSettings, announce) {
  const toggle = get('reader-sound');
  if (!toggle) return { bind() {}, clear() {} };
  const bar = get('reader').querySelector('.reader-bar');
  const artSetting = get('show-inline-art');
  const soundSetting = get('immersive-audio');
  const soundState = get('reader-sound-state');
  const Context = window.AudioContext || window.webkitAudioContext;
  let active = null;
  let context = null;
  let current = null;
  let cachedSound = null;
  let frame = 0;
  let failedThisVisit = false;

  function updateControls() {
    toggle.hidden = !active || !Context;
    toggle.setAttribute('aria-pressed', String(settings.sceneAutoAudio));
    const playing = Boolean(current?.source);
    soundState.textContent = playing ? '播放中' : settings.sceneAutoAudio ? '開' : '關';
    if (active) active.anchor.dataset.soundPlaying = String(playing);
    soundSetting.checked = settings.sceneAutoAudio;
    soundSetting.disabled = !Context;
    artSetting.checked = settings.sceneArt;
  }

  function stopSound() {
    const session = current;
    if (!session) return;
    current = null;
    session.abort.abort();
    if (session.source) {
      const now = context.currentTime;
      session.gain.gain.setTargetAtTime(0, now, 0.007);
      session.source.stop(now + 0.035);
    }
    updateControls();
  }

  // Use the text's visible height, excluding text already under the sticky bar.
  function visibleText() {
    if (!active?.anchor.isConnected || document.hidden || document.querySelector('dialog[open]')) return 0;
    const viewport = window.visualViewport;
    const top = Math.max(bar.getBoundingClientRect().bottom, viewport?.offsetTop ?? 0);
    const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
    const rect = active.anchor.getBoundingClientRect();
    return Math.max(0, Math.min(rect.bottom, bottom) - Math.max(rect.top, top));
  }

  async function playSound(cue) {
    const session = { abort: new AbortController(), source: null };
    current = session;
    try {
      if (cachedSound?.key !== cue.sound) {
        const response = await fetch('./sound-' + cue.sound + '.mp3', { signal: session.abort.signal });
        if (!response.ok) throw new Error('Cannot load chapter sound');
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (current !== session) return;
        cachedSound = { key: cue.sound, buffer };
      }
      if (current !== session || visibleText() < 1 || context.state !== 'running') {
        if (current === session) stopSound();
        return;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = 0.52;
      source.buffer = cachedSound.buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(context.destination);
      source.addEventListener('ended', () => {
        source.disconnect();
        gain.disconnect();
      }, { once: true });
      session.source = source;
      session.gain = gain;
      source.start();
      updateControls();
    } catch {
      if (current !== session) return;
      failedThisVisit = true;
      stopSound();
    }
  }

  function updateSound() {
    frame = 0;
    const visible = visibleText();
    if (visible < 1) failedThisVisit = false;
    if (!settings.sceneAutoAudio || context?.state !== 'running' || visible < 1) {
      stopSound();
    } else if (visible >= 8 && !current && !failedThisVisit) {
      playSound(active.cue);
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(updateSound);
  }

  async function enableSound() {
    if (!Context || !settings.sceneAutoAudio) return;
    try {
      if (!context) {
        context = new Context();
        context.addEventListener('statechange', schedule);
      }
      if (context.state !== 'running') await context.resume();
      schedule();
    } catch {
      announce('此瀏覽器目前無法播放音景。');
    }
  }

  function setSound(on) {
    settings.sceneAutoAudio = on;
    failedThisVisit = false;
    saveSettings();
    if (!on) stopSound();
    updateControls();
    if (on) enableSound();
  }

  toggle.addEventListener('click', () => {
    const shouldEnable = !settings.sceneAutoAudio || context?.state !== 'running';
    setSound(shouldEnable);
  });
  soundSetting.addEventListener('change', () => setSound(soundSetting.checked));

  artSetting.addEventListener('change', () => {
    settings.sceneArt = artSetting.checked;
    if (active) {
      const headerBottom = bar.getBoundingClientRect().bottom;
      const paragraphs = get('chapter-body').querySelectorAll(':scope > p');
      const visibleParagraph = Array.from(paragraphs).find(paragraph => {
        const rect = paragraph.getBoundingClientRect();
        return rect.bottom > headerBottom && rect.top < innerHeight;
      });
      const original = visibleParagraph?.getBoundingClientRect().top;
      active.figure.hidden = !settings.sceneArt;
      if (visibleParagraph) {
        window.scrollBy({ top: visibleParagraph.getBoundingClientRect().top - original, behavior: 'instant' });
      }
    }
    saveSettings();
    schedule();
  });

  // A returning reader's stored preference can use their first page gesture.
  function restoreSound(event) {
    if (active && settings.sceneAutoAudio && context?.state !== 'running' &&
        !event.target.closest('#reader-sound, #immersive-audio')) enableSound();
  }
  document.addEventListener('pointerup', restoreSound);
  document.addEventListener('keydown', restoreSound);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule, { passive: true });
  window.visualViewport?.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSound();
    schedule();
  });
  addEventListener('pagehide', stopSound);
  const observer = new MutationObserver(schedule);
  for (const modal of document.querySelectorAll('dialog')) {
    observer.observe(modal, { attributes: true, attributeFilter: ['open'] });
  }

  function clear() {
    stopSound();
    active?.figure.remove();
    active = null;
    failedThisVisit = false;
    updateControls();
    schedule();
  }

  function bind(index, chapter, blocks) {
    clear();
    const cue = scenes[index];
    if (!cue) return;
    const position = chapter.blocks.findIndex(([tag, text]) => tag === 'p' && text.startsWith(cue.anchor));
    if (position < 0) return;
    const anchor = blocks[position];
    const figure = makeIllustration(index, cue);
    anchor.dataset.sceneAnchor = 'true';
    figure.hidden = !settings.sceneArt;
    anchor.after(figure);
    active = { cue, anchor, figure };
    updateControls();
    schedule();
  }

  updateControls();
  return { bind, clear };
}
