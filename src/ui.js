(function (root) {
  'use strict';

  var WSD = root.WSD = root.WSD || {};

  var SCREEN_IDS = {
    MENU: 'screen-menu',
    LOBBY: 'screen-lobby',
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

  var POWERUP_KEYS_DIRECT = [
    ['1', '2'],
    ['', '']
  ];

  var CATEGORY_EMOJIS = {
    'Animals': '🐾',
    'Food & Drink': '🍕',
    'Science & Space': '🪐',
    'Sports & Games': '⚽',
    'Nature & World': '🌍',
    'Everyday Tech': '💻'
  };

  var HOME_THEME_META = [
    { id: 'playground', label: '☀️ Park' },
    { id: 'space', label: '🚀 Space' },
    { id: 'volcano', label: '🌋 Volcano' },
    { id: 'candy', label: '🍬 Candy' }
  ];

  var HOME_NAME_STORAGE_KEY = 'wsd_home_name';

  function formatCategoryLabel(category) {
    var cat = String(category || 'All');
    var emoji = CATEGORY_EMOJIS[cat];
    return emoji ? (emoji + ' ' + cat) : cat;
  }

  function loadSavedHomeName() {
    try {
      if (typeof localStorage !== 'undefined') {
        var saved = localStorage.getItem(HOME_NAME_STORAGE_KEY);
        if (saved && saved.trim()) {
          return saved.trim().slice(0, 14);
        }
      }
    } catch (e) {
      // Ignore storage errors
    }
    return 'Player 1';
  }

  function saveHomeName(name) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(HOME_NAME_STORAGE_KEY, String(name || '').slice(0, 14));
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  var uiState = {
    currentScreen: 'MENU',
    shopReturnScreen: 'MENU',
    shopTab: 'throwables',
    shopTarget: 'p1',
    setup: {
      mode: 'qwerty_direct',
      bestOf: 3,
      category: 'All Categories',
      p1Name: 'Player 1',
      p2Name: 'Robo-Bot',
      p2IsBot: true,
      botDifficulty: 'medium',
      p2CustomEdited: false
    },
    lobby: {
      name: 'Player 1',
      bestOf: 3,
      category: 'All',
      arena: 'playground',
      joinCode: '',
      pendingJoinCode: ''
    },
    directTyping: {
      wordId: null,
      typedLetters: [],
      wrongTimerId: null
    },
    online: {
      countdownMs: 0,
      countdownTotalMs: 2400,
      countdownLastBeat: 0,
      countdownFightMs: 0,
      bannerText: '',
      bannerMs: 0,
      wrongTimerId: null,
      hitFlashMs: [0, 0],
      healFlashMs: [0, 0]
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
    dom.bgCanvas = $('bg-canvas');
    dom.confettiCanvas = $('confetti-canvas');
    dom.toastContainer = $('toast-container');

    // Menu
    dom.menuCoins = $('menu-coins');
    dom.menuLevel = $('menu-level');
    dom.menuXpBarFill = $('menu-xp-bar-fill');
    dom.menuXpText = $('menu-xp-text');
    dom.menuDailyBadge = $('menu-daily-badge');
    dom.inputHomeName = $('input-home-name');
    dom.homeThemePills = $('home-theme-pills');
    dom.inputHomeRoomCode = $('input-home-room-code');

    // Lobby
    dom.lobbyStatusBanner = $('lobby-status-banner');
    dom.lobbyCreateJoinView = $('lobby-create-join-view');
    dom.lobbyActiveView = $('lobby-active-view');
    dom.inputLobbyName = $('input-lobby-name');
    dom.lobbyBestOfGroup = $('lobby-bestof-group');
    dom.lobbyArenaGroup = $('lobby-arena-group');
    dom.lobbyCategoryList = $('lobby-category-list');
    dom.inputRoomCode = $('input-room-code');
    dom.lobbyRoomCode = $('lobby-room-code');
    dom.lobbyP1Card = $('lobby-p1-card');
    dom.lobbyP1Avatar = $('lobby-p1-avatar');
    dom.lobbyP1Name = $('lobby-p1-name');
    dom.lobbyP1Status = $('lobby-p1-status');
    dom.lobbyP2Card = $('lobby-p2-card');
    dom.lobbyP2Avatar = $('lobby-p2-avatar');
    dom.lobbyP2Name = $('lobby-p2-name');
    dom.lobbyP2Status = $('lobby-p2-status');
    dom.lobbyMetaSummary = $('lobby-meta-summary');
    dom.btnLobbyStart = $('btn-lobby-start');
    dom.btnLobbyReady = $('btn-lobby-ready');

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
    dom.arenaSetIndicator = $('arena-set-indicator');
    dom.arenaRoomPill = $('arena-room-pill');
    dom.btnFlipP2 = $('btn-flip-p2');
    dom.arenaCountdownOverlay = $('arena-countdown-overlay');
    dom.arenaCountdownText = $('arena-countdown-text');
    dom.arenaBannerOverlay = $('arena-banner-overlay');
    dom.arenaBannerText = $('arena-banner-text');
    dom.qwertyKeyboard = $('qwerty-keyboard');

    dom.wordCategoryPill = $('word-category-pill');
    dom.wordLengthPill = $('word-length-pill');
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

    var savedName = loadSavedHomeName();
    uiState.setup.p1Name = savedName;
    uiState.lobby.name = savedName;
    if (WSD.Storage && typeof WSD.Storage.getEquipped === 'function') {
      var eqInit = WSD.Storage.getEquipped();
      if (eqInit && eqInit.arena) {
        uiState.lobby.arena = eqInit.arena;
      }
    }

    if (WSD.Renderer && typeof WSD.Renderer.init === 'function' && dom.bgCanvas) {
      WSD.Renderer.init(dom.bgCanvas);
    }

    applyFlipPortraitState();
    buildCategoryChips();
    buildLobbyCategoryChips();
    renderHowTo();
    updateAudioButtons();
    updateFullscreenButtons();
    renderMenu();
    bindSetupInputListeners();
  }

  function syncPlayerNameInputs(val, sourceEl) {
    var clean = String(val || '').slice(0, 14);
    uiState.setup.p1Name = clean;
    uiState.lobby.name = clean;
    saveHomeName(clean);
    if (dom.inputHomeName && dom.inputHomeName !== sourceEl && dom.inputHomeName.value !== clean) {
      dom.inputHomeName.value = clean;
    }
    if (dom.inputP1Name && dom.inputP1Name !== sourceEl && dom.inputP1Name.value !== clean) {
      dom.inputP1Name.value = clean;
    }
    if (dom.inputLobbyName && dom.inputLobbyName !== sourceEl && dom.inputLobbyName.value !== clean) {
      dom.inputLobbyName.value = clean;
    }
  }

  function bindSetupInputListeners() {
    if (dom.inputHomeName) {
      dom.inputHomeName.addEventListener('input', function () {
        syncPlayerNameInputs(dom.inputHomeName.value, dom.inputHomeName);
      });
    }
    if (dom.inputHomeRoomCode) {
      dom.inputHomeRoomCode.addEventListener('input', function () {
        var cleaned = dom.inputHomeRoomCode.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
        dom.inputHomeRoomCode.value = cleaned;
        uiState.lobby.joinCode = cleaned;
        if (dom.inputRoomCode && dom.inputRoomCode.value !== cleaned) {
          dom.inputRoomCode.value = cleaned;
        }
      });
      dom.inputHomeRoomCode.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var joinBtn = $('btn-home-join-room');
          if (joinBtn) joinBtn.click();
        }
      });
    }
    if (dom.inputP1Name) {
      dom.inputP1Name.addEventListener('input', function () {
        syncPlayerNameInputs(dom.inputP1Name.value, dom.inputP1Name);
      });
    }
    if (dom.inputP2Name) {
      dom.inputP2Name.addEventListener('input', function () {
        var val = dom.inputP2Name.value.slice(0, 14);
        uiState.setup.p2Name = val;
        uiState.setup.p2CustomEdited = val.trim() !== '' && val.trim() !== 'Player 2' && val.trim() !== 'Robo-Bot';
      });
    }
    if (dom.inputLobbyName) {
      dom.inputLobbyName.addEventListener('input', function () {
        syncPlayerNameInputs(dom.inputLobbyName.value, dom.inputLobbyName);
      });
    }
    if (dom.inputRoomCode) {
      dom.inputRoomCode.addEventListener('input', function () {
        var cleaned = dom.inputRoomCode.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
        dom.inputRoomCode.value = cleaned;
        uiState.lobby.joinCode = cleaned;
        if (dom.inputHomeRoomCode && dom.inputHomeRoomCode.value !== cleaned) {
          dom.inputHomeRoomCode.value = cleaned;
        }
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

  function updateFullscreenButtons() {
    var isFs = Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement
    );
    var fsBtns = document.querySelectorAll('[data-action="toggle-fullscreen"]');
    for (var i = 0; i < fsBtns.length; i++) {
      fsBtns[i].classList.toggle('is-active', isFs);
      fsBtns[i].setAttribute('aria-pressed', String(isFs));
      fsBtns[i].textContent = isFs ? '🗗' : '⛶';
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
    } else if (screenName === 'LOBBY') {
      renderLobby();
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
    updateFullscreenButtons();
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

    if (dom.inputHomeName && dom.inputHomeName.value !== uiState.setup.p1Name) {
      dom.inputHomeName.value = uiState.setup.p1Name;
    }
    if (dom.inputHomeRoomCode && uiState.lobby.joinCode && dom.inputHomeRoomCode.value !== uiState.lobby.joinCode) {
      dom.inputHomeRoomCode.value = uiState.lobby.joinCode;
    }
    renderHomeThemePills();
  }

  function renderHomeThemePills() {
    if (!dom.homeThemePills || !WSD.Storage || !WSD.State) {
      return;
    }
    var data = WSD.Storage.load();
    var unlockedArenas = (data.unlocked && data.unlocked.arenas) || ['playground', 'space'];
    var equippedArena = (data.equipped && data.equipped.arena) || 'playground';
    var html = '';
    for (var i = 0; i < HOME_THEME_META.length; i++) {
      var t = HOME_THEME_META[i];
      var isUnlocked = unlockedArenas.indexOf(t.id) !== -1;
      var isSelected = equippedArena === t.id;
      var item = WSD.State.getCatalogItem('arenas', t.id);
      var label = isUnlocked ? t.label : (t.label + ' 🔒 ' + (item ? item.price : ''));
      html += '<button type="button" class="theme-pill' + (isSelected ? ' is-selected' : '') + (!isUnlocked ? ' is-locked' : '') + '" data-action="home-theme" data-arena="' + escapeHtml(t.id) + '">' + escapeHtml(label) + '</button>';
    }
    dom.homeThemePills.innerHTML = html;
  }

  function setLobbyBanner(message, variant) {
    if (!dom.lobbyStatusBanner) return;
    if (!message) {
      dom.lobbyStatusBanner.hidden = true;
      dom.lobbyStatusBanner.textContent = '';
      dom.lobbyStatusBanner.className = 'lobby-status-banner';
      return;
    }
    dom.lobbyStatusBanner.hidden = false;
    dom.lobbyStatusBanner.textContent = message;
    dom.lobbyStatusBanner.className = 'lobby-status-banner' + (variant ? ' is-' + variant : '');
  }

  function clearLobbyBanner() {
    setLobbyBanner('', '');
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

  function buildLobbyCategoryChips() {
    if (!dom.lobbyCategoryList || !WSD.State) {
      return;
    }
    var cats = [{ value: 'All', label: 'All Categories' }].concat(
      WSD.State.CATEGORIES.map(function (c) { return { value: c, label: c }; })
    );
    var html = '';
    for (var i = 0; i < cats.length; i++) {
      var item = cats[i];
      var selected = uiState.lobby.category === item.value ? ' is-selected' : '';
      html += '<button type="button" class="chip-btn' + selected + '" data-action="lobby-category" data-category="' + escapeHtml(item.value) + '">' + escapeHtml(item.label) + '</button>';
    }
    dom.lobbyCategoryList.innerHTML = html;
  }

  function setLobbyOption(kind, value) {
    if (kind === 'bestOf') {
      uiState.lobby.bestOf = Number(value) === 5 ? 5 : 3;
    } else if (kind === 'arena') {
      uiState.lobby.arena = value || 'playground';
      if (WSD.Renderer && typeof WSD.Renderer.setArena === 'function') {
        WSD.Renderer.setArena(uiState.lobby.arena);
      }
    } else if (kind === 'category') {
      uiState.lobby.category = value || 'All';
    }
    renderLobby();
  }

  function getLobbyLoadout() {
    var State = WSD.State;
    var eq = WSD.Storage ? WSD.Storage.getEquipped() : {
      p1: { character: 'robo_wiz', throwable: 'tomato', heartStyle: 'ruby', title: 'word_rookie' },
      arena: 'playground'
    };
    var rawName = dom.inputLobbyName ? dom.inputLobbyName.value : uiState.lobby.name;
    var name = State ? State.sanitizeName(rawName, 'Player 1') : (rawName || 'Player 1');
    return {
      name: name,
      skin: eq.p1.character,
      throwable: eq.p1.throwable,
      heartStyle: eq.p1.heartStyle,
      title: eq.p1.title,
      bestOf: uiState.lobby.bestOf,
      category: uiState.lobby.category,
      arena: uiState.lobby.arena
    };
  }

  function renderLobby() {
    var Net = WSD.Net;
    var roomCode = Net && typeof Net.getRoomCode === 'function' ? Net.getRoomCode() : null;
    var roomState = Net && typeof Net.getRoomState === 'function' ? Net.getRoomState() : null;
    var myIdx = Net && typeof Net.getPlayerIdx === 'function' ? Net.getPlayerIdx() : -1;

    if (!roomCode || !roomState) {
      if (dom.lobbyCreateJoinView) dom.lobbyCreateJoinView.hidden = false;
      if (dom.lobbyActiveView) dom.lobbyActiveView.hidden = true;

      if (dom.inputLobbyName && dom.inputLobbyName.value !== uiState.lobby.name) {
        dom.inputLobbyName.value = uiState.lobby.name;
      }
      if (dom.inputRoomCode && uiState.lobby.joinCode && dom.inputRoomCode.value !== uiState.lobby.joinCode) {
        dom.inputRoomCode.value = uiState.lobby.joinCode;
      }
      syncSegmentedButtons(dom.lobbyBestOfGroup, 'data-bestof', String(uiState.lobby.bestOf));
      syncSegmentedButtons(dom.lobbyArenaGroup, 'data-arena', uiState.lobby.arena);
      syncSegmentedButtons(dom.lobbyCategoryList, 'data-category', uiState.lobby.category);
      return;
    }

    if (dom.lobbyCreateJoinView) dom.lobbyCreateJoinView.hidden = true;
    if (dom.lobbyActiveView) dom.lobbyActiveView.hidden = false;
    if (dom.lobbyRoomCode) dom.lobbyRoomCode.textContent = roomCode;

    var players = Array.isArray(roomState.players) ? roomState.players : [];
    var p1 = players[0] || null;
    var p2 = players[1] || null;

    if (p1) {
      var p1Char = WSD.State ? WSD.State.getCatalogItem('characters', p1.skin) : null;
      if (dom.lobbyP1Avatar && p1Char) dom.lobbyP1Avatar.src = p1Char.asset;
      if (dom.lobbyP1Name) dom.lobbyP1Name.textContent = p1.name + (myIdx === 0 ? ' (You)' : '');
      if (dom.lobbyP1Status) {
        dom.lobbyP1Status.textContent = p1.ready ? 'Host • Ready ✓' : 'Host';
        dom.lobbyP1Status.className = 'lobby-status-pill is-ready';
      }
    }

    if (dom.lobbyP2Card && dom.lobbyP2Name && dom.lobbyP2Status) {
      if (p2) {
        var p2Char = WSD.State ? WSD.State.getCatalogItem('characters', p2.skin) : null;
        dom.lobbyP2Card.classList.remove('is-empty');
        if (dom.lobbyP2Avatar && p2Char) dom.lobbyP2Avatar.src = p2Char.asset;
        dom.lobbyP2Name.textContent = p2.name + (myIdx === 1 ? ' (You)' : '');
        dom.lobbyP2Status.textContent = p2.ready ? 'Ready ✓' : 'Connected';
        dom.lobbyP2Status.className = 'lobby-status-pill ' + (p2.ready ? 'is-ready' : 'is-waiting');
      } else {
        dom.lobbyP2Card.classList.add('is-empty');
        dom.lobbyP2Name.textContent = 'Waiting for Opponent...';
        dom.lobbyP2Status.textContent = 'Share code above';
        dom.lobbyP2Status.className = 'lobby-status-pill is-waiting';
      }
    }

    if (dom.lobbyMetaSummary) {
      var arenaItem = WSD.State ? WSD.State.getCatalogItem('arenas', roomState.arena) : null;
      var catLabel = roomState.category === 'All' ? 'All Categories' : roomState.category;
      dom.lobbyMetaSummary.textContent = 'Best of ' + roomState.bestOf + ' • ' + catLabel + ' • ' + (arenaItem ? arenaItem.name : roomState.arena);
    }

    var isHost = myIdx === 0;
    if (dom.btnLobbyStart) {
      dom.btnLobbyStart.hidden = !isHost;
      dom.btnLobbyStart.disabled = !p2;
    }
    if (dom.btnLobbyReady) {
      dom.btnLobbyReady.hidden = isHost;
      if (!isHost && p2) {
        dom.btnLobbyReady.textContent = p2.ready ? '✅ Ready!' : '⚡ Ready Up';
        dom.btnLobbyReady.classList.toggle('btn-equipped', Boolean(p2.ready));
      }
    }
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
    var isDirectMode = matchState.mode === 'qwerty_direct';
    var isBuzzMode = matchState.mode === MODES.BUZZ_TYPE;
    var keyLabels = isDirectMode
      ? POWERUP_KEYS_DIRECT[pIdx]
      : (isBuzzMode ? POWERUP_KEYS_BUZZ[pIdx] : POWERUP_KEYS_QUICK[pIdx]);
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
        var keyBadge = keyLabels[s] ? '<kbd class="powerup-key">' + keyLabels[s] + '</kbd>' : '';
        if (pId) {
          var pItem = WSD.State.getCatalogItem('powerups', pId);
          btn.title = pItem ? (pItem.name + ': ' + pItem.description) : pId;
          btn.innerHTML =
            '<img src="' + (pItem ? pItem.asset : '') + '" alt="' + escapeHtml(pItem ? pItem.name : pId) + '" class="powerup-icon">' +
            '<span class="powerup-name">' + escapeHtml(pItem ? pItem.badge : pId) + '</span>' +
            keyBadge;
        } else {
          btn.title = 'Empty Power-Up Slot';
          btn.innerHTML =
            '<span class="powerup-empty">Empty</span>' +
            keyBadge;
        }
      }
    }

    // Controls Zone (Direct QWERTY vs Quick-Strike vs Buzz)
    var word = matchState.word;
    if (cache.mode !== matchState.mode) {
      cache.mode = matchState.mode;
      pDom.quickPadsWrap.hidden = isBuzzMode || isDirectMode;
      pDom.buzzWrap.hidden = !isBuzzMode;
      if (dom.qwertyKeyboard) {
        dom.qwertyKeyboard.hidden = !isDirectMode;
      }
      if (dom.btnFlipP2) {
        dom.btnFlipP2.hidden = isDirectMode;
      }
      if (dom.arenaRoomPill) {
        dom.arenaRoomPill.hidden = true;
      }
    }

    if (!isBuzzMode && !isDirectMode && word) {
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

  function buildMaskedWordTilesHtml(word, revealIndices, flashIdx, typedLetters, lockedBlanks) {
    var html = '';
    var cursorPlaced = false;
    for (var i = 0; i < word.word.length; i++) {
      var blankPos = word.blankIndices.indexOf(i);
      var isBlank = blankPos !== -1;
      var isGlobal = word.globalRevealedIndices.indexOf(i) !== -1;
      var isExtra = revealIndices && revealIndices.indexOf(i) !== -1;
      var isRevealed = !isBlank || isGlobal || isExtra;
      var lockedChar = (isBlank && !isRevealed && lockedBlanks && lockedBlanks[i]) ? lockedBlanks[i] : null;
      var typedChar = (isBlank && !isRevealed && !lockedChar && Array.isArray(typedLetters)) ? typedLetters[blankPos] : null;
      var ch = isRevealed ? word.word[i] : (lockedChar || typedChar || '');
      var cls = 'letter-box';
      if (isBlank && !isRevealed) {
        cls += ' is-blank';
        if (lockedChar) {
          cls += ' is-locked-correct';
        } else if (typedChar) {
          cls += ' is-filled';
        } else if (!cursorPlaced && Array.isArray(typedLetters)) {
          cls += ' is-active-blank';
          cursorPlaced = true;
        }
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

  function syncQwertyKeyStates(keyStates) {
    if (!dom.qwertyKeyboard) return;
    var ks = keyStates || {};
    var keys = Object.keys(ks).sort();
    var sig = keys.map(function (k) { return k + '=' + ks[k]; }).join(',');
    if (uiState.hudCache.keyStatesSig === sig) return;
    uiState.hudCache.keyStatesSig = sig;
    var btns = dom.qwertyKeyboard.querySelectorAll('.qwerty-key[data-key]');
    for (var i = 0; i < btns.length; i++) {
      var k = btns[i].getAttribute('data-key');
      if (!k || k === 'BACKSPACE' || k === 'ENTER') continue;
      var st = ks[k] || '';
      btns[i].classList.toggle('is-correct', st === 'correct');
      btns[i].classList.toggle('is-present', st === 'present');
      btns[i].classList.toggle('is-absent', st === 'absent');
    }
  }

  function resetDirectTyping(word) {
    if (uiState.directTyping.wrongTimerId) {
      clearTimeout(uiState.directTyping.wrongTimerId);
      uiState.directTyping.wrongTimerId = null;
    }
    var count = word && Array.isArray(word.blankIndices) ? word.blankIndices.length : 0;
    uiState.directTyping.wordId = word ? word.id : null;
    uiState.directTyping.typedLetters = new Array(count).fill(null);
    uiState.hudCache.keyStatesSig = null;
  }

  function isDirectBlankRevealed(matchState, word, blankPos) {
    var idx = word.blankIndices[blankPos];
    if (word.globalRevealedIndices.indexOf(idx) !== -1) return true;
    var p0 = matchState.players && matchState.players[0];
    if (p0 && Array.isArray(p0.revealedExtraIndices) && p0.revealedExtraIndices.indexOf(idx) !== -1) return true;
    return false;
  }

  function isDirectBlankLocked(matchState, word, blankPos) {
    var idx = word.blankIndices[blankPos];
    var p0 = matchState.players && matchState.players[0];
    return Boolean(p0 && p0.lockedBlanks && p0.lockedBlanks[idx]);
  }

  function clearDirectNonLockedTyped(matchState) {
    if (!matchState || !matchState.word) return;
    var word = matchState.word;
    var p0 = matchState.players && matchState.players[0];
    var locked = (p0 && p0.lockedBlanks) ? p0.lockedBlanks : {};
    uiState.directTyping.typedLetters = word.blankIndices.map(function (wordIdx) {
      return locked[wordIdx] ? locked[wordIdx] : null;
    });
  }

  function isDirectWordComplete(matchState, word) {
    for (var i = 0; i < word.blankIndices.length; i++) {
      if (!isDirectBlankRevealed(matchState, word, i) && !isDirectBlankLocked(matchState, word, i) && !uiState.directTyping.typedLetters[i]) {
        return false;
      }
    }
    return true;
  }

  function buildDirectGuessString(matchState, word) {
    var out = [];
    var p0 = matchState.players && matchState.players[0];
    var locked = (p0 && p0.lockedBlanks) ? p0.lockedBlanks : {};
    for (var i = 0; i < word.blankIndices.length; i++) {
      if (!isDirectBlankRevealed(matchState, word, i)) {
        var wordIdx = word.blankIndices[i];
        var ch = locked[wordIdx] ? locked[wordIdx] : uiState.directTyping.typedLetters[i];
        if (!ch) return '';
        out.push(ch);
      }
    }
    return out.join('');
  }

  function typeDirectLetter(letter) {
    var Engine = WSD.Engine;
    var matchState = Engine ? Engine.getMatchState() : null;
    if (!matchState || !matchState.word || matchState.phase !== WSD.State.PHASES.WORD_ACTIVE) return;
    var p0 = matchState.players[0];
    if (!p0 || p0.frozenMs > 0 || p0.lockoutMs > 0) return;

    var word = matchState.word;
    if (uiState.directTyping.wordId !== word.id) {
      resetDirectTyping(word);
    }
    var ch = String(letter || '').trim().toUpperCase();
    if (ch.length !== 1 || ch < 'A' || ch > 'Z') return;

    for (var i = 0; i < word.blankIndices.length; i++) {
      if (!isDirectBlankRevealed(matchState, word, i) && !isDirectBlankLocked(matchState, word, i) && !uiState.directTyping.typedLetters[i]) {
        uiState.directTyping.typedLetters[i] = ch;
        uiState.hudCache.wordKey = '';
        if (isDirectWordComplete(matchState, word)) {
          submitDirectGuessNow();
        }
        return;
      }
    }
  }

  function backspaceDirectLetter() {
    var Engine = WSD.Engine;
    var matchState = Engine ? Engine.getMatchState() : null;
    if (!matchState || !matchState.word) return;
    var word = matchState.word;
    if (uiState.directTyping.wordId !== word.id) return;

    for (var i = word.blankIndices.length - 1; i >= 0; i--) {
      if (!isDirectBlankRevealed(matchState, word, i) && !isDirectBlankLocked(matchState, word, i) && uiState.directTyping.typedLetters[i]) {
        uiState.directTyping.typedLetters[i] = null;
        uiState.hudCache.wordKey = '';
        return;
      }
    }
  }

  function submitDirectGuessNow() {
    var Engine = WSD.Engine;
    var matchState = Engine ? Engine.getMatchState() : null;
    if (!matchState || !matchState.word) return;
    var guess = buildDirectGuessString(matchState, matchState.word);
    if (!guess) return;
    Engine.submitDirectGuess(0, guess, performance.now());
  }

  function triggerWordLettersWrongShake(onClear) {
    if (dom.wordLetters) {
      dom.wordLetters.classList.remove('is-wrong');
      void dom.wordLetters.offsetWidth;
      dom.wordLetters.classList.add('is-wrong');
    }
    if (dom.wordCard) {
      dom.wordCard.classList.remove('is-wrong');
      void dom.wordCard.offsetWidth;
      dom.wordCard.classList.add('is-wrong');
    }
    setTimeout(function () {
      if (dom.wordLetters) dom.wordLetters.classList.remove('is-wrong');
      if (dom.wordCard) dom.wordCard.classList.remove('is-wrong');
      if (typeof onClear === 'function') onClear();
    }, 450);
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
      dom.wordCategoryPill.textContent = formatCategoryLabel(word.category);
      if (dom.wordLengthPill) {
        dom.wordLengthPill.textContent = word.word.length + ' LETTERS';
      }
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
    var isDirectMode = matchState.mode === 'qwerty_direct';
    if (isDirectMode && uiState.directTyping.wordId !== word.id) {
      resetDirectTyping(word);
    }
    var p1Rev = matchState.players[0].revealedExtraIndices.join(',');
    var p2Rev = matchState.players[1].revealedExtraIndices.join(',');
    var globalRev = word.globalRevealedIndices.join(',');
    var flashIdx = matchState.phase === PHASES.BUZZ_COUNTER ? word.counterFlashIndex : null;
    var typedSig = isDirectMode ? uiState.directTyping.typedLetters.map(function (c) { return c || '_'; }).join('') : '';
    var p0Locked = (isDirectMode && matchState.players[0].lockedBlanks) ? matchState.players[0].lockedBlanks : {};
    var lockedSig = isDirectMode ? Object.keys(p0Locked).sort().map(function (k) { return k + '=' + p0Locked[k]; }).join(',') : '';
    var wordKey = word.id + ':' + globalRev + ':' + flashIdx + ':' + p1Rev + ':' + p2Rev + ':' + typedSig + ':' + lockedSig;

    if (cache.wordKey !== wordKey) {
      cache.wordKey = wordKey;
      var p0Reveal = isDirectMode ? matchState.players[0].revealedExtraIndices : null;
      var typedArr = isDirectMode ? uiState.directTyping.typedLetters : null;
      dom.wordLetters.innerHTML = buildMaskedWordTilesHtml(word, p0Reveal, flashIdx, typedArr, p0Locked);

      var hasSplitReveal = !isDirectMode && (p1Rev !== '' || p2Rev !== '');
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

    if (isDirectMode) {
      syncQwertyKeyStates(matchState.players[0].keyStates);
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
          resetDirectTyping(p.word);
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
          if (matchState && matchState.mode === 'qwerty_direct') {
            triggerWordLettersWrongShake(function () {
              if (matchState.word) {
                clearDirectNonLockedTyped(matchState);
                uiState.hudCache.wordKey = '';
                uiState.hudCache.keyStatesSig = null;
              }
            });
          } else {
            triggerPadWobble(p.playerIdx, p.optionIdx);
          }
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
        dom.dailyCategoryPill.textContent = formatCategoryLabel(word.category);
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

  // ==================== ONLINE 1v1 ARENA & RESULTS ====================
  function startOnlineCountdown(countdownMs) {
    uiState.online.countdownTotalMs = countdownMs || 2400;
    uiState.online.countdownMs = countdownMs || 2400;
    uiState.online.countdownLastBeat = 0;
    uiState.online.countdownFightMs = 0;
    uiState.online.bannerText = '';
    uiState.online.bannerMs = 0;
    uiState.hudCache = {};
  }

  function finishOnlineCountdown() {
    if (uiState.online.countdownMs > 0 || uiState.online.countdownLastBeat > 0) {
      uiState.online.countdownMs = 0;
      uiState.online.countdownLastBeat = 0;
      uiState.online.countdownFightMs = 450;
      if (WSD.Audio && typeof WSD.Audio.play === 'function') {
        WSD.Audio.play('fight');
      }
    }
  }

  function showOnlineBanner(text, durationMs) {
    uiState.online.bannerText = text || '';
    uiState.online.bannerMs = durationMs || 1800;
  }

  function triggerOnlineWrongShake() {
    if (uiState.online.wrongTimerId) {
      clearTimeout(uiState.online.wrongTimerId);
    }
    if (dom.wordLetters) {
      dom.wordLetters.classList.remove('is-wrong');
      void dom.wordLetters.offsetWidth;
      dom.wordLetters.classList.add('is-wrong');
    }
    if (dom.wordCard) {
      dom.wordCard.classList.remove('is-wrong');
      void dom.wordCard.offsetWidth;
      dom.wordCard.classList.add('is-wrong');
    }
    uiState.online.wrongTimerId = setTimeout(function () {
      uiState.online.wrongTimerId = null;
      if (dom.wordLetters) dom.wordLetters.classList.remove('is-wrong');
      if (dom.wordCard) dom.wordCard.classList.remove('is-wrong');
      if (WSD.Net && typeof WSD.Net.clearTyped === 'function') {
        WSD.Net.clearTyped();
      }
    }, 450);
  }

  function triggerOnlineHitFlash(targetIdx) {
    if (targetIdx === 0 || targetIdx === 1) {
      uiState.online.hitFlashMs[targetIdx] = 420;
    }
  }

  function triggerOnlineHealFlash(playerIdx) {
    if (playerIdx === 0 || playerIdx === 1) {
      uiState.online.healFlashMs[playerIdx] = 420;
    }
  }

  function buildOnlineWordTilesHtml(cw) {
    if (!cw) return '';
    var len = cw.length || (cw.pattern ? cw.pattern.length : 0);
    var blankIndices = Array.isArray(cw.blankIndices) ? cw.blankIndices : [];
    var revealedIndices = Array.isArray(cw.revealedIndices) ? cw.revealedIndices : [];
    var privateReveals = cw.privateReveals || {};
    var lockedBlanks = cw.lockedBlanks || {};
    var typedLetters = Array.isArray(cw.typedLetters) ? cw.typedLetters : [];
    var pattern = Array.isArray(cw.pattern) ? cw.pattern : [];

    var html = '';
    var cursorPlaced = false;

    for (var i = 0; i < len; i++) {
      var blankPos = blankIndices.indexOf(i);
      var isBlank = blankPos !== -1;
      var patCh = pattern[i] || null;
      var privCh = privateReveals[i] || null;
      var isGlobalRev = revealedIndices.indexOf(i) !== -1;
      var isRevealed = !isBlank || isGlobalRev || Boolean(patCh) || Boolean(privCh);
      var lockedCh = (!isRevealed && lockedBlanks[i]) ? lockedBlanks[i] : null;
      var typedCh = (!isRevealed && !lockedCh && blankPos !== -1) ? typedLetters[blankPos] : null;
      var displayCh = patCh || privCh || lockedCh || typedCh || '';

      var cls = 'letter-box';
      if (isBlank && !isRevealed) {
        cls += ' is-blank';
        if (lockedCh) {
          cls += ' is-locked-correct';
        } else if (typedCh) {
          cls += ' is-filled';
        } else if (!cursorPlaced) {
          cls += ' is-active-blank';
          cursorPlaced = true;
        }
      } else if (isBlank && isRevealed) {
        cls += ' is-revealed-blank';
      }

      html += '<span class="' + cls + '">' + escapeHtml(displayCh || '_') + '</span>';
    }
    return html;
  }

  function renderOnlinePlayerHud(pIdx, roomState, myIdx, cw) {
    var players = Array.isArray(roomState.players) ? roomState.players : [];
    var player = players[pIdx];
    var pDom = dom.players[pIdx];
    if (!player || !pDom) return;

    var cache = uiState.hudCache['online_p' + pIdx] || (uiState.hudCache['online_p' + pIdx] = {});
    var maxHearts = WSD.State ? WSD.State.CONSTANTS.MAX_HEARTS : 5;
    var isLocal = pIdx === myIdx;

    var displayName = player.name + (isLocal ? ' (You)' : '');
    if (cache.name !== displayName) {
      cache.name = displayName;
      pDom.name.textContent = displayName;
    }

    var titleItem = WSD.State ? WSD.State.getCatalogItem('titles', player.title) : null;
    var titleName = titleItem ? titleItem.name : 'Word Rookie';
    if (cache.title !== titleName) {
      cache.title = titleName;
      pDom.title.textContent = titleName;
    }

    if (pDom.botBadge) {
      pDom.botBadge.hidden = true;
    }

    var targetSets = roomState.setsToWin || 2;
    var setsKey = player.setsWon + '/' + targetSets;
    if (cache.setsKey !== setsKey) {
      cache.setsKey = setsKey;
      pDom.sets.innerHTML = renderSetPipsHtml(player.setsWon || 0, targetSets);
    }

    var hitFlash = uiState.online.hitFlashMs[pIdx] || 0;
    var healFlash = uiState.online.healFlashMs[pIdx] || 0;
    var heartsKey = player.hearts + ':' + (player.heartStyle || 'ruby') + ':' + (hitFlash > 0 ? 1 : 0);
    if (cache.heartsKey !== heartsKey) {
      cache.heartsKey = heartsKey;
      pDom.hearts.className = 'hearts-row heart-style-' + (player.heartStyle || 'ruby');
      pDom.hearts.innerHTML = renderHeartsHtml(player.hearts, maxHearts, hitFlash);
    }

    if (cache.streak !== player.streak) {
      cache.streak = player.streak;
      pDom.streak.hidden = !(player.streak >= 1);
      if (player.streak >= 1) {
        pDom.streak.textContent = '🔥 ' + player.streak;
        pDom.streak.classList.toggle('is-hot', player.streak >= 2);
      }
    }

    var frozenMs = player.freezeUntil ? Math.max(0, player.freezeUntil - Date.now()) : 0;
    pDom.hud.classList.toggle('is-hit-flash', hitFlash > 0);
    pDom.hud.classList.toggle('is-heal-flash', healFlash > 0);
    pDom.hud.classList.toggle('is-frozen', frozenMs > 0);
    pDom.hud.classList.toggle('is-locked', false);

    var frozenTenth = Math.ceil(frozenMs / 100);
    var buffKey = (player.doubleThrowActive ? 'D' : '') + '|' + (player.shieldActive ? 'S' : '') + '|' + frozenTenth;
    if (cache.buffKey !== buffKey) {
      cache.buffKey = buffKey;
      var buffsHtml = '';
      if (player.doubleThrowActive) buffsHtml += '<span class="buff-pill buff-double">💥 2x THROW</span>';
      if (player.shieldActive) buffsHtml += '<span class="buff-pill buff-shield">🛡️ SHIELD</span>';
      if (frozenMs > 0) buffsHtml += '<span class="buff-pill buff-frozen">❄️ FROZEN ' + formatSec(frozenMs) + '</span>';
      pDom.buffs.innerHTML = buffsHtml;
    }

    var overlayMsg = frozenMs > 0 ? ('❄️ FROZEN ' + formatSec(frozenMs)) : '';
    if (cache.overlayMsg !== overlayMsg) {
      cache.overlayMsg = overlayMsg;
      pDom.statusOverlay.hidden = !overlayMsg;
      pDom.statusOverlay.textContent = overlayMsg;
      pDom.statusOverlay.className = 'player-status-overlay' + (frozenMs > 0 ? ' is-frozen' : '');
    }

    var slots = Array.isArray(player.powerups) ? player.powerups : [];
    var canActivate = isLocal && roomState.phase === 'WORD_ACTIVE' && frozenMs <= 0 && Boolean(cw);
    var keyLabels = isLocal ? ['1', '2'] : ['', ''];

    for (var s = 0; s < 2; s++) {
      var pId = slots[s] || null;
      var slotDisabled = !pId || !canActivate;
      var slotKey = String(pId) + ':' + keyLabels[s] + ':' + (slotDisabled ? '1' : '0');
      if (cache['slot' + s] !== slotKey) {
        cache['slot' + s] = slotKey;
        var btn = pDom.slots[s];
        btn.disabled = slotDisabled;
        btn.classList.toggle('is-empty', !pId);
        var keyBadge = keyLabels[s] ? '<kbd class="powerup-key">' + keyLabels[s] + '</kbd>' : '';
        if (pId) {
          var pItem = WSD.State ? WSD.State.getCatalogItem('powerups', pId) : null;
          btn.title = pItem ? (pItem.name + ': ' + pItem.description) : pId;
          btn.innerHTML =
            '<img src="' + (pItem ? pItem.asset : '') + '" alt="' + escapeHtml(pItem ? pItem.name : pId) + '" class="powerup-icon">' +
            '<span class="powerup-name">' + escapeHtml(pItem ? pItem.badge : pId) + '</span>' +
            keyBadge;
        } else {
          btn.title = 'Empty Power-Up Slot';
          btn.innerHTML = '<span class="powerup-empty">Empty</span>' + keyBadge;
        }
      }
    }

    if (cache.onlineControlsHidden !== true) {
      cache.onlineControlsHidden = true;
      pDom.quickPadsWrap.hidden = true;
      pDom.buzzWrap.hidden = true;
    }
  }

  function updateOnlineHud(dtMs) {
    if (uiState.currentScreen !== 'PLAYING' && uiState.currentScreen !== 'COUNTDOWN') return;
    var Net = WSD.Net;
    if (!Net) return;
    var roomState = Net.getRoomState();
    if (!roomState) return;
    var myIdx = Net.getPlayerIdx();
    var cw = Net.getCurrentWord();
    var cache = uiState.hudCache;
    var safeDt = dtMs || 0;

    for (var i = 0; i < 2; i++) {
      if (uiState.online.hitFlashMs[i] > 0) {
        uiState.online.hitFlashMs[i] = Math.max(0, uiState.online.hitFlashMs[i] - safeDt);
      }
      if (uiState.online.healFlashMs[i] > 0) {
        uiState.online.healFlashMs[i] = Math.max(0, uiState.online.healFlashMs[i] - safeDt);
      }
    }

    if (uiState.online.countdownMs > 0) {
      uiState.online.countdownMs = Math.max(0, uiState.online.countdownMs - safeDt);
      var total = Math.max(1, uiState.online.countdownTotalMs);
      var beat = Math.ceil((uiState.online.countdownMs / total) * 3);
      beat = Math.max(1, Math.min(3, beat));
      if (beat !== uiState.online.countdownLastBeat && uiState.online.countdownMs > 0) {
        uiState.online.countdownLastBeat = beat;
        if (WSD.Audio && typeof WSD.Audio.play === 'function') {
          WSD.Audio.play('countdown', { step: beat });
        }
      }
      if (uiState.online.countdownMs <= 0) {
        finishOnlineCountdown();
      }
    } else if (uiState.online.countdownFightMs > 0) {
      uiState.online.countdownFightMs = Math.max(0, uiState.online.countdownFightMs - safeDt);
    }

    if (uiState.online.bannerMs > 0) {
      uiState.online.bannerMs = Math.max(0, uiState.online.bannerMs - safeDt);
      if (uiState.online.bannerMs <= 0) {
        uiState.online.bannerText = '';
      }
    }

    if (cache.onlineArenaInit !== true) {
      cache.onlineArenaInit = true;
      if (dom.qwertyKeyboard) dom.qwertyKeyboard.hidden = false;
      if (dom.buzzTypingPanel) dom.buzzTypingPanel.hidden = true;
      if (dom.wordRevealSplit) dom.wordRevealSplit.hidden = true;
      if (dom.btnFlipP2) dom.btnFlipP2.hidden = true;
      if (dom.arenaRoomPill) {
        dom.arenaRoomPill.hidden = false;
        dom.arenaRoomPill.textContent = 'ROOM: ' + (roomState.code || Net.getRoomCode() || '----');
      }
    }

    var setText = 'SET ' + (roomState.currentSet || 1) + ' • BEST OF ' + (roomState.bestOf || 3);
    if (cache.setText !== setText) {
      cache.setText = setText;
      dom.arenaSetIndicator.textContent = setText;
    }

    var countdownText = '';
    if (roomState.phase === 'COUNTDOWN' && uiState.online.countdownMs > 0) {
      countdownText = String(uiState.online.countdownLastBeat || 3);
    } else if (uiState.online.countdownFightMs > 0) {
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

    var bannerText = uiState.online.bannerText || '';
    if (cache.bannerText !== bannerText) {
      cache.bannerText = bannerText;
      dom.arenaBannerOverlay.hidden = !bannerText;
      dom.arenaBannerText.textContent = bannerText;
    }

    renderOnlinePlayerHud(0, roomState, myIdx, cw);
    renderOnlinePlayerHud(1, roomState, myIdx, cw);

    if (!cw) return;

    var metaKey = cw.wordId + ':' + cw.tier + ':' + (cw.hasCrate ? 1 : 0) + ':' + cw.revealedIndices.length;
    if (cache.metaKey !== metaKey) {
      cache.metaKey = metaKey;
      dom.wordCategoryPill.textContent = formatCategoryLabel(cw.category);
      if (dom.wordLengthPill) {
        var cwLen = cw.length || (cw.pattern ? cw.pattern.length : 0);
        dom.wordLengthPill.textContent = cwLen + ' LETTERS';
      }
      dom.wordTierPill.textContent = 'Tier ' + cw.tier;
      dom.wordTierPill.className = 'meta-pill tier-pill tier-' + cw.tier;
      dom.wordCratePill.hidden = !cw.hasCrate;
      dom.wordSuddenBadge.hidden = cw.revealedIndices.length === 0;
      dom.wordHint.textContent = cw.hint ? ('Hint: ' + cw.hint) : '';
    }

    var timerTenth = Math.ceil(Math.max(0, cw.remainingMs) / 100);
    var maxTimer = Math.max(1, cw.timeLimitMs || 14000);
    var timerPct = Math.max(0, Math.min(100, Math.round((cw.remainingMs / maxTimer) * 100)));
    var timerKey = timerTenth + ':' + timerPct;
    if (cache.timerKey !== timerKey) {
      cache.timerKey = timerKey;
      dom.wordTimerFill.style.width = timerPct + '%';
      dom.wordTimerFill.classList.toggle('is-danger', timerPct <= 25);
      dom.wordTimerText.textContent = formatSec(cw.remainingMs);
    }

    var typedSig = cw.typedLetters.map(function (c) { return c || '_'; }).join('');
    var privSig = Object.keys(cw.privateReveals || {}).sort().map(function (k) { return k + '=' + cw.privateReveals[k]; }).join(',');
    var lockSig = Object.keys(cw.lockedBlanks || {}).sort().map(function (k) { return k + '=' + cw.lockedBlanks[k]; }).join(',');
    var wordKey = cw.wordId + ':' + cw.revealedIndices.join(',') + ':' + privSig + ':' + lockSig + ':' + typedSig;
    if (cache.wordKey !== wordKey) {
      cache.wordKey = wordKey;
      dom.wordLetters.innerHTML = buildOnlineWordTilesHtml(cw);
    }
    syncQwertyKeyStates(cw.keyStates);
  }

  function renderOnlineResults(msg, storageReward) {
    var roomState = msg.roomState || (WSD.Net ? WSD.Net.getRoomState() : null) || {};
    var players = Array.isArray(roomState.players) ? roomState.players : [];
    var winnerIdx = typeof msg.winnerIdx === 'number' ? msg.winnerIdx : 0;
    var loserIdx = typeof msg.loserIdx === 'number' ? msg.loserIdx : (1 - winnerIdx);
    var myIdx = WSD.Net ? WSD.Net.getPlayerIdx() : 0;
    var winner = players[winnerIdx] || { name: 'Winner' };
    var loser = players[loserIdx] || { name: 'Loser' };
    var reward = storageReward || {};
    var setsWon = Array.isArray(msg.setsWon) ? msg.setsWon : [players[0] ? players[0].setsWon : 0, players[1] ? players[1].setsWon : 0];

    if (dom.resultsWinnerBanner) {
      dom.resultsWinnerBanner.textContent = winner.name + (winnerIdx === myIdx ? ' (You) Win!' : ' Wins!');
    }
    if (dom.resultsSetScore) {
      dom.resultsSetScore.textContent = setsWon[0] + ' - ' + setsWon[1];
    }

    if (dom.resultsCoinsBreakdown) {
      var coinParts = ['+' + (reward.baseCoinsEarned || 0) + ' Match'];
      if (reward.streakBonusCoins > 0) coinParts.push('+' + reward.streakBonusCoins + ' Streak');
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
      if (titles.length > 0 && WSD.State) {
        var names = titles.map(function (id) {
          var item = WSD.State.getCatalogItem('titles', id);
          return item ? item.name : id;
        });
        dom.resultsTitlesUnlocked.innerHTML = '🎖️ New Title Unlocked: <strong>' + escapeHtml(names.join(', ')) + '</strong>';
      }
    }

    var canPickRematch = (myIdx === loserIdx || myIdx === 0);
    if (dom.resultsRematchPrompt) {
      dom.resultsRematchPrompt.textContent = canPickRematch
        ? (loser.name + ' Picks Next Category for Rematch!')
        : ('Waiting for ' + loser.name + ' to pick next category...');
    }

    if (dom.resultsRematchCategories) {
      var picks = Array.isArray(msg.rematchCategories) && msg.rematchCategories.length > 0
        ? msg.rematchCategories.slice()
        : (WSD.State ? WSD.State.CATEGORIES.slice(0, 3).concat(['All']) : ['All']);
      var btnsHtml = '';
      for (var k = 0; k < picks.length; k++) {
        var cat = picks[k];
        var label = cat === 'All' ? 'All Categories' : cat;
        var cls = cat === 'All' ? 'btn btn-secondary' : 'btn btn-primary';
        btnsHtml += '<button type="button" class="' + cls + '" data-action="online-rematch-category" data-category="' + escapeHtml(cat) + '"' + (canPickRematch ? '' : ' disabled') + '>' + escapeHtml(label) + '</button>';
      }
      dom.resultsRematchCategories.innerHTML = btnsHtml;
    }

    showScreen('RESULTS');
    if (WSD.Renderer && typeof WSD.Renderer.startConfetti === 'function' && dom.confettiCanvas) {
      WSD.Renderer.startConfetti(dom.confettiCanvas);
    }
  }

  WSD.UI = {
    uiState: uiState,
    init: init,
    showScreen: showScreen,
    getCurrentScreen: getCurrentScreen,
    getSetupConfig: getSetupConfig,
    setSetupOption: setSetupOption,
    setLobbyOption: setLobbyOption,
    getLobbyLoadout: getLobbyLoadout,
    setLobbyBanner: setLobbyBanner,
    clearLobbyBanner: clearLobbyBanner,
    renderLobby: renderLobby,
    renderHomeThemePills: renderHomeThemePills,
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
    renderOnlineResults: renderOnlineResults,
    updateHud: updateHud,
    updateOnlineHud: updateOnlineHud,
    startOnlineCountdown: startOnlineCountdown,
    finishOnlineCountdown: finishOnlineCountdown,
    showOnlineBanner: showOnlineBanner,
    triggerOnlineWrongShake: triggerOnlineWrongShake,
    triggerOnlineHitFlash: triggerOnlineHitFlash,
    triggerOnlineHealFlash: triggerOnlineHealFlash,
    typeDirectLetter: typeDirectLetter,
    backspaceDirectLetter: backspaceDirectLetter,
    submitDirectGuessNow: submitDirectGuessNow,
    onEngineEvent: onEngineEvent,
    onDailyEvent: onDailyEvent,
    showPauseModal: showPauseModal,
    showResetModal: showResetModal,
    showToast: showToast,
    updateAudioButtons: updateAudioButtons,
    updateFullscreenButtons: updateFullscreenButtons,
    toggleFlipP2: toggleFlipP2
  };
})(typeof window !== 'undefined' ? window : globalThis);
