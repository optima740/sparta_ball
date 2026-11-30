'use strict';

/* Sparta Ball — компактный футбол без правил на Canvas.
   Игрок ведёт СПАРТУ, соперник — ДРУГОЙ ДВОР (все его игроки под ИИ).
   Никаких внешних файлов: спрайты, поле и эффекты рисуются кодом. */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const W = canvas.width;
const H = canvas.height;
const HUD_H = 24;
const FIELD_L = 10;
const FIELD_R = W - 10;
const FIELD_T = 62;
const FIELD_B = H - 26;
const FIELD_CORNER = 58;
const SCHOOL_GOAL_T = 116;
const SCHOOL_GOAL_B = 192;
const TECH_GOAL_T = 130;
const TECH_GOAL_B = 178;
let GOAL_T = SCHOOL_GOAL_T;
let GOAL_B = SCHOOL_GOAL_B;
const MATCH_TIME = 90;
const SUPER_LIMIT = 3;
const STAMINA_MAX = 100;
const DASH_DRAIN = 90;
const STAMINA_RECOVER = 22;
const GK_STEAL_CD = 1.2;

/* Уровни сложности задают только агрессивность ИИ в отборе и прессинге. */
const DIFFICULTIES = [
  {
    name: 'МОБИЛА',
    pressCount: 0, pressSpeed: 1, pressRange: 50,
    dashChance: 0, dashRange: 0,
    tackleRadius: 0, tackleChance: 0, slideChance: 0,
    tackleCdMin: 3, tackleCdVar: 1,
    gkRushRange: 40, gkRushSpeed: 1, gkStealRange: 18,
    looseDash: 0, superChance: 0.05
  },
  {
    name: 'ПОЙДЕТ',
    pressCount: 1, pressSpeed: 1.03, pressRange: 80,
    dashChance: 0.008, dashRange: 70,
    tackleRadius: 6, tackleChance: 0.35, slideChance: 0.12,
    tackleCdMin: 1.5, tackleCdVar: 1,
    gkRushRange: 80, gkRushSpeed: 1.05, gkStealRange: 30,
    looseDash: 0.008, superChance: 0.22
  },
  {
    name: 'ЖОСКО',
    pressCount: 2, pressSpeed: 1.14, pressRange: 110,
    dashChance: 0.04, dashRange: 100,
    tackleRadius: 14, tackleChance: 0.7, slideChance: 0.35,
    tackleCdMin: 0.7, tackleCdVar: 0.5,
    gkRushRange: 95, gkRushSpeed: 1.2, gkStealRange: 36,
    looseDash: 0.02, superChance: 0.3
  },
  {
    name: 'ОЧКО',
    pressCount: 3, pressSpeed: 1.26, pressRange: 140,
    dashChance: 0.09, dashRange: 130,
    tackleRadius: 22, tackleChance: 0.95, slideChance: 0.6,
    tackleCdMin: 0.3, tackleCdVar: 0.3,
    gkRushRange: 110, gkRushSpeed: 1.35, gkStealRange: 42,
    looseDash: 0.04, superChance: 0.4
  }
];

/* Фазы супер-удара: замирание → полёт → разрыв сетки → надпись. */
const SUPER_FLIGHTS = ['bolt', 'rocket', 'dog'];
const SUPER_FREEZE = 0.3;
const SUPER_BOLT = 0.34;
const SUPER_BURST = 0.22;
const SUPER_WORD_IN = 0.3;
const SUPER_WORD_HOLD = 0.9;
const SUPER_WORD_OUT = 0.4;
const SUPER_WORD = SUPER_WORD_IN + SUPER_WORD_HOLD + SUPER_WORD_OUT;
const SUPER_MOCK = 1.5;
const GOAL_SHAKE_TIME = 0.7;
const GOAL_SHAKE_X = 7;
const GOAL_SHAKE_Y = 5;
const FOUL_POPUP_TIME = 1.5;
const CONCEDE_POPUP_TIME = 1.5;
const OWN_GOAL_POPUP_TIME = 1.5;
const OWN_GOAL_LINE = 'СМОТРИ КУДА БЬЕШЬ';
const COUNTER_POPUP_TIME = 1.5;
const COUNTER_LINE = 'ВСТРЕЧАЙТЕ!';
const COUNTER_PENDING_TIME = 6;
const BALL_DROP_H = 80;
const BALL_DROP_TEXT = 'ПАША СКИНУЛ МЯЧ';
const BALL_DROP_TIME = 2.2;
const HOLD_TAUNT_TIME = 1;
const HOLD_TAUNT_REPEAT = 3;
const HOLD_POPUP_TIME = 1.5;
const HOLD_LINES = [
  'САМ',
  'СМОТРИ ТУТ',
  'ВЕШАЙ',
  'НЕ ТАНЦУЙ, ОТДАЙ',
  'ВОДИЛА',
  'ГОРИШЬ',
  'ЩА ДОИГРАЕШЬСЯ'
];

const keys = Object.create(null);
const pressed = Object.create(null);
let mobileTouchDetected = false;
let touchShot = false;
let touchSuper = false;

// Игровые клавиши привязаны к физическим позициям, а не к символам раскладки.
// Поэтому A/S/D/W/E/R работают одинаково на русской, английской и любой другой раскладке.
const CODE_KEYS = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e', KeyR: 'r',
  Space: ' ', Enter: 'Enter', NumpadEnter: 'Enter',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight'
};

// Запасной вариант для браузеров без event.code: раскладка ЙЦУКЕН -> QWERTY.
const RU_FALLBACK = {
  'ц': 'w', 'у': 'e', 'ф': 'a', 'ы': 's', 'в': 'd', 'к': 'r'
};

function keyName(e) {
  if (e.code && CODE_KEYS[e.code]) return CODE_KEYS[e.code];
  const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return RU_FALLBACK[k] || k;
}

window.addEventListener('keydown', (e) => {
  const k = keyName(e);
  if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' || k === ' ') {
    e.preventDefault();
  }
  if (!keys[k]) pressed[k] = true;
  keys[k] = true;
  initAudio();
});

window.addEventListener('keyup', (e) => {
  keys[keyName(e)] = false;
});

/* 8 направлений стика. dy вниз положительный, как на экране. Мёртвая зона — 22% радиуса. */
function stickAxes(dx, dy, radius) {
  const dist = Math.hypot(dx, dy);
  if (!(radius > 0) || dist / radius < 0.22) return { ax: 0, ay: 0 };
  let sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  if (sector === -4) sector = 4;
  const table = {
    0: [1, 0], 1: [1, 1], 2: [0, 1], 3: [-1, 1], 4: [-1, 0],
    '-1': [1, -1], '-2': [0, -1], '-3': [-1, -1]
  };
  const d = table[sector] || [0, 0];
  return { ax: d[0], ay: d[1] };
}

/* Стик рулит стрелками. Кнопки справа эмулируют клавиши, удар на телефоне бьёт сразу. */
(function setupTouchControls() {
  const hasFinePointer = !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches) ||
    ((navigator.maxTouchPoints || 0) > 0 && !hasFinePointer);
  if (coarse) document.body.classList.add('touch-ui');
  mobileTouchDetected = coarse;

  const buttons = Array.from(document.querySelectorAll('.touch [data-key]'));
  const byKey = new Map();
  for (const btn of buttons) {
    const k = btn.dataset.key === 'Space' ? ' ' : btn.dataset.key;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(btn);
  }

  const touchRoot = document.querySelector('.touch');
  const vibrateKeys = { a: 1, s: 1, d: 1, w: 1, e: 1, super: 1 };

  // Один ключ может удерживаться несколькими пальцами — храним все pointerId.
  const held = new Map();

  function clearKey(k) {
    held.delete(k);
    if (k !== 'super') keys[k] = false;
    for (const btn of byKey.get(k) || []) btn.classList.remove('active');
  }

  function releasePointer(pointerId) {
    for (const [k, ids] of held) {
      if (ids.has(pointerId)) ids.delete(pointerId);
      if (ids.size === 0) clearKey(k);
    }
    syncHotRight();
  }

  function syncHotRight() {
    if (!touchRoot) return;
    let any = false;
    for (const [key, ids] of held) {
      if (key === 'Enter') continue;
      if (ids.size) any = true;
    }
    touchRoot.classList.toggle('hot-right', any);
  }

  const stickZone = document.getElementById('stickZone');
  const stick = document.getElementById('stick');
  const stickNub = document.getElementById('stickNub');
  let stickPtr = null;
  const stickAxis = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false };

  function setStickDir(ax, ay) {
    const next = {
      ArrowLeft: ax < 0,
      ArrowRight: ax > 0,
      ArrowUp: ay < 0,
      ArrowDown: ay > 0
    };
    for (const name in next) {
      if (next[name]) {
        if (!keys[name]) pressed[name] = true;
        keys[name] = true;
      } else if (stickAxis[name]) {
        keys[name] = false;
        pressed[name] = false;
      }
      stickAxis[name] = next[name];
    }
  }

  function releaseStick() {
    stickPtr = null;
    if (stick) stick.classList.remove('live');
    if (stickNub) stickNub.style.transform = 'translate(0px, 0px)';
    if (touchRoot) touchRoot.classList.remove('hot-left');
    setStickDir(0, 0);
  }

  function moveStick(e) {
    if (!stick) return;
    const rect = stick.getBoundingClientRect();
    const radius = rect.width / 2;
    const dx = e.clientX - (rect.left + radius);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const max = radius * 0.62;
    const clamped = dist > max && dist > 0 ? max / dist : 1;
    if (stickNub) {
      stickNub.style.transform = 'translate(' + (dx * clamped) + 'px,' + (dy * clamped) + 'px)';
    }
    const axes = stickAxes(dx, dy, radius);
    setStickDir(axes.ax, axes.ay);
  }

  if (stickZone) {
    stickZone.addEventListener('contextmenu', (e) => e.preventDefault());
    stickZone.addEventListener('pointerdown', (e) => {
      if (stickPtr !== null) return;
      e.preventDefault();
      stickPtr = e.pointerId;
      if (stick) stick.classList.add('live');
      if (touchRoot) touchRoot.classList.add('hot-left');
      try { stickZone.setPointerCapture(e.pointerId); } catch (_) {}
      moveStick(e);
      initAudio();
    });
    stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stickPtr) return;
      e.preventDefault();
      moveStick(e);
    });
    stickZone.addEventListener('pointerup', (e) => {
      if (e.pointerId !== stickPtr) return;
      e.preventDefault();
      releaseStick();
    });
    stickZone.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== stickPtr) return;
      releaseStick();
    });
  }

  function releaseAll() {
    for (const k of Array.from(held.keys())) clearKey(k);
    syncHotRight();
    releaseStick();
  }

  for (const btn of buttons) {
    const k = btn.dataset.key === 'Space' ? ' ' : btn.dataset.key;
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (k === 'super' && !btn.classList.contains('charged')) return;
      if (!held.has(k)) held.set(k, new Set());
      held.get(k).add(e.pointerId);
      if (k === 'super') touchSuper = true;
      else {
        pressed[k] = true;
        keys[k] = true;
        if (k === 'd') touchShot = true;
      }
      btn.classList.add('active');
      if (k !== 'Enter' && touchRoot) touchRoot.classList.add('hot-right');
      if (vibrateKeys[k] && navigator.vibrate) navigator.vibrate(8);
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      initAudio();
    });
    btn.addEventListener('pointerup', (e) => {
      e.preventDefault();
      releasePointer(e.pointerId);
    });
    btn.addEventListener('pointercancel', (e) => {
      e.preventDefault();
      releasePointer(e.pointerId);
    });
    btn.addEventListener('lostpointercapture', (e) => releasePointer(e.pointerId));
  }

  // Страховка от залипшего стика и кнопок после сворачивания, поворота или потери фокуса.
  window.addEventListener('pointerup', (e) => {
    releasePointer(e.pointerId);
    if (e.pointerId === stickPtr) releaseStick();
  });
  window.addEventListener('pointercancel', (e) => {
    releasePointer(e.pointerId);
    if (e.pointerId === stickPtr) releaseStick();
  });
  window.addEventListener('blur', releaseAll);
  window.addEventListener('orientationchange', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });

  // Двойной тап не должен увеличивать экран, но pinch-зум оставляем доступным.
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  // Safari после перехода по ссылке может не обновить media query ориентации.
  // Ориентируемся на реальные размеры окна и дублируем состояние классом на body.
  function syncOrientation() {
    const w = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
    const h = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    const landscape = w > h;
    document.body.classList.toggle('landscape', landscape);
    document.body.classList.toggle('portrait', !landscape);
    return landscape;
  }

  // Safari плохо считает dvh/calc в альбомном режиме — задаём размеры напрямую.
  const canvasEl = document.getElementById('game');
  const frameEl = document.querySelector('.frame');
  function fitMobile() {
    const landscape = syncOrientation();
    if (!canvasEl || !frameEl) return;
    const touch = document.body.classList.contains('touch-ui');
    if (!touch || !landscape) {
      canvasEl.style.width = '';
      canvasEl.style.height = '';
      canvasEl.style.maxWidth = '';
      canvasEl.style.maxHeight = '';
      frameEl.style.width = '';
      frameEl.style.height = '';
      frameEl.style.removeProperty('--touch-scale');
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Полоса шире кластера кнопок, чтобы удар и пас не закрывали ворота.
    let side = 156;
    if (w - side * 2 < 320) side = Math.max(96, Math.floor((w - 320) / 2));
    const scale = Math.min((w - side * 2) / canvasEl.width, h / canvasEl.height);
    const ui = Math.max(0.72, Math.min(1, (side - 6) / 152));
    frameEl.style.setProperty('--touch-scale', ui.toFixed(3));
    frameEl.style.width = w + 'px';
    frameEl.style.height = h + 'px';
    canvasEl.style.width = Math.floor(canvasEl.width * scale) + 'px';
    canvasEl.style.height = Math.floor(canvasEl.height * scale) + 'px';
    canvasEl.style.maxWidth = 'none';
    canvasEl.style.maxHeight = 'none';
  }
  window.addEventListener('resize', fitMobile);
  window.addEventListener('orientationchange', () => setTimeout(fitMobile, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitMobile);
  window.addEventListener('load', () => setTimeout(fitMobile, 120));
  fitMobile();
  // Safari иногда применяет альбомную раскладку только после следующего кадра.
  setTimeout(fitMobile, 200);
  setTimeout(fitMobile, 600);

  const fs = document.getElementById('fullscreen');
  if (fs) {
    let fakeFs = false;
    const isNative = () => !!(
      document.fullscreenElement || document.webkitFullscreenElement ||
      document.mozFullScreenElement || document.msFullscreenElement
    );
    const isFullscreen = () => isNative() || fakeFs;
    const syncFsButton = () => {
      const active = isFullscreen();
      fs.textContent = active ? '✕' : '⛶';
      fs.setAttribute('aria-label', active ? 'Выйти из полноэкранного режима' : 'На весь экран');
    };

    // iPhone Safari не даёт fullscreen для canvas/div — растягиваем окно сами.
    const enterFake = () => {
      if (fakeFs) return;
      fakeFs = true;
      document.body.classList.add('fake-fullscreen');
      fitMobile();
      game.banner = 'ПОЛНЫЙ ЭКРАН';
      game.bannerSub = 'В Safari: «Добавить на главный экран»';
      game.bannerT = 2.6;
      syncFsButton();
    };
    const exitFake = () => {
      if (!fakeFs) return;
      fakeFs = false;
      document.body.classList.remove('fake-fullscreen');
      fitMobile();
      syncFsButton();
    };

    const requestFs = () => {
      for (const el of [document.documentElement, document.body]) {
        const fn = el && (
          el.requestFullscreen || el.webkitRequestFullscreen ||
          el.mozRequestFullScreen || el.msRequestFullscreen
        );
        if (!fn) continue;
        try {
          const res = fn.call(el);
          if (res && typeof res.catch === 'function') res.catch(enterFake);
        } catch (err) {
          enterFake();
        }
        return;
      }
      enterFake();
    };
    const exitFs = () => {
      if (fakeFs) {
        exitFake();
        return;
      }
      const fn = document.exitFullscreen || document.webkitExitFullscreen ||
        document.mozCancelFullScreen || document.msExitFullscreen;
      if (!fn) {
        exitFake();
        return;
      }
      try {
        const res = fn.call(document);
        if (res && typeof res.catch === 'function') res.catch(exitFake);
      } catch (err) {
        exitFake();
      }
    };

    fs.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isFullscreen()) exitFs();
      else requestFs();
    });
    for (const evt of ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange']) {
      document.addEventListener(evt, syncFsButton);
    }
    syncFsButton();
  }
})();

/* Кнопка выхода из встроенного браузера мессенджера. Показывается только
   на сенсорных устройствах — на десктопе она не нужна и скрыта CSS. */
(function setupOpenInBrowser() {
  const btn = document.getElementById('openBrowser');
  if (!btn) return;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    initAudio();

    const url = location.href.split('#')[0];
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    const android = /Android/i.test(ua);

    if (ios) {
      // Только полный URL: x-safari-https://...
      // Устаревшие формы x-safari-domain и com-apple-mobilesafari-tab
      // Некоторые оболочки принимают их за хост и показывают 404.
      setTimeout(() => { window.location.href = 'x-safari-' + url; }, 0);
      setTimeout(() => { window.open(url, '_blank'); }, 700);
      return;
    }

    if (android) {
      const bare = url.replace(/^https?:\/\//i, '');
      const scheme = /^http:\/\//i.test(url) ? 'http' : 'https';
      const intent = 'intent://' + bare +
        '#Intent;scheme=' + scheme +
        ';action=android.intent.action.VIEW' +
        ';category=android.intent.category.BROWSABLE' +
        ';S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
      window.location.href = intent;
      setTimeout(() => { window.open(url, '_blank'); }, 800);
      return;
    }

    window.open(url, '_blank');
  });
})();

/* ---------- небольшой звук ---------- */
let audio = null;
function initAudio() {
  if (!audio) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audio = new AC();
    } catch (err) { /* звук необязателен */ }
  }
  if (audio && audio.state === 'suspended') audio.resume();
}

function beep(freq, dur, type, vol, slide) {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, audio.currentTime);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, audio.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.045, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  o.connect(g);
  g.connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + dur);
}

function sfx(kind) {
  if (kind === 'kick') beep(180, 0.08, 'square', 0.05, -60);
  if (kind === 'pick') beep(320, 0.05, 'square', 0.025);
  if (kind === 'pass') beep(260, 0.07, 'square', 0.035, 40);
  if (kind === 'super') beep(120, 0.24, 'sawtooth', 0.055, 260);
  if (kind === 'charge') beep(220, 0.3, 'sawtooth', 0.045, 520);
  if (kind === 'crown') beep(420, 0.3, 'square', 0.05, -220);
  if (kind === 'hit') beep(90, 0.12, 'sawtooth', 0.05, -40);
  if (kind === 'goal') {
    beep(440, 0.12, 'square', 0.05);
    setTimeout(() => beep(660, 0.16, 'square', 0.05), 100);
    setTimeout(() => beep(880, 0.25, 'square', 0.05), 220);
  }
  if (kind === 'tear') beep(70, 0.45, 'sawtooth', 0.07, -30);
  if (kind === 'zap') beep(900, 0.18, 'sawtooth', 0.04, -700);
  if (kind === 'menu') beep(380, 0.05, 'square', 0.03);
}

/* ---------- данные игры ---------- */
const SPECIALS = {
  nut:      { name: 'ОРЕХ',     draw: 'nut',      speed: 215, curve: 'straight' },
  banana:   { name: 'БАНАН',    draw: 'banana',   speed: 195, curve: 'wave' },
  fire:     { name: 'ОГОНЬ',    draw: 'fire',     speed: 190, curve: 'accel' },
  shuriken: { name: 'СЮРИКЕН',  draw: 'shuriken', speed: 205, curve: 'home' },
  drill:    { name: 'БУР',      draw: 'drill',    speed: 200, curve: 'dip' },
  coin:     { name: 'МОНЕТА',   draw: 'coin',     speed: 180, curve: 'zigzag' }
};

const ROLES = ['fw', 'fw', 'mf', 'df', 'gk'];

function makeTeam(id, name, color, dark, specials) {
  const team = {
    id: id,
    name: name,
    color: color,
    dark: dark,
    attackDir: id === 0 ? 1 : -1,
    score: 0,
    supers: SUPER_LIMIT,
    players: []
  };
  for (let i = 0; i < ROLES.length; i++) {
    team.players.push({
      index: i,
      team: team,
      role: ROLES[i],
      special: specials[i],
      x: 0, y: 0, vx: 0, vy: 0,
      r: 6,
      facing: team.attackDir,
      anim: 0,
      stun: 0,
      hitCool: 0,
      tackleT: 0,
      tackleKind: '',
      superDown: 0,
      gkDecideT: 0,
      gkStealCd: 0,
      grabT: 0,
      grabCd: 0,
      foulT: 0,
      jump: 0,
      dashT: 0,
      dashCd: 0,
      stamina: STAMINA_MAX,
      feintT: 0,
      feintCd: 0,
      aiCd: 0,
      baseX: 0,
      baseY: 0
    });
  }
  return team;
}

const teams = [
  makeTeam(0, 'СПАРТА', '#e84832', '#851e17', ['nut', 'banana', 'fire', 'drill', 'shuriken']),
  makeTeam(1, 'ДРУГОЙ ДВОР', '#ecece0', '#6f7887', ['shuriken', 'coin', 'fire', 'banana', 'nut'])
];

const goals = [{ netTorn: 0, shakeT: 0 }, { netTorn: 0, shakeT: 0 }];
const netPieces = [];

const ball = {
  x: W / 2, y: H / 2,
  vx: 0, vy: 0,
  r: 3,
  owner: null,
  lastKicker: null,
  type: 'normal',
  hot: 0,
  superValid: false,
  age: 0,
  noPickupT: 0,
  dir: 1,
  z: 0,
  zv: 0,
  trail: []
};

const locations = ['ШКОЛА', 'ТЕХНАРЬ'];
const MOCK_LINES = [
  'АХАХАХА ЛОХ',
  'ЕНОТ ПОМЕШАЛ',
  'САМ ЗА НИМ БЕГИ ТЕПЕРЬ',
  'ЕЩЕ ВЫШЕ МОЖЕШЬ?'
];
const CONCEDE_LINES = [
  'РУКОЖОП',
  'РАСТЫКА',
  'ГЛАЗА НА ЖОПЕ ЧТОЛИ?',
  'В РАМЕ ДЫРКА'
];
const FOUL_LINES = [
  'ЛОМАЙ ЕГО',
  'ЭЭЭ ОСТАВЛЯЙ'
];

const game = {
  state: 'title',
  location: 0,
  difficulty: 1,
  time: MATCH_TIME,
  half: 1,
  goalTimer: 0,
  bannerT: 0,
  banner: '',
  bannerSub: '',
  bannerSub2: '',
  shake: 0,
  flash: 0,
  switchTimer: 0,
  superFx: null,
  gkControl: false,
  nextKickoff: 0,
  kickoffT: 0,
  kickoffP: null,
  holdP: null,
  holdT: 0,
  holdTauntT: 0,
  counterPending: null,
  ballDrop: null
};

// На сенсорных устройствах сразу включаем самый простой уровень.
if (mobileTouchDetected) game.difficulty = 0;

let controlIndex = 0;
let pendingShot = null;
const particles = [];
const popups = [];

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function rand(lo, hi) { return lo + Math.random() * (hi - lo); }

/* ---------- подготовка матча ---------- */
function resetPositions() {
  const base = [[150, 100], [150, 208], [108, 154], [62, 200], [24, 154]];
  for (let t = 0; t < teams.length; t++) {
    const team = teams[t];
    for (let i = 0; i < team.players.length; i++) {
      const p = team.players[i];
      const bx = team.attackDir === 1 ? base[i][0] : W - base[i][0];
      const by = clamp(base[i][1] + (t === 1 ? (i % 2 ? 14 : -14) : 0), FIELD_T + 12, FIELD_B - 12);
      p.x = bx;
      p.y = by;
      p.vx = 0;
      p.vy = 0;
      p.baseX = bx;
      p.baseY = by;
      p.facing = team.attackDir;
      p.stun = 0;
      p.hitCool = 0;
      p.tackleT = 0;
      p.tackleKind = '';
      p.superDown = 0;
      p.gkDecideT = 0;
      p.gkStealCd = 0;
      p.grabT = 0;
      p.grabCd = 0;
      p.foulT = 0;
      p.jump = 0;
      p.dashT = 0;
      p.dashCd = 0;
      p.stamina = STAMINA_MAX;
      p.feintT = 0;
      p.feintCd = 0;
      p.anim = 0;
      p.aiCd = 0.4 + Math.random() * 0.8;
    }
  }
  controlIndex = 0;
  game.gkControl = false;
  game.holdP = null;
  game.holdT = 0;
  game.holdTauntT = 0;
  goals[0].netTorn = 0;
  goals[1].netTorn = 0;
  goals[0].shakeT = 0;
  goals[1].shakeT = 0;
  netPieces.length = 0;
  resetBall();
}

function resetBall() {
  ball.x = W / 2;
  ball.y = (FIELD_T + FIELD_B) / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.owner = null;
  ball.lastKicker = null;
  ball.type = 'normal';
  ball.hot = 0;
  ball.superValid = false;
  ball.age = 0;
  ball.noPickupT = 0;
  ball.z = 0;
  ball.zv = 0;
  ball.trail.length = 0;
  pendingShot = null;
}

/* Старт с центрального круга: команда владеет мячом и делает пас. */
function setupKickoff(teamIndex) {
  game.ballDrop = null;
  resetPositions();
  const team = teams[teamIndex];
  const cy = (FIELD_T + FIELD_B) / 2;

  const kicker = team.players[2];
  kicker.x = W / 2;
  kicker.y = cy;
  kicker.facing = team.attackDir;
  kicker.baseX = kicker.x;
  kicker.baseY = kicker.y;

  // Один партнёр чуть впереди — пас с центра получается именно пасом, а не ударом.
  const receiver = team.players[0];
  receiver.x = W / 2 + team.attackDir * 34;
  receiver.y = cy - team.attackDir * 22;
  receiver.baseX = receiver.x;
  receiver.baseY = receiver.y;

  ball.owner = kicker;
  ball.x = kicker.x;
  ball.y = kicker.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.hot = 0;
  ball.type = 'normal';
  ball.noPickupT = 0;

  game.kickoffT = 0.55;
  game.kickoffP = kicker;
  if (teamIndex === 0) {
    controlIndex = kicker.index;
    game.gkControl = false;
    game.banner = 'ПАС С ЦЕНТРА';
    game.bannerSub = 'S — ПАС ПАРТНЁРУ';
    game.bannerT = 1;
  } else {
    kicker.aiCd = 0;
  }
}

/* Размер ворот зависит от локации и должен быть актуален и на титуле,
   и на экране завершения, где стрелки меняют локацию следующего матча. */
function syncGoalSize() {
  GOAL_T = game.location === 0 ? SCHOOL_GOAL_T : TECH_GOAL_T;
  GOAL_B = game.location === 0 ? SCHOOL_GOAL_B : TECH_GOAL_B;
}

function startMatch() {
  teams[0].score = 0;
  teams[1].score = 0;
  teams[0].attackDir = 1;
  teams[1].attackDir = -1;
  teams[0].supers = SUPER_LIMIT;
  teams[1].supers = SUPER_LIMIT;
  game.time = MATCH_TIME;
  game.half = 1;
  game.superFx = null;
  popups.length = 0;
  game.counterPending = null;
  game.gkControl = false;
  syncGoalSize();
  game.state = 'play';
  game.banner = 'СВИСТОК!';
  game.bannerSub = 'ВПЕРЁД, СПАРТА!';
  game.bannerSub2 = '';
  game.goalTimer = 1.2;
  game.bannerT = 1.2;
  game.nextKickoff = 0;
  setupKickoff(game.nextKickoff);
  // На ШКОЛЕ старт матча начинается с мяча, падающего сверху.
  if (game.location === 0) {
    const kicker = game.kickoffP;
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.x = kicker.x + kicker.facing * 8;
    ball.y = kicker.y;
    ball.z = BALL_DROP_H;
    ball.zv = 0;
    ball.noPickupT = 1.2;
    game.ballDrop = { kicker: kicker };
    game.banner = BALL_DROP_TEXT;
    game.bannerSub = '';
    game.bannerT = BALL_DROP_TIME;
  }
  sfx('kick');
}

/* ---------- ввод ---------- */
function handleTitle() {
  if (pressed.ArrowLeft || pressed.ArrowRight) {
    game.location = (game.location + (pressed.ArrowRight ? 1 : -1) + locations.length) % locations.length;
    syncGoalSize();
    sfx('menu');
  }
  if (pressed.ArrowUp || pressed.ArrowDown) {
    game.difficulty = (game.difficulty + (pressed.ArrowUp ? 1 : -1) + DIFFICULTIES.length) % DIFFICULTIES.length;
    sfx('menu');
  }
  if (pressed.Enter) startMatch();
}

function updateInput(dt) {
  const shotNow = touchShot;
  const superNow = touchSuper;
  touchShot = false;
  touchSuper = false;

  if (game.state === 'title') {
    handleTitle();
    return;
  }

  // На экране завершения матча стрелки меняют локацию для следующей игры.
  if (game.state === 'end' && (pressed.ArrowLeft || pressed.ArrowRight)) {
    game.location = (game.location + (pressed.ArrowRight ? 1 : -1) + locations.length) % locations.length;
    syncGoalSize();
    game.bannerSub2 = '← → — ВЫБРАТЬ ЛОКАЦИЮ: ' + locations[game.location];
    sfx('menu');
  }

  if (pressed.Enter) {
    if (game.state === 'play') {
      game.state = 'pause';
      game.banner = 'ПАУЗА';
      game.bannerSub = mobileTouchDetected ? 'ПАУЗА — продолжить' : 'ENTER — продолжить';
    } else if (game.state === 'pause') {
      game.state = 'play';
      game.banner = '';
      game.bannerSub = '';
    } else if (game.state === 'end') {
      startMatch();
    }
  }

  if (pressed.r) {
    startMatch();
    return;
  }

  if (game.state !== 'play') return;

  if (pressed[' '] && !(game.gkControl && ball.owner === teams[0].players[controlIndex])) {
    const own = teams[0].players;
    for (let n = 1; n <= own.length; n++) {
      const idx = (controlIndex + n) % own.length;
      if (own[idx].role !== 'gk') {
        controlIndex = idx;
        game.switchTimer = 1;
        break;
      }
    }
    sfx('menu');
  }

  const p = teams[0].players[controlIndex];

  if (pressed.w) startDash(p);
  if (pressed.e) doFeint(p);

  if (pressed.a) {
    if (ball.owner === p) chipBall(p);
    else tackle(p, 'slide');
  }
  if (pressed.s) {
    if (ball.owner === p) passBall(p);
    else grabOpponent(p);
  }
  if (pressed.d) {
    if (ball.owner === p) {
      if (shotNow && !superNow) {
        pendingShot = null;
        shoot(p, 'normal');
      } else if (!shotNow && !superNow && pendingShot && pendingShot.p === p) {
        pendingShot = null;
        if (teams[0].supers > 0) {
          teams[0].supers--;
          shoot(p, 'super');
        } else {
          game.banner = 'НЕТ СУПЕРОВ';
          game.bannerSub = 'ОСТАЛСЯ ОБЫЧНЫЙ УДАР';
          game.bannerT = 0.8;
        }
      } else if (!shotNow && !superNow) {
        pendingShot = { p: p, t: 0.26 };
        sfx('menu');
      }
    } else if (!superNow) {
      tackle(p, 'block');
    }
  }
  if (superNow && ball.owner === p) {
    pendingShot = null;
    if (teams[0].supers > 0) {
      teams[0].supers--;
      shoot(p, 'super');
    } else {
      game.banner = 'НЕТ СУПЕРОВ';
      game.bannerSub = 'ОСТАЛСЯ ОБЫЧНЫЙ УДАР';
      game.bannerT = 0.8;
    }
  }

  let ax = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  let ay = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
  if (p.dashT > 0 && ax === 0 && ay === 0) ax = p.facing;
  movePlayer(p, ax, ay, dt, 1);
}

/* ---------- движение и границы локаций ---------- */
function inEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

function inTrampled(p) {
  if (game.location !== 0) return false;
  const cy = (FIELD_T + FIELD_B) / 2;
  return inEllipse(p.x, p.y, W / 2, cy, 52, 34) ||
         inEllipse(p.x, p.y, FIELD_L + 34, cy, 42, 50) ||
         inEllipse(p.x, p.y, FIELD_R - 34, cy, 42, 50);
}

function inMud(p) {
  return inTrampled(p);
}

function confinePlayer(p) {
  const left = FIELD_L + p.r;
  const right = FIELD_R - p.r;
  const top = FIELD_T + p.r;
  const bottom = FIELD_B - p.r;
  if (game.location === 0) {
    p.x = clamp(p.x, left, right);
    p.y = clamp(p.y, top, bottom);
    return;
  }
  const r = Math.max(8, FIELD_CORNER - p.r);
  let cx = null;
  let cy = null;
  if (p.x < left + r && p.y < top + r) { cx = left + r; cy = top + r; }
  else if (p.x > right - r && p.y < top + r) { cx = right - r; cy = top + r; }
  else if (p.x < left + r && p.y > bottom - r) { cx = left + r; cy = bottom - r; }
  else if (p.x > right - r && p.y > bottom - r) { cx = right - r; cy = bottom - r; }
  if (cx !== null) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > r && d > 0) {
      p.x = cx + dx / d * r;
      p.y = cy + dy / d * r;
      return;
    }
  }
  p.x = clamp(p.x, left, right);
  p.y = clamp(p.y, top, bottom);
}

function movePlayer(p, ax, ay, dt, mul) {
  if (p.stun > 0) {
    p.vx *= Math.pow(0.85, dt * 60);
    p.vy *= Math.pow(0.85, dt * 60);
    return;
  }
  const len = Math.hypot(ax, ay);
  if (len > 0) {
    ax /= len;
    ay /= len;
    if (Math.abs(ax) > 0.1) p.facing = Math.sign(ax);
  }
  const mud = inMud(p) ? 0.55 : 1;
  const dash = p.dashT > 0 ? 1.75 : 1;
  const held = p.grabT > 0 ? 0.2 : 1;
  const foul = p.foulT > 0 ? 0.65 : 1;
  const speed = (p.role === 'gk' ? 52 : 74) * mud * dash * held * foul * (mul || 1);
  const k = Math.min(1, dt * 9);
  p.vx += (ax * speed - p.vx) * k;
  p.vy += (ay * speed - p.vy) * k;
  if (len === 0) {
    p.vx *= Math.pow(0.84, dt * 60);
    p.vy *= Math.pow(0.84, dt * 60);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  confinePlayer(p);
  p.anim += Math.hypot(p.vx, p.vy) * dt * 0.16;
}

function startDash(p) {
  if (p.dashCd > 0 || p.stun > 0 || p.stamina <= 0) return;
  p.dashT = 0.3;
  p.dashCd = 1.1;
  burst(p.x - p.facing * 4, p.y + 3, '#d8c9a0', 5);
  sfx('pass');
}

function doFeint(p) {
  if (p.feintCd > 0 || p.stun > 0) return;
  p.feintCd = 0.9;
  p.feintT = 0.28;

  const side = (keys.ArrowUp ? -1 : (keys.ArrowDown ? 1 : (p.index % 2 ? 1 : -1)));
  p.y = clamp(p.y + side * 12, FIELD_T + p.r, FIELD_B - p.r);
  p.vy += side * 70;

  for (const q of teams[p.team.id === 0 ? 1 : 0].players) {
    if (q.hitCool > 0 || q.stun > 0) continue;
    if (Math.hypot(q.x - p.x, q.y - p.y) < 24) {
      q.stun = 0.5;
      q.hitCool = 0.7;
      burst(q.x, q.y, '#ffd34d', 6);
      sfx('hit');
      break;
    }
  }
  burst(p.x, p.y, '#ffffff', 4);
  sfx('menu');
}

function tackle(p, kind) {
  if (p.tackleT > 0 || p.stun > 0) return;
  p.tackleT = kind === 'slide' ? 0.3 : 0.22;
  p.tackleKind = kind;
  p.vx += p.facing * (kind === 'slide' ? 90 : 22);
  if (kind === 'block') p.foulT = Math.max(p.foulT, 0.12);
  sfx('kick');
}

/* Мягкий фол: игрок придерживает соперника рукой.
   Соперник замирает на мгновение, а нарушитель сам теряет скорость. */
function grabOpponent(p) {
  if (p.grabCd > 0 || p.stun > 0) return;
  p.grabCd = 1.3;
  p.foulT = 0.4;
  const foes = teams[p.team.id === 0 ? 1 : 0].players;
  let target = null;
  let best = 20;
  for (const e of foes) {
    if (e.stun > 0 || e.grabT > 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < best) {
      best = d;
      target = e;
    }
  }
  if (!target) {
    sfx('menu');
    return;
  }
  target.grabT = 0.6;
  target.vx *= 0.2;
  target.vy *= 0.2;
  if (ball.owner === target) {
    armCounterattack(target);
    ball.owner = null;
    ball.lastKicker = p;
    ball.vx = p.facing * 45;
    ball.vy = rand(-40, 40);
    ball.noPickupT = 0.18;
    ball.hot = 0;
    ball.type = 'normal';
  }
  burst((p.x + target.x) / 2, (p.y + target.y) / 2, '#ffd34d', 5);
  sfx('hit');
  spawnPopup(
    FOUL_LINES[Math.floor(Math.random() * FOUL_LINES.length)],
    p.x, p.y - 24, '#9dff9d', FOUL_POPUP_TIME
  );
}

function checkTackles() {
  for (const a of teams[0].players.concat(teams[1].players)) {
    if (a.tackleT <= 0) continue;
    for (const b of teams[a.team.id === 0 ? 1 : 0].players) {
      if (b.hitCool > 0 || b.stun > 0) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + 3) {
        b.stun = a.tackleKind === 'block' ? 0.5 : 0.85;
        b.hitCool = 1;
        a.tackleT = 0;
        if (ball.owner === b) {
          armCounterattack(b);
          ball.owner = null;
          ball.lastKicker = a;
          ball.vx = a.facing * 70;
          ball.vy = rand(-60, 60);
          ball.noPickupT = 0.2;
          ball.hot = 0;
          ball.type = 'normal';
        }
        burst(b.x, b.y, '#ffd34d', 8);
        sfx('hit');
        break;
      }
    }
  }
}

/* Вратарь сам забирает мяч у подошедшего соперника, а не ждёт удара. */
function checkGKSteals() {
  const carrier = ball.owner;
  if (!carrier || carrier.role === 'gk') return;

  for (const gkTeam of teams) {
    if (carrier.team === gkTeam) continue;
    const gk = gkTeam.players.find((q) => q.role === 'gk');
    if (!gk || gk.stun > 0 || gk.hitCool > 0 || gk.gkStealCd > 0) continue;
    if (Math.hypot(gk.x - carrier.x, gk.y - carrier.y) > DIFFICULTIES[game.difficulty].gkStealRange) continue;

    armCounterattack(carrier);
    gk.gkStealCd = GK_STEAL_CD;
    carrier.stun = 0.45;
    carrier.hitCool = 0.6;
    burst((gk.x + carrier.x) / 2, (gk.y + carrier.y) / 2, '#8ce38c', 7);
    sfx('hit');
    catchBall(gk);
    return;
  }
}

/* ---------- мяч ---------- */
function shoot(p, kind) {
  if (ball.owner !== p) return;

  let speed = 190;
  let type = 'normal';
  let hot = 0;

  if (kind === 'super') {
    speed = 215;
    type = 'red';
    hot = 1.2;
    sfx('super');
  } else if (kind === 'crown') {
    const sp = SPECIALS[p.special];
    speed = sp.speed;
    type = sp.draw;
    hot = 1.5;
    sfx('crown');
  } else {
    sfx('kick');
  }

  const aimY = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
  let vy = aimY * 62;
  if (kind === 'super') vy -= 70;
  if (kind === 'crown') vy -= 65;
  if (p.jump > 0) vy -= 45;

  const len = Math.hypot(1, vy / speed);
  ball.owner = null;
  ball.lastKicker = p;
  ball.x = p.x + p.facing * 9;
  ball.y = p.y - (p.jump > 0 ? 8 : 0);
  ball.vx = p.facing * speed / len;
  ball.vy = vy / len;
  ball.noPickupT = 0.22;
  ball.type = type;
  ball.hot = hot;
  ball.superValid = false;
  ball.age = 0;
  ball.dir = p.facing;
  ball.z = 0;
  ball.zv = 0;
  burst(ball.x, ball.y, kind === 'crown' ? '#ffd34d' : '#ffffff', 5);

  if (kind === 'super') startSuperFx(p);
}

/* Супер-удар перехватывает управление мячом на время ролика.
   Вратарь ворот, в которые летит мяч, падает и закрывает голову руками —
   но только если удар был в створ. При промахе вратарь не меняется. */
function startSuperFx(p) {
  // Проверяем, был ли удар в створ и на половине соперника до того,
  // как мяч остановится для заставки.
  const goalX = p.facing > 0 ? FIELD_R + 4 : FIELD_L - 4;
  const ovx = ball.vx;
  const ovy = ball.vy;
  const tHit = ovx !== 0 ? (goalX - ball.x) / ovx : Infinity;
  const hitY = ball.y + ovy * tHit;
  const onTarget = tHit > 0 && hitY > GOAL_T && hitY < GOAL_B;
  const inOppHalf = p.facing > 0 ? ball.x > W / 2 : ball.x < W / 2;

  let downedKeeper = null;
  if (onTarget) {
    // Падает вратарь именно тех ворот, в которые летит мяч (может быть и свой).
    const shotSide = p.facing > 0 ? 1 : -1;
    const keeperTeam = teams.find((t) => -t.attackDir === shotSide);
    const keeper = keeperTeam && keeperTeam.players.find((q) => q.role === 'gk');
    if (keeper) {
      keeper.superDown = 2.4;
      keeper.stun = 2.4;
      keeper.vx = 0;
      keeper.vy = 0;
      keeper.jump = 0;
      downedKeeper = keeper;
    }
  }

  ball.vx = 0;
  ball.vy = 0;
  game.superFx = {
    team: p.team.id,
    shooter: p,
    keeper: downedKeeper,
    flight: SUPER_FLIGHTS[Math.floor(Math.random() * SUPER_FLIGHTS.length)],
    dir: p.facing,
    phase: 'freeze',
    t: 0,
    sx: ball.x,
    sy: ball.y,
    bx: ball.x,
    by: ball.y,
    gx: goalX,
    gy: clamp(hitY, FIELD_T, FIELD_B),
    hitY: hitY,
    ovx: ovx,
    ovy: ovy,
    onTarget: onTarget,
    inOppHalf: inOppHalf,
    valid: onTarget && inOppHalf
  };
  game.shake = Math.max(game.shake, 0.12);
  sfx('charge');
}

function passBall(p) {
  let best = null;
  let bestScore = Infinity;
  for (const q of p.team.players) {
    if (q === p || q.role === 'gk' || q.stun > 0) continue;
    const ahead = (q.x - p.x) * p.facing;
    if (ahead < -20) continue;
    const score = Math.hypot(q.x - p.x, q.y - p.y) - ahead * 0.4;
    if (score < bestScore) {
      bestScore = score;
      best = q;
    }
  }
  if (!best) {
    shoot(p, 'normal');
    return;
  }
  const dx = best.x - p.x;
  const dy = best.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.lastKicker = p;
  ball.x = p.x + p.facing * 8;
  ball.y = p.y;
  ball.vx = dx / d * 135;
  ball.vy = dy / d * 135;
  ball.noPickupT = 0.12;
  ball.type = 'normal';
  ball.hot = 0;
  ball.z = 0;
  ball.zv = 0;
  sfx('pass');
}

function chipBall(p) {
  let best = null;
  let bestScore = Infinity;
  for (const q of p.team.players) {
    if (q === p || q.role === 'gk' || q.stun > 0) continue;
    const ahead = (q.x - p.x) * p.facing;
    if (ahead < -30) continue;
    const score = Math.hypot(q.x - p.x, q.y - p.y) - ahead * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = q;
    }
  }

  ball.owner = null;
  ball.lastKicker = p;
  ball.x = p.x + p.facing * 8;
  ball.y = p.y;
  ball.type = 'normal';
  ball.hot = 0;
  ball.noPickupT = 0.15;
  ball.z = 1;
  ball.zv = 100;

  if (best) {
    const dx = best.x + best.facing * 14 - ball.x;
    const dy = best.y - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = dx / d * 125;
    ball.vy = dy / d * 125;
  } else {
    ball.vx = p.facing * 125;
    ball.vy = (keys.ArrowDown ? 1 : (keys.ArrowUp ? -1 : 0)) * 50;
  }
  burst(ball.x, ball.y, '#ffd34d', 4);
  sfx('pass');
}

/* Дальний вынос вратаря: высокий мяч уходит на половину соперника. */
function gkClearance(p) {
  ball.owner = null;
  ball.lastKicker = p;
  ball.x = p.x + p.facing * 8;
  ball.y = p.y - 4;
  ball.vx = p.facing * 205;
  ball.vy = -95 - Math.random() * 35;
  ball.z = 0;
  ball.zv = 95;
  ball.noPickupT = 0.25;
  ball.type = 'normal';
  ball.hot = 0;
  ball.superValid = false;
  burst(ball.x, ball.y, '#f2f2e8', 6);
  sfx('kick');
}

function dropBall() {
  if (!ball.owner) return;
  const p = ball.owner;
  ball.owner = null;
  ball.lastKicker = p;
  ball.vx = p.vx * 0.4 + p.facing * 25;
  ball.vy = p.vy * 0.4 - 40;
  ball.noPickupT = 0.15;
  ball.hot = 0;
  ball.type = 'normal';
  ball.z = 0;
  ball.zv = 0;
}

function applyCurve(dt) {
  if (ball.hot <= 0) return;
  let curve = null;
  if (ball.type === 'red') curve = 'straight';
  else {
    for (const key in SPECIALS) {
      if (SPECIALS[key].draw === ball.type) {
        curve = SPECIALS[key].curve;
        break;
      }
    }
  }
  if (curve === 'wave') ball.vy += Math.sin(ball.age * 16) * 115 * dt;
  if (curve === 'accel') ball.vx *= 1 + 0.7 * dt;
  if (curve === 'home') {
    const ty = (GOAL_T + GOAL_B) / 2;
    ball.vy += clamp((ty - ball.y) * 1.1, -100, 100) * dt;
  }
  if (curve === 'zigzag') ball.vy += Math.sin(ball.age * 12) * 150 * dt;
  if (curve === 'dip') {
    if (ball.age < 0.22) ball.vy += 170 * dt;
    else ball.vy -= 45 * dt;
  }
}

function confineBall() {
  const r = ball.r;
  const left = FIELD_L + r;
  const right = FIELD_R - r;
  const top = FIELD_T + r;
  const bottom = FIELD_B - r;

  // В створе ворот боковые границы не должны работать как штанги:
  // мяч должен спокойно пересечь линию ворот и только тогда дать гол.
  if (ball.y > GOAL_T && ball.y < GOAL_B) return;

  if (game.location === 0) {
    if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * 0.75; }
    if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * 0.75; }
    if (ball.x < left) { ball.x = left; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > right) { ball.x = right; ball.vx = -Math.abs(ball.vx) * 0.7; }
    return;
  }

  const cr = Math.max(10, FIELD_CORNER - r);
  let cx = null;
  let cy = null;
  if (ball.x < left + cr && ball.y < top + cr) { cx = left + cr; cy = top + cr; }
  else if (ball.x > right - cr && ball.y < top + cr) { cx = right - cr; cy = top + cr; }
  else if (ball.x < left + cr && ball.y > bottom - cr) { cx = left + cr; cy = bottom - cr; }
  else if (ball.x > right - cr && ball.y > bottom - cr) { cx = right - cr; cy = bottom - cr; }

  if (cx !== null) {
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > cr && d > 0) {
      const nx = dx / d;
      const ny = dy / d;
      ball.x = cx + nx * cr;
      ball.y = cy + ny * cr;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot > 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
      }
      return;
    }
  }

  if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * 0.75; }
  if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * 0.75; }
  if (ball.x < left) { ball.x = left; ball.vx = Math.abs(ball.vx) * 0.7; }
  if (ball.x > right) { ball.x = right; ball.vx = -Math.abs(ball.vx) * 0.7; }
}

function updateBall(dt) {
  if (ball.owner) {
    const p = ball.owner;
    if (p.stun > 0) {
      dropBall();
    } else {
      ball.x = p.x + p.facing * 8;
      ball.y = p.y + (p.jump > 0 ? -9 : 0) + Math.sin(p.anim) * 0.6;
      ball.vx = p.vx;
      ball.vy = p.vy;
      ball.z = 0;
      ball.zv = 0;
    }
  }

  if (!ball.owner) {
    ball.age += dt;
    if (ball.z > 0 || ball.zv !== 0) {
      ball.zv -= 220 * dt;
      ball.z += ball.zv * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.zv = 0;
      }
    }
    if (ball.noPickupT > 0) ball.noPickupT -= dt;
    if (ball.hot > 0) {
      ball.hot -= dt;
      if (ball.hot <= 0) ball.type = 'normal';
    }

    const fr = Math.pow(0.995, dt * 60);
    ball.vx *= fr;
    ball.vy *= fr;
    applyCurve(dt);

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.y > GOAL_T && ball.y < GOAL_B) {
      if (ball.x < FIELD_L - 4) {
        scoreGoal(goalScorer(-1));
        return;
      }
      if (ball.x > FIELD_R + 4) {
        scoreGoal(goalScorer(1));
        return;
      }
    }

    confineBall();
    collideWithPlayers();

    if (ball.hot > 0 || ball.type !== 'normal') {
      ball.trail.push({ x: ball.x, y: ball.y, type: ball.type });
      if (ball.trail.length > 10) ball.trail.shift();
    } else if (ball.trail.length) {
      ball.trail.shift();
    }
  }
}

function catchBall(p) {
  ball.owner = p;
  ball.type = 'normal';
  ball.hot = 0;
  ball.superValid = false;
  ball.z = 0;
  ball.zv = 0;
  if (p.role === 'gk') {
    // Вратарь сначала ловит мяч и держит его, а затем уже вводит в игру.
    p.gkDecideT = 0.5 + Math.random() * 0.35;
    if (p.team.id === 0) {
      controlIndex = p.index;
      game.gkControl = true;
      game.banner = 'ВРАТАРЬ С МЯЧОМ';
      game.bannerSub = 'A / S / D — ВВЕСТИ В ИГРУ';
      game.bannerT = 1.2;
    }
  }
  sfx('pick');
}

/* Стартовое падение мяча на ШКОЛЕ: мяч висит над центральным игроком и,
   достигнув земли, переходит к нему — после чего идёт обычный пас с центра. */
function updateBallDrop(dt) {
  const drop = game.ballDrop;
  if (!drop) return;
  const p = drop.kicker;
  ball.x = p.x + p.facing * 8;
  ball.y = p.y + (p.jump > 0 ? -9 : 0) + Math.sin(p.anim) * 0.6;
  if (ball.z > 0) return;
  catchBall(p);
  ball.noPickupT = 0;
  game.kickoffT = 0.55;
  game.kickoffP = p;
  game.ballDrop = null;
}

function collideWithPlayers() {
  if (ball.z > 4) return;
  const all = teams[0].players.concat(teams[1].players);
  for (const p of all) {
    if (p.stun > 0) continue;
    const d = Math.hypot(ball.x - p.x, ball.y - p.y);
    if (d > p.r + ball.r + 3) continue;

    if (ball.hot > 0) {
      if (p.hitCool > 0) continue;
      if (p.role === 'gk' && Math.random() < 0.75) {
        catchBall(p);
      } else if (p.role === 'gk') {
        const away = p.team.attackDir;
        ball.lastKicker = p;
        ball.x = p.x + away * 10;
        ball.y = p.y;
        ball.vx = away * 110;
        ball.vy = rand(-70, 70);
        ball.hot = 0;
        ball.type = 'normal';
        ball.noPickupT = 0.2;
        p.stun = 0.35;
        p.hitCool = 0.5;
        burst(p.x, p.y, '#ff5b4a', 6);
        sfx('hit');
      } else {
        p.stun = 0.8;
        p.hitCool = 0.9;
        burst(p.x, p.y, '#ff5b4a', 6);
        sfx('hit');
      }
      continue;
    }

    if (ball.noPickupT <= 0) {
      catchBall(p);
      return;
    }
  }
}

// Кто забил, зависит от стороны ворот. Если мяч в свою ворота направил
// игрок защищающейся команды — гол идёт в пользу соперника.
function goalScorer(side) {
  const kicker = ball.lastKicker;
  if (kicker && -teams[kicker.team.id].attackDir === side) {
    return 1 - kicker.team.id;
  }
  return teams[0].attackDir === side ? 0 : 1;
}

function scoreGoal(teamIndex) {
  const torn = ball.superValid;
  game.counterPending = null;
  // Свой гол: последний коснулся мяча игрок команды, которой он забил.
  const ownGoal = !!ball.lastKicker && ball.lastKicker.team.id !== teamIndex;
  teams[teamIndex].score++;
  // Любой гол в любые ворота обновляет запас супер-ударов обеим командам.
  teams[0].supers = SUPER_LIMIT;
  teams[1].supers = SUPER_LIMIT;
  const goalIndex = teamIndex === 0 ? 1 : 0;
  // Под «ГОЛ!!!» всегда подписываем команду, которая забила.
  game.banner = 'ГОЛ!!!';
  game.bannerSub = teams[teamIndex].name;

  if (ownGoal) {
    // При голе в свои ворота звучит только эта реплика — от своих игроков.
    // Обычные облачки в этом случае не всплывают.
    popups.length = 0;
    const ownTeam = teams[ball.lastKicker.team.id];
    const ownPlayers = ownTeam.players
      .filter((q) => q.role !== 'gk')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    for (const p of ownPlayers.slice(0, 2)) {
      spawnPopup(OWN_GOAL_LINE, p.x, p.y - 24, '#ffd34d', OWN_GOAL_POPUP_TIME);
    }
  } else {
    // Реплики от полевых игроков пропустившей команды (вратарь не говорит).
    const conceded = teams[goalIndex];
    const fieldPlayers = conceded.players
      .filter((q) => q.role !== 'gk')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    for (const p of fieldPlayers.slice(0, 2)) {
      spawnPopup(
        CONCEDE_LINES[Math.floor(Math.random() * CONCEDE_LINES.length)],
        p.x,
        p.y - 24,
        '#ff8b6a',
        CONCEDE_POPUP_TIME
      );
    }
  }

  if (torn) {
    // Рвётся и трясётся сетка тех ворот, в которые реально попал мяч.
    const goalSide = ball.x < W / 2 ? 0 : 1;
    goals[goalSide].netTorn = 1.8;
    goals[goalSide].shakeT = GOAL_SHAKE_TIME;
    netBurst(goalSide, ball.y);
    game.shake = 0.35;
    game.flash = 0.18;
    burst(ball.x, ball.y, '#ffffff', 22);
    sfx('tear');
    setTimeout(() => sfx('goal'), 120);
  } else {
    burst(ball.x, ball.y, '#ffd34d', 12);
    sfx('goal');
  }
  // Пас с центрального круга начинает команда, пропустившая гол.
  game.nextKickoff = goalIndex;
  game.state = 'goal';
  game.goalTimer = torn ? 2.2 : 1.7;
}

/* ---------- ИИ ---------- */
function updateAI(dt) {
  const diff = DIFFICULTIES[game.difficulty];
  // Управление всегда за СПАРТОЙ: ИИ не может получить controlIndex.
  const activeSpartan = teams[0].players[controlIndex];
  const pressTarget = ball.owner === activeSpartan && activeSpartan.role !== 'gk'
    ? activeSpartan
    : null;

  for (const cpu of teams) {
    for (const p of cpu.players) {
      // Игрок сам ведёт одного полевого СПАРТЫ; остальные — ИИ, вратарь — всегда ИИ.
      if (cpu.id === 0 && p.index === controlIndex) continue;
      if (p.stun > 0) continue;
      if (p.aiCd > 0) p.aiCd -= dt;

      let tx;
      let ty;
      let mul = 1;
      const ownGoalX = cpu.attackDir === 1 ? FIELD_L + 8 : FIELD_R - 8;
      const targetGoalX = cpu.attackDir === 1 ? FIELD_R - 8 : FIELD_L + 8;

      if (p.role === 'gk' && ball.owner === p) {
        // Вратарь ИИ сам вводит мяч: пас партнёру или дальний вынос.
        p.facing = cpu.attackDir;
        if (p.gkDecideT > 0) p.gkDecideT -= dt;
        else if (p.aiCd <= 0) {
          if (Math.random() < 0.55) passBall(p);
          else gkClearance(p);
          p.aiCd = 0.8 + Math.random() * 0.6;
        }
        tx = ownGoalX;
        ty = clamp(ball.y, GOAL_T + 10, GOAL_B - 10);
        mul = 0.95;
      } else if (p.role === 'gk') {
        const carrier = ball.owner && ball.owner.team !== cpu && ball.owner.role !== 'gk'
          ? ball.owner : null;
        if (carrier && Math.hypot(carrier.x - p.x, carrier.y - p.y) < diff.gkRushRange) {
          // Соперник с мячом подошёл к воротам: вратарь выходит и забирает мяч,
          // а не ждёт, пока по нему пробьют.
          tx = carrier.x;
          ty = carrier.y;
          p.facing = Math.sign(carrier.x - p.x) || p.facing;
          mul = diff.gkRushSpeed;
        } else {
          tx = ownGoalX;
          ty = clamp(ball.y, GOAL_T + 10, GOAL_B - 10);
          if (ball.hot > 0 && Math.abs(ball.x - ownGoalX) < 80) {
            tx += cpu.attackDir * 8;
            ty = ball.y;
          }
          mul = 0.95;
        }
      } else if (ball.owner === p) {
        tx = targetGoalX - cpu.attackDir * 20;
        ty = clamp((GOAL_T + GOAL_B) / 2 + Math.sin(game.time * 1.7) * 22, GOAL_T + 12, GOAL_B - 12);
        p.facing = cpu.attackDir;
        if (Math.abs(p.x - targetGoalX) < 130 && p.aiCd <= 0) {
          const r = Math.random();
          if (r < diff.superChance && cpu.id === 1 && cpu.supers > 0) {
            cpu.supers--;
            shoot(p, 'super');
          } else {
            shoot(p, 'normal');
          }
          p.aiCd = 0.9 + Math.random() * 0.9;
        }
      } else if (ball.owner && ball.owner.team === cpu) {
        tx = ball.owner.x + cpu.attackDir * 38;
        ty = clamp(ball.y + (p.index % 2 ? 28 : -28), FIELD_T + 12, FIELD_B - 12);
        p.facing = cpu.attackDir;
      } else if (cpu.id === 1 && p.role !== 'gk' && pressTarget) {
        // Ближайшие защитники прессингуют активного игрока СПАРТЫ с мячом.
        const mates = cpu.players.filter((q) => q !== p && q.role !== 'gk');
        const myD = Math.hypot(p.x - pressTarget.x, p.y - pressTarget.y);
        const rank = mates.filter((q) => Math.hypot(q.x - pressTarget.x, q.y - pressTarget.y) < myD).length;
        if (rank >= diff.pressCount) {
          tx = p.baseX;
          ty = p.baseY;
        } else {
          tx = pressTarget.x + pressTarget.vx * 0.08;
          ty = pressTarget.y + pressTarget.vy * 0.08;
          p.facing = Math.sign(tx - p.x) || p.facing;
          if (myD < diff.pressRange) mul = diff.pressSpeed;
          if (myD < diff.dashRange && p.dashCd <= 0 && p.stamina > 30 && Math.random() < diff.dashChance) {
            startDash(p);
          }
          if (myD < p.r + pressTarget.r + diff.tackleRadius && p.tackleT <= 0 && p.aiCd <= 0 && Math.random() < diff.tackleChance) {
            tackle(p, Math.random() < diff.slideChance ? 'slide' : 'block');
            p.aiCd = diff.tackleCdMin + Math.random() * diff.tackleCdVar;
          }
        }
      } else {
        tx = ball.x;
        ty = ball.y;
        if (!ball.owner && p.dashCd <= 0 && Math.random() < diff.looseDash) startDash(p);
        const mates = cpu.players.filter((q) => q !== p && q.role !== 'gk');
        const myD = Math.hypot(p.x - ball.x, p.y - ball.y);
        const iAmClosest = mates.every((q) => Math.hypot(q.x - ball.x, q.y - ball.y) >= myD);
        if (!iAmClosest) {
          tx = p.baseX;
          ty = p.baseY;
        }
      }

      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      movePlayer(p, dx / d, dy / d, dt, mul);
      if (p.role !== 'gk' && Math.abs(dx) > 10) p.facing = Math.sign(dx);
    }
  }
}

function autoSwitch(dt) {
  // Дополнительная гарантия: индекс управления всегда указывает только на СПАРТУ.
  controlIndex = clamp(controlIndex, 0, teams[0].players.length - 1);
  if (game.gkControl) {
    const gk = teams[0].players[controlIndex];
    if (ball.owner === gk && gk.stun <= 0) return;
    game.gkControl = false;
    game.switchTimer = 0;
  }

  game.switchTimer -= dt;
  if (game.switchTimer > 0) return;
  game.switchTimer = 0.25;

  // Управление всегда остаётся за СПАРТОЙ: берём ближайшего к мячу полевого.
  let best = null;
  let bestD = Infinity;
  for (const q of teams[0].players) {
    if (q.role === 'gk' || q.stun > 0) continue;
    const d = Math.hypot(q.x - ball.x, q.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  if (best) controlIndex = teams[0].players.indexOf(best);
}

/* ---------- частицы и эффекты ---------- */
function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(25, 110);
    particles.push({
      x: x, y: y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 20,
      life: rand(0.25, 0.7),
      color: color,
      size: Math.random() < 0.5 ? 1 : 2
    });
  }
}

/* Осколки порванной сетки: мелкие светлые нити разлетаются от ворот. */
function netBurst(side, y) {
  const gw = game.location === 1 ? 7 : 10;
  const gx = side === 0 ? 2 : W - 2 - gw;
  const cy = clamp(y, GOAL_T + 4, GOAL_B - 4);
  const outward = side === 0 ? -1 : 1;
  for (let i = 0; i < 20; i++) {
    const life = rand(0.6, 1.3);
    netPieces.push({
      x: gx + gw / 2 + rand(-gw / 2, gw / 2),
      y: cy + rand(-14, 14),
      vx: outward * rand(35, 150) + rand(-30, 30),
      vy: rand(-130, 70),
      rot: rand(0, Math.PI * 2),
      vr: rand(-9, 9),
      len: rand(2, 6),
      life: life,
      maxLife: life
    });
  }
}

function spawnPopup(text, x, y, color, life) {
  popups.push({
    text: text,
    x: clamp(x, 60, W - 60),
    y: clamp(y, FIELD_T + 22, FIELD_B - 20),
    t: 0,
    life: life || FOUL_POPUP_TIME,
    color: color || '#fff45c'
  });
}

/* Реплика «ВСТРЕЧАЙТЕ!»: игрок, у которого отобрали мяч, предупреждает своих.
   Облачко появляется один раз — когда соперник действительно доводит мяч
   до центральной линии и уходит в контратаку. */
function counterattackPopup(loser) {
  if (!loser) return;
  if (popups.some((p) => p.text === COUNTER_LINE)) return;
  spawnPopup(COUNTER_LINE, loser.x, loser.y - 24, '#ff9c6a', COUNTER_POPUP_TIME);
}

function armCounterattack(loser) {
  game.counterPending = null;
  if (!loser || !loser.team) return;
  const attackDir = loser.team.attackDir;
  // Отбор должен произойти на чужой половине для потерявшего мяч игрока.
  const inOppHalf = attackDir > 0 ? ball.x > W / 2 : ball.x < W / 2;
  if (!inOppHalf) return;
  game.counterPending = {
    loser: loser,
    thiefTeamId: 1 - loser.team.id,
    dir: -attackDir,
    t: COUNTER_PENDING_TIME
  };
}

function updateCounterattack(dt) {
  const c = game.counterPending;
  if (!c) return;
  c.t -= dt;
  if (c.t <= 0) {
    game.counterPending = null;
    return;
  }
  const owner = ball.owner;
  if (!owner) return;
  if (owner.team.id === c.loser.team.id) {
    // Свои вернули мяч — контратаки не было.
    game.counterPending = null;
    return;
  }
  if (owner.team.id === c.thiefTeamId && (ball.x - W / 2) * c.dir > 0) {
    counterattackPopup(c.loser);
    game.counterPending = null;
  }
}

/* Партнёры кричат активному игроку, если он долго ведёт мяч и не отдаёт пас. */
function updateHoldTaunt(dt) {
  const carrier = ball.owner;
  const active = teams[0].players[controlIndex];
  if (carrier !== active || active.role === 'gk' || active.stun > 0) {
    game.holdP = null;
    game.holdT = 0;
    game.holdTauntT = 0;
    return;
  }
  if (game.holdP !== carrier) {
    game.holdP = carrier;
    game.holdT = 0;
    game.holdTauntT = 0;
  }
  game.holdT += dt;
  game.holdTauntT -= dt;
  if (game.holdT >= HOLD_TAUNT_TIME && game.holdTauntT <= 0) {
    spawnPopup(
      HOLD_LINES[Math.floor(Math.random() * HOLD_LINES.length)],
      active.x - active.facing * 14,
      active.y - 26,
      '#c8ffb0',
      HOLD_POPUP_TIME
    );
    game.holdTauntT = HOLD_TAUNT_REPEAT;
  }
}

/* Молния может наткнуться на полевого игрока. Тогда удар срывается:
   мяч становится обычным и отскакивает, а игрок ненадолго падает. */
function superBoltVictim(fx) {
  const all = teams[0].players.concat(teams[1].players);
  for (const p of all) {
    if (p === fx.shooter || p.role === 'gk') continue;
    if (Math.hypot(fx.bx - p.x, fx.by - p.y) < p.r + ball.r + 4) return p;
  }
  return null;
}

function interceptSuperBolt(fx, p) {
  let dx = fx.bx - p.x;
  let dy = fx.by - p.y;
  let len = Math.hypot(dx, dy);
  if (len < 1) {
    dx = fx.dir;
    dy = 0;
    len = 1;
  }
  const nx = dx / len;
  const ny = dy / len;
  const bounce = p.r + ball.r + 3;

  // Вратарь падал только ради полёта в створ — удар сорвался, он встаёт.
  if (fx.keeper) {
    fx.keeper.superDown = 0;
    fx.keeper.stun = 0;
  }

  ball.owner = null;
  ball.type = 'normal';
  ball.hot = 0;
  ball.superValid = false;
  ball.noPickupT = 0.25;
  ball.z = 0;
  ball.zv = 0;
  ball.x = p.x + nx * bounce;
  ball.y = p.y + ny * bounce;
  ball.vx = nx * 140;
  ball.vy = ny * 140 - 20;

  p.superDown = 0.7;
  p.stun = 0.7;
  p.vx = 0;
  p.vy = 0;
  p.jump = 0;
  burst(p.x, p.y, '#9be8ff', 10);
  sfx('hit');
  game.shake = Math.max(game.shake, 0.15);
  game.superFx = null;
}

/* Ролик супер-удара идёт вне обычной симуляции: мяч и игроки замирают,
   пока молния не пробьёт ворота, после чего показывается надпись. */
function updateSuperFx(dt) {
  const fx = game.superFx;
  if (!fx) return;
  fx.t += dt;

  if (fx.phase === 'freeze') {
    if (fx.t >= SUPER_FREEZE) {
      fx.phase = 'bolt';
      fx.t = 0;
      ball.noPickupT = 1;
      sfx('zap');
      game.flash = Math.max(game.flash, 0.1);
    }
    return;
  }

  if (fx.phase === 'bolt') {
    const k = clamp(fx.t / SUPER_BOLT, 0, 1);
    const e = k * k * (3 - 2 * k);
    fx.bx = fx.sx + (fx.gx - fx.sx) * e;
    fx.by = fx.sy + (fx.gy - fx.sy) * e;
    ball.x = fx.bx;
    ball.y = fx.by;
    ball.vx = fx.dir * 260;
    ball.vy = 0;
    const victim = superBoltVictim(fx);
    if (victim) {
      interceptSuperBolt(fx, victim);
      return;
    }
    if (k >= 1) {
      if (fx.valid) {
        fx.phase = 'burst';
        fx.t = 0;
        ball.x = fx.dir > 0 ? FIELD_R + 5 : FIELD_L - 5;
        ball.y = fx.hitY;
        ball.vx = fx.dir * 280;
        ball.vy = 0;
        ball.hot = Math.max(ball.hot, 0.6);
        ball.superValid = true;
        burst(ball.x, ball.y, '#9be8ff', 20);
        scoreGoal(goalScorer(fx.dir));
      } else {
        // Мимо ворот или со своей половины — сетка не рвётся.
        fx.phase = 'mock';
        fx.t = 0;
        fx.mockText = MOCK_LINES[Math.floor(Math.random() * MOCK_LINES.length)];
        fx.cx = clamp(fx.bx, 52, W - 52);
        fx.cy = clamp(fx.by - 14, FIELD_T + 24, FIELD_B - 32);
        ball.x = clamp(fx.bx, FIELD_L + ball.r + 1, FIELD_R - ball.r - 1);
        ball.y = fx.gy;
        ball.vx = -fx.dir * 70;
        ball.vy = fx.ovy * 0.4 - 30;
        ball.hot = 0;
        ball.type = 'normal';
        ball.noPickupT = 0.2;
        burst(ball.x, ball.y, '#fff36b', 8);
        sfx('hit');
      }
    }
    return;
  }

  if (fx.phase === 'burst') {
    if (fx.t >= SUPER_BURST) {
      fx.phase = 'word';
      fx.t = 0;
      game.shake = Math.max(game.shake, 0.2);
    }
    return;
  }

  if (fx.phase === 'mock') {
    if (fx.t >= SUPER_MOCK) game.superFx = null;
    return;
  }

  if (fx.phase === 'word' && fx.t >= SUPER_WORD) {
    game.superFx = null;
  }
}

function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 90 * dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const q = popups[i];
    q.t += dt;
    if (q.t >= q.life) popups.splice(i, 1);
  }
  for (const g of goals) {
    if (g.netTorn > 0) g.netTorn = Math.max(0, g.netTorn - dt);
    if (g.shakeT > 0) g.shakeT = Math.max(0, g.shakeT - dt);
  }
  for (let i = netPieces.length - 1; i >= 0; i--) {
    const q = netPieces[i];
    q.life -= dt;
    if (q.life <= 0) {
      netPieces.splice(i, 1);
      continue;
    }
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += 120 * dt;
    q.rot += q.vr * dt;
  }
  if (game.shake > 0) game.shake -= dt;
  if (game.flash > 0) game.flash -= dt;
}

/* ---------- обновление ---------- */
function superHolding() {
  return !!game.superFx && game.superFx.phase !== 'mock';
}

function update(dt) {
  updateEffects(dt);
  if (superHolding()) {
    touchShot = false;
    touchSuper = false;
  } else {
    updateInput(dt);
  }
  updateSuperFx(dt);
  const fxActive = superHolding();

  if (game.state === 'play') {
    game.time -= dt;
    if (game.bannerT > 0) {
      game.bannerT -= dt;
      if (game.bannerT <= 0) {
        game.banner = '';
        game.bannerSub = '';
      }
    }
    const active = teams[0].players[controlIndex];
    for (const team of teams) {
      for (const p of team.players) {
        if (p.stun > 0) p.stun -= dt;
        if (p.hitCool > 0) p.hitCool -= dt;
        if (p.tackleT > 0) p.tackleT -= dt;
        if (p.superDown > 0) p.superDown -= dt;
        if (p.grabT > 0) p.grabT -= dt;
        if (p.grabCd > 0) p.grabCd -= dt;
        if (p.foulT > 0) p.foulT -= dt;
        if (p.jump > 0) p.jump -= dt;
        if (p.gkStealCd > 0) p.gkStealCd -= dt;
        if (p.dashT > 0) {
          p.stamina = Math.max(0, p.stamina - DASH_DRAIN * dt);
          if (p.stamina <= 0) p.dashT = 0;
          p.dashT -= dt;
        }
        if (p.dashCd > 0) p.dashCd -= dt;
        if (p !== active) {
          p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_RECOVER * dt);
        }
        if (p.feintT > 0) p.feintT -= dt;
        if (p.feintCd > 0) p.feintCd -= dt;
      }
    }
    if (!fxActive) {
      if (pendingShot) {
        pendingShot.t -= dt;
        if (pendingShot.t <= 0) {
          const shooter = pendingShot.p;
          pendingShot = null;
          if (ball.owner === shooter) shoot(shooter, 'normal');
        }
      }
      if (game.kickoffT > 0) {
        game.kickoffT -= dt;
        if (game.kickoffT <= 0) {
          if (game.kickoffP && ball.owner === game.kickoffP) passBall(game.kickoffP);
          game.kickoffP = null;
        }
      }
      updateAI(dt);
      updateBall(dt);
      updateBallDrop(dt);
      checkGKSteals();
      checkTackles();
      autoSwitch(dt);
      updateHoldTaunt(dt);
      updateCounterattack(dt);
    }

    if (!fxActive && game.time <= 0) {
      if (game.half === 1) {
        game.half = 2;
        game.time = MATCH_TIME;
        teams[0].attackDir = -1;
        teams[1].attackDir = 1;
        // После перерыва запас супер-ударов снова становится полным.
        teams[0].supers = SUPER_LIMIT;
        teams[1].supers = SUPER_LIMIT;
        game.state = 'halftime';
        game.goalTimer = 2.2;
        game.banner = 'ПЕРЕРЫВ';
        game.bannerSub = 'КОМАНДЫ МЕНЯЮТ ВОРОТА';
        game.nextKickoff = 1;
      } else {
        game.time = 0;
        game.state = 'end';
        game.banner = teams[0].score > teams[1].score ? 'СПАРТА ВЫНЕСЛА ВСЕХ!' :
                      (teams[0].score < teams[1].score ? 'СПАРТА СЛЕТЕЛА' : 'НИЧЬЯ');
        game.bannerSub = 'R / ENTER — ещё матч';
        game.bannerSub2 = '← → — ВЫБРАТЬ ЛОКАЦИЮ: ' + locations[game.location];
        sfx('goal');
      }
    }
  } else if (game.state === 'goal' || game.state === 'halftime') {
    game.goalTimer -= dt;
    if (game.goalTimer <= 0) {
      game.banner = '';
      game.bannerSub = '';
      setupKickoff(game.nextKickoff);
      game.state = 'play';
    }
  }

  for (const k in pressed) pressed[k] = false;
}

/* ---------- отрисовка ---------- */
function px(v) { return Math.round(v); }

function roundedFieldPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* Серый силуэт памятника: человек во весь рост с вытянутой в сторону рукой. */
function drawMonument(x, y) {
  ctx.fillStyle = '#5c6672';
  ctx.fillRect(x - 7, y - 3, 15, 3);
  ctx.fillRect(x - 6, y - 5, 13, 2);

  ctx.fillStyle = '#98a3b0';
  // Ноги и сапоги.
  ctx.fillRect(x - 4, y - 13, 3, 8);
  ctx.fillRect(x + 1, y - 13, 3, 8);
  ctx.fillRect(x - 5, y - 5, 4, 2);
  ctx.fillRect(x + 1, y - 5, 4, 2);
  // Корпус, плечи, шея и голова.
  ctx.fillRect(x - 5, y - 19, 10, 6);
  ctx.fillRect(x - 6, y - 21, 12, 2);
  ctx.fillRect(x - 1, y - 22, 2, 1);
  ctx.fillRect(x - 3, y - 27, 6, 5);
  ctx.fillRect(x - 2, y - 28, 4, 1);
  // Свободная рука чуть согнута, другая вытянута вбок и указывает.
  ctx.fillRect(x - 8, y - 19, 3, 6);
  ctx.fillRect(x + 5, y - 21, 7, 3);
  ctx.fillRect(x + 11, y - 21, 4, 1);
}

/* Небольшие горы на заднем плане TECHNARY, перед деревьями. */
function drawMountains() {
  const ridges = [
    ['#2c443b', [[0, 56], [40, 53], [62, 55], [96, 45], [126, 51], [170, 42], [200, 50],
                 [246, 44], [280, 51], [326, 43], [360, 50], [410, 45], [446, 51], [480, 44]]],
    ['#1e352b', [[0, 59], [24, 53], [46, 58], [80, 52], [110, 57], [150, 50], [182, 57],
                 [220, 51], [252, 58], [292, 51], [324, 57], [364, 52], [396, 58], [436, 51], [480, 57]]]
  ];
  for (const ridge of ridges) {
    ctx.fillStyle = ridge[0];
    ctx.beginPath();
    ctx.moveTo(0, FIELD_T);
    for (const pt of ridge[1]) ctx.lineTo(pt[0], pt[1]);
    ctx.lineTo(W, FIELD_T);
    ctx.closePath();
    ctx.fill();
  }
  drawMonument(40, 53);
}

/* Двухэтажное здание с плоской крышей и рядом окон на каждом этаже. */
function drawBuilding(x, y, w, h, wall, shade, roof, glass) {
  ctx.fillStyle = roof;
  ctx.fillRect(x - 2, y - 2, w + 4, 3);
  ctx.fillStyle = wall;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = shade;
  ctx.fillRect(x, y + Math.floor(h / 2) - 1, w, 2);
  ctx.fillRect(x + w - 4, y, 4, h);

  const floorH = Math.floor(h / 2);
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < 3; i++) {
      const wx = x + 10 + i * 28;
      const wy = y + 5 + f * floorH;
      ctx.fillStyle = '#101820';
      ctx.fillRect(wx, wy, 8, 6);
      ctx.fillStyle = glass;
      ctx.fillRect(wx + 1, wy + 1, 6, 4);
    }
  }
}

/* ШКОЛА: серое здание слева и коричневое справа, по четверти поля от края. */
function drawSchoolBuildings() {
  // Почти у самого края кадра: левый чуть заходит за левую кромку,
  // правый — за правую, чтобы фасады были максимально далеко от центра.
  drawBuilding(-18, 34, 94, 28, '#7c8794', '#5a6673', '#3c4650', '#8fb6c9');
  drawBuilding(W - 76, 34, 94, 28, '#8a6242', '#63452e', '#3e2a1c', '#d0a86a');
}

function drawBackdrop() {
  ctx.fillStyle = '#0b1a16';
  ctx.fillRect(0, HUD_H, W, FIELD_T - HUD_H);

  if (game.location === 0) {
    ctx.fillStyle = '#25455a';
    ctx.fillRect(0, HUD_H, W, 8);
    ctx.fillStyle = '#3f7890';
    ctx.fillRect(0, HUD_H + 7, W, 5);
    ctx.fillStyle = '#79b0bd';
    for (let x = 0; x < W; x += 18) ctx.fillRect(x + (x % 36 ? 4 : 0), HUD_H + 8, 9, 1);

    // Широкий жёлтый остров посредине реки. Центр свободен от растительности,
    // чтобы не мешать времени и тайму в верхней панели.
    ctx.fillStyle = '#c99a3c';
    ctx.beginPath();
    ctx.ellipse(W / 2, HUD_H + 8, 84, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2cd5c';
    ctx.beginPath();
    ctx.ellipse(W / 2, HUD_H + 7, 75, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe6a0';
    ctx.beginPath();
    ctx.ellipse(W / 2, HUD_H + 6, 36, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const bx of [W / 2 - 72, W / 2 - 55, W / 2 + 58, W / 2 + 72]) {
      ctx.fillStyle = '#1d6b38';
      ctx.fillRect(bx, HUD_H + 2, 2, 5);
      ctx.fillStyle = '#2f9a4c';
      ctx.fillRect(bx - 2, HUD_H + 1, 6, 2);
      ctx.fillRect(bx - 1, HUD_H, 4, 2);
    }

    drawSchoolBuildings();
  } else {
    drawMountains();
  }

  for (let i = 0; i < 22; i++) {
    const x = (i * 23 + 7) % W;
    // Небольшая расчистка, чтобы монумент на левой горе был виден во весь рост.
    if (game.location === 1 && x >= 24 && x <= 60) continue;
    const h = 8 + (i % 3) * 3;
    const y = FIELD_T - h;
    ctx.fillStyle = game.location === 0 ? '#173d24' : '#1d3a28';
    ctx.fillRect(x, y + 4, 12, h - 4);
    ctx.fillStyle = game.location === 0 ? '#215531' : '#2c5738';
    ctx.fillRect(x - 2, y, 16, 6);
    ctx.fillRect(x + 1, y - 3, 10, 4);
  }
}

function drawFieldMarkings(color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(W / 2 + 0.5, FIELD_T);
  ctx.lineTo(W / 2 + 0.5, FIELD_B);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, (FIELD_T + FIELD_B) / 2, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(FIELD_L + 0.5, GOAL_T - 16.5, 34, GOAL_B - GOAL_T + 32);
  ctx.strokeRect(FIELD_R - 34.5, GOAL_T - 16.5, 34, GOAL_B - GOAL_T + 32);
}

function drawFieldName() {
  const stripH = H - FIELD_B;
  const label = locations[game.location];
  const w = 158;
  const h = 20;
  const x = Math.round(W / 2 - w / 2);
  const y = FIELD_B + Math.floor((stripH - h) / 2);

  ctx.save();
  ctx.fillStyle = '#0b1a16';
  ctx.fillRect(0, FIELD_B, W, stripH);
  ctx.fillStyle = '#394154';
  ctx.fillRect(0, FIELD_B, W, 1);

  ctx.fillStyle = '#090b10';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#4b5366';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#202633';
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);

  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(x + 4, y + 4, 3, 3);
  ctx.fillRect(x + w - 7, y + 4, 3, 3);
  ctx.fillRect(x + 4, y + h - 7, 3, 3);
  ctx.fillRect(x + w - 7, y + h - 7, 3, 3);

  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#090b10';
  ctx.strokeText(label, W / 2, y + h / 2 + 0.5);
  ctx.fillStyle = '#fff0a8';
  ctx.fillText(label, W / 2, y + h / 2 + 0.5);
  ctx.restore();
}

function drawField() {
  ctx.fillStyle = '#0b1a16';
  ctx.fillRect(0, 0, W, H);
  drawBackdrop();

  if (game.location === 0) {
    for (let x = FIELD_L, i = 0; x < FIELD_R; x += 24, i++) {
      ctx.fillStyle = i % 2 ? '#1d5c2c' : '#226633';
      ctx.fillRect(x, FIELD_T, 24, FIELD_B - FIELD_T);
    }
    const cy = (FIELD_T + FIELD_B) / 2;
    for (const z of [[W / 2, cy, 52, 34], [FIELD_L + 34, cy, 42, 50], [FIELD_R - 34, cy, 42, 50]]) {
      ctx.fillStyle = 'rgba(96,76,42,.42)';
      ctx.beginPath();
      ctx.ellipse(z[0], z[1], z[2], z[3], 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,116,64,.18)';
      ctx.beginPath();
      ctx.ellipse(z[0], z[1], z[2] * 0.62, z[3] * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#20301f';
    ctx.fillRect(FIELD_L, FIELD_T, FIELD_R - FIELD_L, FIELD_B - FIELD_T);
    ctx.save();
    roundedFieldPath(FIELD_L, FIELD_T, FIELD_R - FIELD_L, FIELD_B - FIELD_T, FIELD_CORNER);
    ctx.fillStyle = '#e6dc9e';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.13)';
    for (let x = FIELD_L; x < FIELD_R; x += 28) ctx.fillRect(x, FIELD_T, 14, FIELD_B - FIELD_T);
    drawFieldMarkings('rgba(120,110,70,.55)');
    ctx.restore();
    roundedFieldPath(FIELD_L + 0.5, FIELD_T + 0.5, FIELD_R - FIELD_L - 1, FIELD_B - FIELD_T - 1, FIELD_CORNER);
    ctx.strokeStyle = 'rgba(250,245,210,.7)';
    ctx.stroke();
  }

  if (game.location === 0) {
    ctx.strokeStyle = 'rgba(236,240,220,.55)';
    ctx.strokeRect(FIELD_L + 0.5, FIELD_T + 0.5, FIELD_R - FIELD_L - 1, FIELD_B - FIELD_T - 1);
    drawFieldMarkings('rgba(236,240,220,.55)');
  }
  drawFieldName();
}

function drawGoals() {
  for (let side = 0; side < 2; side++) {
    const rounded = game.location === 1;
    const gw = rounded ? 7 : 10;
    const gx = side === 0 ? 2 : W - 2 - gw;
    const gy = GOAL_T;
    const gh = GOAL_B - GOAL_T;

    ctx.save();
    if (goals[side].shakeT > 0) {
      const k = Math.sqrt(clamp(goals[side].shakeT / GOAL_SHAKE_TIME, 0, 1));
      ctx.translate(rand(-GOAL_SHAKE_X, GOAL_SHAKE_X) * k,
                    rand(-GOAL_SHAKE_Y, GOAL_SHAKE_Y) * k);
    }
    ctx.save();
    if (rounded) {
      roundedFieldPath(gx, gy, gw, gh, 4);
      ctx.fillStyle = '#101116';
      ctx.fill();
      ctx.clip();
    } else {
      ctx.fillStyle = '#101116';
      ctx.fillRect(gx, gy, gw, gh);
      ctx.strokeStyle = '#d8d8c8';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx, gy, gw, gh);
    }

    const torn = goals[side].netTorn > 0;
    ctx.strokeStyle = torn ? 'rgba(220,220,210,.45)' : 'rgba(220,220,210,.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = gy + 4; y < gy + gh; y += 5) {
      if (torn && y > gy + gh / 2 - 14 && y < gy + gh / 2 + 14) continue;
      ctx.moveTo(gx + 1, y + 0.5);
      ctx.lineTo(gx + gw - 1, y + 0.5);
    }
    for (let x = gx + 3; x < gx + gw; x += 4) {
      ctx.moveTo(x + 0.5, gy + 1);
      ctx.lineTo(x + 0.5, gy + gh - 1);
    }
    ctx.stroke();

    if (torn) {
      ctx.strokeStyle = '#e8e8d8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, gy + gh / 2 - 16);
      ctx.lineTo(gx + gw - 2, gy + gh / 2 - 6);
      ctx.lineTo(gx + 1, gy + gh / 2 + 2);
      ctx.lineTo(gx + gw, gy + gh / 2 + 14);
      ctx.stroke();
    }

    ctx.restore();
    if (rounded) {
      roundedFieldPath(gx, gy, gw, gh, 4);
      ctx.strokeStyle = '#d8d8c8';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---------- пиксельные спрайты игроков ---------- */
/* Свои персонажи в духе 8-битных дворовых футбольных аркад:
   крупные головы, приземистое тело, жёсткий контур, 5-6 цветов на команду. */
const FRAME_KINDS = ['idle', 'run0', 'run1', 'run2', 'run3', 'kick', 'slide', 'stun', 'catch', 'down'];

function spriteOps(kind, team) {
  const c = {
    o: '#14161c',
    h: team.id === 0 ? '#3a2118' : '#4b4b4b',
    s: '#f0c08a',
    j: team.color,
    d: team.dark,
    w: '#f2f2e8',
    b: '#20242e'
  };
  const a = [];
  const R = (x, y, w, h, col) => a.push([x, y, w, h, c[col]]);

  if (kind === 'stun') {
    R(2, 12, 4, 4, 'o'); R(3, 13, 3, 2, 's');
    R(6, 13, 7, 4, 'o'); R(7, 14, 5, 2, 'j'); R(7, 15, 5, 1, 'w');
    R(13, 14, 2, 2, 'd');
    R(2, 17, 4, 1, 'b');
    R(9, 17, 4, 1, 's'); R(12, 17, 3, 1, 'b');
    return a;
  }

  if (kind === 'slide') {
    R(4, 7, 3, 3, 'o'); R(5, 8, 2, 1, 's'); R(4, 6, 4, 1, 'h');
    R(2, 10, 9, 5, 'o'); R(3, 11, 7, 3, 'j'); R(3, 12, 7, 1, 'w');
    R(11, 13, 4, 2, 'd'); R(14, 14, 2, 2, 's'); R(13, 16, 3, 1, 'b');
    R(10, 16, 3, 2, 's'); R(9, 18, 4, 1, 'b');
    return a;
  }

  if (kind === 'down') {
    // Лежит на газоне, руки закрывают голову от молнии.
    R(1, 16, 14, 2, 'o'); R(2, 17, 11, 1, 'j'); R(11, 17, 4, 2, 'd');
    R(3, 13, 6, 4, 'o'); R(4, 15, 4, 2, 's');
    R(2, 11, 3, 3, 'j'); R(7, 11, 3, 3, 'j');
    R(2, 10, 4, 2, 's'); R(6, 10, 4, 2, 's');
    R(4, 9, 4, 1, 'h');
    return a;
  }

  // голова
  R(3, 1, 10, 8, 'o');
  R(4, 2, 8, 2, 'h');
  R(4, 4, 8, 4, 's');
  R(3, 4, 1, 3, 'h'); R(12, 4, 1, 3, 'h');
  R(9, 5, 1, 1, 'o');
  R(7, 7, 3, 1, 'o');
  R(6, 9, 4, 1, 's');

  // корпус
  R(2, 9, 12, 7, 'o');
  R(3, 10, 10, 5, 'j');
  R(3, 12, 10, 1, 'w');
  R(3, 15, 10, 2, 'd');

  // руки
  if (kind === 'catch') {
    R(1, 5, 2, 5, 'j'); R(1, 4, 2, 1, 's');
    R(13, 5, 2, 5, 'j'); R(13, 4, 2, 1, 's');
  } else if (kind === 'kick') {
    R(1, 11, 2, 4, 'j'); R(1, 15, 2, 1, 's');
    R(13, 10, 2, 3, 'j'); R(13, 13, 2, 1, 's');
  } else {
    R(1, 10, 2, 4, 'j'); R(1, 14, 2, 1, 's');
    R(13, 10, 2, 4, 'j'); R(13, 14, 2, 1, 's');
  }

  // ноги
  if (kind === 'kick') {
    R(10, 16, 5, 2, 's'); R(13, 18, 3, 2, 'b');
    R(4, 17, 3, 2, 's'); R(3, 19, 4, 1, 'b');
  } else if (kind === 'run0' || kind === 'run2') {
    const front = kind === 'run0' ? 3 : 10;
    const back = kind === 'run0' ? 10 : 3;
    R(front, 17, 3, 2, 's'); R(front - 1, 19, 4, 1, 'b');
    R(back, 17, 3, 2, 's'); R(back, 19, 4, 1, 'b');
  } else {
    R(4, 17, 3, 2, 's'); R(3, 19, 4, 1, 'b');
    R(9, 17, 3, 2, 's'); R(9, 19, 4, 1, 'b');
  }
  return a;
}

for (const team of teams) {
  team.frames = FRAME_KINDS.map((kind) => spriteOps(kind, team));
}

function drawPixelSprite(p, x, y, frame) {
  ctx.save();
  ctx.translate(x, y - 11);
  ctx.scale(p.facing < 0 ? -1 : 1, 1);
  ctx.translate(-8, 0);
  for (const op of p.team.frames[frame]) {
    ctx.fillStyle = op[4];
    ctx.fillRect(op[0], op[1], op[2], op[3]);
  }
  ctx.restore();
}

function drawPlayers() {
  const all = teams[0].players.concat(teams[1].players);
  for (const p of all) {
    const jumpZ = p.jump > 0 ? Math.sin((1 - p.jump / 0.42) * Math.PI) * 10 : 0;
    const x = px(p.x);
    const y = px(p.y - jumpZ);
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.fillRect(x - 5, px(p.y + 4), 10, 2);

    let frame = 0;
    if (p.superDown > 0) frame = 9;
    else if (p.stun > 0) frame = 7;
    else if (p.tackleT > 0) frame = 6;
    else if (ball.owner === p) frame = 5;
    else if (p.role === 'gk' && ball.hot > 0 && Math.abs(ball.x - p.x) < 48) frame = 8;
    else if (Math.abs(p.vx) + Math.abs(p.vy) > 10) frame = 1 + (Math.floor(p.anim * 1.2) % 4);
    drawPixelSprite(p, x, y, frame);

    if (p.role === 'gk') {
      ctx.fillStyle = '#ffd34d';
      ctx.fillRect(x - 5, y - 1, 10, 2);
    }

    if (p.stun > 0 && p.superDown <= 0) {
      ctx.fillStyle = '#fff36b';
      ctx.fillRect(x - 4, y - 13, 2, 2);
      ctx.fillRect(x + 2, y - 14, 2, 2);
      ctx.fillRect(x, y - 16, 2, 2);
    }

    if (p.team.id === 0 && p.index === controlIndex) {
      ctx.fillStyle = game.location === 1 ? '#16a34a' : '#ffd34d';
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x - 4, y - 25);
      ctx.lineTo(x + 4, y - 25);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawBallSprite(type, x, y, age, scale) {
  const cx = px(x);
  const cy = px(y);
  ctx.save();
  ctx.translate(cx, cy);
  if (scale && scale !== 1) ctx.scale(scale, scale);

  if (type === 'nut') {
    ctx.fillStyle = '#ffdf76';
    ctx.fillRect(-6, -2, 12, 4);
    ctx.fillStyle = '#a9601f';
    ctx.fillRect(-4, -1, 8, 2);
  } else if (type === 'banana') {
    ctx.strokeStyle = '#ffe24a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 1, 6, 0.2, 2.5);
    ctx.stroke();
    ctx.strokeStyle = '#c99118';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (type === 'fire') {
    const f = Math.sin(age * 22) * 1.5;
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(-6, -5 - f, 12, 10 + f);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(-3, -3, 6, 6);
  } else if (type === 'shuriken') {
    ctx.rotate(age * 12);
    ctx.fillStyle = '#dfe8f0';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const r = i % 2 ? 3 : 7;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (type === 'drill') {
    ctx.rotate(ball.dir > 0 ? 0 : Math.PI);
    ctx.fillStyle = '#c8d2da';
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(7, 0);
    ctx.lineTo(-6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7c8b98';
    ctx.fillRect(-5, -2, 5, 4);
  } else if (type === 'coin') {
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3a8';
    ctx.fillRect(-2, -2, 2, 2);
  } else if (type === 'red') {
    ctx.fillStyle = 'rgba(255,70,50,.35)';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.fillStyle = '#ff3b2f';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#f4f4ec';
    ctx.beginPath();
    ctx.arc(0, 0, ball.r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#24262d';
    ctx.fillRect(-2, -2, 3, 3);
  }

  ctx.restore();
}

function drawBall() {
  if (game.superFx && (game.superFx.phase === 'freeze' || game.superFx.phase === 'bolt')) return;
  for (const t of ball.trail) {
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(px(t.x) - 2, px(t.y) - 2, 4, 4);
  }

  // Стартовое падение на ШКОЛЕ: мяч крупный сверху и уменьшается к земле.
  const dropping = !!game.ballDrop && ball.z > 0;
  const scale = dropping ? 1 + (ball.z / BALL_DROP_H) * 1.7 : 1;
  if (ball.z > 2) {
    const near = dropping ? 1 - clamp(ball.z / BALL_DROP_H, 0, 1) : 0.5;
    const sw = 4 + near * 8;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.18 + near * 0.3) + ')';
    ctx.fillRect(px(ball.x) - sw / 2, px(ball.y) + 2, sw, 2);
  }
  drawBallSprite(ball.type, ball.x, ball.y - ball.z, ball.age, scale);
}

/* ---------- ролик супер-удара ---------- */
function drawSuperOval(fx) {
  const k = clamp(fx.t / SUPER_FREEZE, 0, 1);
  const pulse = Math.sin(k * Math.PI);
  const jx = Math.sin(k * Math.PI * 8) * (1 - k) * 1.6;

  ctx.save();
  ctx.translate(px(fx.sx + jx), px(fx.sy));
  ctx.globalAlpha = 0.22 + pulse * 0.38;
  ctx.fillStyle = '#ff3b2f';
  ctx.fillRect(-12, -8, 24, 16);
  ctx.globalAlpha = 1;
  ctx.scale(1.9 + pulse * 0.5, 0.55 - pulse * 0.12);
  ctx.fillStyle = '#fff1b0';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff3b2f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255,220,120,' + (0.3 + pulse * 0.5) + ')';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + k * 2;
    const r1 = 12 + pulse * 3;
    const r2 = r1 + 5 + pulse * 5;
    ctx.beginPath();
    ctx.moveTo(px(fx.sx + Math.cos(a) * r1), px(fx.sy + Math.sin(a) * r1));
    ctx.lineTo(px(fx.sx + Math.cos(a) * r2), px(fx.sy + Math.sin(a) * r2));
    ctx.stroke();
  }
  ctx.restore();
}

function drawSuperBolt(fx) {
  const pts = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const k = i / segs;
    const x = fx.sx + (fx.bx - fx.sx) * k;
    const y = fx.sy + (fx.by - fx.sy) * k;
    const off = (i === 0 || i === segs) ? 0 : Math.sin(i * 17.3 + fx.t * 41) * 9 * (1 - k * 0.3);
    pts.push([px(x), px(y + off)]);
  }
  const layers = [
    [8, 'rgba(45,90,255,.45)'],
    [5, '#3fa9ff'],
    [3, '#e8fbff'],
    [1, '#fff5a8']
  ];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const layer of layers) {
    ctx.strokeStyle = layer[1];
    ctx.lineWidth = layer[0];
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i) ctx.lineTo(pts[i][0], pts[i][1]);
      else ctx.moveTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(fx.bx) - 3, px(fx.by) - 3, 6, 6);
  ctx.restore();
}

/* Ракета: корпус в цвет команды, огонь и дым за хвостом. */
function drawSuperRocket(fx) {
  const teamColor = teams[fx.team] ? teams[fx.team].color : '#e84832';
  const flick = 0.7 + Math.sin(fx.t * 34) * 0.3;
  ctx.save();
  ctx.translate(px(fx.bx), px(fx.by));
  ctx.scale(fx.dir, 1);

  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#c9cdd6';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-18 - i * 7 - ((fx.t * 26) % 7), Math.sin(fx.t * 12 + i) * 2, 3 + i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const flame = Math.round(10 * flick);
  ctx.fillStyle = '#ff5a1f';
  ctx.fillRect(-18 - flame, -3, flame + 6, 6);
  ctx.fillStyle = '#ffb02e';
  ctx.fillRect(-16 - Math.round(flame * 0.6), -2, Math.round(flame * 0.6) + 5, 4);
  ctx.fillStyle = '#fff5a8';
  ctx.fillRect(-15, -1, 5, 2);

  ctx.fillStyle = '#dfe6ee';
  ctx.fillRect(-12, -5, 20, 10);
  ctx.fillStyle = teamColor;
  ctx.fillRect(-6, -5, 5, 10);
  ctx.fillStyle = '#98a4b3';
  ctx.fillRect(-12, 3, 20, 2);

  ctx.fillStyle = teamColor;
  ctx.beginPath();
  ctx.moveTo(8, -5);
  ctx.lineTo(16, 0);
  ctx.lineTo(8, 5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#851e17';
  ctx.beginPath();
  ctx.moveTo(-10, -5); ctx.lineTo(-15, -11); ctx.lineTo(-4, -5); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-10, 5); ctx.lineTo(-15, 11); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#0b0d12';
  ctx.beginPath(); ctx.arc(3, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6fd0ff';
  ctx.beginPath(); ctx.arc(3, 0, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* Пёс: rapidly moves its legs, tail and kicks up dust. */
function drawSuperDog(fx) {
  const teamColor = teams[fx.team] ? teams[fx.team].color : '#e84832';
  const run = Math.sin(fx.t * 24);
  const legA = Math.round(run * 3);
  ctx.save();
  ctx.translate(px(fx.bx), px(fx.by));
  ctx.scale(fx.dir, 1);

  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#b99a6b';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-14 - i * 5 - ((fx.t * 30) % 5), 5 + Math.sin(fx.t * 15 + i) * 2, 2 + i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = '#9a6a3a';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -2);
  ctx.lineTo(-16, -6 + Math.sin(fx.t * 20) * 3);
  ctx.stroke();

  ctx.fillStyle = '#7d5228';
  ctx.fillRect(-8, 2 + legA, 3, 4 - legA);
  ctx.fillRect(4, 2 - legA, 3, 4 + legA);
  ctx.fillRect(-4, 2 - legA, 3, 4 + legA);
  ctx.fillRect(7, 2 + legA, 3, 4 - legA);

  ctx.fillStyle = '#b9824a';
  ctx.fillRect(-11, -4, 20, 7);
  ctx.fillStyle = '#8a5a2c';
  ctx.fillRect(-11, 1, 20, 2);

  ctx.fillStyle = teamColor;
  ctx.fillRect(4, -4, 3, 7);
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(5, 1, 2, 2);

  ctx.fillStyle = '#c99559';
  ctx.fillRect(8, -7, 8, 8);
  ctx.fillStyle = '#7d5228';
  ctx.beginPath();
  ctx.moveTo(9, -7); ctx.lineTo(8, -12); ctx.lineTo(13, -7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e6c79a';
  ctx.fillRect(14, -3, 5, 4);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(18, -2, 2, 2);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(13, -5, 2, 2);
  ctx.restore();
}

function drawSuperBurst(fx) {
  const k = clamp(fx.t / SUPER_BURST, 0, 1);
  const gx = fx.dir > 0 ? W - 10 : 10;
  ctx.save();
  ctx.globalAlpha = 1 - k;
  ctx.strokeStyle = '#bff4ff';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 + fx.dir;
    const inner = 4 + k * 12;
    const outer = inner + 10 + k * 22;
    ctx.beginPath();
    ctx.moveTo(px(gx + Math.cos(a) * inner), px(fx.gy + Math.sin(a) * inner));
    ctx.lineTo(px(gx + Math.cos(a) * outer), px(fx.gy + Math.sin(a) * outer));
    ctx.stroke();
  }
  ctx.restore();
}

function drawHerality(fx) {
  // Быстрое появление, пауза для чтения, затем рост и затухание «сквозь экран».
  let scale;
  let alpha;
  let shiftY = 0;
  if (fx.t < SUPER_WORD_IN) {
    const k = clamp(fx.t / SUPER_WORD_IN, 0, 1);
    const e = k * k;
    scale = 0.35 + e * 2.15;
    alpha = clamp(k * 2.2, 0, 1);
  } else if (fx.t < SUPER_WORD_IN + SUPER_WORD_HOLD) {
    scale = 2.5;
    alpha = 1;
  } else {
    const k = clamp((fx.t - SUPER_WORD_IN - SUPER_WORD_HOLD) / SUPER_WORD_OUT, 0, 1);
    const e = k * k;
    scale = 2.5 + e * 4.3;
    alpha = 1 - k;
    shiftY = k * 6;
  }

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(W / 2, H / 2 + shiftY);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillStyle = 'rgba(60,180,255,.75)';
  ctx.fillText('Herality', -0.8, 0.6);
  ctx.fillStyle = 'rgba(255,70,90,.75)';
  ctx.fillText('Herality', 0.8, -0.6);
  ctx.fillStyle = '#0b0d12';
  ctx.fillText('Herality', 0.7, 0.7);
  ctx.fillStyle = '#fffbe0';
  ctx.fillText('Herality', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = clamp(alpha * 0.5, 0, 1);
  ctx.strokeStyle = '#cfefff';
  ctx.lineWidth = 1;
  const rayK = clamp(fx.t / SUPER_WORD, 0, 1);
  const rayGrow = rayK * rayK;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + rayK;
    const inner = 20 + rayGrow * 70;
    const outer = inner + 30 + rayGrow * 140;
    ctx.beginPath();
    ctx.moveTo(px(W / 2 + Math.cos(a) * inner), px(H / 2 + Math.sin(a) * inner));
    ctx.lineTo(px(W / 2 + Math.cos(a) * outer), px(H / 2 + Math.sin(a) * outer));
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpeechBubble(text, rawX, rawY, k, color) {
  const w = clamp(text.length * 7 + 24, 96, W - 20);
  const h = 26;
  const x = px(clamp(rawX, w / 2 + 6, W - w / 2 - 6));
  const y = px(clamp(rawY, FIELD_T + h / 2 + 4, FIELD_B - h / 2 - 6));

  ctx.save();
  ctx.globalAlpha = clamp((1 - k) * 2.8, 0, 1);

  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundedFieldPath(x - w / 2 + 2, y - h / 2 + 3, w, h, 10);
  ctx.fill();

  ctx.fillStyle = '#201038';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  roundedFieldPath(x - w / 2, y - h / 2, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - 8, y + h / 2 - 2);
  ctx.lineTo(x - 14, y + h / 2 + 12);
  ctx.lineTo(x + 5, y + h / 2 - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0a0612';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawMockCloud(fx) {
  const k = clamp(fx.t / SUPER_MOCK, 0, 1);
  drawSpeechBubble(fx.mockText || MOCK_LINES[0], fx.cx, fx.cy - k * 10, k, '#fff45c');
}

function drawPopups() {
  for (const q of popups) {
    const k = clamp(q.t / q.life, 0, 1);
    drawSpeechBubble(q.text, q.x, q.y - k * 10, k, q.color);
  }
}

function drawSuperFx() {
  const fx = game.superFx;
  if (!fx) return;
  if (fx.phase === 'freeze') drawSuperOval(fx);
  else if (fx.phase === 'bolt') {
    if (fx.flight === 'rocket') drawSuperRocket(fx);
    else if (fx.flight === 'dog') drawSuperDog(fx);
    else drawSuperBolt(fx);
  }
  else if (fx.phase === 'burst') drawSuperBurst(fx);
  else if (fx.phase === 'word') drawHerality(fx);
  else if (fx.phase === 'mock') drawMockCloud(fx);
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(px(p.x), px(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawNetPieces() {
  ctx.save();
  ctx.strokeStyle = '#dcdccb';
  ctx.lineWidth = 1;
  for (const q of netPieces) {
    ctx.globalAlpha = clamp(q.life / q.maxLife * 1.4, 0, 1);
    const c = Math.cos(q.rot) * q.len / 2;
    const s = Math.sin(q.rot) * q.len / 2;
    ctx.beginPath();
    ctx.moveTo(px(q.x - c), px(q.y - s));
    ctx.lineTo(px(q.x + c), px(q.y + s));
    ctx.stroke();
  }
  ctx.restore();
}

function drawHUD() {
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(0, 0, W, HUD_H);

  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e84832';
  ctx.fillText(teams[0].name, 6, 3);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ecece0';
  ctx.fillText(teams[1].name, W - 6, 3);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.fillText(teams[0].score + ' : ' + teams[1].score, W / 2, 2);
  ctx.fillStyle = '#aeb4c2';
  ctx.fillText(
    'T' + game.half + '  ' + String(Math.max(0, Math.ceil(game.time))).padStart(2, '0'),
    W / 2, 14
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff6a4a';
  ctx.font = 'bold 8px "Courier New", monospace';
  const cp = teams[0].players[controlIndex];
  ctx.fillText('HERALITY ' + teams[0].supers, 6, 15);
  ctx.font = 'bold 11px "Courier New", monospace';

  const ratio = clamp(cp.stamina / STAMINA_MAX, 0, 1);
  const bx = W - 72;
  const by = 15;
  const bw = 66;
  const bh = 6;
  ctx.textAlign = 'right';
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.fillStyle = ratio <= 0 ? '#ff5b4a' : '#aeb4c2';
  ctx.fillText('бодрость', bx - 8, 15);
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillStyle = '#090b10';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = '#343b4c';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = ratio > 0.5 ? '#8ce38c' : (ratio > 0.2 ? '#ffd34d' : '#ff5b4a');
  ctx.fillRect(bx, by, Math.round(bw * ratio), bh);
}

function drawBanner() {
  if (!game.banner) return;
  const extraLine = game.state === 'end' && !!game.bannerSub2;
  ctx.fillStyle = 'rgba(8,10,16,.72)';
  ctx.fillRect(60, 106, W - 120, extraLine ? 68 : 52);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText(game.banner, W / 2, 124);
  if (game.bannerSub) {
    ctx.fillStyle = '#ecece0';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText(game.bannerSub, W / 2, 144);
  }
  if (extraLine) {
    ctx.fillStyle = '#9dff9d';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText(game.bannerSub2, W / 2, 162);
  }
}

function drawTitle() {
  ctx.fillStyle = 'rgba(8,10,16,.82)';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText('SPARTA BALL', W / 2, 40);
  ctx.fillStyle = '#e84832';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('ФУТБОЛ БЕЗ ПРАВИЛ', W / 2, 60);

  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillStyle = '#ffd34d';
  ctx.fillText('ЛОКАЦИЯ: ' + locations[game.location], W / 2, 88);
  ctx.fillStyle = '#ff8b6a';
  ctx.fillText('СЛОЖНОСТЬ: < ' + DIFFICULTIES[game.difficulty].name + ' >', W / 2, 108);

  ctx.fillStyle = '#aeb4c2';
  ctx.font = '11px "Courier New", monospace';
  if (mobileTouchDetected) {
    ctx.fillText('СТИК ← → локация · ↑ ↓ сложность', W / 2, 140);
    ctx.fillText('ПАУЗА — начать матч', W / 2, 160);
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText('СТИК — бег и направление удара', W / 2, 196);
    ctx.fillStyle = '#d8d8c8';
    ctx.fillText('УДАР сразу · СУПЕР — своя кнопка', W / 2, 212);
    ctx.fillText('ПАС · НАВЕС · РЫВОК · ФИНТ · СМЕНА', W / 2, 228);
  } else {
    ctx.fillText('← → локация · ↑ ↓ сложность', W / 2, 140);
    ctx.fillText('ENTER — начать матч', W / 2, 160);
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText('СТРЕЛКИ — бег и направление удара', W / 2, 196);
    ctx.fillStyle = '#d8d8c8';
    ctx.fillText('A навес · S пас · D удар (D D — супер)', W / 2, 212);
    ctx.fillText('W рывок · E финт · ПРОБЕЛ — игрок', W / 2, 228);
  }
}

function draw() {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (game.shake > 0) {
    ctx.translate(rand(-3, 3), rand(-3, 3));
  }

  drawField();
  drawGoals();
  drawPlayers();
  drawBall();
  drawParticles();
  drawNetPieces();
  drawHUD();

  const cinematicText = game.superFx &&
    (game.superFx.phase === 'burst' || game.superFx.phase === 'word' ||
     game.superFx.phase === 'mock');
  if (game.state !== 'title' && !cinematicText) drawBanner();
  if (game.state === 'title') drawTitle();
  if (game.state === 'end') {
    ctx.fillStyle = 'rgba(8,10,16,.7)';
    ctx.fillRect(0, 0, W, H);
    drawBanner();
  }

  drawSuperFx();
  drawPopups();

  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,245,180,' + clamp(game.flash * 2.2, 0, 0.75) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/* ---------- цикл ---------- */
let last = performance.now();
function loop(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  update(dt);
  syncTouchSuper();
  draw();
  requestAnimationFrame(loop);
}

function syncTouchSuper() {
  const btn = document.querySelector('.touch .act-super');
  if (!btn || !teams[0]) return;
  const n = teams[0].supers | 0;
  btn.classList.toggle('charged', n > 0);
  const badge = btn.querySelector('.k');
  if (badge) badge.textContent = String(n);
}
requestAnimationFrame(loop);
