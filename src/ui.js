(function (root) {
  'use strict';

  var WSD = root.WSD = root.WSD || {};

  var SCREEN_IDS = {
    MENU: 'screen-menu',
    SETUP: 'screen-setup',
    COUNTDOWN: 'screen-arena',
    PLAYING: 'screen-arena',
    DAILY: 'screen-daily',
    SHOP: 'screen-shop',
    LEADERBOARD: 'screen-leaderboard',
    HOWTO: 'screen-howto',
    RESULTS: 'screen-results'
  };

  var POWERUP_KEYS_QUICK = [
    ['Q', 'E'],
    ['U', 'O']
  ];

  var POWERUP_KEYS_BUZZ = [
    ['1', '2'],
    ['9', '0']
  ];

  var uiState = {
    currentScreen: 'MENU',
    shopReturnScreen: 'MENU',
    shopTab: 'throwables',
    shopTarget: 'p1',
    setup: {
      mode: 'quick_strike',
      bestOf: 3,
      category: 'All Categories',
      p1Name: 'Player 1',
      p2Name: 'Player 2',
      p2IsBot: false,
      botDifficulty: 'medium',
      p2CustomEdited: false
    },
    isTransitioning: false,
    p2FlippedPortrait: true,
    hudCache: {},
    dailyCache: {},
    countdownFightMs: 0,
    penaltyFlashMs: 0
  };

  var dom = {};

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatSec(ms) {
    var sec = Math.max(0, Number(ms) || 0) / 1000;
    return sec.toFixed(1) + 's';
  }

  function formatFastest(ms) {
    if (typeof ms !== 'number' || ms <= 0) {
      return '—';
    }
    return (ms / 1000).toFixed(2) + 's';
  }

  function cacheDom() {
    dom.confettiCanvas = $('confetti-canvas');
    dom.toastContainer = $('toast-container');

    // Menu
    dom.menuCoins = $('menu-coins');
    dom.menuLevel = $('menu-level');
    dom.menuXpBarFill = $('menu-xp-bar-fill');
    dom.menuXpText = $('menu-xp-text');
    dom.menuDailyBadge = $('menu-daily-badge');

    // Setup
    dom.inputP1Name = $('input-p1-name');
    dom.inputP2Name = $('input-p2-name');
    dom.setupOpponentGroup = $('setup-opponent-group');
    dom.setupBotDiffWrap = $('setup-bot-difficulty-wrap');
    dom.setupBotDiffGroup = $('setup-bot-diff-group');
    dom.setupModeGroup = $('setup-mode-group');
    dom.setupBestOfGroup = $('setup-bestof-group');
    dom.setupCategoryList = $('setup-category-list');
    dom.setupLoadoutSummary = $('setup-loadout-summary');

    // Arena
    dom.screenArena = $('screen-arena');
    dom.arenaCanvas = $('arena-canvas');
    dom.arenaSetIndicator = $('arena-set-indicator');
    dom.btnFlipP2 = $('btn-flip-p2');
    dom.arenaCountdownOverlay = $('arena-countdown-overlay');
    dom.arenaCountdownText = $('arena-countdown-text');
    dom.arenaBannerOverlay = $('arena-banner-overlay');
    dom.arenaBannerText = $('arena-banner-text');

    dom.wordCategoryPill = $('word-category-pill');
    dom.wordTierPill = $('word-tier-pill');
    dom.wordCratePill = $('word-crate-pill');
    dom.wordSuddenBadge = $('word-sudden-badge');
    dom.wordTimerFill = $('word-timer-fill');
    dom.wordTimerText = $('word-timer-text');
    dom.wordLetters = $('word-letters');
    dom.wordRevealSplit = $('word-reveal-split');
    dom.wordHint = $('word-hint');

    dom.buzzTypingPanel = $('buzz-typing-panel');
    dom.buzzActiveBanner = $('buzz-active-banner');
    dom.buzzTimerFill = $('buzz-timer-fill');
    dom.buzzTimerText = $('buzz-timer-text');
    dom.buzzTypedSlots = $('buzz-typed-slots');
    dom.buzzLetterBank = $('buzz-letter-bank');

    dom.players = [
      {
        hud: $('hud-p1'),
        name: $('p1-name'),
        title: $('p1-title'),
        botBadge: null,
        streak: $('p1-streak'),
        sets: $('p1-sets'),
        hearts: $('p1-hearts'),
        buffs: $('p1-buffs'),
        slots: [$('p1-slot-0'), $('p1-slot-1')],
        statusOverlay: $('p1-status-overlay'),
        quickPadsWrap: $('p1-quick-pads'),
        buzzWrap: $('p1-buzz-wrap'),
        buzzBtn: $('btn-p1-buzz')
      },
      {
        hud: $('hud-p2'),
        name: $('p2-name'),
        title: $('p2-title'),
        botBadge: $('p2-bot-badge'),
        streak: $('p2-streak'),
        sets: $('p2-sets'),
        hearts: $('p2-hearts'),
        buffs: $('p2-buffs'),
        slots: [$('p2-slot-0'), $('p2-slot-1')],
        statusOverlay: $('p2-status-overlay'),
        quickPadsWrap: $('p2-quick-pads'),
        buzzWrap: $('p2-buzz-wrap'),
        buzzBtn: $('btn-p2-buzz')
      }
    ];

    // Results
    dom.resultsWinnerBanner = $('results-winner-banner');
    dom.resultsSetScore = $('results-set-score');
    dom.resultsCoinsBreakdown = $('results-coins-breakdown');
    dom.resultsXpBreakdown = $('results-xp-breakdown');
    dom.resultsLevelPill = $('results-level-pill');
    dom.resultsStreakPill = $('results-streak-pill');
    dom.resultsTitlesUnlocked = $('results-titles-unlocked');
    dom.resultsRematchPrompt = $('results-rematch-prompt');
    dom.resultsRematchCategories = $('results-rematch-categories');

    // Daily
    dom.dailyDate = $('daily-date');
    dom.dailyStreakPill = $('daily-streak-pill');
    dom.dailyIntroView = $('daily-intro-view');
    dom.dailyAlreadyClearedBox = $('daily-already-cleared-box');
    dom.btnDailyStart = $('btn-daily-start');
    dom.dailyPlayView = $('daily-play-view');
    dom.dailyProgress = $('daily-progress');
    dom.dailyTimer = $('daily-timer');
    dom.dailyPenaltyFlash = $('daily-penalty-flash');
    dom.dailyWordCard = $('daily-word-card');
    dom.dailyCategoryPill = $('daily-category-pill');
    dom.dailyTierPill = $('daily-tier-pill');
    dom.dailyWordLetters = $('daily-word-letters');
    dom.dailyWordHint = $('daily-word-hint');
    dom.dailyQuickPads = $('daily-quick-pads');
    dom.dailyResultsView = $('daily-results-view');
    dom.dailyFinalTime = $('daily-final-time');
    dom.dailyParBadge = $('daily-par-badge');
    dom.dailyFinalMistakes = $('daily-final-mistakes');
    dom.dailyRewardsSummary = $('daily-rewards-summary');
    dom.dailyBestStats = $('daily-best-stats');

    // Shop
    dom.shopCoins = $('shop-coins');
    dom.shopTabs = $('shop-tabs');
    dom.shopPlayerTarget = $('shop-player-target');
    dom.shopGrid = $('shop-grid');

    // Leaderboard
    dom.leaderboardTableWrap = $('leaderboard-table-wrap');

    // HowTo
    dom.howtoPowerupsList = $('howto-powerups-list');

    // Modals
    dom.modalPause = $('modal-pause');
    dom.modalConfirmReset = $('modal-confirm-reset');
  }

  function init() {
    cacheDom();

    if (WSD.Storage && typeof WSD.Storage.getSettings === 'function') {
      var settings = WSD.Storage.getSettings();
      uiState.p2FlippedPortrait = settings.p2FlippedPortrait !== undefined
        ? Boolean(settings.p2FlippedPortrait)
        : true;
    }

    if (WSD.Renderer && typeof WSD.Renderer.init === 'function' && dom.arenaCanvas) {
      WSD.Renderer.init(dom.arenaCanvas);
    }

    applyFlipPortraitState();
    buildCategoryChips();
    renderHowTo();
    updateAudioButtons();
    renderMenu();
    bindSetupInputListeners();
  }

  function bindSetupInputListeners() {
    if (dom.inputP1Name) {
      dom.inputP1Name.addEventListener('input', function () {
        uiState.setup.p1Name = dom.inputP1Name.value.slice(0, 14);
      });
    }
    if (dom.inputP2Name) {
      dom.inputP2Name.addEventListener('input', function () {
        var val = dom.inputP2Name.value.slice(0, 14);
        uiState.setup.p2Name = val;
        uiState.setup.p2CustomEdited = val.trim() !== '' && val.trim() !== 'Player 2' && val.trim() !== 'Robo-Bot';
      });
    }
  }

  function showToast(message, variant) {
    if (!dom.toastContainer || !message) {
      return;
    }
    while (dom.toastContainer.children.length >= 3) {
      dom.toastContainer.removeChild(dom.toastContainer.firstChild);
    }
    var el = document.createElement('div');
    el.className = 'toast' + (variant ? ' toast-' + variant : '');
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    }, 2400);
  }

  function clearToasts() {
    if (dom.toastContainer) {
      dom.toastContainer.innerHTML = '';
    }
  }

  function updateAudioButtons() {
    var muted = WSD.Audio && typeof WSD.Audio.isMuted === 'function' ? WSD.Audio.isMuted() : false;
    var musicOn = WSD.Audio && typeof WSD.Audio.isMusicEnabled === 'function' ? WSD.Audio.isMusicEnabled() : true;

    var muteBtns = document.querySelectorAll('[data-action="toggle-mute"]');
    for (var i = 0; i < muteBtns.length; i++) {
      muteBtns[i].textContent = muted ? '🔇' : '🔊';
      muteBtns[i].classList.toggle('is-muted', muted);
      muteBtns[i].setAttribute('aria-pressed', String(muted));
    }

    var musicBtns = document.querySelectorAll('[data-action="toggle-music"]');
    for (var j = 0; j < musicBtns.length; j++) {
      musicBtns[j].textContent = musicOn ? '🎵' : '🎶';
      musicBtns[j].classList.toggle('is-off', !musicOn);
      musicBtns[j].setAttribute('aria-pressed', String(musicOn));
    }
  }

  function applyFlipPortraitState() {
    if (dom.screenArena) {
      dom.screenArena.classList.toggle('p2-flipped', Boolean(uiState.p2FlippedPortrait));
    }
    if (dom.btnFlipP2) {
      dom.btnFlipP2.classList.toggle('is-active', Boolean(uiState.p2FlippedPortrait));
      dom.btnFlipP2.textContent = uiState.p2FlippedPortrait ? '🔄 P2 Flipped' : '🔄 Flip P2';
    }
  }

  function toggleFlipP2() {
    uiState.p2FlippedPortrait = !uiState.p2FlippedPortrait;
    if (WSD.Storage && typeof WSD.Storage.setSettings === 'function') {
      WSD.Storage.setSettings({ p2FlippedPortrait: uiState.p2FlippedPortrait });
    }
    applyFlipPortraitState();
  }

  function showScreen(screenName) {
    var targetId = SCREEN_IDS[screenName] || 'screen-menu';
    var allScreens = document.querySelectorAll('.screen');
    for (var i = 0; i < allScreens.length; i++) {
      var isTarget = allScreens[i].id === targetId;
      allScreens[i].hidden = !isTarget;
      allScreens[i].classList.toggle('is-active', isTarget);
    }

    if (uiState.currentScreen === 'RESULTS' && screenName !== 'RESULTS') {
      if (WSD.Renderer && typeof WSD.Renderer.stopConfetti === 'function') {
        WSD.Renderer.stopConfetti();
      }
    }

    uiState.currentScreen = screenName;
    if (screenName === 'RESULTS' || screenName === 'MENU' || screenName === 'PLAYING' || screenName === 'COUNTDOWN') {
      clearToasts();
    }
    showPauseModal(false);
    showResetModal(false);

    if (screenName === 'MENU') {
      renderMenu();
    } else if (screenName === 'SETUP') {
      renderSetup();
    } else if (screenName === 'SHOP') {
      renderShop();
    } else if (screenName === 'LEADERBOARD') {
      renderLeaderboard();
    } else if (screenName === 'DAILY') {
      renderDaily();
    } else if (screenName === 'PLAYING' || screenName === 'COUNTDOWN') {
      uiState.hudCache = {};
      if (WSD.Renderer && typeof WSD.Renderer.resize === 'function') {
        setTimeout(function () {
          WSD.Renderer.resize();
        }, 0);
      }
    }

    updateAudioButtons();
  }

  function getCurrentScreen() {
    return uiState.currentScreen;
  }

  function renderMenu() {
    if (!WSD.Storage) {
      return;
    }
    var coins = WSD.Storage.getCoins();
    var xp = WSD.Storage.getXp();
    var prog = WSD.Storage.getLevelProgress(xp);

    if (dom.menuCoins) {
      dom.menuCoins.textContent = String(coins);
    }
    if (dom.menuLevel) {
      dom.menuLevel.textContent = 'Lv.' + prog.level;
    }
    if (dom.menuXpBarFill) {
      dom.menuXpBarFill.style.width = Math.round(prog.progressRatio * 100) + '%';
    }
    if (dom.menuXpText) {
      dom.menuXpText.textContent = prog.currentXpInLevel + ' / ' + prog.xpPerLevel + ' XP';
    }

    if (dom.menuDailyBadge && WSD.Daily) {
      var dateStr = WSD.Daily.getLocalDateKey();
      var dailyStatus = WSD.Storage.getDailyStatus(dateStr);
      if (dailyStatus.completedToday) {
        dom.menuDailyBadge.textContent = 'Cleared Today ✓';
        dom.menuDailyBadge.className = 'badge badge-cleared';
      } else {
        dom.menuDailyBadge.textContent = 'Ready!';
        dom.menuDailyBadge.className = 'badge badge-ready';
      }
    }
  }

  function buildCategoryChips() {
    if (!dom.setupCategoryList || !WSD.State) {
      return;
    }
    var cats = ['All Categories'].concat(WSD.State.CATEGORIES);
    var html = '';
    for (var i = 0; i < cats.length; i++) {
      var cat = cats[i];
      var selected = uiState.setup.category === cat ? ' is-selected' : '';
      html += '<button type="button" class="chip-btn' + selected + '" data-action="set-category" data-category="' + escapeHtml(cat) + '">' + escapeHtml(cat) + '</button>';
    }
    dom.setupCategoryList.innerHTML = html;
  }

  function setSetupOption(kind, value) {
    if (kind === 'opponent') {
      uiState.setup.p2IsBot = value === 'bot';
      if (!uiState.setup.p2CustomEdited) {
        uiState.setup.p2Name = uiState.setup.p2IsBot ? 'Robo-Bot' : 'Player 2';
        if (dom.inputP2Name) {
          dom.inputP2Name.value = uiState.setup.p2Name;
        }
      }
    } else if (kind === 'botDiff') {
      uiState.setup.botDifficulty = value;
    } else if (kind === 'mode') {
      uiState.setup.mode = value;
    } else if (kind === 'bestOf') {
      uiState.setup.bestOf = Number(value) === 5 ? 5 : 3;
    } else if (kind === 'category') {
      uiState.setup.category = value || 'All Categories';
    }
    renderSetup();
  }

  function syncSegmentedButtons(container, attrName, activeValue) {
    if (!container) {
      return;
    }
    var btns = container.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var val = btns[i].getAttribute(attrName);
      btns[i].classList.toggle('is-selected', String(val) === String(activeValue));
    }
  }

  function renderSetup() {
    if (dom.inputP1Name && dom.inputP1Name.value !== uiState.setup.p1Name) {
      dom.inputP1Name.value = uiState.setup.p1Name;
    }
    if (dom.inputP2Name && dom.inputP2Name.value !== uiState.setup.p2Name) {
      dom.inputP2Name.value = uiState.setup.p2Name;
    }

    syncSegmentedButtons(dom.setupOpponentGroup, 'data-opponent', uiState.setup.p2IsBot ? 'bot' : 'human');
    if (dom.setupBotDiffWrap) {
      dom.setupBotDiffWrap.hidden = !uiState.setup.p2IsBot;
    }
    syncSegmentedButtons(dom.setupBotDiffGroup, 'data-bot-diff', uiState.setup.botDifficulty);
    syncSegmentedButtons(dom.setupModeGroup, 'data-mode', uiState.setup.mode);
    syncSegmentedButtons(dom.setupBestOfGroup, 'data-bestof', String(uiState.setup.bestOf));
    syncSegmentedButtons(dom.setupCategoryList, 'data-category', uiState.setup.category);

    renderSetupLoadoutStrip();
  }

  function renderSetupLoadoutStrip() {
    if (!dom.setupLoadoutSummary || !WSD.Storage || !WSD.State) {
      return;
    }
    var eq = WSD.Storage.getEquipped();
    var p1Char = WSD.State.getCatalogItem('characters', eq.p1.character);
    var p1Throw = WSD.State.getCatalogItem('throwables', eq.p1.throwable);
    var p1Heart = WSD.State.getCatalogItem('heartStyles', eq.p1.heartStyle);
    var p2Char = WSD.State.getCatalogItem('characters', eq.p2.character);
    var p2Throw = WSD.State.getCatalogItem('throwables', eq.p2.throwable);
    var arena = WSD.State.getCatalogItem('arenas', eq.arena);

    dom.setupLoadoutSummary.innerHTML =
      '<div class="loadout-item">' +
        '<span class="loadout-tag p1-tag">P1</span>' +
        (p1Char ? '<img src="' + p1Char.asset + '" alt="' + escapeHtml(p1Char.name) + '" class="loadout-thumb">' : '') +
        (p1Throw ? '<img src="' + p1Throw.asset + '" alt="' + escapeHtml(p1Throw.name) + '" class="loadout-thumb">' : '') +
        '<span class="loadout-names">' + escapeHtml((p1Char ? p1Char.name : '') + ' · ' + (p1Throw ? p1Throw.name : '')) + '</span>' +
      '</div>' +
      '<div class="loadout-item">' +
        '<span class="loadout-tag p2-tag">P2</span>' +
        (p2Char ? '<img src="' + p2Char.asset + '" alt="' + escapeHtml(p2Char.name) + '" class="loadout-thumb">' : '') +
        (p2Throw ? '<img src="' + p2Throw.asset + '" alt="' + escapeHtml(p2Throw.name) + '" class="loadout-thumb">' : '') +
        '<span class="loadout-names">' + escapeHtml((p2Char ? p2Char.name : '') + ' · ' + (p2Throw ? p2Throw.name : '')) + '</span>' +
      '</div>' +
      '<div class="loadout-item">' +
        (arena ? '<img src="' + arena.asset + '" alt="' + escapeHtml(arena.name) + '" class="loadout-thumb loadout-thumb-wide">' : '') +
        '<span class="loadout-names">' + escapeHtml(arena ? arena.name : 'Arena') +
          (p1Heart ? ' · ' + p1Heart.name : '') + '</span>' +
      '</div>';
  }

  function getSetupConfig() {
    var State = WSD.State;
    var eq = WSD.Storage ? WSD.Storage.getEquipped() : {
      p1: { character: 'robo_wiz', throwable: 'tomato', heartStyle: 'ruby', title: 'word_rookie' },
      p2: { character: 'knight_bot', throwable: 'tomato', heartStyle: 'ruby', title: 'word_rookie' },
      arena: 'playground'
    };

    var rawP1 = dom.inputP1Name ? dom.inputP1Name.value : uiState.setup.p1Name;
    var rawP2 = dom.inputP2Name ? dom.inputP2Name.value : uiState.setup.p2Name;
    var p1Name = State.sanitizeName(rawP1, 'Player 1');
    var p2Default = uiState.setup.p2IsBot ? 'Robo-Bot' : 'Player 2';
    var p2Name = State.sanitizeName(rawP2, p2Default);

    return {
      mode: uiState.setup.mode,
      bestOf: uiState.setup.bestOf,
      category: uiState.setup.category,
      arena: eq.arena,
      p1: {
        name: p1Name,
        isBot: false,
        skin: eq.p1.character,
        throwable: eq.p1.throwable,
        heartStyle: eq.p1.heartStyle,
        title: eq.p1.title
      },
      p2: {
        name: p2Name,
        isBot: uiState.setup.p2IsBot,
        botDifficulty: uiState.setup.botDifficulty,
        skin: eq.p2.character,
        throwable: eq.p2.throwable,
        heartStyle: eq.p2.heartStyle,
        title: eq.p2.title
      }
    };
  }

  function renderHeartsHtml(hearts, maxHearts, hitFlashMs) {
    var assets = WSD.State.CATALOG.hearts;
    var html = '';
    for (var i = 0; i < maxHearts; i++) {
      var src = assets.full;
      var cls = 'heart-icon is-full';
      if (i < hearts) {
        if (hearts === 1 && i === 0) {
          src = assets.cracked;
          cls = 'heart-icon is-cracked is-critical';
        }
      } else {
        if (i === hearts && hitFlashMs > 0) {
          src = assets.cracked;
          cls = 'heart-icon is-cracked is-shattering';
        } else {
          src = assets.broken;
          cls = 'heart-icon is-broken';
        }
      }
      html += '<img src="' + src + '" alt="" class="' + cls + '">';
    }
    return html;
  }

  function renderSetPipsHtml(setsWon, targetSets) {
    var html = '';
    for (var i = 0; i < targetSets; i++) {
      html += '<span class="set-pip' + (i < setsWon ? ' is-won' : '') + '">' + (i < setsWon ? '●' : '○') + '</span>';
    }
    return html;
  }

  function renderPlayerHud(pIdx, matchState) {
    var player = matchState.players[pIdx];
    var pDom = dom.players[pIdx];
    var cache = uiState.hudCache['p' + pIdx] || (uiState.hudCache['p' + pIdx] = {});
    var PHASES = WSD.State.PHASES;
    var MODES = WSD.State.MODES;
    var maxHearts = WSD.State.CONSTANTS.MAX_HEARTS;

    if (cache.name !== player.name) {
      cache.name = player.name;
      pDom.name.textContent = player.name;
    }

    var titleItem = WSD.State.getCatalogItem('titles', player.title);
    var titleName = titleItem ? titleItem.name : 'Word Rookie';
    if (cache.title !== titleName) {
      cache.title = titleName;
      pDom.title.textContent = titleName;
    }

    if (pDom.botBadge) {
      var showBot = Boolean(player.isBot);
      if (cache.isBot !== showBot) {
        cache.isBot = showBot;
        pDom.botBadge.hidden = !showBot;
        if (showBot) {
          pDom.botBadge.textContent = 'CPU ' + String(player.botDifficulty || 'medium').toUpperCase();
        }
      }
    }

    var setsKey = player.setsWon + '/' + matchState.targetSets;
    if (cache.setsKey !== setsKey) {
      cache.setsKey = setsKey;
      pDom.sets.innerHTML = renderSetPipsHtml(player.setsWon, matchState.targetSets);
    }

    var shattering = player.hitFlashMs > 0 ? 1 : 0;
    var heartsKey = player.hearts + ':' + player.heartStyle + ':' + shattering;
    if (cache.heartsKey !== heartsKey) {
      cache.heartsKey = heartsKey;
      pDom.hearts.className = 'hearts-row heart-style-' + player.heartStyle;
      pDom.hearts.innerHTML = renderHeartsHtml(player.hearts, maxHearts, player.hitFlashMs);
    }

    if (cache.streak !== player.streak) {
      cache.streak = player.streak;
      pDom.streak.hidden = player.streak < 1;
      if (player.streak >= 1) {
        pDom.streak.textContent = '🔥 ' + player.streak;
        pDom.streak.classList.toggle('is-hot', player.streak >= 2);
      }
    }

    // Visual hit/heal flash classes on player HUD
    pDom.hud.classList.toggle('is-hit-flash', player.hitFlashMs > 0);
    pDom.hud.classList.toggle('is-heal-flash', player.healFlashMs > 0);
    pDom.hud.classList.toggle('is-frozen', player.frozenMs > 0);
    pDom.hud.classList.toggle('is-locked', player.lockoutMs > 0);

    // Buff pills
    var frozenTenth = Math.ceil(player.frozenMs / 100);
    var lockedTenth = Math.ceil(player.lockoutMs / 100);
    var buffKey = (player.doubleThrowActive ? 'D' : '') + '|' +
      (player.shieldActive ? 'S' : '') + '|' + frozenTenth + '|' + lockedTenth;
    if (cache.buffKey !== buffKey) {
      cache.buffKey = buffKey;
      var buffsHtml = '';
      if (player.doubleThrowActive) {
        buffsHtml += '<span class="buff-pill buff-double">💥 2x THROW</span>';
      }
      if (player.shieldActive) {
        buffsHtml += '<span class="buff-pill buff-shield">🛡️ SHIELD</span>';
      }
      if (player.frozenMs > 0) {
        buffsHtml += '<span class="buff-pill buff-frozen">❄️ FROZEN ' + formatSec(player.frozenMs) + '</span>';
      }
      if (player.lockoutMs > 0) {
        buffsHtml += '<span class="buff-pill buff-locked">🔒 LOCKED ' + formatSec(player.lockoutMs) + '</span>';
      }
      pDom.buffs.innerHTML = buffsHtml;
    }

    // Status overlay on HUD
    var overlayMsg = '';
    if (player.frozenMs > 0) {
      overlayMsg = '❄️ FROZEN ' + formatSec(player.frozenMs);
    } else if (player.lockoutMs > 0) {
      overlayMsg = '🔒 LOCKED ' + formatSec(player.lockoutMs);
    }
    if (cache.overlayMsg !== overlayMsg) {
      cache.overlayMsg = overlayMsg;
      pDom.statusOverlay.hidden = !overlayMsg;
      pDom.statusOverlay.textContent = overlayMsg;
      pDom.statusOverlay.className = 'player-status-overlay' +
        (player.frozenMs > 0 ? ' is-frozen' : (player.lockoutMs > 0 ? ' is-locked' : ''));
    }

    // Power-up slots
    var isBuzzMode = matchState.mode === MODES.BUZZ_TYPE;
    var keyLabels = isBuzzMode ? POWERUP_KEYS_BUZZ[pIdx] : POWERUP_KEYS_QUICK[pIdx];
    var canActivatePowerUps = (
      matchState.phase === PHASES.WORD_ACTIVE &&
      player.frozenMs <= 0 &&
      player.lockoutMs <= 0 &&
      !player.isBot
    );

    for (var s = 0; s < 2; s++) {
      var pId = player.slots[s];
      var slotDisabled = !pId || !canActivatePowerUps;
      var slotKey = String(pId) + ':' + keyLabels[s] + ':' + (slotDisabled ? '1' : '0');
      if (cache['slot' + s] !== slotKey) {
        cache['slot' + s] = slotKey;
        var btn = pDom.slots[s];
        btn.disabled = slotDisabled;
        btn.classList.toggle('is-empty', !pId);
        if (pId) {
          var pItem = WSD.State.getCatalogItem('powerups', pId);
          btn.title = pItem ? (pItem.name + ': ' + pItem.description) : pId;
          btn.innerHTML =
            '<img src="' + (pItem ? pItem.asset : '') + '" alt="' + escapeHtml(pItem ? pItem.name : pId) + '" class="powerup-icon">' +
            '<span class="powerup-name">' + escapeHtml(pItem ? pItem.badge : pId) + '</span>' +
            '<kbd class="powerup-key">' + keyLabels[s] + '</kbd>';
        } else {
          btn.title = 'Empty Power-Up Slot';
          btn.innerHTML =
            '<span class="powerup-empty">Empty</span>' +
            '<kbd class="powerup-key">' + keyLabels[s] + '</kbd>';
        }
      }
    }

    // Controls Zone (Quick-Strike vs Buzz)
    var word = matchState.word;
    if (cache.mode !== matchState.mode) {
      cache.mode = matchState.mode;
      pDom.quickPadsWrap.hidden = isBuzzMode;
      pDom.buzzWrap.hidden = !isBuzzMode;
    }

    if (!isBuzzMode && word) {
      var padBtns = pDom.quickPadsWrap.querySelectorAll('.answer-pad');
      var padsActive = (
        matchState.phase === PHASES.WORD_ACTIVE &&
        player.frozenMs <= 0 &&
        player.lockoutMs <= 0 &&
        !player.isBot
      );
      var elimKey = player.eliminatedOptions.join(',');
      var optsKey = word.options.map(function (o) { return o.key; }).join('|');
      var padsStateKey = optsKey + ':' + elimKey + ':' + (padsActive ? '1' : '0');

      if (cache.padsStateKey !== padsStateKey) {
        cache.padsStateKey = padsStateKey;
        for (var o = 0; o < padBtns.length; o++) {
          var opt = word.options[o];
          var isElim = player.eliminatedOptions.indexOf(o) !== -1;
          var labelEl = padBtns[o].querySelector('.pad-letters');
          if (labelEl) {
            labelEl.textContent = opt ? opt.label : '—';
          }
          padBtns[o].classList.toggle('is-eliminated', isElim);
          padBtns[o].disabled = !padsActive || isElim || !opt;
        }
      }
    } else if (isBuzzMode && pDom.buzzBtn) {
      var canBuzz = (
        matchState.phase === PHASES.WORD_ACTIVE &&
        player.frozenMs <= 0 &&
        player.lockoutMs <= 0 &&
        !player.isBot
      );
      if (cache.canBuzz !== canBuzz) {
        cache.canBuzz = canBuzz;
        pDom.buzzBtn.disabled = !canBuzz;
      }
    }
  }

  function buildMaskedWordTilesHtml(word, revealIndices, flashIdx) {
    var html = '';
    for (var i = 0; i < word.word.length; i++) {
      var isBlank = word.blankIndices.indexOf(i) !== -1;
      var isGlobal = word.globalRevealedIndices.indexOf(i) !== -1;
      var isExtra = revealIndices && revealIndices.indexOf(i) !== -1;
      var isRevealed = !isBlank || isGlobal || isExtra;
      var ch = isRevealed ? word.word[i] : '';
      var cls = 'letter-box';
      if (isBlank && !isRevealed) {
        cls += ' is-blank';
        if (flashIdx === i) {
          cls += ' is-counter-flash';
        }
      } else if (isBlank && isRevealed) {
        cls += ' is-revealed-blank';
      }
      html += '<span class="' + cls + '">' + escapeHtml(ch || '_') + '</span>';
    }
    return html;
  }

  function buildPlayerMaskedString(playerIdx) {
    if (!WSD.Engine || typeof WSD.Engine.getMaskedWordForPlayer !== 'function') {
      return '';
    }
    var letters = WSD.Engine.getMaskedWordForPlayer(playerIdx);
    return letters.map(function (item) {
      return item.displayChar;
    }).join(' ');
  }

  function renderWordAndOverlays(matchState, dtMs) {
    var cache = uiState.hudCache;
    var PHASES = WSD.State.PHASES;
    var word = matchState.word;

    if (uiState.countdownFightMs > 0 && dtMs > 0) {
      uiState.countdownFightMs = Math.max(0, uiState.countdownFightMs - dtMs);
    }

    // Set indicator
    var setText = 'SET ' + matchState.currentSet + ' • BEST OF ' + matchState.bestOf;
    if (cache.setText !== setText) {
      cache.setText = setText;
      dom.arenaSetIndicator.textContent = setText;
    }

    // Countdown overlay
    var countdownText = '';
    if (matchState.phase === PHASES.COUNTDOWN) {
      var beat = matchState.phaseTimerMs > 1000 ? 3 : (matchState.phaseTimerMs > 500 ? 2 : 1);
      countdownText = String(beat);
    } else if (uiState.countdownFightMs > 0) {
      countdownText = 'FIGHT!';
    }
    if (cache.countdownText !== countdownText) {
      cache.countdownText = countdownText;
      dom.arenaCountdownOverlay.hidden = !countdownText;
      if (countdownText) {
        dom.arenaCountdownText.textContent = countdownText;
        dom.arenaCountdownText.classList.toggle('is-fight', countdownText === 'FIGHT!');
      }
    }

    // Set-End / Impact banner overlay
    var bannerText = '';
    if (matchState.phase === PHASES.SET_END) {
      var winName = matchState.setWinnerIdx !== null ? matchState.players[matchState.setWinnerIdx].name : '';
      bannerText = 'SET ' + matchState.currentSet + ' WON BY ' + winName.toUpperCase() + '!';
    } else if (matchState.phase === PHASES.IMPACT_RESOLVE && matchState.bannerMessage) {
      bannerText = matchState.bannerMessage;
    }
    if (cache.bannerText !== bannerText) {
      cache.bannerText = bannerText;
      dom.arenaBannerOverlay.hidden = !bannerText;
      dom.arenaBannerText.textContent = bannerText;
    }

    if (!word) {
      return;
    }

    // Word metadata pills
    var metaKey = word.id + ':' + word.tier + ':' + (word.hasCrate ? 1 : 0) + ':' + (word.suddenRevealUsed ? 1 : 0);
    if (cache.metaKey !== metaKey) {
      cache.metaKey = metaKey;
      dom.wordCategoryPill.textContent = word.category;
      dom.wordTierPill.textContent = 'Tier ' + word.tier;
      dom.wordTierPill.className = 'meta-pill tier-pill tier-' + word.tier;
      dom.wordCratePill.hidden = !word.hasCrate;
      dom.wordSuddenBadge.hidden = !word.suddenRevealUsed;
      dom.wordHint.textContent = word.hint ? ('Hint: ' + word.hint) : '';
    }

    // Round timer bar
    var timerTenth = Math.ceil(Math.max(0, word.roundTimerMs) / 100);
    var maxTimer = Math.max(1, word.roundMaxTimerMs || 14000);
    var timerPct = Math.max(0, Math.min(100, Math.round((word.roundTimerMs / maxTimer) * 100)));
    var timerKey = timerTenth + ':' + timerPct;
    if (cache.timerKey !== timerKey) {
      cache.timerKey = timerKey;
      dom.wordTimerFill.style.width = timerPct + '%';
      dom.wordTimerFill.classList.toggle('is-danger', timerPct <= 25);
      dom.wordTimerText.textContent = formatSec(word.roundTimerMs);
    }

    // Masked Word letter boxes (global state) + private Reveal split if either player used Reveal
    var p1Rev = matchState.players[0].revealedExtraIndices.join(',');
    var p2Rev = matchState.players[1].revealedExtraIndices.join(',');
    var globalRev = word.globalRevealedIndices.join(',');
    var flashIdx = matchState.phase === PHASES.BUZZ_COUNTER ? word.counterFlashIndex : null;
    var wordKey = word.id + ':' + globalRev + ':' + flashIdx + ':' + p1Rev + ':' + p2Rev;

    if (cache.wordKey !== wordKey) {
      cache.wordKey = wordKey;
      dom.wordLetters.innerHTML = buildMaskedWordTilesHtml(word, null, flashIdx);

      var hasSplitReveal = p1Rev !== '' || p2Rev !== '';
      dom.wordRevealSplit.hidden = !hasSplitReveal;
      if (hasSplitReveal) {
        var splitHtml = '';
        if (p1Rev !== '') {
          splitHtml += '<span class="reveal-pill reveal-p1">🔍 ' + escapeHtml(matchState.players[0].name) + ': <strong>' + escapeHtml(buildPlayerMaskedString(0)) + '</strong></span>';
        }
        if (p2Rev !== '') {
          splitHtml += '<span class="reveal-pill reveal-p2">🔍 ' + escapeHtml(matchState.players[1].name) + ': <strong>' + escapeHtml(buildPlayerMaskedString(1)) + '</strong></span>';
        }
        dom.wordRevealSplit.innerHTML = splitHtml;
      }
    }

    // Buzz & Type panel
    var inBuzzTyping = (
      matchState.phase === PHASES.BUZZ_TYPING ||
      matchState.phase === PHASES.BUZZ_COUNTER
    );
    if (cache.inBuzzTyping !== inBuzzTyping) {
      cache.inBuzzTyping = inBuzzTyping;
      dom.buzzTypingPanel.hidden = !inBuzzTyping;
    }

    if (inBuzzTyping) {
      var buzzPlayer = matchState.players[word.buzzedPlayerIdx];
      var isCounter = matchState.phase === PHASES.BUZZ_COUNTER;
      var buzzBanner = (buzzPlayer ? buzzPlayer.name : '') + (isCounter ? ' — Counter-Strike!' : ' — Type Missing Letters!');
      if (cache.buzzBanner !== buzzBanner) {
        cache.buzzBanner = buzzBanner;
        dom.buzzActiveBanner.textContent = buzzBanner;
        dom.buzzActiveBanner.className = 'buzz-active-banner p' + (word.buzzedPlayerIdx + 1) + (isCounter ? ' is-counter' : '');
      }

      var buzzTenth = Math.ceil(Math.max(0, word.buzzTimerMs) / 100);
      var buzzPct = Math.max(0, Math.min(100, Math.round((word.buzzTimerMs / WSD.State.CONSTANTS.BUZZ_WINDOW_MS) * 100)));
      var buzzTimeKey = buzzTenth + ':' + buzzPct;
      if (cache.buzzTimeKey !== buzzTimeKey) {
        cache.buzzTimeKey = buzzTimeKey;
        dom.buzzTimerFill.style.width = buzzPct + '%';
        dom.buzzTimerText.textContent = formatSec(word.buzzTimerMs);
      }

      var isBotTyping = Boolean(buzzPlayer && buzzPlayer.isBot);
      var typedKey = word.typedLetters.map(function (c) { return c || '_'; }).join('') + ':' + (isBotTyping ? '1' : '0');
      if (cache.typedKey !== typedKey) {
        cache.typedKey = typedKey;
        var slotsHtml = '';
        for (var t = 0; t < word.typedLetters.length; t++) {
          var ch = word.typedLetters[t];
          slotsHtml += '<button type="button" class="typed-slot' + (ch ? ' is-filled' : '') + '" data-action="buzz-clear-slot" data-slot-pos="' + t + '"' + (isBotTyping ? ' disabled' : '') + '>' + escapeHtml(ch || '_') + '</button>';
        }
        dom.buzzTypedSlots.innerHTML = slotsHtml;

        // Track how many times each letter from bank has been typed so used bank tiles visually dim
        var usedCounts = {};
        for (var u = 0; u < word.typedLetters.length; u++) {
          var uc = word.typedLetters[u];
          if (uc) {
            usedCounts[uc] = (usedCounts[uc] || 0) + 1;
          }
        }
        var bankHtml = '';
        for (var b = 0; b < word.letterBank.length; b++) {
          var tile = word.letterBank[b];
          var isUsedTile = false;
          if (usedCounts[tile] > 0) {
            usedCounts[tile] -= 1;
            isUsedTile = true;
          }
          bankHtml += '<button type="button" class="bank-tile' + (isUsedTile ? ' is-used' : '') + '" data-action="buzz-bank-tile" data-letter="' + escapeHtml(tile) + '"' + (isBotTyping || isUsedTile ? ' disabled' : '') + '>' + escapeHtml(tile) + '</button>';
        }
        dom.buzzLetterBank.innerHTML = bankHtml;

        var backBtn = $('btn-buzz-backspace');
        var subBtn = $('btn-buzz-submit');
        if (backBtn) backBtn.disabled = isBotTyping;
        if (subBtn) subBtn.disabled = isBotTyping;
      }
    }
  }

  function updateHud(matchState, dtMs) {
    if (!matchState) {
      return;
    }
    if (uiState.currentScreen !== 'PLAYING' && uiState.currentScreen !== 'COUNTDOWN') {
      return;
    }
    renderPlayerHud(0, matchState);
    renderPlayerHud(1, matchState);
    renderWordAndOverlays(matchState, dtMs || 0);
  }

  function onEngineEvent(type, payload, matchState) {
    var p = payload || {};

    if (WSD.Renderer && typeof WSD.Renderer.handleEngineEvent === 'function') {
      var evObj = Object.assign({ type: type, payload: p, matchState: matchState }, p);
      WSD.Renderer.handleEngineEvent(evObj);
    }

    if (WSD.Audio && typeof WSD.Audio.play === 'function') {
      switch (type) {
        case 'COUNTDOWN_BEAT':
          WSD.Audio.play('countdown', { step: p.beat });
          break;
        case 'COUNTDOWN_FIGHT':
          WSD.Audio.play('fight');
          uiState.countdownFightMs = 450;
          break;
        case 'WORD_START':
          if (p.hasCrate) {
            WSD.Audio.play('crate');
            showToast('🎁 Mystery Crate dropped! Solve fast to claim!', 'crate');
          }
          break;
        case 'STRIKE_CORRECT':
          WSD.Audio.play('correct');
          break;
        case 'PROJECTILE_LAUNCH':
          WSD.Audio.play('throw');
          break;
        case 'STRIKE_WRONG':
          WSD.Audio.play('wrong');
          triggerPadWobble(p.playerIdx, p.optionIdx);
          break;
        case 'BUZZ_IN':
        case 'BUZZ_COUNTER_START':
          WSD.Audio.play('buzz');
          break;
        case 'BUZZ_FAIL':
          WSD.Audio.play('wrong');
          triggerWordCardShake();
          break;
        case 'BUZZ_INCOMPLETE':
          WSD.Audio.play('wrong');
          triggerWordCardShake();
          break;
        case 'POWERUP_REJECTED':
          WSD.Audio.play('wrong');
          showToast((matchState && matchState.players[p.playerIdx] ? matchState.players[p.playerIdx].name + ': ' : '') + (p.message || 'Cannot use!'), 'warn');
          break;
        case 'POWERUP_ACTIVATED':
          if (p.powerUpId === 'freeze') WSD.Audio.play('freeze');
          else if (p.powerUpId === 'reveal') WSD.Audio.play('reveal');
          else if (p.powerUpId === 'heal') WSD.Audio.play('heal');
          else if (p.powerUpId === 'double_throw') WSD.Audio.play('double_throw');
          else if (p.powerUpId === 'shield') WSD.Audio.play('shield_block');
          break;
        case 'POWERUP_EARNED': {
          var item = WSD.State.getCatalogItem('powerups', p.powerUpId);
          var pName = matchState && matchState.players[p.playerIdx] ? matchState.players[p.playerIdx].name : 'Player';
          showToast('🔥 ' + pName + ' Streak Power-Up: ' + (item ? item.name : p.powerUpId) + '!', 'powerup');
          break;
        }
        case 'SLOTS_FULL_BONUS': {
          WSD.Audio.play('coin');
          var fName = matchState && matchState.players[p.playerIdx] ? matchState.players[p.playerIdx].name : 'Player';
          showToast(fName + ': SLOTS FULL! +' + (p.coins || 5) + '🪙', 'coin');
          break;
        }
        case 'CRATE_WON': {
          var cItem = WSD.State.getCatalogItem('powerups', p.powerUpId);
          var cName = matchState && matchState.players[p.playerIdx] ? matchState.players[p.playerIdx].name : 'Player';
          if (p.granted) {
            showToast('🎁 ' + cName + ' won ' + (cItem ? cItem.name : p.powerUpId) + '!', 'crate');
          } else {
            WSD.Audio.play('coin');
            showToast('🎁 ' + cName + ' won Crate Bonus +' + (p.bonusCoins || 5) + '🪙!', 'coin');
          }
          break;
        }
        case 'IMPACT_BLOCKED':
          WSD.Audio.play('shield_block');
          break;
        case 'IMPACT_HIT':
          WSD.Audio.play('hit');
          WSD.Audio.play('heart_break');
          break;
        case 'SET_END':
          if (!p.matchEnded) {
            WSD.Audio.play('set_win');
          }
          break;
        case 'MATCH_END':
          WSD.Audio.play('victory');
          break;
        case 'SUDDEN_REVEAL':
          WSD.Audio.play('reveal');
          showToast('⚡ Sudden Reveal! +5.0s bonus time!', 'info');
          break;
        case 'ROUND_TIME_UP':
        case 'ROUND_MISS':
          WSD.Audio.play('wrong');
          break;
      }
    }
  }

  function triggerPadWobble(playerIdx, optionIdx) {
    var pDom = dom.players[playerIdx];
    if (!pDom || !pDom.quickPadsWrap) {
      return;
    }
    var btn = pDom.quickPadsWrap.querySelector('[data-option="' + optionIdx + '"]');
    if (!btn) {
      return;
    }
    btn.classList.remove('anim-wobble');
    void btn.offsetWidth;
    btn.classList.add('anim-wobble');
    setTimeout(function () {
      btn.classList.remove('anim-wobble');
    }, 550);
  }

  function triggerWordCardShake() {
    var card = $('word-card');
    if (!card) {
      return;
    }
    card.classList.remove('anim-wobble');
    void card.offsetWidth;
    card.classList.add('anim-wobble');
    setTimeout(function () {
      card.classList.remove('anim-wobble');
    }, 550);
  }

  function renderResults(matchState, storageReward) {
    var winner = matchState.players[matchState.winnerIdx];
    var loser = matchState.players[matchState.loserIdx];
    var reward = storageReward || {};

    if (dom.resultsWinnerBanner) {
      dom.resultsWinnerBanner.textContent = (winner ? winner.name : 'Winner') + ' Wins!';
    }
    if (dom.resultsSetScore) {
      dom.resultsSetScore.textContent = matchState.players[0].setsWon + ' - ' + matchState.players[1].setsWon;
    }

    if (dom.resultsCoinsBreakdown) {
      var coinParts = ['+' + (reward.baseCoinsEarned || 0) + ' Match'];
      if (reward.streakBonusCoins > 0) {
        coinParts.push('+' + reward.streakBonusCoins + ' Streak');
      }
      if (reward.inMatchBonusCoins > 0) {
        coinParts.push('+' + reward.inMatchBonusCoins + ' Bonus');
      }
      dom.resultsCoinsBreakdown.textContent = '+' + (reward.coinsEarned || 0) + ' Coins (' + coinParts.join(' · ') + ')';
    }

    if (dom.resultsXpBreakdown) {
      dom.resultsXpBreakdown.textContent = '+' + (reward.xpEarned || 0) + ' XP' + (reward.leveledUp ? ' — LEVEL UP!' : '');
    }

    if (dom.resultsLevelPill) {
      dom.resultsLevelPill.textContent = 'Lv.' + (reward.newLevel || 1);
    }

    if (dom.resultsStreakPill) {
      var wStreak = reward.winnerStreak || 0;
      dom.resultsStreakPill.hidden = wStreak < 1;
      dom.resultsStreakPill.textContent = '🔥 ' + wStreak + ' Win Streak';
    }

    if (dom.resultsTitlesUnlocked) {
      var titles = reward.newlyUnlockedTitles || [];
      dom.resultsTitlesUnlocked.hidden = titles.length === 0;
      if (titles.length > 0) {
        var names = titles.map(function (id) {
          var item = WSD.State.getCatalogItem('titles', id);
          return item ? item.name : id;
        });
        dom.resultsTitlesUnlocked.innerHTML = '🎖️ New Title Unlocked: <strong>' + escapeHtml(names.join(', ')) + '</strong>';
      }
    }

    // Loser Picks Next Category!
    if (dom.resultsRematchPrompt) {
      if (loser && loser.isBot) {
        dom.resultsRematchPrompt.textContent = 'Pick Next Category for Rematch!';
      } else {
        dom.resultsRematchPrompt.textContent = (loser ? loser.name : 'Loser') + ' Picks Next Category!';
      }
    }

    if (dom.resultsRematchCategories && WSD.State) {
      var pool = WSD.State.CATEGORIES.filter(function (c) {
        return c !== matchState.category;
      });
      // Shuffle pool and take 3 distinct categories
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      var picks = pool.slice(0, 3);
      picks.push('All Categories');

      var btnsHtml = '';
      for (var k = 0; k < picks.length; k++) {
        var cat = picks[k];
        var cls = cat === 'All Categories' ? 'btn btn-secondary' : 'btn btn-primary';
        btnsHtml += '<button type="button" class="' + cls + '" data-action="rematch-category" data-category="' + escapeHtml(cat) + '">' + escapeHtml(cat) + '</button>';
      }
      dom.resultsRematchCategories.innerHTML = btnsHtml;
    }

    showScreen('RESULTS');

    if (WSD.Renderer && typeof WSD.Renderer.startConfetti === 'function' && dom.confettiCanvas) {
      WSD.Renderer.startConfetti(dom.confettiCanvas);
    }
  }

  // ==================== DAILY CHALLENGE UI ====================
  function renderDaily() {
    if (!WSD.Daily || !WSD.Storage) {
      return;
    }
    var dateStr = WSD.Daily.getLocalDateKey();
    var status = WSD.Storage.getDailyStatus(dateStr);

    if (dom.dailyDate) {
      dom.dailyDate.textContent = dateStr;
    }
    if (dom.dailyStreakPill) {
      dom.dailyStreakPill.textContent = '🔥 ' + (status.dailyStreak || 0) + ' Day Streak';
    }

    if (dom.dailyIntroView) dom.dailyIntroView.hidden = false;
    if (dom.dailyPlayView) dom.dailyPlayView.hidden = true;
    if (dom.dailyResultsView) dom.dailyResultsView.hidden = true;

    if (dom.dailyAlreadyClearedBox) {
      if (status.completedToday && status.todayRecord) {
        dom.dailyAlreadyClearedBox.hidden = false;
        dom.dailyAlreadyClearedBox.innerHTML =
          '✅ <strong>Cleared Today!</strong> Time: <strong>' + formatSec(status.todayRecord.timeMs) + '</strong>' +
          (status.todayRecord.parCleared ? ' (Par Bonus!)' : '') +
          ' — Practice runs won\'t award duplicate coins.';
        if (dom.btnDailyStart) {
          dom.btnDailyStart.textContent = '▶ Practice Today\'s Words';
        }
      } else {
        dom.dailyAlreadyClearedBox.hidden = true;
        if (dom.btnDailyStart) {
          dom.btnDailyStart.textContent = '▶ Start Daily Run';
        }
      }
    }
  }

  function showDailyPlayView() {
    uiState.dailyCache = {};
    uiState.penaltyFlashMs = 0;
    if (dom.dailyIntroView) dom.dailyIntroView.hidden = true;
    if (dom.dailyPlayView) dom.dailyPlayView.hidden = false;
    if (dom.dailyResultsView) dom.dailyResultsView.hidden = true;
    updateDailyHud(0);
  }

  function updateDailyHud(dtMs) {
    if (uiState.currentScreen !== 'DAILY' || !WSD.Daily) {
      return;
    }
    var dState = WSD.Daily.getState();
    if (!dState || dState.phase !== 'PLAYING') {
      return;
    }

    if (uiState.penaltyFlashMs > 0 && dtMs > 0) {
      uiState.penaltyFlashMs = Math.max(0, uiState.penaltyFlashMs - dtMs);
    }
    if (dom.dailyPenaltyFlash) {
      dom.dailyPenaltyFlash.hidden = uiState.penaltyFlashMs <= 0;
    }

    var totalTenth = Math.ceil(WSD.Daily.getTotalTimeMs() / 100);
    if (uiState.dailyCache.totalTenth !== totalTenth) {
      uiState.dailyCache.totalTenth = totalTenth;
      if (dom.dailyTimer) {
        dom.dailyTimer.textContent = formatSec(WSD.Daily.getTotalTimeMs());
      }
    }

    var word = WSD.Daily.getCurrentWord();
    if (!word) {
      return;
    }
    var isWobble = dState.wobbleMs > 0;
    var wordKey = dState.currentIndex + ':' + word.id + ':' + (isWobble ? '1' : '0');
    if (uiState.dailyCache.wordKey !== wordKey) {
      uiState.dailyCache.wordKey = wordKey;
      if (dom.dailyProgress) {
        dom.dailyProgress.textContent = 'Word ' + (dState.currentIndex + 1) + ' / ' + dState.words.length;
      }
      if (dom.dailyCategoryPill) {
        dom.dailyCategoryPill.textContent = word.category;
      }
      if (dom.dailyTierPill) {
        dom.dailyTierPill.textContent = 'Tier ' + word.tier;
        dom.dailyTierPill.className = 'meta-pill tier-pill tier-' + word.tier;
      }
      if (dom.dailyWordHint) {
        dom.dailyWordHint.textContent = word.hint ? ('Hint: ' + word.hint) : '';
      }
      if (dom.dailyWordLetters) {
        var lettersHtml = '';
        for (var i = 0; i < word.word.length; i++) {
          var isBlank = word.blankIndices.indexOf(i) !== -1;
          lettersHtml += '<span class="letter-box' + (isBlank ? ' is-blank' : '') + '">' + (isBlank ? '_' : escapeHtml(word.word[i])) + '</span>';
        }
        dom.dailyWordLetters.innerHTML = lettersHtml;
      }
      if (dom.dailyQuickPads) {
        var pads = dom.dailyQuickPads.querySelectorAll('.answer-pad');
        for (var o = 0; o < pads.length; o++) {
          var opt = word.options[o];
          var labelEl = pads[o].querySelector('.pad-letters');
          if (labelEl) {
            labelEl.textContent = opt ? opt.label : '—';
          }
          pads[o].disabled = isWobble || !opt;
        }
      }
    }
  }

  function onDailyEvent(type, payload) {
    if (type === 'DAILY_CORRECT') {
      if (WSD.Audio) WSD.Audio.play('correct');
    } else if (type === 'DAILY_WRONG') {
      if (WSD.Audio) WSD.Audio.play('wrong');
      uiState.penaltyFlashMs = 900;
      if (dom.dailyWordCard) {
        dom.dailyWordCard.classList.remove('anim-wobble');
        void dom.dailyWordCard.offsetWidth;
        dom.dailyWordCard.classList.add('anim-wobble');
        setTimeout(function () {
          dom.dailyWordCard.classList.remove('anim-wobble');
        }, 550);
      }
    } else if (type === 'DAILY_FINISH') {
      if (WSD.Audio) WSD.Audio.play('victory');
    }
  }

  function showDailyResults(results, storageReward) {
    if (dom.dailyIntroView) dom.dailyIntroView.hidden = true;
    if (dom.dailyPlayView) dom.dailyPlayView.hidden = true;
    if (dom.dailyResultsView) dom.dailyResultsView.hidden = false;

    if (dom.dailyFinalTime) {
      dom.dailyFinalTime.textContent = formatSec(results.totalTimeMs);
    }
    if (dom.dailyParBadge) {
      dom.dailyParBadge.textContent = results.parCleared ? '⚡ Par Time Cleared! (<= 35.0s)' : 'Finished (Par: 35.0s)';
      dom.dailyParBadge.className = 'badge ' + (results.parCleared ? 'badge-ready' : 'badge-cleared');
    }
    if (dom.dailyFinalMistakes) {
      dom.dailyFinalMistakes.textContent = 'Mistakes: ' + results.mistakes + (results.penaltyMs > 0 ? ' (+' + formatSec(results.penaltyMs) + ' penalty)' : '');
    }
    if (dom.dailyRewardsSummary) {
      if (storageReward.alreadyCompleted) {
        dom.dailyRewardsSummary.innerHTML = '<span>Practice Run Complete (Daily reward already claimed today)</span>';
      } else {
        dom.dailyRewardsSummary.innerHTML =
          '<span>+' + storageReward.coinsEarned + ' Coins' + (storageReward.parBonusCoins > 0 ? ' (incl. +25 Par Bonus!)' : '') + '</span>' +
          ' · <span>+' + storageReward.xpEarned + ' XP</span>';
      }
    }
    if (dom.dailyBestStats) {
      dom.dailyBestStats.textContent =
        '🔥 Daily Streak: ' + (storageReward.dailyStreak || 0) + '  |  ⏱️ Best Time: ' + formatSec(storageReward.bestDailyTimeMs || results.totalTimeMs);
    }
  }

  // ==================== SHOP / LOCKER ====================
  function setShopTab(tab) {
    uiState.shopTab = tab;
    renderShop();
  }

  function setShopTarget(target) {
    uiState.shopTarget = target === 'p2' ? 'p2' : 'p1';
    renderShop();
  }

  function renderShop() {
    if (!WSD.Storage || !WSD.State) {
      return;
    }
    var data = WSD.Storage.load();
    var catalog = WSD.State.CATALOG;
    var tab = uiState.shopTab;
    var target = uiState.shopTarget;

    if (dom.shopCoins) {
      dom.shopCoins.textContent = String(data.coins);
    }

    syncSegmentedButtons(dom.shopTabs, 'data-tab', tab);
    syncSegmentedButtons(dom.shopPlayerTarget, 'data-target', target);

    var isShared = tab === 'arenas';
    if (dom.shopPlayerTarget) {
      dom.shopPlayerTarget.hidden = isShared;
    }

    var items = catalog[tab] || [];
    var unlockedList = data.unlocked[tab] || [];
    var singularMap = {
      throwables: 'throwable',
      characters: 'character',
      heartStyles: 'heartStyle',
      titles: 'title'
    };

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var unlocked = unlockedList.indexOf(item.id) !== -1;
      var equipped = isShared
        ? data.equipped.arena === item.id
        : data.equipped[target][singularMap[tab]] === item.id;

      var thumbHtml = '';
      if (tab === 'heartStyles') {
        thumbHtml = '<div class="shop-thumb-wrap heart-style-' + escapeHtml(item.id) + '"><img src="' + item.asset + '" alt="' + escapeHtml(item.name) + '" class="shop-thumb"></div>';
      } else if (tab === 'titles') {
        thumbHtml = '<div class="shop-thumb-wrap shop-title-emblem">🏅</div>';
      } else {
        thumbHtml = '<div class="shop-thumb-wrap"><img src="' + item.asset + '" alt="' + escapeHtml(item.name) + '" class="shop-thumb' + (tab === 'arenas' ? ' is-arena' : '') + '"></div>';
      }

      var subtext = item.tagline || item.requirement || '';
      var actionBtn = '';
      if (equipped) {
        actionBtn = '<button type="button" class="btn btn-equipped" disabled>Equipped ✓</button>';
      } else if (unlocked) {
        actionBtn = '<button type="button" class="btn btn-secondary" data-action="shop-equip" data-category="' + escapeHtml(tab) + '" data-item-id="' + escapeHtml(item.id) + '">Equip</button>';
      } else if (item.milestoneOnly) {
        actionBtn = '<button type="button" class="btn btn-locked" disabled>🔒 Milestone</button>';
      } else {
        var canAfford = data.coins >= item.price;
        actionBtn = '<button type="button" class="btn btn-primary" data-action="shop-buy" data-category="' + escapeHtml(tab) + '" data-item-id="' + escapeHtml(item.id) + '"' + (canAfford ? '' : ' disabled') + '>Buy 🪙 ' + item.price + '</button>';
      }

      html +=
        '<article class="panel shop-card' + (equipped ? ' is-equipped' : '') + (unlocked ? ' is-unlocked' : ' is-locked') + '">' +
          thumbHtml +
          '<div class="shop-card-info">' +
            '<h3 class="shop-item-name">' + escapeHtml(item.name) + '</h3>' +
            (subtext ? '<p class="shop-item-sub">' + escapeHtml(subtext) + '</p>' : '') +
            (!unlocked && !item.milestoneOnly ? '<span class="shop-price-pill">🪙 ' + item.price + '</span>' : '') +
          '</div>' +
          '<div class="shop-card-action">' + actionBtn + '</div>' +
        '</article>';
    }

    if (dom.shopGrid) {
      dom.shopGrid.innerHTML = html;
    }
  }

  // ==================== LEADERBOARD & HOWTO ====================
  function renderLeaderboard() {
    if (!dom.leaderboardTableWrap || !WSD.Storage) {
      return;
    }
    var list = WSD.Storage.getLeaderboard();
    if (!list || list.length === 0) {
      dom.leaderboardTableWrap.innerHTML =
        '<div class="empty-state">' +
          '<p>No local duel records yet. Play a 2P or CPU Duel to climb the ranks!</p>' +
        '</div>';
      return;
    }

    var rows = '';
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      rows +=
        '<tr>' +
          '<td>#' + (i + 1) + '</td>' +
          '<td><strong>' + escapeHtml(e.name) + '</strong></td>' +
          '<td>' + e.wins + '</td>' +
          '<td>' + e.losses + '</td>' +
          '<td>' + e.winRate + '%</td>' +
          '<td>' + e.currentStreak + '</td>' +
          '<td>' + e.bestStreak + '</td>' +
          '<td>' + e.wordsSolved + '</td>' +
          '<td>' + formatFastest(e.fastestSolveMs) + '</td>' +
        '</tr>';
    }

    dom.leaderboardTableWrap.innerHTML =
      '<div class="table-scroll">' +
        '<table class="leaderboard-table">' +
          '<thead>' +
            '<tr>' +
              '<th>Rank</th>' +
              '<th>Player</th>' +
              '<th>Wins</th>' +
              '<th>Losses</th>' +
              '<th>Win %</th>' +
              '<th>Streak</th>' +
              '<th>Best</th>' +
              '<th>Words</th>' +
              '<th>Fastest</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>';
  }

  function renderHowTo() {
    if (!dom.howtoPowerupsList || !WSD.State) {
      return;
    }
    var list = WSD.State.CATALOG.powerups || [];
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var pu = list[i];
      html +=
        '<div class="howto-pu-item">' +
          '<img src="' + pu.asset + '" alt="' + escapeHtml(pu.name) + '" class="howto-pu-icon">' +
          '<div>' +
            '<strong>' + escapeHtml(pu.name) + '</strong>' +
            '<p>' + escapeHtml(pu.description) + '</p>' +
          '</div>' +
        '</div>';
    }
    dom.howtoPowerupsList.innerHTML = html;
  }

  // ==================== MODALS ====================
  function showPauseModal(show) {
    if (dom.modalPause) {
      dom.modalPause.hidden = !show;
    }
  }

  function showResetModal(show) {
    if (dom.modalConfirmReset) {
      dom.modalConfirmReset.hidden = !show;
    }
  }

  WSD.UI = {
    uiState: uiState,
    init: init,
    showScreen: showScreen,
    getCurrentScreen: getCurrentScreen,
    getSetupConfig: getSetupConfig,
    setSetupOption: setSetupOption,
    setShopTab: setShopTab,
    setShopTarget: setShopTarget,
    renderMenu: renderMenu,
    renderSetup: renderSetup,
    renderShop: renderShop,
    renderLeaderboard: renderLeaderboard,
    renderHowTo: renderHowTo,
    renderDaily: renderDaily,
    showDailyPlayView: showDailyPlayView,
    updateDailyHud: updateDailyHud,
    showDailyResults: showDailyResults,
    renderResults: renderResults,
    updateHud: updateHud,
    onEngineEvent: onEngineEvent,
    onDailyEvent: onDailyEvent,
    showPauseModal: showPauseModal,
    showResetModal: showResetModal,
    showToast: showToast,
    updateAudioButtons: updateAudioButtons,
    toggleFlipP2: toggleFlipP2
  };
})(typeof window !== 'undefined' ? window : globalThis);
