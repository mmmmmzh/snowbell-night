import { Game, DT, MAX_ANGLE, clamp } from './game.js';
import { View } from './view.js';
import { Hud, modalPhase } from './hud.js';
import { AudioScene } from './audio.js';
const $ = id => document.getElementById(id);
const data = __ASSET_DATA__;
const storeKey = 'snowbell-night-v1-';
function read(key, defaultValue) {
  try {
    return JSON.parse(localStorage.getItem(storeKey + key)) ?? defaultValue;
  } catch {
    return defaultValue;
  }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(storeKey + key);
    else localStorage.setItem(storeKey + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
async function preload() {
  const pairs = await Promise.all(
    Object.entries(data).map(async ([key, url]) => {
      const image = new Image();
      // A hidden WebView can defer decode() until its first visible frame.
      // Use load so startup can finish while the window is still occluded.
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Cannot load sprite ' + key));
        image.src = url;
      });
      return [key, image];
    }),
  );
  return Object.fromEntries(pairs);
}

async function init() {
  const assets = await preload();
  const prefs = {
    sound: true,
    music: true,
    effects: true,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  const savedPrefs = read('settings', {});
  for (const k in prefs) if (typeof savedPrefs[k] === 'boolean') prefs[k] = savedPrefs[k];
  const hud = new Hud(assets, prefs);
  const view = new View(assets);
  const audio = new AudioScene(prefs);
  const surface = $('board');
  let best = read('best', 0);
  if (!Number.isSafeInteger(best) || best < 0) best = 0;
  let originalBest = best;
  const save = read('game', null);
  let game = Game.restore(save, event);
  const resumed = !!game;
  if (!game) game = new Game(Date.now(), event);
  view.reduced = prefs.reduced;
  let last = 0,
    accum = 0,
    down = null,
    keys = new Set(),
    dirty = true;
  let ignoreUntil = 0;
  let viewport = '';
  let resizePending = false;
  function refreshViewport() {
    resizePending = false;
    const w = document.documentElement.clientWidth;
    const h = document.documentElement.clientHeight;
    if (!w || !h) return;
    const next = [w, h, window.devicePixelRatio].join('/');
    if (next === viewport) return;
    viewport = next;
    hud.layoutForViewport();
    view.resize(game);
    view.render(game, 0);
    hud.refresh(game, best);
    down = null;
  }
  refreshViewport();
  // A fullscreen transition can dispatch several resize events for one
  // displayed frame. Resize and paint all layers together at the next frame.
  window.addEventListener('resize', () => {
    resizePending = true;
  });
  const lost = new Set();
  for (const layer of document.querySelectorAll('canvas')) {
    layer.addEventListener('contextlost', () => {
      if (layer.id === 'weather' || layer.id === 'festoon') return;
      lost.add(layer);
      view.preserveFrame();
      down = null;
      keys.clear();
      last = 0;
    });
    layer.addEventListener('contextrestored', () => {
      lost.delete(layer);
      viewport = '';
      resizePending = true;
      last = 0;
    });
  }
  function checkpoint() {
    const s = game.snapshot();
    if (s && game.shots > 0) write('game', s);
    else if (game.phase === 'lost') write('game', null);
  }
  function record() {
    const extra = game.score >= game.info.target ? game.bonus : 0;
    const points = game.scoreTotal + extra;
    if (points > best) {
      best = points;
      write('best', best);
    }
  }
  function event(e) {
    view.onEvent(e, game);
    audio.sound(e);
    dirty = true;
    if (e.type === 'catch' || e.type === 'target') hud.jump();
    if (e.type === 'turn' || e.type === 'level') {
      record();
      checkpoint();
      if (modalPhase(game.phase)) openMenu(game.phase);
      if (e.type === 'level') {
        hud.jump();
      }
    }
  }

  function updateSettings() {
    write('settings', prefs);
    hud.refreshPrefs();
    view.reduced = prefs.reduced;
    if (prefs.sound) audio.start();
    audio.sync();
  }
  function toggleSound() {
    prefs.sound = !prefs.sound;
    if (prefs.sound && !prefs.effects && !prefs.music) {
      prefs.effects = true;
      prefs.music = true;
    }
    updateSettings();
    audio.sound({ type: 'ui' });
    hud.toast(prefs.sound ? '声音已开启' : '声音已关闭', 860);
  }
  function openMenu(mode, previous = null) {
    down = null;
    keys.clear();
    accum = 0;
    hud.open(mode, game, best, best > originalBest, previous);
    audio.pause(true);
    ignoreUntil = performance.now() + 180;
    dirty = true;
  }
  function back() {
    if (modalPhase(hud.mode)) return;
    if (hud.previous) {
      openMenu(hud.previous);
      return;
    }
    hud.close();
    audio.pause(false);
    dirty = true;
    accum = 0;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  function pause() {
    if (hud.mode) {
      back();
      return;
    }
    openMenu('pause');
  }
  function restart() {
    hud.close();
    view.reset();
    originalBest = best;
    write('game', null);
    game = new Game(Date.now(), event);
    view.redrawTable(game);
    audio.pause(false);
    audio.sound({ type: 'level' });
    dirty = true;
    accum = 0;
    keys.clear();
    down = null;
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      hud.toast('当前窗口不支持全屏，可尝试按 F11');
    }
    if (hud.mode === 'pause') openMenu('pause');
    resizePending = true;
  }
  function choose(key) {
    if (hud.mode !== 'draft') return;
    if (game.choose(key)) {
      hud.close();
      audio.pause(false);
      dirty = true;
    }
  }
  function action(name) {
    audio.start();
    audio.sound({ type: 'ui' });
    switch (name) {
      case 'guide':
      case 'inventory':
      case 'confirm':
        openMenu(name, hud.mode);
        break;
      case 'back':
        back();
        break;
      case 'restart':
        restart();
        break;
      case 'fullscreen':
        void fullscreen();
        break;
      case 'advance':
        choose(null);
        break;
      case 'endless':
        game.endless();
        break;
      default:
        if (name?.startsWith('pick-')) choose(name.slice(5));
        if (name?.startsWith('toggle-')) {
          const key = name.slice(7);
          prefs[key] = !prefs[key];
          if (key === 'music' || key === 'effects') {
            if (prefs[key]) prefs.sound = true;
            if (!prefs.music && !prefs.effects) prefs.sound = false;
          }
          updateSettings();
          openMenu('pause');
          $('dialog')
            .querySelector('[data-do="' + name + '"]')
            ?.focus({ preventScroll: true });
        }
    }
  }

  $('soundBtn').onclick = e => {
    e.currentTarget.blur();
    toggleSound();
  };
  for (const [id, mode] of [
    ['helpBtn', 'guide'],
    ['pauseBtn', 'pause'],
    ['inventory', 'inventory'],
    ['mobGifts', 'inventory'],
  ]) {
    $(id).onclick = () => {
      audio.start();
      audio.sound({ type: 'ui' });
      openMenu(mode);
    };
  }
  $('dialog').addEventListener('click', e => {
    const item = e.target.closest('[data-do]');
    if (item && !(performance.now() < ignoreUntil && modalPhase(hud.mode))) action(item.dataset.do);
  });
  $('overlay').addEventListener('click', e => {
    if (e.target === $('overlay') && !modalPhase(hud.mode)) back();
  });
  const pos = e => {
    const rect = surface.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * 800) / rect.width,
      y: ((e.clientY - rect.top) * 900) / rect.height,
    };
  };
  function aim(p) {
    game.aimAt(p.x, p.y);
  }
  function launch() {
    audio.start();
    if (game.fire()) {
      keys.clear();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  }

  surface.addEventListener('pointerdown', e => {
    if (hud.mode || e.button !== 0 || !e.isPrimary || down) return;
    e.preventDefault();
    audio.start();
    const p = pos(e);
    if (game.phase === 'ready') {
      down = { id: e.pointerId, phase: 'ready' };
      surface.setPointerCapture(e.pointerId);
      aim(p);
    } else if (game.phase === 'flight') game.wind(p.x >= 400 ? 1 : -1);
  });
  surface.addEventListener('pointermove', e => {
    if (hud.mode || game.phase !== 'ready' || !e.isPrimary) return;
    if (down?.id === e.pointerId || (!down && e.pointerType === 'mouse')) aim(pos(e));
  });
  surface.addEventListener('pointerup', e => {
    if (down?.id !== e.pointerId) return;
    down = null;
    if (game.phase !== 'ready' || hud.mode) return;
    const p = pos(e);
    if (p.x < 0 || p.y < 0 || p.x > 800 || p.y > 900) return;
    aim(p);
    launch();
  });
  for (const ev of ['lostpointercapture', 'pointercancel']) {
    surface.addEventListener(ev, e => {
      if (down?.id === e.pointerId) down = null;
    });
  }
  surface.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'tab' && hud.mode) {
      const choices = [...$('dialog').querySelectorAll('button:not([disabled])')];
      if (e.shiftKey && (document.activeElement === choices[0] || document.activeElement === $('dialog'))) {
        e.preventDefault();
        choices.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === choices.at(-1)) {
        e.preventDefault();
        choices[0]?.focus();
      }
      return;
    }
    if (key === 'm' && !e.repeat) {
      toggleSound();
      return;
    }
    if ((key === 'escape' || key === 'p') && !e.repeat) {
      e.preventDefault();
      pause();
      return;
    }
    if (key === 'f' && !e.repeat) {
      void fullscreen();
      return;
    }
    if (key === 'h' && !e.repeat) {
      if (hud.mode === 'guide') back();
      else if (!hud.mode) openMenu('guide');
      return;
    }
    if (hud.mode) {
      if (
        hud.mode === 'draft' &&
        ['1', '2', '3'].includes(key) &&
        !e.repeat &&
        performance.now() >= ignoreUntil
      ) {
        const card = game.cards[Number(key) - 1];
        if (card) choose(card);
      }
      return;
    }
    if ((key === ' ' || key === 'enter') && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      if (!e.repeat && game.phase === 'ready') launch();
    } else if (['arrowleft', 'a', 'arrowright', 'd'].includes(key)) {
      e.preventDefault();
      const dir = key === 'arrowleft' || key === 'a' ? -1 : 1;
      if (game.phase === 'flight' && !e.repeat) game.wind(dir);
      else if (game.phase === 'ready') {
        if (!e.repeat) game.angle = clamp(game.angle + dir * 0.018, -MAX_ANGLE, MAX_ANGLE);
        keys.add(key);
      }
    }
  });
  window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => {
    down = null;
    keys.clear();
  });
  document.addEventListener('visibilitychange', () => {
    last = 0;
    keys.clear();
    down = null;
    if (document.hidden) {
      if (!hud.mode && game.phase === 'flight') openMenu('pause');
      audio.pause(true);
    } else {
      audio.pause(!!hud.mode);
      resizePending = true;
    }
  });

  function frame(ms) {
    // Do not advance a shot while the player has no valid drawing surface.
    if (lost.size) {
      requestAnimationFrame(frame);
      return;
    }
    if (resizePending) refreshViewport();
    const dt = last ? Math.min((ms - last) / 1000, 0.075) : 0;
    last = ms;
    if (!hud.mode) {
      if (game.phase === 'ready' && keys.size) {
        const dir =
          Number(keys.has('arrowright') || keys.has('d')) - Number(keys.has('arrowleft') || keys.has('a'));
        game.angle = clamp(game.angle + dir * dt * 1.12, -MAX_ANGLE, MAX_ANGLE);
        dirty = true;
      }
      accum += dt;
      while (accum >= DT && !hud.mode) {
        accum -= DT;
        game.tick();
      }
      // Keep the foreground at one cadence both at rest and during aim.
      view.render(game, dt);
    }
    if (dirty) {
      hud.refresh(game, best);
      dirty = false;
    }
    audio.update();
    requestAnimationFrame(frame);
  }
  if (resumed) {
    if (modalPhase(game.phase)) openMenu(game.phase);
    else hud.toast('已继续上次的旅程');
  }
  $('boot').remove();
  requestAnimationFrame(frame);
}
init().catch(error => {
  console.error(error);
  $('boot').textContent = '载入失败，请重新打开游戏。';
});
