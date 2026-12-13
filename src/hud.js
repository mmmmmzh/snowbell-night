import { GIFTS, clamp } from './game.js';
import { LEVELS, stageInfo } from './levels.js';
const $ = id => document.getElementById(id);
const icon = name => '<svg aria-hidden="true"><use href="#ic-' + name + '"/></svg>';
const asset = (id, cls = '') => '<img data-art="' + id + '" alt="" class="' + cls + '">';
const fmt = n => Math.round(n).toLocaleString('en-US');
const labelLevel = g =>
  g.level < LEVELS.length ? '第 ' + (g.level + 1) + ' 关' : '无尽 ' + (g.level + 1 - LEVELS.length);
const closeBtn =
  '<button class="round dialogClose" data-do="back" aria-label="关闭" title="关闭 (Esc)">' +
  icon('close') +
  '</button>';
const btn = (text, act, symbol = '', extra = '') =>
  '<button class="action ' +
  extra +
  '" data-do="' +
  act +
  '">' +
  (symbol ? icon(symbol) : '') +
  text +
  '</button>';
const small = (text, act) => '<button class="textBtn" data-do="' + act + '">' + text + '</button>';
const heading = text => '<h2 id="dialogTitle">' + text + '</h2>';
const stats = values =>
  '<div class="hudStats">' +
  values.map(([key, val]) => '<div>' + key + '<strong>' + fmt(val) + '</strong></div>').join('') +
  '</div>';
const step = (pic, title, detail) =>
  '<div class="step"><div>' + pic + '</div><div><b>' + title + '</b><p>' + detail + '</p></div></div>';
const toggle = (setting, text, prefs) =>
  '<button class="opt" aria-pressed="' +
  prefs[setting] +
  '" data-do="toggle-' +
  setting +
  '">' +
  text +
  '</button>';
const contact = () => matchMedia('(pointer: coarse)').matches;
export const modalPhase = p => ['draft', 'won', 'lost'].includes(p);
function text(id, value) {
  const node = $(id);
  if (node.textContent !== String(value)) node.textContent = value;
}
function giftInfo(g) {
  return g.owned
    .map(k => {
      const gift = GIFTS[k];
      return step(asset(gift.icon), gift.name, gift.desc);
    })
    .join('');
}

export class Hud {
  constructor(assets, prefs) {
    this.assets = assets;
    this.prefs = prefs;
    this.mode = null;
    this.previous = null;
    this.layout = null;
    this.setImages(document);
    $('village').style.backgroundImage = 'url(' + assets.village.src + ')';
    this.refreshPrefs();
  }
  setImages(root) {
    for (const img of root.querySelectorAll('img[data-art]')) img.src = this.assets[img.dataset.art].src;
  }
  refreshPrefs() {
    const on = this.prefs.sound;
    const name = on ? '关闭声音' : '打开声音';
    $('soundIcon').setAttribute('href', on ? '#ic-audio' : '#ic-muted');
    $('soundBtn').classList.toggle('off', !on);
    $('soundBtn').setAttribute('aria-label', name);
    $('soundBtn').setAttribute('aria-pressed', String(on));
    $('soundBtn').title = name + ' (M)';
    document.body.classList.toggle('reduced', this.prefs.reduced);
  }
  layoutForViewport() {
    const w = document.documentElement.clientWidth,
      h = document.documentElement.clientHeight;
    const mode = w / h >= 1.31 ? 'wide' : w / h >= 1.01 ? 'medium' : 'phone';
    this.layout = mode;
    const margin = mode === 'phone' ? 10 : 12;
    const minWidth = mode === 'wide' ? 1490 : mode === 'medium' ? 1150 : 800;
    const short = mode === 'phone' && h / w < 1.58;
    const minHeight = mode === 'phone' ? (short ? 1120 : 1410) : 900;
    const zoom = Math.min((w - 6) / minWidth, (h - margin) / minHeight);
    const stageW = mode === 'wide' ? clamp(w / zoom, minWidth, 1840) : minWidth;
    const stageH = mode === 'phone' ? clamp((h - margin) / zoom, minHeight, 1600) : 900;
    const stage = $('stage');
    document.body.dataset.layout = mode;
    document.body.classList.toggle('short', short);
    stage.style.setProperty('--zoom', zoom);
    stage.style.setProperty('--inset', mode === 'medium' ? '175px' : (stageW - 800) / 4 + 'px');
    stage.style.setProperty('--boardTop', (short ? (stageH - 900) / 2 + 18 : 319) + 'px');
    stage.style.width = stageW + 'px';
    stage.style.height = stageH + 'px';
  }
  jump() {
    if (this.prefs.reduced) return;
    const b = $('buddy');
    b.classList.remove('jump');
    void b.offsetWidth;
    b.classList.add('jump');
  }
  toast(message, duration = 1420) {
    clearTimeout(this.toastTimer);
    text('toast', message);
    $('toast').hidden = false;
    this.toastTimer = setTimeout(() => ($('toast').hidden = true), duration);
  }
  hint(g) {
    const flight = g.phase === 'flight' || g.phase === 'settle';
    let a, b;
    if (flight) {
      if (g.score >= g.info.target) [a, b] = ['目标达成！', '接着冲高分吧！'];
      else if (g.phase === 'settle')
        [a, b] = g.caught ? ['雪橇接住啦！', '返还一颗雪球'] : ['本球得分', '+' + fmt(g.gain)];
      else if (g.winds > 0)
        [a, b] = [contact() ? '点球桌左侧或右侧' : '点击球桌左侧或右侧', '吹风改变方向！'];
      else [a, b] = ['雪橇接住雪球', '就能多玩一球！'];
    } else if (!g.turn) {
      if (g.level > 0)
        [a, b] = [
          g.firstTwin ? '双球齐发！' : '瞄准金星和金铃',
          g.firstTwin ? '快试试双倍薄荷' : '打出高连击！',
        ];
      else [a, b] = contact() ? ['拖动瞄准', '松开发射雪球！'] : ['移动鼠标瞄准', '点击发射雪球！'];
    } else if (g.stock === 1) [a, b] = ['还差 ' + fmt(g.info.target - g.score) + ' 分', '最后一球，加油！'];
    else if (g.refreshed) [a, b] = ['彩球补满啦！', '再来一发！'];
    else if (g.last?.caught) [a, b] = ['接住雪球啦！', '免费再来一球'];
    else if (g.last?.combo > 24) [a, b] = [g.last.combo + ' 连击！', '再试一次吧！'];
    else if (g.last?.combo === 0) [a, b] = ['下一球看准虚线', '试试打金铃！'];
    else
      [a, b] = [
        ['打中金星', '本球得分倍率提高'],
        ['雪橇接住雪球', '就能多玩一球！'],
        ['连击每满 4 次', '倍率就加 0.25！'],
        ['击中薄荷糖', '一颗变两颗！'],
      ][g.turn % 4];
    text('tipA', a);
    text('tipB', b);
  }
  refresh(g, best) {
    const active = g.phase === 'flight' || g.phase === 'settle';
    $('stage').classList.toggle('hasGifts', !!g.owned.length);
    $('stage').classList.toggle('flying', active);
    $('board').classList.toggle('inflight', active);
    $('magic').hidden = active;
    $('comboPanel').hidden = !active;
    $('inventory').hidden = active || !g.owned.length;
    $('mobGifts').hidden = active || !g.owned.length;
    $('smallCombo').hidden = !active;
    text('level', labelLevel(g));
    text('levelName', g.info.name.split(' · ').at(-1));
    text('score', fmt(g.score));
    text('stock', g.stock);
    text('target', fmt(g.info.target));
    text('starHint', '得分倍率 +' + (g.has('glow') ? '1' : '0.5'));
    text('itemCount', g.owned.length);
    text('bestValue', fmt(best));
    text('combo', g.combo);
    text('chainCaption', g.combo >= 24 ? '雪夜狂欢' : g.combo >= 12 ? '精彩连击' : '本球连击');
    $('combo').classList.toggle('hot', g.combo >= 12);
    text('multi', '×' + g.mult);
    text('gain', '+' + fmt(g.gain));
    text('windLabel', g.winds ? '吹风 × ' + g.winds : '吹风已用完');
    text('smallCombo', g.combo + ' 连击  ×' + g.mult);
    // Rapid hits used to restart two scale animations on every score change.
    // Keep the digits stationary; the progress meter can move continuously.
    $('fill').style.transform = 'scaleX(' + clamp(g.score / g.info.target, 0, 1) + ')';
    $('scoreBar').setAttribute('aria-valuenow', Math.min(g.score, g.info.target));
    $('scoreBar').setAttribute('aria-valuemax', g.info.target);
    $('goal').classList.toggle('reached', g.score >= g.info.target);
    const pearls = $('pearls');
    if (pearls.childElementCount !== g.levelBalls) {
      pearls.innerHTML = '<span></span>'.repeat(g.levelBalls);
      pearls.classList.toggle('extra', g.levelBalls > 7);
    }
    [...pearls.children].forEach((el, i) => el.classList.toggle('gone', i >= g.stock));
    this.hint(g);
    if (!active)
      text(
        'status',
        labelLevel(g) +
          ' ' +
          g.info.name +
          '，本关 ' +
          g.score +
          ' 分，目标 ' +
          g.info.target +
          ' 分，剩余雪球 ' +
          g.stock +
          ' 颗。',
      );
  }

  close() {
    this.mode = null;
    this.previous = null;
    $('overlay').hidden = true;
    $('dialog').replaceChildren();
    $('stage').inert = false;
  }

  open(mode, g, best, record = false, back = null) {
    this.mode = mode;
    this.previous = back;
    const box = $('dialog');
    const overlay = $('overlay');
    const prefs = this.prefs;
    box.dataset.mode = mode;
    const title = labelLevel(g) + ' · ' + g.info.name.split(' · ').at(-1);
    const total = g.scoreTotal + (g.score >= g.info.target ? g.bonus : 0);
    const sum = stats([
      ['本关得分', g.score],
      ['旅途总分', g.scoreTotal],
      ['最高连击', g.highCombo],
    ]);
    let html = '';
    if (mode === 'pause') {
      const fs = document.fullscreenEnabled
        ? '<button class="opt" data-do="fullscreen">' +
          icon('full') +
          (document.fullscreenElement ? '退出全屏' : '全屏游戏') +
          '</button>'
        : '<button class="opt" data-do="guide">' + icon('help') + '玩法说明</button>';
      html =
        closeBtn +
        heading('游戏暂停') +
        '<p class="sub">' +
        title +
        '</p>' +
        sum +
        '<div class="toggles">' +
        toggle('music', '音乐', prefs) +
        toggle('effects', '音效', prefs) +
        toggle('reduced', '减少动效', prefs) +
        fs +
        '</div>' +
        '<div>' +
        small('玩法说明', 'guide') +
        (g.owned.length ? small('我的礼物', 'inventory') : '') +
        small('重新开始', 'confirm') +
        '</div>' +
        '<div class="actions">' +
        btn('继续游戏', 'back', 'play') +
        '</div>';
    } else if (mode === 'confirm') {
      html =
        closeBtn +
        heading('重新开始？') +
        '<p class="sub">将从第一关出发，本次闯关的分数和礼物会重置。最高纪录会保留。</p><div class="actions">' +
        btn('取消', 'back', '', 'subtle') +
        btn('重新开始', 'restart', 'replay') +
        '</div>';
    } else if (mode === 'inventory') {
      html =
        closeBtn +
        heading('我的礼物') +
        sum +
        '<p class="sub">一路收集的礼物会在本次闯关中持续生效。</p>' +
        '<div class="howto">' +
        giftInfo(g) +
        '</div><div class="actions">' +
        btn('返回', 'back') +
        '</div>';
    } else if (mode === 'guide') {
      html =
        closeBtn +
        heading('怎么玩') +
        '<p class="sub">在雪球用完前打到目标分。<br>过关选礼物，连过 8 关就能挑战无尽模式。</p>' +
        '<div class="howto">' +
        step(
          asset('red'),
          '瞄准发射',
          (contact() ? '手指拖动瞄准，松手发射。' : '移动鼠标瞄准，点击发射。') +
            '白色虚线指向第一个碰撞点。',
        ) +
        step(icon('wind'), '空中吹风', '点球桌左侧或右侧，所有雪球会向那边弹起。每次发射可用一次。') +
        step(asset('sled'), '雪橇接球', '每接住一颗加 80 分，每次发射最多返还一颗雪球。') +
        step(
          asset('star'),
          '金星与连击',
          '普通彩球 35 分，紫球 65 分。每 4 连击倍率加 0.25，每颗金星加 0.5。',
        ) +
        step(asset('bell'), '金铃', '点亮附近的普通彩球，连击一起计算。') +
        step(asset('mint'), '薄荷糖', '雪球一分为二，共享连击。飞行一段时间后，雪球会穿透彩球。') +
        '</div><div class="rowline"></div><p class="note">点亮 75% 彩球后，下一球会补满球桌。过关时每颗余球奖励 100 分。</p>' +
        (contact() ? '' : '<p class="note">← → 瞄准或吹风　空格 发射　Esc 暂停　M 声音</p>') +
        '<div class="actions">' +
        btn('知道了', 'back') +
        '</div>';
    } else if (mode === 'draft') {
      const summary =
        '<div class="recap"><span>本关得分<span class="digits">' +
        fmt(g.score) +
        '</span></span><span>余球奖励<span class="digits">+' +
        fmt(g.bonus) +
        '</span></span><span>旅途总分<span class="digits">' +
        fmt(total) +
        '</span></span></div>';
      const cards = g.cards
        .map((key, i) => {
          const k = GIFTS[key];
          return (
            '<button class="giftChoice" data-do="pick-' +
            key +
            '" aria-keyshortcuts="' +
            (i + 1) +
            '">' +
            asset(k.icon) +
            '<b>' +
            k.name +
            '</b><span class="desc">' +
            k.desc +
            '</span><span class="pick">选这个</span></button>'
          );
        })
        .join('');
      const route =
        g.level < 8
          ? '<div class="route" aria-label="已完成 ' +
            (g.level + 1) +
            ' 关，共 8 关">' +
            LEVELS.map((_, i) => asset('star', i <= g.level ? 'on' : '')).join('') +
            '</div>'
          : '';
      const next = stageInfo(g.level + 1).name;
      const headingText = g.isLast
        ? '前往无尽挑战'
        : labelLevel(g) + (g.turn === 1 ? ' · 一球通关！' : '完成！');
      html =
        asset('garland', 'swag') +
        heading(headingText) +
        route +
        summary +
        (cards
          ? '<p class="caption">选一份礼物，前往' + next + '</p><div class="choices">' + cards + '</div>'
          : '<p class="caption">你已收集全部礼物！</p><div class="actions">' +
            btn('下一关', 'advance', 'play') +
            '</div>');
    } else if (mode === 'lost' || mode === 'won') {
      const win = mode === 'won';
      html =
        asset('garland', 'swag') +
        asset(win ? 'tree' : 'snowman', 'helperArt') +
        heading(win ? '圣诞小镇亮灯啦！' : g.level >= 8 ? '极夜挑战结束' : '雪球用完啦') +
        '<p class="sub">' +
        (win ? '八关全部通过，平安夜快乐！' : title + '，还差 ' + fmt(g.info.target - g.score) + ' 分。') +
        '</p>' +
        '<p class="caption">' +
        (record ? '新的最高纪录！' : '旅途总分') +
        '</p><span class="medal">' +
        fmt(total) +
        '</span>' +
        stats([
          ['最高纪录', best],
          ['最高连击', g.highCombo],
          ['接住雪球', g.catches],
        ]) +
        '<div class="actions">' +
        (win
          ? btn('再玩一局', 'restart', 'replay', 'subtle') + btn('无尽挑战', 'endless', 'play')
          : btn('再来一局', 'restart', 'replay')) +
        '</div>';
    }
    box.innerHTML = html;
    this.setImages(box);
    overlay.hidden = false;
    overlay.scrollTop = 0;
    $('stage').inert = true;
    box.focus({ preventScroll: true });
  }
}
