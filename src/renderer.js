(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var ARENA_ASSETS = {
    playground: 'assets/arenas/sunny_park.png',
    volcano: 'assets/arenas/volcano_dojo.png',
    space: 'assets/arenas/space_deck.png',
    candy: 'assets/arenas/candy_castle.png'
  };

  var CHARACTER_ASSETS = {
    robo_wiz: 'assets/characters/robo_wiz.png',
    knight_bot: 'assets/characters/knight_bot.png',
    pixel_knight: 'assets/characters/knight_bot.png',
    astro_cat: 'assets/characters/astro_cat.png',
    dino_champ: 'assets/characters/dino_champ.png'
  };

  var PROJECTILE_ASSETS = {
    tomato: 'assets/projectiles/tomato.png',
    snowball: 'assets/projectiles/snowball.png',
    pie: 'assets/projectiles/pie.png',
    paper_plane: 'assets/projectiles/paper_plane.png',
    fireball: 'assets/projectiles/fireball.png',
    lightning: 'assets/projectiles/lightning.png'
  };

  var FX_ASSETS = {
    splat_boom: 'assets/fx/splat_boom.png',
    shield_bubble: 'assets/fx/shield_bubble.png'
  };

  var HEART_ASSETS = {
    heart_full: 'assets/hearts/heart_full.png',
    heart_cracked: 'assets/hearts/heart_cracked.png',
    heart_broken: 'assets/hearts/heart_broken.png'
  };

  var POWERUP_ASSETS = {
    double_throw: 'assets/powerups/double_throw.png',
    shield: 'assets/powerups/shield.png',
    freeze: 'assets/powerups/freeze.png',
    reveal: 'assets/powerups/reveal.png',
    heal: 'assets/powerups/heal.png'
  };

  var UI_ASSETS = {
    logo: 'assets/ui/logo.png',
    trophy: 'assets/ui/trophy.png',
    coin: 'assets/ui/coin.png'
  };

  var ARENA_FALLBACK_COLORS = {
    playground: { skyTop: '#38BDF8', skyBottom: '#BAE6FD', groundTop: '#22C55E', groundBottom: '#15803D' },
    volcano: { skyTop: '#7C2D12', skyBottom: '#FB923C', groundTop: '#475569', groundBottom: '#1E293B' },
    space: { skyTop: '#0F172A', skyBottom: '#1E1B4B', groundTop: '#3B82F6', groundBottom: '#1D4ED8' },
    candy: { skyTop: '#F472B6', skyBottom: '#FCE7F3', groundTop: '#FFFBEB', groundBottom: '#FDE68A' }
  };

  var CONFETTI_COLORS = [
    '#3B82F6', '#22D3EE', '#F43F5E', '#FB923C', '#FACC15', '#22C55E', '#A855F7', '#FFFBEB'
  ];

  var INK = '#1E1B4B';
  var CREAM = '#FFFBEB';

  var canvas = null;
  var ctx = null;
  var resizeObserver = null;
  var resizeBound = false;
  var viewWidth = 1280;
  var viewHeight = 720;
  var dpr = 1;
  var activeArenaId = 'playground';

  var imageCache = {};
  var preloadStarted = false;

  var animTimeMs = 0;
  var shakeMs = 0;
  var shakeDurationMs = 260;
  var shakeIntensity = 0;

  var fighterFx = [
    { recoilMs: 0, recoilDir: -1, lungeMs: 0, wobbleMs: 0, jumpMs: 0, freezeBurstMs: 0 },
    { recoilMs: 0, recoilDir: 1, lungeMs: 0, wobbleMs: 0, jumpMs: 0, freezeBurstMs: 0 }
  ];

  var ARENA_ALIASES = {
    playground: 'playground',
    sunny_park: 'playground',
    volcano: 'volcano',
    volcano_dojo: 'volcano',
    space: 'space',
    space_deck: 'space',
    candy: 'candy',
    candy_castle: 'candy'
  };

  function resolveArenaId(arenaId) {
    return ARENA_ALIASES[arenaId] || 'playground';
  }

  var activeSplat = null;
  var particles = [];
  var popups = [];
  var ambientParticles = [];
  var clouds = [];
  var stars = [];
  var shootingStar = null;
  var shootingStarTimerMs = 2200;
  var mainConfetti = [];
  var localProjectileFallback = null;

  var overlayConfetti = {
    canvas: null,
    ctx: null,
    rafId: null,
    lastTime: 0,
    pieces: [],
    width: 0,
    height: 0,
    dpr: 1,
    active: false
  };

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var x = t - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  }

  function registerImageGroup(prefix, map) {
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var src = map[k];
      var cacheKey = prefix + ':' + k;
      if (imageCache[cacheKey]) {
        continue;
      }
      var entry = {
        img: null,
        loaded: false,
        error: false,
        src: src
      };
      if (typeof Image !== 'undefined') {
        var img = new Image();
        (function (e) {
          img.onload = function () {
            e.loaded = true;
          };
          img.onerror = function () {
            e.error = true;
          };
        })(entry);
        img.src = src;
        entry.img = img;
      }
      imageCache[cacheKey] = entry;
    }
  }

  function preloadAllAssets() {
    if (preloadStarted) {
      return;
    }
    preloadStarted = true;
    registerImageGroup('arena', ARENA_ASSETS);
    registerImageGroup('char', CHARACTER_ASSETS);
    registerImageGroup('proj', PROJECTILE_ASSETS);
    registerImageGroup('fx', FX_ASSETS);
    registerImageGroup('heart', HEART_ASSETS);
    registerImageGroup('powerup', POWERUP_ASSETS);
    registerImageGroup('ui', UI_ASSETS);
  }

  function getLoadedImage(prefix, key) {
    var entry = imageCache[prefix + ':' + key];
    if (entry && entry.loaded && entry.img && entry.img.naturalWidth > 0) {
      return entry.img;
    }
    return null;
  }

  function getFighterAnchor(playerIdx) {
    var isMobile = viewWidth < 768;
    var x = playerIdx === 0 ? viewWidth * 0.14 : viewWidth * 0.86;
    var y = isMobile ? viewHeight * 0.58 : viewHeight * 0.66;
    var size = isMobile
      ? clamp(Math.min(viewWidth * 0.24, viewHeight * 0.22), 72, 130)
      : clamp(Math.min(viewWidth * 0.18, viewHeight * 0.30), 92, 210);
    return { x: x, y: y, size: size };
  }

  function getCrateAnchor() {
    var isMobile = viewWidth < 768;
    return {
      x: viewWidth * 0.5,
      y: isMobile ? viewHeight * 0.52 : viewHeight * 0.56
    };
  }

  function spawnParticle(opts) {
    if (particles.length > 260) {
      particles.shift();
    }
    particles.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      gravity: opts.gravity !== undefined ? opts.gravity : 420,
      size: opts.size || 7,
      color: opts.color || '#FACC15',
      shape: opts.shape || 'circle',
      lifeMs: 0,
      maxLifeMs: opts.maxLifeMs || 520,
      rotation: opts.rotation || 0,
      vr: opts.vr || 0,
      outline: opts.outline !== false
    });
  }

  function spawnPopup(text, x, y, color, scale) {
    if (popups.length > 24) {
      popups.shift();
    }
    popups.push({
      text: String(text || ''),
      x: x,
      y: y,
      vy: -54,
      color: color || '#FACC15',
      scale: scale || 1,
      lifeMs: 0,
      maxLifeMs: 920
    });
  }

  function spawnBurst(x, y, colors, count, speedMin, speedMax, shape) {
    var n = count || 16;
    for (var i = 0; i < n; i++) {
      var angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.35;
      var speed = lerp(speedMin || 90, speedMax || 260, Math.random());
      spawnParticle({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        gravity: 380,
        size: lerp(5, 11, Math.random()),
        color: colors[i % colors.length],
        shape: shape || 'circle',
        maxLifeMs: lerp(380, 680, Math.random()),
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10
      });
    }
  }

  function createConfettiPiece(width, height, fromCannon) {
    var side = Math.random() < 0.5 ? 0 : 1;
    var x = fromCannon ? (side === 0 ? width * 0.1 : width * 0.9) : Math.random() * width;
    var y = fromCannon ? height * 0.75 : -20 - Math.random() * height * 0.35;
    var vx = fromCannon
      ? (side === 0 ? lerp(140, 420, Math.random()) : -lerp(140, 420, Math.random()))
      : (Math.random() - 0.5) * 110;
    var vy = fromCannon ? -lerp(380, 680, Math.random()) : lerp(70, 170, Math.random());

    return {
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      w: lerp(7, 13, Math.random()),
      h: lerp(5, 9, Math.random()),
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 9,
      tiltPhase: Math.random() * Math.PI * 2,
      tiltSpeed: lerp(4, 9, Math.random()),
      swayPhase: Math.random() * Math.PI * 2
    };
  }

  function resize() {
    if (!canvas) {
      return;
    }
    var isBg = canvas.id === 'bg-canvas';
    var target = canvas.parentElement || canvas;
    var rect = (!isBg && target.getBoundingClientRect) ? target.getBoundingClientRect() : null;
    var w = isBg
      ? (root.innerWidth || canvas.clientWidth || 1280)
      : (rect && rect.width > 0 ? rect.width : (canvas.clientWidth || root.innerWidth || 1280));
    var h = isBg
      ? (root.innerHeight || canvas.clientHeight || 720)
      : (rect && rect.height > 0 ? rect.height : (canvas.clientHeight || root.innerHeight || 720));

    dpr = clamp(typeof root.devicePixelRatio === 'number' ? root.devicePixelRatio : 1, 1, 2.5);
    viewWidth = Math.max(1, w);
    viewHeight = Math.max(1, h);

    var pxW = Math.max(1, Math.round(viewWidth * dpr));
    var pxH = Math.max(1, Math.round(viewHeight * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
  }

  function setArena(arenaId) {
    activeArenaId = resolveArenaId(arenaId);
  }

  function resetEffects() {
    shakeMs = 0;
    shakeIntensity = 0;
    activeSplat = null;
    localProjectileFallback = null;
    particles.length = 0;
    popups.length = 0;
    mainConfetti.length = 0;
    for (var i = 0; i < 2; i++) {
      fighterFx[i].recoilMs = 0;
      fighterFx[i].lungeMs = 0;
      fighterFx[i].wobbleMs = 0;
      fighterFx[i].jumpMs = 0;
      fighterFx[i].freezeBurstMs = 0;
    }
  }

  function triggerConfetti() {
    mainConfetti.length = 0;
    for (var i = 0; i < 95; i++) {
      mainConfetti.push(createConfettiPiece(viewWidth, viewHeight, i < 48));
    }
  }

  function resizeOverlayConfetti() {
    var c = overlayConfetti.canvas;
    if (!c) {
      return;
    }
    var target = c.parentElement || c;
    var rect = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
    var w = rect && rect.width > 0 ? rect.width : (c.clientWidth || root.innerWidth || 800);
    var h = rect && rect.height > 0 ? rect.height : (c.clientHeight || root.innerHeight || 600);
    var odpr = clamp(typeof root.devicePixelRatio === 'number' ? root.devicePixelRatio : 1, 1, 2);

    overlayConfetti.width = Math.max(1, w);
    overlayConfetti.height = Math.max(1, h);
    overlayConfetti.dpr = odpr;
    c.width = Math.max(1, Math.round(w * odpr));
    c.height = Math.max(1, Math.round(h * odpr));
  }

  function stepOverlayConfetti(now) {
    if (!overlayConfetti.active || !overlayConfetti.ctx || !overlayConfetti.canvas) {
      return;
    }
    if (!overlayConfetti.lastTime) {
      overlayConfetti.lastTime = now;
    }
    var dt = clamp((now - overlayConfetti.lastTime) / 1000, 0.001, 0.05);
    overlayConfetti.lastTime = now;

    var octx = overlayConfetti.ctx;
    var w = overlayConfetti.width;
    var h = overlayConfetti.height;

    octx.setTransform(overlayConfetti.dpr, 0, 0, overlayConfetti.dpr, 0, 0);
    octx.clearRect(0, 0, w, h);

    var pieces = overlayConfetti.pieces;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      p.vy += 260 * dt;
      p.vx *= Math.pow(0.985, dt * 60);
      p.swayPhase += dt * 3.5;
      p.tiltPhase += p.tiltSpeed * dt;
      p.x += (p.vx + Math.sin(p.swayPhase) * 28) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;

      if (p.y > h + 24) {
        pieces[i] = createConfettiPiece(w, h, false);
        p = pieces[i];
      }

      octx.save();
      octx.translate(p.x, p.y);
      octx.rotate(p.rot);
      octx.scale(1, Math.cos(p.tiltPhase));
      octx.fillStyle = p.color;
      octx.strokeStyle = INK;
      octx.lineWidth = 1.4;
      octx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      octx.strokeRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      octx.restore();
    }

    if (typeof root.requestAnimationFrame === 'function') {
      overlayConfetti.rafId = root.requestAnimationFrame(stepOverlayConfetti);
    }
  }

  function startConfetti(canvasEl) {
    stopConfetti();
    if (!canvasEl || typeof canvasEl.getContext !== 'function') {
      triggerConfetti();
      return;
    }
    overlayConfetti.canvas = canvasEl;
    overlayConfetti.ctx = canvasEl.getContext('2d');
    if (!overlayConfetti.ctx) {
      return;
    }
    resizeOverlayConfetti();
    overlayConfetti.pieces = [];
    for (var i = 0; i < 110; i++) {
      overlayConfetti.pieces.push(createConfettiPiece(overlayConfetti.width, overlayConfetti.height, i < 60));
    }
    overlayConfetti.active = true;
    overlayConfetti.lastTime = 0;
    if (typeof root.requestAnimationFrame === 'function') {
      overlayConfetti.rafId = root.requestAnimationFrame(stepOverlayConfetti);
    }
  }

  function stopConfetti() {
    overlayConfetti.active = false;
    if (overlayConfetti.rafId !== null && typeof root.cancelAnimationFrame === 'function') {
      root.cancelAnimationFrame(overlayConfetti.rafId);
    }
    overlayConfetti.rafId = null;
    overlayConfetti.pieces = [];
    if (overlayConfetti.ctx && overlayConfetti.canvas) {
      overlayConfetti.ctx.setTransform(1, 0, 0, 1, 0, 0);
      overlayConfetti.ctx.clearRect(0, 0, overlayConfetti.canvas.width, overlayConfetti.canvas.height);
    }
  }

  function normalizeEvent(eventOrType, payload) {
    if (eventOrType && typeof eventOrType === 'object') {
      return eventOrType;
    }
    var out = {};
    if (payload && typeof payload === 'object') {
      var keys = Object.keys(payload);
      for (var i = 0; i < keys.length; i++) {
        out[keys[i]] = payload[keys[i]];
      }
    }
    out.type = String(eventOrType || '');
    return out;
  }

  function handleEngineEvent(eventOrType, payload) {
    var ev = normalizeEvent(eventOrType, payload);
    var rawType = String(ev.type || '').toLowerCase();

    // Map Engine POWERUP_ACTIVATED + powerUpId into specific visual event
    if (rawType === 'powerup_activated' && ev.powerUpId) {
      var pid = String(ev.powerUpId).toLowerCase();
      if (pid === 'double_throw') {
        rawType = 'powerup_double';
      } else {
        rawType = 'powerup_' + pid;
      }
    }

    if (rawType === 'projectile_launched' || rawType === 'projectile_launch') {
      var proj = ev.projectile || ev;
      var atkIdx = typeof proj.attackerIdx === 'number' ? proj.attackerIdx : (typeof ev.playerIdx === 'number' ? ev.playerIdx : 0);
      fighterFx[atkIdx].lungeMs = 360;
      localProjectileFallback = {
        attackerIdx: atkIdx,
        targetIdx: 1 - atkIdx,
        isDouble: Boolean(proj.isDouble),
        throwable: proj.throwable || 'tomato',
        progress: 0,
        elapsedMs: 0,
        durationMs: proj.durationMs || 440
      };
      return;
    }

    if (rawType === 'impact_hit') {
      localProjectileFallback = null;
      var targetIdx = typeof ev.targetIdx === 'number' ? ev.targetIdx : 1;
      var anchor = getFighterAnchor(targetIdx);
      var hitY = anchor.y - anchor.size * 0.48;
      var isDouble = Boolean(ev.isDouble || (ev.damage && ev.damage >= 2));
      var dmg = typeof ev.damage === 'number' ? ev.damage : (isDouble ? 2 : 1);

      activeSplat = {
        x: anchor.x,
        y: hitY,
        elapsedMs: 0,
        durationMs: 420,
        scaleMul: isDouble ? 1.32 : 1.0
      };

      shakeMs = 260;
      shakeDurationMs = 260;
      shakeIntensity = isDouble ? 15 : 8.5;

      fighterFx[targetIdx].recoilMs = 380;
      fighterFx[targetIdx].recoilDir = targetIdx === 0 ? -1 : 1;

      spawnBurst(
        anchor.x,
        hitY,
        isDouble ? ['#FACC15', '#FB923C', '#F43F5E', '#FFFBEB'] : ['#F43F5E', '#FB923C', '#FACC15'],
        isDouble ? 24 : 16,
        110,
        isDouble ? 340 : 250,
        'circle'
      );

      spawnPopup(
        dmg >= 2 ? '-2 ♥!' : '-1 ♥',
        anchor.x,
        anchor.y - anchor.size * 0.92,
        dmg >= 2 ? '#FACC15' : '#F43F5E',
        dmg >= 2 ? 1.24 : 1.04
      );
      return;
    }

    if (rawType === 'impact_blocked') {
      localProjectileFallback = null;
      var bIdx = typeof ev.targetIdx === 'number' ? ev.targetIdx : 1;
      var bAnchor = getFighterAnchor(bIdx);
      var bY = bAnchor.y - bAnchor.size * 0.48;

      shakeMs = 150;
      shakeDurationMs = 150;
      shakeIntensity = 5;

      spawnBurst(bAnchor.x, bY, ['#22D3EE', '#3B82F6', '#FFFBEB'], 20, 120, 300, 'diamond');
      spawnPopup('BLOCKED!', bAnchor.x, bAnchor.y - bAnchor.size * 0.95, '#22D3EE', 1.12);
      return;
    }

    if (rawType === 'wrong_answer' || rawType === 'strike_wrong' || rawType === 'buzz_fail') {
      var wIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var wAnchor = getFighterAnchor(wIdx);
      fighterFx[wIdx].wobbleMs = 520;
      spawnPopup('MISS!', wAnchor.x, wAnchor.y - wAnchor.size * 0.9, '#FB923C', 1.0);
      return;
    }

    if (rawType === 'powerup_freeze') {
      var casterIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var frozenIdx = typeof ev.targetIdx === 'number' ? ev.targetIdx : (1 - casterIdx);
      var fAnchor = getFighterAnchor(frozenIdx);
      fighterFx[frozenIdx].freezeBurstMs = 450;
      spawnBurst(fAnchor.x, fAnchor.y - fAnchor.size * 0.48, ['#22D3EE', '#BAE6FD', '#FFFBEB'], 20, 90, 240, 'diamond');
      spawnPopup('FROZEN!', fAnchor.x, fAnchor.y - fAnchor.size * 0.95, '#22D3EE', 1.15);
      return;
    }

    if (rawType === 'powerup_heal') {
      var hIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var hAnchor = getFighterAnchor(hIdx);
      for (var h = 0; h < 12; h++) {
        spawnParticle({
          x: hAnchor.x + (Math.random() - 0.5) * hAnchor.size * 0.6,
          y: hAnchor.y - Math.random() * hAnchor.size * 0.5,
          vx: (Math.random() - 0.5) * 45,
          vy: -lerp(75, 160, Math.random()),
          gravity: -20,
          size: lerp(7, 12, Math.random()),
          color: h % 2 === 0 ? '#22C55E' : '#FFFBEB',
          shape: 'plus',
          maxLifeMs: lerp(480, 760, Math.random())
        });
      }
      spawnPopup('+1 ♥', hAnchor.x, hAnchor.y - hAnchor.size * 0.95, '#22C55E', 1.15);
      return;
    }

    if (rawType === 'powerup_shield') {
      var sIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var sAnchor = getFighterAnchor(sIdx);
      spawnBurst(sAnchor.x, sAnchor.y - sAnchor.size * 0.46, ['#22D3EE', '#3B82F6', '#FFFBEB'], 14, 70, 180, 'circle');
      spawnPopup('SHIELD UP!', sAnchor.x, sAnchor.y - sAnchor.size * 0.95, '#22D3EE', 1.08);
      return;
    }

    if (rawType === 'powerup_double' || rawType === 'powerup_double_throw') {
      var dIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var dAnchor = getFighterAnchor(dIdx);
      spawnBurst(dAnchor.x, dAnchor.y - dAnchor.size * 0.46, ['#FACC15', '#FB923C', '#FFFBEB'], 16, 80, 220, 'star');
      spawnPopup('2x POWER!', dAnchor.x, dAnchor.y - dAnchor.size * 0.95, '#FACC15', 1.12);
      return;
    }

    if (rawType === 'powerup_reveal') {
      var rIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var rAnchor = getFighterAnchor(rIdx);
      spawnBurst(rAnchor.x, rAnchor.y - dAnchorOffset(rAnchor), ['#FACC15', '#22D3EE', '#FFFBEB'], 14, 75, 195, 'star');
      spawnPopup('HINT!', rAnchor.x, rAnchor.y - rAnchor.size * 0.95, '#FACC15', 1.08);
      return;
    }

    if (rawType === 'crate_won') {
      var cAnchor = getCrateAnchor();
      var winnerIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var wPos = getFighterAnchor(winnerIdx);
      spawnBurst(cAnchor.x, cAnchor.y, ['#FACC15', '#FB923C', '#22D3EE', '#22C55E'], 22, 110, 290, 'star');
      spawnPopup('CRATE +PU!', wPos.x, wPos.y - wPos.size * 1.05, '#FACC15', 1.1);
      return;
    }

    if (rawType === 'powerup_earned') {
      var eIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var eAnchor = getFighterAnchor(eIdx);
      spawnBurst(eAnchor.x, eAnchor.y - eAnchor.size * 0.65, ['#FACC15', '#22C55E', '#FFFBEB'], 12, 60, 160, 'star');
      spawnPopup('STREAK +PU!', eAnchor.x, eAnchor.y - eAnchor.size * 1.06, '#FACC15', 1.0);
      return;
    }

    if (rawType === 'slots_full_bonus') {
      var sfIdx = typeof ev.playerIdx === 'number' ? ev.playerIdx : 0;
      var sfAnchor = getFighterAnchor(sfIdx);
      spawnPopup('SLOTS FULL +5🪙', sfAnchor.x, sfAnchor.y - sfAnchor.size * 1.04, '#FACC15', 0.98);
      return;
    }

    if (rawType === 'set_end' || rawType === 'match_end') {
      var winIdx = typeof ev.winnerIdx === 'number' ? ev.winnerIdx : 0;
      fighterFx[winIdx].jumpMs = rawType === 'match_end' ? 4000 : 1800;
      var winAnchor = getFighterAnchor(winIdx);
      spawnBurst(winAnchor.x, winAnchor.y - winAnchor.size * 0.7, ['#FACC15', '#3B82F6', '#F43F5E', '#22C55E'], 26, 120, 320, 'star');
      if (rawType === 'match_end') {
        triggerConfetti();
      }
      return;
    }

    if (rawType === 'set_start' || rawType === 'match_start') {
      resetEffects();
    }
  }

  function dAnchorOffset(anchor) {
    return anchor.size * 0.5;
  }

  function ensureClouds() {
    while (clouds.length < 6) {
      clouds.push({
        x: Math.random() * (viewWidth + 240) - 120,
        y: lerp(0.06, 0.28, Math.random()) * viewHeight,
        scale: lerp(0.65, 1.3, Math.random()),
        speed: lerp(10, 24, Math.random()),
        alpha: lerp(0.55, 0.85, Math.random())
      });
    }
  }

  function ensureStars() {
    while (stars.length < 52) {
      stars.push({
        nx: Math.random(),
        ny: lerp(0.03, 0.68, Math.random()),
        r: lerp(1.2, 3.2, Math.random()),
        phase: Math.random() * Math.PI * 2,
        speed: lerp(1.8, 4.5, Math.random()),
        glint: Math.random() < 0.28
      });
    }
  }

  function updateAmbientParticles(dtSec) {
    var dtMs = dtSec * 1000;
    while (ambientParticles.length < 30) {
      ambientParticles.push({
        x: Math.random() * viewWidth,
        y: Math.random() * viewHeight * 0.92,
        r: lerp(2.2, 5.2, Math.random()),
        speedY: lerp(-36, -12, Math.random()),
        speedX: (Math.random() - 0.5) * 20,
        phase: Math.random() * Math.PI * 2,
        hueIdx: Math.floor(Math.random() * 4)
      });
    }
    for (var i = 0; i < ambientParticles.length; i++) {
      var a = ambientParticles[i];
      a.phase += dtSec * 2.4;
      a.x += (a.speedX + Math.sin(a.phase) * 12) * dtSec;
      a.y += a.speedY * dtSec;
      if (a.y < -14) {
        a.y = viewHeight * 0.96;
        a.x = Math.random() * viewWidth;
      }
      if (a.x < -14) a.x = viewWidth + 14;
      if (a.x > viewWidth + 14) a.x = -14;
    }

    ensureClouds();
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      cl.x += cl.speed * dtSec;
      if (cl.x > viewWidth + 180) {
        cl.x = -180;
        cl.y = lerp(0.06, 0.28, Math.random()) * viewHeight;
      }
    }

    ensureStars();
    for (var s = 0; s < stars.length; s++) {
      stars[s].phase += stars[s].speed * dtSec;
    }

    if (activeArenaId === 'space') {
      if (shootingStar) {
        shootingStar.elapsedMs += dtMs;
        shootingStar.x += shootingStar.vx * dtSec;
        shootingStar.y += shootingStar.vy * dtSec;
        if (shootingStar.elapsedMs >= shootingStar.durationMs) {
          shootingStar = null;
          shootingStarTimerMs = lerp(2800, 5600, Math.random());
        }
      } else {
        shootingStarTimerMs -= dtMs;
        if (shootingStarTimerMs <= 0) {
          var fromLeft = Math.random() < 0.6;
          shootingStar = {
            x: fromLeft ? lerp(0.08, 0.45, Math.random()) * viewWidth : lerp(0.55, 0.92, Math.random()) * viewWidth,
            y: lerp(0.05, 0.25, Math.random()) * viewHeight,
            vx: (fromLeft ? 1 : -1) * lerp(520, 760, Math.random()),
            vy: lerp(180, 310, Math.random()),
            elapsedMs: 0,
            durationMs: 680
          };
        }
      }
    }
  }

  function updateFx(dtMs, matchState) {
    var dtSec = dtMs / 1000;
    animTimeMs += dtMs;

    if (shakeMs > 0) {
      shakeMs = Math.max(0, shakeMs - dtMs);
    }

    for (var i = 0; i < 2; i++) {
      var fx = fighterFx[i];
      if (fx.recoilMs > 0) fx.recoilMs = Math.max(0, fx.recoilMs - dtMs);
      if (fx.lungeMs > 0) fx.lungeMs = Math.max(0, fx.lungeMs - dtMs);
      if (fx.wobbleMs > 0) fx.wobbleMs = Math.max(0, fx.wobbleMs - dtMs);
      if (fx.jumpMs > 0) fx.jumpMs = Math.max(0, fx.jumpMs - dtMs);
      if (fx.freezeBurstMs > 0) fx.freezeBurstMs = Math.max(0, fx.freezeBurstMs - dtMs);
    }

    // Continuous ambient snowflake particles for frozen players
    if (matchState && Array.isArray(matchState.players)) {
      for (var p = 0; p < 2; p++) {
        var pl = matchState.players[p];
        if (pl && pl.frozenMs > 0 && Math.random() < dtSec * 12) {
          var anchor = getFighterAnchor(p);
          spawnParticle({
            x: anchor.x + (Math.random() - 0.5) * anchor.size * 0.85,
            y: anchor.y - anchor.size * 0.95,
            vx: (Math.random() - 0.5) * 28,
            vy: lerp(35, 75, Math.random()),
            gravity: 0,
            size: lerp(4, 7, Math.random()),
            color: Math.random() < 0.5 ? '#22D3EE' : '#FFFBEB',
            shape: 'diamond',
            maxLifeMs: 650
          });
        }
        if (pl && pl.doubleThrowActive && Math.random() < dtSec * 10) {
          var dAnchor = getFighterAnchor(p);
          spawnParticle({
            x: dAnchor.x + (Math.random() - 0.5) * dAnchor.size * 0.6,
            y: dAnchor.y - lerp(0.15, 0.75, Math.random()) * dAnchor.size,
            vx: (Math.random() - 0.5) * 24,
            vy: -lerp(45, 95, Math.random()),
            gravity: -15,
            size: lerp(4, 7, Math.random()),
            color: Math.random() < 0.5 ? '#FACC15' : '#FB923C',
            shape: 'star',
            maxLifeMs: 420
          });
        }
      }
    }

    if (localProjectileFallback) {
      localProjectileFallback.elapsedMs += dtMs;
      localProjectileFallback.progress = Math.min(1, localProjectileFallback.elapsedMs / localProjectileFallback.durationMs);
      if (localProjectileFallback.progress >= 1) {
        localProjectileFallback = null;
      }
    }

    if (activeSplat) {
      activeSplat.elapsedMs += dtMs;
      if (activeSplat.elapsedMs >= activeSplat.durationMs) {
        activeSplat = null;
      }
    }

    for (var j = particles.length - 1; j >= 0; j--) {
      var pt = particles[j];
      pt.lifeMs += dtMs;
      if (pt.lifeMs >= pt.maxLifeMs) {
        particles.splice(j, 1);
        continue;
      }
      pt.vy += pt.gravity * dtSec;
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      pt.rotation += pt.vr * dtSec;
    }

    for (var k = popups.length - 1; k >= 0; k--) {
      var pop = popups[k];
      pop.lifeMs += dtMs;
      if (pop.lifeMs >= pop.maxLifeMs) {
        popups.splice(k, 1);
        continue;
      }
      pop.y += pop.vy * dtSec;
      pop.vy *= Math.pow(0.95, dtSec * 60);
    }

    for (var c = mainConfetti.length - 1; c >= 0; c--) {
      var cf = mainConfetti[c];
      cf.vy += 260 * dtSec;
      cf.vx *= Math.pow(0.985, dtSec * 60);
      cf.swayPhase += dtSec * 3.5;
      cf.tiltPhase += cf.tiltSpeed * dtSec;
      cf.x += (cf.vx + Math.sin(cf.swayPhase) * 28) * dtSec;
      cf.y += cf.vy * dtSec;
      cf.rot += cf.vr * dtSec;
      if (cf.y > viewHeight + 30) {
        mainConfetti.splice(c, 1);
      }
    }

    updateAmbientParticles(dtSec);
  }

  function drawFluffyCloud(x, y, scale, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(-28, 6, 20, 0, Math.PI * 2);
    ctx.arc(0, -6, 28, 0, Math.PI * 2);
    ctx.arc(30, 5, 22, 0, Math.PI * 2);
    ctx.arc(10, 12, 20, 0, Math.PI * 2);
    ctx.arc(-14, 12, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawArenaAmbientLife(arenaId) {
    var i, a;
    if (arenaId === 'playground') {
      // Soft diagonal sunbeams
      var beamPulse = 0.75 + Math.sin(animTimeMs * 0.0011) * 0.25;
      ctx.save();
      for (var b = 0; b < 3; b++) {
        var bx = viewWidth * (0.18 + b * 0.26) + Math.sin(animTimeMs * 0.0005 + b) * 24;
        var beamGrad = ctx.createLinearGradient(bx, 0, bx + 140, viewHeight * 0.72);
        beamGrad.addColorStop(0, 'rgba(254, 240, 138, ' + (0.16 * beamPulse).toFixed(3) + ')');
        beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(bx - 36, 0);
        ctx.lineTo(bx + 54, 0);
        ctx.lineTo(bx + 210, viewHeight * 0.78);
        ctx.lineTo(bx + 45, viewHeight * 0.78);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Drifting fluffy clouds
      for (i = 0; i < clouds.length; i++) {
        var cl = clouds[i];
        drawFluffyCloud(cl.x, cl.y, cl.scale, cl.alpha);
      }

      // Warm sunlit motes
      ctx.fillStyle = 'rgba(255, 251, 235, 0.42)';
      for (i = 0; i < ambientParticles.length; i++) {
        a = ambientParticles[i];
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (arenaId === 'volcano') {
      // Pulsing lava glow along the bottom edge
      var lavaPulse = 0.55 + Math.sin(animTimeMs * 0.0028) * 0.25;
      var lavaGrad = ctx.createLinearGradient(0, viewHeight * 0.68, 0, viewHeight);
      lavaGrad.addColorStop(0, 'rgba(249, 115, 22, 0)');
      lavaGrad.addColorStop(0.65, 'rgba(249, 115, 22, ' + (0.18 * lavaPulse).toFixed(3) + ')');
      lavaGrad.addColorStop(1, 'rgba(239, 68, 68, ' + (0.36 * lavaPulse).toFixed(3) + ')');
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(0, viewHeight * 0.68, viewWidth, viewHeight * 0.32);

      // Rising glowing embers
      for (i = 0; i < ambientParticles.length; i++) {
        a = ambientParticles[i];
        var emberAlpha = 0.45 + Math.sin(a.phase * 1.8) * 0.35;
        ctx.save();
        ctx.fillStyle = a.hueIdx % 2 === 0
          ? 'rgba(250, 204, 21, ' + emberAlpha.toFixed(2) + ')'
          : 'rgba(251, 146, 60, ' + emberAlpha.toFixed(2) + ')';
        ctx.shadowColor = '#FB923C';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    if (arenaId === 'space') {
      // Twinkling stars
      for (i = 0; i < stars.length; i++) {
        var st = stars[i];
        var sx = st.nx * viewWidth;
        var sy = st.ny * viewHeight;
        var tw = 0.35 + (Math.sin(st.phase) * 0.5 + 0.5) * 0.65;
        ctx.save();
        ctx.globalAlpha = tw;
        ctx.fillStyle = st.glint ? '#BAE6FD' : '#FFFBEB';
        if (st.glint && tw > 0.72) {
          drawStarShape(sx, sy, st.r * 2.1, st.r * 0.55, 4);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Occasional shooting star
      if (shootingStar) {
        var stProg = clamp(shootingStar.elapsedMs / shootingStar.durationMs, 0, 1);
        var stAlpha = Math.sin(stProg * Math.PI);
        ctx.save();
        ctx.globalAlpha = stAlpha;
        var tailX = shootingStar.x - shootingStar.vx * 0.14;
        var tailY = shootingStar.y - shootingStar.vy * 0.14;
        var trailGrad = ctx.createLinearGradient(tailX, tailY, shootingStar.x, shootingStar.y);
        trailGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
        trailGrad.addColorStop(1, 'rgba(255, 251, 235, 0.95)');
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(shootingStar.x, shootingStar.y);
        ctx.stroke();

        ctx.fillStyle = '#FFFBEB';
        ctx.beginPath();
        ctx.arc(shootingStar.x, shootingStar.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    // candy_castle floating sparkles
    var candyColors = ['#FFFBEB', '#FACC15', '#F472B6', '#67E8F9'];
    for (i = 0; i < ambientParticles.length; i++) {
      a = ambientParticles[i];
      var spTwinkle = 0.45 + (Math.sin(a.phase * 1.6) * 0.5 + 0.5) * 0.55;
      ctx.save();
      ctx.globalAlpha = spTwinkle * 0.85;
      ctx.fillStyle = candyColors[a.hueIdx % candyColors.length];
      if (a.hueIdx % 2 === 0) {
        drawStarShape(a.x, a.y, a.r * 1.45, a.r * 0.45, 4);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * 0.78, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawMenuVignette(hasModal) {
    ctx.save();
    var scrimAlpha = hasModal ? 0.42 : 0.2;
    ctx.fillStyle = 'rgba(15, 23, 42, ' + scrimAlpha + ')';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    var rad = Math.max(viewWidth, viewHeight) * 0.75;
    var vig = ctx.createRadialGradient(
      viewWidth * 0.5, viewHeight * 0.45, rad * 0.25,
      viewWidth * 0.5, viewHeight * 0.5, rad
    );
    vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
    vig.addColorStop(1, hasModal ? 'rgba(15, 23, 42, 0.45)' : 'rgba(15, 23, 42, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    ctx.restore();
  }

  function drawArenaBackdrop(arenaId) {
    var img = getLoadedImage('arena', arenaId);
    var swayX = Math.sin(animTimeMs * 0.00055) * 6;
    var swayY = Math.cos(animTimeMs * 0.0004) * 2.5;

    if (img) {
      var imgW = img.naturalWidth || 1280;
      var imgH = img.naturalHeight || 720;
      // Cover-fit with 3% overscan so subtle parallax never exposes edges
      var scale = Math.max(viewWidth / imgW, viewHeight / imgH) * 1.03;
      var drawW = imgW * scale;
      var drawH = imgH * scale;
      var drawX = (viewWidth - drawW) * 0.5 + swayX;
      var drawY = (viewHeight - drawH) * 0.5 + swayY;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    } else {
      var pal = ARENA_FALLBACK_COLORS[arenaId] || ARENA_FALLBACK_COLORS.playground;
      var skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight * 0.78);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(1, pal.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-20, -20, viewWidth + 40, viewHeight + 40);

      var gGrad = ctx.createLinearGradient(0, viewHeight * 0.76, 0, viewHeight);
      gGrad.addColorStop(0, pal.groundTop);
      gGrad.addColorStop(1, pal.groundBottom);
      ctx.fillStyle = gGrad;
      ctx.fillRect(-20, viewHeight * 0.76, viewWidth + 40, viewHeight * 0.28);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-20, viewHeight * 0.76);
      ctx.lineTo(viewWidth + 20, viewHeight * 0.76);
      ctx.stroke();
    }

    drawArenaAmbientLife(arenaId);
  }

  function drawRoundedRectPath(x, y, w, h, r) {
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    var radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawStarShape(cx, cy, outerR, innerR, points) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var r = i % 2 === 0 ? outerR : innerR;
      var angle = (Math.PI * i) / points - Math.PI * 0.5;
      var px = cx + Math.cos(angle) * r;
      var py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawLockoutStars(cx, topY, size) {
    var orbitR = size * 0.28;
    for (var i = 0; i < 3; i++) {
      var a = animTimeMs * 0.0055 + (i * Math.PI * 2) / 3;
      var sx = cx + Math.cos(a) * orbitR;
      var sy = topY + Math.sin(a) * (orbitR * 0.32);
      drawStarShape(sx, sy, 8.5, 4, 5);
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawFighter(playerIdx, player, matchState) {
    var anchor = getFighterAnchor(playerIdx);
    var fx = fighterFx[playerIdx];
    var dir = playerIdx === 0 ? 1 : -1;

    var isWinner = matchState && (
      (matchState.phase === 'SET_END' && matchState.setWinnerIdx === playerIdx) ||
      (matchState.phase === 'MATCH_END' && matchState.winnerIdx === playerIdx)
    );

    // Compute procedural cartoon motion offsets
    var bobPhase = animTimeMs * 0.0038 + playerIdx * 1.45;
    var bobSin = Math.sin(bobPhase);
    var offsetX = 0;
    var offsetY = bobSin * 3.5;
    var scaleX = 1 - bobSin * 0.02;
    var scaleY = 1 + bobSin * 0.025;
    var rot = 0;

    // Throw lunge (from engine throwAnimMs or local lungeMs)
    var throwMs = Math.max(player && player.throwAnimMs ? player.throwAnimMs : 0, fx.lungeMs);
    if (throwMs > 0) {
      var lt = 1 - clamp(throwMs / 420, 0, 1);
      var lungeCurve = Math.sin(lt * Math.PI);
      offsetX += dir * lungeCurve * (anchor.size * 0.16);
      rot += dir * lungeCurve * 0.14;
      scaleX += lungeCurve * 0.08;
      scaleY -= lungeCurve * 0.06;
    }

    // Hit recoil
    var hitMs = Math.max(player && player.hitFlashMs ? player.hitFlashMs : 0, fx.recoilMs);
    if (hitMs > 0) {
      var ht = clamp(hitMs / 520, 0, 1);
      offsetX += -dir * ht * (anchor.size * 0.15);
      offsetY -= Math.sin(ht * Math.PI) * 12;
      rot += -dir * ht * 0.22;
      scaleX -= ht * 0.06;
      scaleY += ht * 0.07;
    }

    // Wrong answer wobble
    if (fx.wobbleMs > 0) {
      var wt = clamp(fx.wobbleMs / 520, 0, 1);
      offsetX += Math.sin(animTimeMs * 0.048) * 10 * wt;
      rot += Math.sin(animTimeMs * 0.048) * 0.12 * wt;
    }

    // Winner celebration jump
    if (isWinner || fx.jumpMs > 0) {
      var jumpWave = Math.abs(Math.sin(animTimeMs * 0.0075 + playerIdx * 0.4));
      offsetY -= jumpWave * 28;
      scaleY = 1 + jumpWave * 0.08;
      scaleX = 1 - jumpWave * 0.05;
    }

    // Ground shadow
    var shadowScale = clamp(1 - Math.abs(offsetY) / 90, 0.65, 1.05);
    ctx.save();
    ctx.fillStyle = 'rgba(30, 27, 75, 0.26)';
    ctx.beginPath();
    ctx.ellipse(
      anchor.x + offsetX * 0.5,
      anchor.y + 4,
      anchor.size * 0.34 * shadowScale,
      anchor.size * 0.085 * shadowScale,
      0, 0, Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // Double Throw golden power aura behind fighter
    if (player && player.doubleThrowActive) {
      ctx.save();
      var auraPulse = 1 + Math.sin(animTimeMs * 0.01) * 0.08;
      var auraGrad = ctx.createRadialGradient(
        anchor.x + offsetX,
        anchor.y - anchor.size * 0.45 + offsetY,
        anchor.size * 0.12,
        anchor.x + offsetX,
        anchor.y - anchor.size * 0.45 + offsetY,
        anchor.size * 0.56 * auraPulse
      );
      auraGrad.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
      auraGrad.addColorStop(0.65, 'rgba(251, 146, 60, 0.18)');
      auraGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(anchor.x + offsetX, anchor.y - anchor.size * 0.45 + offsetY, anchor.size * 0.56 * auraPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Heal glow pulse
    if (player && player.healFlashMs > 0) {
      ctx.save();
      var healAlpha = clamp(player.healFlashMs / 600, 0, 1) * 0.45;
      ctx.fillStyle = 'rgba(34, 197, 94, ' + healAlpha + ')';
      ctx.beginPath();
      ctx.arc(anchor.x + offsetX, anchor.y - anchor.size * 0.45 + offsetY, anchor.size * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw fighter sprite anchored at bottom-center (anchor.x, anchor.y)
    var skinId = player && player.skin ? player.skin : (playerIdx === 0 ? 'robo_wiz' : 'knight_bot');
    var charImg = getLoadedImage('char', skinId);

    ctx.save();
    ctx.translate(anchor.x + offsetX, anchor.y + offsetY);
    ctx.rotate(rot);
    ctx.scale(dir * scaleX, scaleY);

    if (charImg) {
      ctx.drawImage(charImg, -anchor.size * 0.5, -anchor.size, anchor.size, anchor.size);
    } else {
      // Fallback cartoon silhouette
      ctx.fillStyle = playerIdx === 0 ? '#3B82F6' : '#F43F5E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -anchor.size * 0.48, anchor.size * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Hit flash tint overlay
    if (player && player.hitFlashMs > 0) {
      var flashPulse = Math.sin((player.hitFlashMs / 520) * Math.PI * 4) > 0;
      if (flashPulse) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.36)';
        ctx.beginPath();
        ctx.arc(0, -anchor.size * 0.48, anchor.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Frozen icy overlay block
    if (player && player.frozenMs > 0) {
      ctx.save();
      var iceX = anchor.x + offsetX;
      var iceY = anchor.y - anchor.size * 0.48 + offsetY;
      var iceW = anchor.size * 0.84;
      var iceH = anchor.size * 0.96;

      ctx.fillStyle = 'rgba(34, 211, 238, 0.32)';
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 3;
      drawRoundedRectPath(iceX - iceW * 0.5, iceY - iceH * 0.5, iceW, iceH, 18);
      ctx.fill();
      ctx.stroke();

      // Glossy ice slash highlights
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(iceX - iceW * 0.28, iceY - iceH * 0.25);
      ctx.lineTo(iceX - iceW * 0.05, iceY - iceH * 0.4);
      ctx.moveTo(iceX - iceW * 0.22, iceY - iceH * 0.1);
      ctx.lineTo(iceX + iceW * 0.08, iceY - iceH * 0.3);
      ctx.stroke();
      ctx.restore();
    }

    // Shield bubble pulsing around shielded fighter
    if (player && player.shieldActive) {
      var shieldImg = getLoadedImage('fx', 'shield_bubble');
      var pulse = 1.0 + Math.sin(animTimeMs * 0.0065) * 0.04;
      var bubbleSize = anchor.size * 1.24 * pulse;
      var bx = anchor.x + offsetX;
      var by = anchor.y - anchor.size * 0.48 + offsetY;

      ctx.save();
      if (shieldImg) {
        ctx.drawImage(shieldImg, bx - bubbleSize * 0.5, by - bubbleSize * 0.5, bubbleSize, bubbleSize);
      } else {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.24)';
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(bx, by, bubbleSize * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Lockout dizzy stars
    if (player && player.lockoutMs > 0) {
      drawLockoutStars(anchor.x + offsetX, anchor.y - anchor.size * 0.96 + offsetY, anchor.size);
    }
  }

  function drawMysteryCrate() {
    var pos = getCrateAnchor();
    var bob = Math.sin(animTimeMs * 0.0045) * 7;
    var rot = Math.sin(animTimeMs * 0.0028) * 0.07;
    var boxSize = clamp(Math.min(viewWidth, viewHeight) * 0.11, 46, 70);

    ctx.save();
    ctx.translate(pos.x, pos.y + bob);

    // Spinning golden sun-rays halo
    ctx.save();
    ctx.rotate(animTimeMs * 0.0012);
    for (var i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-9, -boxSize * 0.95);
      ctx.lineTo(9, -boxSize * 0.95);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.rotate(rot);

    // Crate shadow
    ctx.fillStyle = 'rgba(30, 27, 75, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, boxSize * 0.68 - bob * 0.5, boxSize * 0.48, boxSize * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crate body
    var half = boxSize * 0.5;
    ctx.fillStyle = '#FB923C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    drawRoundedRectPath(-half, -half, boxSize, boxSize, 10);
    ctx.fill();
    ctx.stroke();

    // Gold trim frame
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.strokeRect(-half + 5, -half + 5, boxSize - 10, boxSize - 10);

    // "?" badge
    ctx.font = '900 ' + Math.round(boxSize * 0.56) + 'px Fredoka, Nunito, "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.strokeText('?', 0, 2);
    ctx.fillStyle = CREAM;
    ctx.fillText('?', 0, 2);

    ctx.restore();
  }

  function getProjectilePoint(proj, t) {
    var startAnchor = getFighterAnchor(proj.attackerIdx);
    var endAnchor = getFighterAnchor(proj.targetIdx);
    var startX = startAnchor.x + (proj.attackerIdx === 0 ? startAnchor.size * 0.22 : -startAnchor.size * 0.22);
    var startY = startAnchor.y - startAnchor.size * 0.52;
    var endX = endAnchor.x;
    var endY = endAnchor.y - endAnchor.size * 0.48;
    var arcHeight = clamp(viewHeight * 0.30, 85, 220);

    var x = lerp(startX, endX, t);
    var y = lerp(startY, endY, t) - 4 * arcHeight * t * (1 - t);
    return { x: x, y: y, startX: startX, endX: endX };
  }

  function drawProjectile(proj) {
    var progress = clamp(typeof proj.progress === 'number' ? proj.progress : 0, 0, 1);
    var pt = getProjectilePoint(proj, progress);
    var prevPt = getProjectilePoint(proj, Math.max(0, progress - 0.03));

    var baseSize = clamp(Math.min(viewWidth, viewHeight) * 0.1, 44, 72);
    var size = proj.isDouble ? baseSize * 1.5 : baseSize;

    // Speed trail
    for (var s = 5; s >= 1; s--) {
      var trailT = Math.max(0, progress - s * 0.038);
      var tp = getProjectilePoint(proj, trailT);
      var alpha = (6 - s) * 0.09;
      ctx.save();
      ctx.fillStyle = proj.isDouble
        ? 'rgba(250, 204, 21, ' + (alpha * 1.3) + ')'
        : (proj.attackerIdx === 0 ? 'rgba(34, 211, 238, ' + alpha + ')' : 'rgba(251, 146, 60, ' + alpha + ')');
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, size * (0.34 - s * 0.04), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Golden 2x glow halo
    if (proj.isDouble) {
      ctx.save();
      var glow = ctx.createRadialGradient(pt.x, pt.y, size * 0.12, pt.x, pt.y, size * 0.78);
      glow.addColorStop(0, 'rgba(250, 204, 21, 0.72)');
      glow.addColorStop(0.55, 'rgba(251, 146, 60, 0.35)');
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, size * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Tangent rotation
    var angle = Math.atan2(pt.y - prevPt.y, pt.x - prevPt.x);
    var throwId = proj.throwable || 'tomato';
    var img = getLoadedImage('proj', throwId);
    var spin = (throwId === 'tomato' || throwId === 'pie' || throwId === 'snowball')
      ? progress * Math.PI * 3.5 * (proj.attackerIdx === 0 ? 1 : -1)
      : angle;

    ctx.save();
    ctx.translate(pt.x, pt.y);
    if (throwId === 'paper_plane' || throwId === 'fireball' || throwId === 'lightning') {
      ctx.rotate(angle);
    } else {
      ctx.rotate(spin);
    }

    if (img) {
      ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
    } else {
      ctx.fillStyle = proj.isDouble ? '#FACC15' : '#F43F5E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSplatBoom() {
    if (!activeSplat) {
      return;
    }
    var t = clamp(activeSplat.elapsedMs / activeSplat.durationMs, 0, 1);
    var scale = t < 0.42
      ? lerp(0.4, 1.18, easeOutBack(t / 0.42))
      : lerp(1.18, 1.05, (t - 0.42) / 0.58);
    var alpha = t < 0.62 ? 1 : clamp(1 - (t - 0.62) / 0.38, 0, 1);
    var baseSize = clamp(Math.min(viewWidth, viewHeight) * 0.25, 110, 190) * activeSplat.scaleMul;
    var splatImg = getLoadedImage('fx', 'splat_boom');

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(activeSplat.x, activeSplat.y);
    ctx.scale(scale, scale);

    if (splatImg) {
      ctx.drawImage(splatImg, -baseSize * 0.5, -baseSize * 0.5, baseSize, baseSize);
    } else {
      drawStarShape(0, 0, baseSize * 0.45, baseSize * 0.22, 10);
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var alpha = clamp(1 - p.lifeMs / p.maxLifeMs, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;

      if (p.shape === 'star') {
        drawStarShape(0, 0, p.size, p.size * 0.45, 5);
        ctx.fill();
        if (p.outline) ctx.stroke();
      } else if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.72, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        if (p.outline) ctx.stroke();
      } else if (p.shape === 'plus') {
        var arm = p.size * 0.35;
        ctx.fillRect(-arm, -p.size, arm * 2, p.size * 2);
        ctx.fillRect(-p.size, -arm, p.size * 2, arm * 2);
        if (p.outline) {
          ctx.strokeRect(-arm, -p.size, arm * 2, p.size * 2);
          ctx.strokeRect(-p.size, -arm, p.size * 2, arm * 2);
        }
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
        if (p.outline) ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPopups() {
    var baseFontSize = clamp(Math.round(viewWidth * 0.026), 18, 28);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < popups.length; i++) {
      var pop = popups[i];
      var t = clamp(pop.lifeMs / pop.maxLifeMs, 0, 1);
      var popScale = t < 0.18 ? lerp(0.4, 1.15, easeOutBack(t / 0.18)) : lerp(1.15, 1.0, (t - 0.18) / 0.82);
      var alpha = t < 0.72 ? 1 : clamp(1 - (t - 0.72) / 0.28, 0, 1);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(popScale * pop.scale, popScale * pop.scale);
      ctx.font = '900 ' + baseFontSize + 'px Fredoka, Nunito, "Trebuchet MS", sans-serif';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawMainConfetti() {
    for (var i = 0; i < mainConfetti.length; i++) {
      var cf = mainConfetti[i];
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.scale(1, Math.cos(cf.tiltPhase));
      ctx.fillStyle = cf.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
      ctx.strokeRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
      ctx.restore();
    }
  }

  function isMatchPhaseActive(matchState) {
    if (!matchState || !matchState.phase) {
      return false;
    }
    var ph = String(matchState.phase).toUpperCase();
    return ph === 'COUNTDOWN' || ph === 'PLAYING' || ph === 'PAUSED' || ph === 'SET_END' || ph === 'MATCH_END';
  }

  function render(dtMs, matchState) {
    if (!canvas || !ctx) {
      return;
    }

    var safeDt = typeof dtMs === 'number' && Number.isFinite(dtMs) && dtMs >= 0 ? Math.min(dtMs, 100) : 16.67;
    if (!matchState || matchState.phase !== 'PAUSED') {
      updateFx(safeDt, matchState);
    }

    if (matchState && matchState.arena) {
      activeArenaId = resolveArenaId(matchState.arena);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewWidth, viewHeight);

    var inMatch = isMatchPhaseActive(matchState);

    // Apply decaying screen shake to world transform during active matches
    if (inMatch && shakeMs > 0) {
      var decay = clamp(shakeMs / Math.max(1, shakeDurationMs), 0, 1);
      var mag = shakeIntensity * decay;
      var sx = (Math.random() - 0.5) * 2 * mag;
      var sy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(sx, sy);
    }

    drawArenaBackdrop(activeArenaId);

    if (!inMatch) {
      var hasModal = Boolean(matchState && matchState.modalOpen);
      if (!hasModal && typeof document !== 'undefined' && document.querySelector) {
        hasModal = Boolean(document.querySelector('.modal:not([hidden])'));
      }
      drawMenuVignette(hasModal);
      ctx.restore();
      return;
    }

    var crateActive = Boolean(matchState && (matchState.crateActive || (matchState.word && matchState.word.hasCrate)));
    if (crateActive) {
      drawMysteryCrate();
    }

    var p0 = matchState && matchState.players ? matchState.players[0] : { skin: 'robo_wiz' };
    var p1 = matchState && matchState.players ? matchState.players[1] : { skin: 'knight_bot' };
    drawFighter(0, p0, matchState);
    drawFighter(1, p1, matchState);

    var proj = (matchState && matchState.projectile) ? matchState.projectile : localProjectileFallback;
    if (proj) {
      drawProjectile(proj);
    }

    drawSplatBoom();
    drawParticles();
    drawPopups();
    drawMainConfetti();

    ctx.restore();
  }

  function init(canvasElement) {
    preloadAllAssets();

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    var resolvedCanvas = canvasElement || null;
    if (!resolvedCanvas && typeof document !== 'undefined') {
      resolvedCanvas = document.getElementById('bg-canvas') || document.getElementById('arena-canvas');
    }

    canvas = resolvedCanvas;
    ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;

    if (canvas) {
      resize();
      var observeTarget = canvas.id === 'bg-canvas' ? canvas : (canvas.parentElement || canvas);
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(function () {
          resize();
        });
        resizeObserver.observe(observeTarget);
      }
    }

    if (!resizeBound && typeof root.addEventListener === 'function') {
      resizeBound = true;
      root.addEventListener('resize', resize);
      root.addEventListener('orientationchange', resize);
    }

    return root.WSD.Renderer;
  }

  root.WSD.Renderer = {
    init: init,
    resize: resize,
    setArena: setArena,
    handleEngineEvent: handleEngineEvent,
    triggerConfetti: triggerConfetti,
    startConfetti: startConfetti,
    stopConfetti: stopConfetti,
    resetEffects: resetEffects,
    render: render
  };
})(typeof window !== 'undefined' ? window : globalThis);
