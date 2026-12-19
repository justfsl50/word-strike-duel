(function (root) {
  'use strict';

  var WSD = root.WSD = root.WSD || {};

  var sessionUsedWordIds = new Set();
  var lastMatchConfig = null;
  var matchFinalized = false;
  var dailyFinalized = false;
  var actionLock = false;
  var lastFrameMs = 0;
  var musicStarted = false;

  function toggleFullscreen() {
    var docEl = document.documentElement;
    var isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (!isFs) {
      var req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (typeof req === 'function') {
        try {
          var p = req.call(docEl);
          if (p && typeof p.catch === 'function') {
            p.catch(function () {
              if (WSD.UI) WSD.UI.showToast('Fullscreen was blocked by the browser.', 'info');
            });
          }
        } catch (err) {
          if (WSD.UI) WSD.UI.showToast('Fullscreen is not available here.', 'info');
        }
      }
    } else {
      var exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exit === 'function') {
        try {
          var pe = exit.call(document);
          if (pe && typeof pe.catch === 'function') {
            pe.catch(function () {});
          }
        } catch (err2) {
          // Ignore exit errors
        }
      }
    }
  }

  function joinOnlineRoom(code) {
    var Net = WSD.Net;
    var UI = WSD.UI;
    if (!Net || !UI) return;
    var cleanCode = String(code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    if (cleanCode.length !== 4) {
      UI.showToast('Enter a 4-letter Room Code!', 'warn');
      return;
    }
    UI.uiState.lobby.pendingJoinCode = cleanCode;
    if (UI.getCurrentScreen() !== 'LOBBY') {
      UI.showScreen('LOBBY');
    }
    UI.setLobbyBanner('Connecting to Room ' + cleanCode + '...', 'info');
    var loadout = UI.getLobbyLoadout();
    Net.joinRoom(cleanCode, {
      name: loadout.name,
      skin: loadout.skin,
      throwable: loadout.throwable,
      heartStyle: loadout.heartStyle,
      title: loadout.title,
      ready: true
    }).catch(function (err) {
      UI.uiState.lobby.pendingJoinCode = '';
      if (UI.getCurrentScreen() !== 'LOBBY') {
        UI.showScreen('LOBBY');
      }
      var msg = (err && err.message) ? err.message : ('Room ' + cleanCode + ' was not found or expired — create a new room or enter another code!');
      UI.setLobbyBanner(msg, 'error');
      UI.showToast(msg, 'warn');
    });
  }

  function bindNetEvents() {
    var Net = WSD.Net;
    var UI = WSD.UI;
    var Renderer = WSD.Renderer;
    var Audio = WSD.Audio;
    var Storage = WSD.Storage;
    if (!Net) return;

    Net.on('room_created', function (msg) {
      UI.uiState.lobby.pendingJoinCode = '';
      UI.clearLobbyBanner();
      if (Renderer && msg.roomState && msg.roomState.arena) {
        Renderer.setArena(msg.roomState.arena);
      }
      if (UI.getCurrentScreen() !== 'LOBBY') {
        UI.showScreen('LOBBY');
      }
      UI.renderLobby();
    });

    Net.on('room_joined', function (msg) {
      UI.uiState.lobby.pendingJoinCode = '';
      UI.clearLobbyBanner();
      if (Renderer && msg.roomState && msg.roomState.arena) {
        Renderer.setArena(msg.roomState.arena);
      }
      UI.showScreen('LOBBY');
      UI.renderLobby();
    });

    Net.on('room_update', function (msg) {
      if (Renderer && msg.roomState && msg.roomState.arena) {
        Renderer.setArena(msg.roomState.arena);
      }
      if (msg.roomState && msg.roomState.phase === 'WAITING' && UI.getCurrentScreen() === 'RESULTS') {
        UI.showScreen('LOBBY');
      }
      UI.renderLobby();
    });

    Net.on('countdown', function (msg) {
      if (Renderer) {
        Renderer.resetEffects();
        if (msg.roomState && msg.roomState.arena) {
          Renderer.setArena(msg.roomState.arena);
        }
      }
      if (Audio && typeof Audio.resumeMusic === 'function') {
        Audio.resumeMusic();
      }
      UI.showScreen('COUNTDOWN');
      UI.startOnlineCountdown(msg.countdownMs || 2400);
    });

    Net.on('word_active', function (msg) {
      UI.finishOnlineCountdown();
      if (UI.getCurrentScreen() !== 'PLAYING') {
        UI.showScreen('PLAYING');
      }
      if (msg.hasCrate) {
        if (Audio) Audio.play('crate');
        UI.showToast('🎁 Mystery Crate dropped! Solve fast to claim!', 'crate');
      }
    });

    Net.on('sudden_reveal', function () {
      if (Audio) Audio.play('reveal');
      UI.showToast('⚡ Sudden Reveal! +5.0s bonus time!', 'info');
    });

    Net.on('reveal_letter', function () {
      if (Audio) Audio.play('reveal');
    });

    Net.on('guess_wrong', function () {
      if (Audio) Audio.play('wrong');
      UI.triggerOnlineWrongShake();
    });

    Net.on('impact_hit', function (msg) {
      if (Renderer) {
        Renderer.handleEngineEvent({
          type: 'impact_hit',
          targetIdx: msg.defenderIdx,
          damage: msg.damage,
          isDouble: Boolean(msg.doubleThrow)
        });
      }
      if (Audio) {
        Audio.play('hit');
        Audio.play('heart_break');
      }
      UI.triggerOnlineHitFlash(msg.defenderIdx);
    });

    Net.on('impact_blocked', function (msg) {
      if (Renderer) {
        Renderer.handleEngineEvent({
          type: 'impact_blocked',
          targetIdx: msg.defenderIdx
        });
      }
      if (Audio) Audio.play('shield_block');
    });

    Net.on('powerup_used', function (msg) {
      var pu = msg.powerup;
      if (Renderer && pu) {
        var evType = pu === 'double_throw' ? 'powerup_double' : ('powerup_' + pu);
        Renderer.handleEngineEvent({
          type: evType,
          playerIdx: msg.playerIdx,
          targetIdx: msg.targetIdx
        });
      }
      if (pu === 'heal') {
        UI.triggerOnlineHealFlash(msg.playerIdx);
      }
      if (Audio) {
        if (pu === 'freeze') Audio.play('freeze');
        else if (pu === 'reveal') Audio.play('reveal');
        else if (pu === 'heal') Audio.play('heal');
        else if (pu === 'double_throw') Audio.play('double_throw');
        else if (pu === 'shield') Audio.play('shield_block');
      }
    });

    Net.on('word_expired', function () {
      if (Audio) Audio.play('wrong');
    });

    Net.on('set_end', function (msg) {
      if (Renderer) {
        Renderer.handleEngineEvent({
          type: 'set_end',
          winnerIdx: msg.winnerIdx
        });
      }
      if (Audio) Audio.play('set_win');
      var players = msg.roomState && msg.roomState.players ? msg.roomState.players : [];
      var wName = players[msg.winnerIdx] ? players[msg.winnerIdx].name : 'Winner';
      UI.showOnlineBanner('SET ' + (msg.setNumber || 1) + ' WON BY ' + wName.toUpperCase() + '!', 1800);
    });

    Net.on('match_end', function (msg) {
      if (Renderer) {
        Renderer.handleEngineEvent({
          type: 'match_end',
          winnerIdx: msg.winnerIdx
        });
      }
      if (Audio) Audio.play('victory');

      var reward = null;
      var rs = msg.roomState || {};
      var players = Array.isArray(rs.players) ? rs.players : [];
      var p1 = players[0] || { name: 'Player 1' };
      var p2 = players[1] || { name: 'Player 2' };
      if (Storage && typeof Storage.recordMatchResult === 'function') {
        reward = Storage.recordMatchResult({
          winnerIdx: msg.winnerIdx,
          p1Name: p1.name,
          p2Name: p2.name,
          p1IsBot: false,
          p2IsBot: false,
          bonusCoins: 0,
          p1Stats: { wordsSolved: 0, fastestSolveMs: 0, heartsShattered: 0 },
          p2Stats: { wordsSolved: 0, fastestSolveMs: 0, heartsShattered: 0 }
        });
      }
      UI.renderOnlineResults(msg, reward);
    });

    Net.on('opponent_left', function () {
      UI.showToast('Opponent left the room.', 'warn');
      UI.showScreen('LOBBY');
      UI.renderLobby();
    });

    Net.on('error', function (err) {
      var pendingCode = UI.uiState.lobby.pendingJoinCode;
      if (pendingCode) {
        UI.uiState.lobby.pendingJoinCode = '';
        if (UI.getCurrentScreen() !== 'LOBBY') {
          UI.showScreen('LOBBY');
        }
        var friendly = (err && err.code === 'ROOM_FULL')
          ? ('Room ' + pendingCode + ' is full — create a new room or enter another code!')
          : ('Room ' + pendingCode + ' was not found or expired — create a new room or enter another code!');
        UI.setLobbyBanner(friendly, 'error');
        UI.showToast(friendly, 'warn');
        return;
      }
      if (err && err.message) {
        if (UI.getCurrentScreen() === 'LOBBY') {
          UI.setLobbyBanner(err.message, 'error');
        }
        UI.showToast(err.message, 'warn');
      }
    });
  }

  function unlockAudio() {
    if (WSD.Audio && typeof WSD.Audio.unlock === 'function') {
      WSD.Audio.unlock();
      if (!musicStarted) {
        musicStarted = true;
        if (typeof WSD.Audio.startMusic === 'function') {
          WSD.Audio.startMusic();
        }
      }
    }
  }

  function withTransitionLock(fn) {
    if (actionLock) {
      return;
    }
    actionLock = true;
    try {
      fn();
    } finally {
      setTimeout(function () {
        actionLock = false;
      }, 220);
    }
  }

  function startMatch(config) {
    var Engine = WSD.Engine;
    var Bot = WSD.Bot;
    var UI = WSD.UI;
    var Renderer = WSD.Renderer;

    var cfg = Object.assign({}, config);
    cfg.sessionUsedWordIds = sessionUsedWordIds;
    lastMatchConfig = cfg;
    matchFinalized = false;

    if (Bot && typeof Bot.reset === 'function') {
      Bot.reset();
    }
    if (Renderer && typeof Renderer.resetEffects === 'function') {
      Renderer.resetEffects();
    }
    if (Renderer && typeof Renderer.setArena === 'function') {
      Renderer.setArena(cfg.arena || 'playground');
    }

    var matchState = Engine.initMatch(cfg, function (type, payload, state) {
      UI.onEngineEvent(type, payload, state);
    });

    if (WSD.Audio && typeof WSD.Audio.resumeMusic === 'function') {
      WSD.Audio.resumeMusic();
    }

    UI.showScreen('PLAYING');
    UI.updateHud(matchState, 0);
  }

  function finalizeMatch(matchState) {
    if (matchFinalized || !matchState) {
      return;
    }
    matchFinalized = true;

    var p1 = matchState.players[0];
    var p2 = matchState.players[1];
    var humanBonusCoins = (!p1.isBot ? p1.bonusCoins : 0) + (!p2.isBot ? p2.bonusCoins : 0);

    var reward = null;
    if (WSD.Storage && typeof WSD.Storage.recordMatchResult === 'function') {
      reward = WSD.Storage.recordMatchResult({
        winnerIdx: matchState.winnerIdx,
        p1Name: p1.name,
        p2Name: p2.name,
        p1IsBot: p1.isBot,
        p2IsBot: p2.isBot,
        bonusCoins: humanBonusCoins,
        p1Stats: {
          wordsSolved: p1.wordsSolved,
          fastestSolveMs: p1.fastestSolveMs,
          heartsShattered: p1.heartsShattered
        },
        p2Stats: {
          wordsSolved: p2.wordsSolved,
          fastestSolveMs: p2.fastestSolveMs,
          heartsShattered: p2.heartsShattered
        }
      });
    }

    WSD.UI.renderResults(matchState, reward);
  }

  function pauseActiveMatch() {
    var Engine = WSD.Engine;
    var UI = WSD.UI;
    var State = WSD.State;
    if (!Engine || !State) {
      return;
    }
    var screen = UI.getCurrentScreen();
    if (screen !== 'PLAYING' && screen !== 'COUNTDOWN') {
      return;
    }
    var matchState = Engine.getMatchState();
    if (!matchState || matchState.phase === State.PHASES.MATCH_END) {
      return;
    }
    if (Engine.pauseMatch()) {
      UI.showPauseModal(true);
      if (WSD.Audio && typeof WSD.Audio.pauseMusic === 'function') {
        WSD.Audio.pauseMusic();
      }
    }
  }

  function resumeActiveMatch() {
    var Engine = WSD.Engine;
    var UI = WSD.UI;
    if (!Engine) {
      return;
    }
    if (Engine.resumeMatch()) {
      UI.showPauseModal(false);
      lastFrameMs = performance.now();
      if (WSD.Audio && typeof WSD.Audio.resumeMusic === 'function') {
        WSD.Audio.resumeMusic();
      }
    }
  }

  function openDailyChallenge() {
    var Daily = WSD.Daily;
    var Engine = WSD.Engine;
    var UI = WSD.UI;
    if (!Daily || !Engine) {
      return;
    }
    dailyFinalized = false;
    Daily.initDaily(Engine.getWords(), function (type, payload, dState) {
      UI.onDailyEvent(type, payload, dState);
    });
    UI.showScreen('DAILY');
  }

  function submitDailyOption(optionIdx) {
    var Daily = WSD.Daily;
    var UI = WSD.UI;
    if (!Daily) {
      return;
    }
    var res = Daily.submitOption(optionIdx);
    if (!res || !res.accepted) {
      return;
    }
    if (res.finished && !dailyFinalized) {
      dailyFinalized = true;
      var reward = {
        alreadyCompleted: true,
        coinsEarned: 0,
        parBonusCoins: 0,
        xpEarned: 0,
        dailyStreak: 0,
        bestDailyTimeMs: res.results.totalTimeMs
      };
      if (WSD.Storage && typeof WSD.Storage.recordDailyResult === 'function') {
        reward = WSD.Storage.recordDailyResult({
          dateStr: res.results.dateStr,
          timeMs: res.results.totalTimeMs,
          mistakes: res.results.mistakes,
          parTimeMs: res.results.parTimeMs,
          wordCount: res.results.wordCount
        });
      }
      UI.showDailyResults(res.results, reward);
    } else {
      UI.updateDailyHud(0);
    }
  }

  function handleActionClick(btn) {
    var action = btn.getAttribute('data-action');
    if (!action) {
      return;
    }
    var UI = WSD.UI;
    var Engine = WSD.Engine;
    var Audio = WSD.Audio;
    var Storage = WSD.Storage;

    unlockAudio();

    switch (action) {
      case 'goto-menu':
        if (Audio) Audio.play('click');
        if (WSD.Net && WSD.Net.isOnline()) WSD.Net.disconnect();
        if (Engine) Engine.clearMatch();
        if (WSD.Bot) WSD.Bot.reset();
        UI.showScreen('MENU');
        break;

      case 'home-theme': {
        if (Audio) Audio.play('click');
        var arenaId = btn.getAttribute('data-arena') || 'playground';
        var data = Storage ? Storage.load() : null;
        var unlockedArenas = (data && data.unlocked && data.unlocked.arenas) || ['playground', 'space'];
        if (unlockedArenas.indexOf(arenaId) !== -1) {
          if (Storage) Storage.equipItem('arenas', arenaId);
          UI.uiState.lobby.arena = arenaId;
          if (WSD.Renderer && typeof WSD.Renderer.setArena === 'function') {
            WSD.Renderer.setArena(arenaId);
          }
          UI.renderHomeThemePills();
        } else {
          var arenaItem = WSD.State ? WSD.State.getCatalogItem('arenas', arenaId) : null;
          UI.showToast('Unlock ' + (arenaItem ? arenaItem.name : arenaId) + ' (' + (arenaItem ? arenaItem.price : '') + ' 🪙) in the Shop!', 'info');
          UI.uiState.shopReturnScreen = 'MENU';
          UI.setShopTab('arenas');
          UI.showScreen('SHOP');
        }
        break;
      }

      case 'quick-create-room':
        if (Audio) Audio.play('click');
        if (Engine) Engine.clearMatch();
        if (WSD.Bot) WSD.Bot.reset();
        UI.uiState.lobby.pendingJoinCode = '';
        UI.showScreen('LOBBY');
        UI.setLobbyBanner('Creating 1v1 room...', 'info');
        if (WSD.Net) {
          var cfgQuickCreate = UI.getLobbyLoadout();
          WSD.Net.createRoom(Object.assign({ ready: true }, cfgQuickCreate)).catch(function (err) {
            var cMsg = (err && err.message) || 'Could not create room.';
            UI.setLobbyBanner(cMsg, 'error');
            UI.showToast(cMsg, 'warn');
          });
        }
        break;

      case 'quick-join-room': {
        if (Audio) Audio.play('click');
        var homeCodeEl = document.getElementById('input-home-room-code');
        var rawHomeCode = homeCodeEl ? homeCodeEl.value : UI.uiState.lobby.joinCode;
        var cleanHomeCode = String(rawHomeCode || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
        if (cleanHomeCode.length !== 4) {
          UI.showToast('Enter a 4-letter Room Code!', 'warn');
          if (homeCodeEl) homeCodeEl.focus();
          break;
        }
        UI.uiState.lobby.joinCode = cleanHomeCode;
        var lobbyCodeEl = document.getElementById('input-room-code');
        if (lobbyCodeEl) lobbyCodeEl.value = cleanHomeCode;
        joinOnlineRoom(cleanHomeCode);
        break;
      }

      case 'goto-lobby':
        if (Audio) Audio.play('click');
        if (Engine) Engine.clearMatch();
        if (WSD.Bot) WSD.Bot.reset();
        UI.clearLobbyBanner();
        UI.showScreen('LOBBY');
        break;

      case 'lobby-back':
      case 'lobby-leave':
        if (Audio) Audio.play('click');
        UI.uiState.lobby.pendingJoinCode = '';
        UI.clearLobbyBanner();
        if (WSD.Net) WSD.Net.disconnect();
        if (action === 'lobby-back') {
          UI.showScreen('MENU');
        } else {
          UI.renderLobby();
        }
        break;

      case 'lobby-bestof':
        if (Audio) Audio.play('click');
        UI.setLobbyOption('bestOf', btn.getAttribute('data-bestof'));
        break;

      case 'lobby-arena':
        if (Audio) Audio.play('click');
        UI.setLobbyOption('arena', btn.getAttribute('data-arena'));
        break;

      case 'lobby-category':
        if (Audio) Audio.play('click');
        UI.setLobbyOption('category', btn.getAttribute('data-category'));
        break;

      case 'lobby-create':
        if (Audio) Audio.play('click');
        UI.uiState.lobby.pendingJoinCode = '';
        UI.setLobbyBanner('Creating 1v1 room...', 'info');
        if (WSD.Net) {
          var cfgCreate = UI.getLobbyLoadout();
          WSD.Net.createRoom(Object.assign({ ready: true }, cfgCreate)).catch(function (err) {
            var msgC = (err && err.message) || 'Could not create room.';
            UI.setLobbyBanner(msgC, 'error');
            UI.showToast(msgC, 'warn');
          });
        }
        break;

      case 'lobby-join': {
        if (Audio) Audio.play('click');
        var codeInput = document.getElementById('input-room-code');
        joinOnlineRoom(codeInput ? codeInput.value : UI.uiState.lobby.joinCode);
        break;
      }

      case 'lobby-copy-link': {
        if (Audio) Audio.play('click');
        var code = WSD.Net ? WSD.Net.getRoomCode() : '';
        if (code) {
          var shareUrl = window.location.origin + window.location.pathname + '?room=' + code;
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(shareUrl).then(function () {
              UI.showToast('Invite link copied!', 'success');
            }).catch(function () {
              UI.showToast('Room Code: ' + code, 'info');
            });
          } else {
            UI.showToast('Room Code: ' + code, 'info');
          }
        }
        break;
      }

      case 'lobby-ready':
        if (Audio) Audio.play('click');
        if (WSD.Net) {
          var rs = WSD.Net.getRoomState();
          var idx = WSD.Net.getPlayerIdx();
          var me = rs && rs.players ? rs.players[idx] : null;
          WSD.Net.updateLoadout({ ready: !(me && me.ready) });
        }
        break;

      case 'lobby-start':
        if (Audio) Audio.play('click');
        if (WSD.Net) WSD.Net.startMatch();
        break;

      case 'toggle-fullscreen':
        if (Audio) Audio.play('click');
        toggleFullscreen();
        break;

      case 'goto-setup':
        if (Audio) Audio.play('click');
        UI.uiState.shopReturnScreen = 'MENU';
        UI.showScreen('SETUP');
        break;

      case 'goto-daily':
        if (Audio) Audio.play('click');
        openDailyChallenge();
        break;

      case 'goto-shop':
        if (Audio) Audio.play('click');
        UI.uiState.shopReturnScreen = 'MENU';
        UI.showScreen('SHOP');
        break;

      case 'goto-shop-from-setup':
        if (Audio) Audio.play('click');
        UI.uiState.shopReturnScreen = 'SETUP';
        UI.showScreen('SHOP');
        break;

      case 'shop-back':
        if (Audio) Audio.play('click');
        UI.showScreen(UI.uiState.shopReturnScreen || 'MENU');
        break;

      case 'goto-leaderboard':
        if (Audio) Audio.play('click');
        UI.showScreen('LEADERBOARD');
        break;

      case 'goto-howto':
        if (Audio) Audio.play('click');
        UI.showScreen('HOWTO');
        break;

      case 'toggle-mute':
        if (Audio) {
          var muted = Audio.toggleMute();
          if (Storage && typeof Storage.setAudioPrefs === 'function') {
            Storage.setAudioPrefs({ muted: muted });
          }
          if (!muted) Audio.play('click');
        }
        UI.updateAudioButtons();
        break;

      case 'toggle-music':
        if (Audio) {
          var musicOn = Audio.toggleMusic();
          if (Storage && typeof Storage.setAudioPrefs === 'function') {
            Storage.setAudioPrefs({ musicEnabled: musicOn });
          }
          Audio.play('click');
        }
        UI.updateAudioButtons();
        break;

      case 'set-opponent':
        if (Audio) Audio.play('click');
        UI.setSetupOption('opponent', btn.getAttribute('data-opponent'));
        break;

      case 'set-bot-diff':
        if (Audio) Audio.play('click');
        UI.setSetupOption('botDiff', btn.getAttribute('data-bot-diff'));
        break;

      case 'set-mode':
        if (Audio) Audio.play('click');
        UI.setSetupOption('mode', btn.getAttribute('data-mode'));
        break;

      case 'set-bestof':
        if (Audio) Audio.play('click');
        UI.setSetupOption('bestOf', btn.getAttribute('data-bestof'));
        break;

      case 'set-category':
        if (Audio) Audio.play('click');
        UI.setSetupOption('category', btn.getAttribute('data-category'));
        break;

      case 'start-duel':
        withTransitionLock(function () {
          if (Audio) Audio.play('click');
          startMatch(UI.getSetupConfig());
        });
        break;

      case 'quick-answer': {
        var pIdx = Number(btn.getAttribute('data-player'));
        var optIdx = Number(btn.getAttribute('data-option'));
        var m = Engine ? Engine.getMatchState() : null;
        if (m && m.players[pIdx] && !m.players[pIdx].isBot) {
          Engine.submitQuickStrike(pIdx, optIdx, performance.now());
        }
        break;
      }

      case 'buzz-in': {
        var bIdx = Number(btn.getAttribute('data-player'));
        var ms = Engine ? Engine.getMatchState() : null;
        if (ms && ms.players[bIdx] && !ms.players[bIdx].isBot) {
          Engine.buzzIn(bIdx);
        }
        break;
      }

      case 'buzz-bank-tile': {
        var letter = btn.getAttribute('data-letter');
        var st = Engine ? Engine.getMatchState() : null;
        if (st && st.word && st.word.buzzedPlayerIdx !== null) {
          var activeP = st.players[st.word.buzzedPlayerIdx];
          if (activeP && !activeP.isBot) {
            if (Audio) Audio.play('click');
            Engine.typeLetter(letter, activeP.index);
          }
        }
        break;
      }

      case 'buzz-clear-slot': {
        var slotPos = Number(btn.getAttribute('data-slot-pos'));
        var stSlot = Engine ? Engine.getMatchState() : null;
        if (stSlot && stSlot.word && stSlot.word.buzzedPlayerIdx !== null) {
          var activePSlot = stSlot.players[stSlot.word.buzzedPlayerIdx];
          if (activePSlot && !activePSlot.isBot) {
            if (Audio) Audio.play('click');
            Engine.backspaceLetter(activePSlot.index, slotPos);
          }
        }
        break;
      }

      case 'buzz-backspace': {
        var stBack = Engine ? Engine.getMatchState() : null;
        if (stBack && stBack.word && stBack.word.buzzedPlayerIdx !== null) {
          var activePBack = stBack.players[stBack.word.buzzedPlayerIdx];
          if (activePBack && !activePBack.isBot) {
            if (Audio) Audio.play('click');
            Engine.backspaceLetter(activePBack.index);
          }
        }
        break;
      }

      case 'buzz-submit': {
        var stSub = Engine ? Engine.getMatchState() : null;
        if (stSub && stSub.word && stSub.word.buzzedPlayerIdx !== null) {
          var activePSub = stSub.players[stSub.word.buzzedPlayerIdx];
          if (activePSub && !activePSub.isBot) {
            Engine.submitBuzzWord(activePSub.index);
          }
        }
        break;
      }

      case 'use-powerup': {
        var puPlayer = Number(btn.getAttribute('data-player'));
        var puSlot = Number(btn.getAttribute('data-slot'));
        if (WSD.Net && WSD.Net.isOnline()) {
          if (puPlayer === WSD.Net.getPlayerIdx()) {
            WSD.Net.usePowerUp(puSlot);
          }
        } else {
          var stPu = Engine ? Engine.getMatchState() : null;
          if (stPu && stPu.players[puPlayer] && !stPu.players[puPlayer].isBot) {
            Engine.activatePowerUp(puPlayer, puSlot);
          }
        }
        break;
      }

      case 'qwerty-key': {
        var qKey = btn.getAttribute('data-key');
        if (Audio) Audio.play('click');
        if (WSD.Net && WSD.Net.isOnline()) {
          var resNet = WSD.Net.typeLetter(qKey);
          if (resNet && resNet.accepted && resNet.complete) {
            WSD.Net.submitGuess();
          }
        } else {
          UI.typeDirectLetter(qKey);
        }
        break;
      }

      case 'qwerty-backspace':
        if (Audio) Audio.play('click');
        if (WSD.Net && WSD.Net.isOnline()) {
          WSD.Net.backspaceLetter();
        } else {
          UI.backspaceDirectLetter();
        }
        break;

      case 'qwerty-submit':
        if (WSD.Net && WSD.Net.isOnline()) {
          WSD.Net.submitGuess();
        } else {
          UI.submitDirectGuessNow();
        }
        break;

      case 'online-rematch-category':
        withTransitionLock(function () {
          if (Audio) Audio.play('click');
          var rCat = btn.getAttribute('data-category') || 'All';
          if (WSD.Net) {
            WSD.Net.sendRematchCategory(rCat);
          }
        });
        break;

      case 'pause-match':
        if (Audio) Audio.play('click');
        if (WSD.Net && WSD.Net.isOnline()) {
          UI.showPauseModal(true);
        } else {
          pauseActiveMatch();
        }
        break;

      case 'resume-match':
        if (Audio) Audio.play('click');
        if (WSD.Net && WSD.Net.isOnline()) {
          UI.showPauseModal(false);
        } else {
          resumeActiveMatch();
        }
        break;

      case 'restart-match':
        withTransitionLock(function () {
          if (Audio) Audio.play('click');
          UI.showPauseModal(false);
          if (lastMatchConfig) {
            startMatch(lastMatchConfig);
          } else {
            startMatch(UI.getSetupConfig());
          }
        });
        break;

      case 'exit-match':
        if (Audio) Audio.play('click');
        if (WSD.Net && WSD.Net.isOnline()) WSD.Net.disconnect();
        if (Engine) Engine.clearMatch();
        if (WSD.Bot) WSD.Bot.reset();
        UI.showPauseModal(false);
        if (Audio && typeof Audio.resumeMusic === 'function') {
          Audio.resumeMusic();
        }
        UI.showScreen('MENU');
        break;

      case 'toggle-flip-p2':
        if (Audio) Audio.play('click');
        UI.toggleFlipP2();
        break;

      case 'rematch-category':
        withTransitionLock(function () {
          if (Audio) Audio.play('click');
          var cat = btn.getAttribute('data-category') || 'All Categories';
          UI.setSetupOption('category', cat);
          var baseCfg = lastMatchConfig ? Object.assign({}, lastMatchConfig) : UI.getSetupConfig();
          baseCfg.category = cat;
          // Refresh equipped items from locker in case anything changed
          if (Storage) {
            var eq = Storage.getEquipped();
            baseCfg.arena = eq.arena;
            baseCfg.p1 = Object.assign({}, baseCfg.p1, {
              skin: eq.p1.character,
              throwable: eq.p1.throwable,
              heartStyle: eq.p1.heartStyle,
              title: eq.p1.title
            });
            baseCfg.p2 = Object.assign({}, baseCfg.p2, {
              skin: eq.p2.character,
              throwable: eq.p2.throwable,
              heartStyle: eq.p2.heartStyle,
              title: eq.p2.title
            });
          }
          startMatch(baseCfg);
        });
        break;

      case 'start-daily':
        withTransitionLock(function () {
          if (Audio) Audio.play('click');
          dailyFinalized = false;
          WSD.Daily.initDaily(Engine.getWords(), function (type, payload, dState) {
            UI.onDailyEvent(type, payload, dState);
          });
          WSD.Daily.startDaily();
          UI.showDailyPlayView();
        });
        break;

      case 'daily-answer': {
        var dOpt = Number(btn.getAttribute('data-option'));
        submitDailyOption(dOpt);
        break;
      }

      case 'shop-tab':
        if (Audio) Audio.play('click');
        UI.setShopTab(btn.getAttribute('data-tab'));
        break;

      case 'shop-target':
        if (Audio) Audio.play('click');
        UI.setShopTarget(btn.getAttribute('data-target'));
        break;

      case 'shop-buy':
        withTransitionLock(function () {
          var catBuy = btn.getAttribute('data-category');
          var idBuy = btn.getAttribute('data-item-id');
          if (Storage) {
            var buyRes = Storage.buyItem(catBuy, idBuy);
            if (buyRes.ok) {
              if (Audio) Audio.play('coin');
              Storage.equipItem(catBuy, idBuy, UI.uiState.shopTarget);
              UI.showToast('Unlocked & Equipped ' + buyRes.item.name + '!', 'coin');
              UI.renderShop();
            } else {
              if (Audio) Audio.play('wrong');
              UI.showToast('Not enough coins!', 'warn');
            }
          }
        });
        break;

      case 'shop-equip':
        withTransitionLock(function () {
          var catEq = btn.getAttribute('data-category');
          var idEq = btn.getAttribute('data-item-id');
          if (Storage) {
            var eqRes = Storage.equipItem(catEq, idEq, UI.uiState.shopTarget);
            if (eqRes.ok) {
              if (Audio) Audio.play('click');
              UI.renderShop();
            }
          }
        });
        break;

      case 'open-reset-modal':
        if (Audio) Audio.play('click');
        UI.showResetModal(true);
        break;

      case 'close-reset-modal':
        if (Audio) Audio.play('click');
        UI.showResetModal(false);
        break;

      case 'confirm-reset-stats':
        withTransitionLock(function () {
          if (Audio) Audio.play('click');
          if (Storage && typeof Storage.resetLeaderboard === 'function') {
            Storage.resetLeaderboard();
          }
          UI.showResetModal(false);
          UI.renderLeaderboard();
          UI.showToast('Leaderboard stats cleared.', 'info');
        });
        break;
    }
  }

  function isEditableElement(el) {
    if (!el) {
      return false;
    }
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function handleKeyDown(e) {
    if (e.repeat) {
      return;
    }

    unlockAudio();

    var UI = WSD.UI;
    var Engine = WSD.Engine;
    var State = WSD.State;
    var screen = UI.getCurrentScreen();

    // Never hijack typing inside Setup inputs
    if (isEditableElement(e.target)) {
      if (e.key === 'Escape' && typeof e.target.blur === 'function') {
        e.target.blur();
      }
      return;
    }

    var key = e.key;
    var lower = typeof key === 'string' ? key.toLowerCase() : '';

    // Escape closes modal or toggles Pause during active match
    if (key === 'Escape') {
      var resetModal = document.getElementById('modal-confirm-reset');
      if (resetModal && !resetModal.hidden) {
        UI.showResetModal(false);
        return;
      }
      if (screen === 'PLAYING' || screen === 'COUNTDOWN') {
        var mEsc = Engine ? Engine.getMatchState() : null;
        if (mEsc && mEsc.phase === State.PHASES.PAUSED) {
          resumeActiveMatch();
        } else {
          pauseActiveMatch();
        }
        return;
      }
    }

    // Daily Challenge Keyboard Controls
    if (screen === 'DAILY' && WSD.Daily) {
      var dState = WSD.Daily.getState();
      if (dState && dState.phase === 'PLAYING') {
        var dailyMap = { a: 0, '1': 0, s: 1, '2': 1, d: 2, '3': 2, f: 3, '4': 3 };
        if (Object.prototype.hasOwnProperty.call(dailyMap, lower)) {
          e.preventDefault();
          submitDailyOption(dailyMap[lower]);
        }
      }
      return;
    }

    // Active Duel Arena Keyboard Controls
    if (screen !== 'PLAYING' && screen !== 'COUNTDOWN') {
      return;
    }

    // Online 1v1 Direct Typing + Power-Ups (1 / 2)
    if (WSD.Net && WSD.Net.isOnline()) {
      var rsOnline = WSD.Net.getRoomState();
      if (!rsOnline || rsOnline.phase !== 'WORD_ACTIVE') {
        return;
      }
      if (key === '1') {
        e.preventDefault();
        WSD.Net.usePowerUp(0);
        return;
      }
      if (key === '2') {
        e.preventDefault();
        WSD.Net.usePowerUp(1);
        return;
      }
      if (key === 'Backspace') {
        e.preventDefault();
        WSD.Net.backspaceLetter();
        return;
      }
      if (key === 'Enter') {
        e.preventDefault();
        WSD.Net.submitGuess();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[a-zA-Z]$/.test(key)) {
        e.preventDefault();
        var resType = WSD.Net.typeLetter(key.toUpperCase());
        if (resType && resType.accepted && resType.complete) {
          WSD.Net.submitGuess();
        }
      }
      return;
    }

    var matchState = Engine ? Engine.getMatchState() : null;
    if (!matchState || !State) {
      return;
    }

    var PHASES = State.PHASES;
    var MODES = State.MODES;
    var p2IsBot = Boolean(matchState.players[1] && matchState.players[1].isBot);

    // Space pauses/resumes only when NOT in typing phases and not pressing a focused button
    if (key === ' ' && matchState.mode !== 'qwerty_direct' && matchState.phase !== PHASES.BUZZ_TYPING && matchState.phase !== PHASES.BUZZ_COUNTER) {
      if (!e.target || e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        if (matchState.phase === PHASES.PAUSED) {
          resumeActiveMatch();
        } else {
          pauseActiveMatch();
        }
        return;
      }
    }

    if (matchState.phase === PHASES.PAUSED) {
      return;
    }

    if (matchState.mode === 'qwerty_direct') {
      if (matchState.phase !== PHASES.WORD_ACTIVE) {
        return;
      }
      if (key === '1') {
        e.preventDefault();
        Engine.activatePowerUp(0, 0);
        return;
      }
      if (key === '2') {
        e.preventDefault();
        Engine.activatePowerUp(0, 1);
        return;
      }
      if (key === 'Backspace') {
        e.preventDefault();
        UI.backspaceDirectLetter();
        return;
      }
      if (key === 'Enter') {
        e.preventDefault();
        UI.submitDirectGuessNow();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[a-zA-Z]$/.test(key)) {
        e.preventDefault();
        UI.typeDirectLetter(key.toUpperCase());
      }
      return;
    }

    if (matchState.mode === MODES.QUICK_STRIKE) {
      if (matchState.phase !== PHASES.WORD_ACTIVE) {
        return;
      }
      // P1 Quick-Strike (A, S, D, F)
      var p1Quick = { a: 0, s: 1, d: 2, f: 3 };
      if (Object.prototype.hasOwnProperty.call(p1Quick, lower)) {
        e.preventDefault();
        Engine.submitQuickStrike(0, p1Quick[lower], performance.now());
        return;
      }

      // P2 Quick-Strike (J, K, L, ; or ArrowLeft, ArrowUp, ArrowDown, ArrowRight)
      if (!p2IsBot) {
        var p2Quick = {
          j: 0,
          k: 1,
          l: 2,
          ';': 3,
          arrowleft: 0,
          arrowup: 1,
          arrowdown: 2,
          arrowright: 3
        };
        var p2Key = e.code === 'Semicolon' ? ';' : lower;
        if (Object.prototype.hasOwnProperty.call(p2Quick, p2Key)) {
          e.preventDefault();
          Engine.submitQuickStrike(1, p2Quick[p2Key], performance.now());
          return;
        }
      }

      // Quick-Strike Power-Ups (Q/E for P1, U/O for P2)
      if (lower === 'q') {
        e.preventDefault();
        Engine.activatePowerUp(0, 0);
      } else if (lower === 'e') {
        e.preventDefault();
        Engine.activatePowerUp(0, 1);
      } else if (!p2IsBot && lower === 'u') {
        e.preventDefault();
        Engine.activatePowerUp(1, 0);
      } else if (!p2IsBot && lower === 'o') {
        e.preventDefault();
        Engine.activatePowerUp(1, 1);
      }
      return;
    }

    // Mode B: Buzz & Type
    if (matchState.mode === MODES.BUZZ_TYPE) {
      if (matchState.phase === PHASES.WORD_ACTIVE) {
        if (e.code === 'ShiftLeft' || lower === 'q') {
          e.preventDefault();
          Engine.buzzIn(0);
          return;
        }
        if (!p2IsBot && (e.code === 'ShiftRight' || lower === 'p')) {
          e.preventDefault();
          Engine.buzzIn(1);
          return;
        }
        // Pre-buzz Power-Ups (1/2 for P1, 9/0 for P2)
        if (key === '1') {
          e.preventDefault();
          Engine.activatePowerUp(0, 0);
        } else if (key === '2') {
          e.preventDefault();
          Engine.activatePowerUp(0, 1);
        } else if (!p2IsBot && key === '9') {
          e.preventDefault();
          Engine.activatePowerUp(1, 0);
        } else if (!p2IsBot && key === '0') {
          e.preventDefault();
          Engine.activatePowerUp(1, 1);
        }
        return;
      }

      if (matchState.phase === PHASES.BUZZ_TYPING || matchState.phase === PHASES.BUZZ_COUNTER) {
        var buzzIdx = matchState.word ? matchState.word.buzzedPlayerIdx : null;
        if (buzzIdx === null || (matchState.players[buzzIdx] && matchState.players[buzzIdx].isBot)) {
          return;
        }
        if (key === 'Backspace') {
          e.preventDefault();
          Engine.backspaceLetter(buzzIdx);
          return;
        }
        if (key === 'Enter') {
          e.preventDefault();
          Engine.submitBuzzWord(buzzIdx);
          return;
        }
        if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[a-zA-Z]$/.test(key)) {
          e.preventDefault();
          Engine.typeLetter(key.toUpperCase(), buzzIdx);
        }
      }
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      pauseActiveMatch();
      if (WSD.Audio && typeof WSD.Audio.pauseMusic === 'function') {
        WSD.Audio.pauseMusic();
      }
    } else {
      lastFrameMs = performance.now();
      var m = WSD.Engine ? WSD.Engine.getMatchState() : null;
      var isPaused = m && WSD.State && m.phase === WSD.State.PHASES.PAUSED;
      if (!isPaused && WSD.Audio && typeof WSD.Audio.resumeMusic === 'function') {
        WSD.Audio.resumeMusic();
      }
    }
  }

  function mapPhaseForRenderer(phase) {
    if (!phase) return 'MENU';
    var ph = String(phase).toUpperCase();
    if (
      ph === 'WORD_ACTIVE' ||
      ph === 'BUZZ_TYPING' ||
      ph === 'BUZZ_COUNTER' ||
      ph === 'PROJECTILE_FLIGHT' ||
      ph === 'IMPACT_RESOLVE' ||
      ph === 'PLAYING'
    ) {
      return 'PLAYING';
    }
    return ph;
  }

  function buildOnlineRenderState(roomState, currentWord) {
    if (!roomState) return null;
    var nowMs = Date.now();
    var players = (roomState.players || []).map(function (p) {
      return Object.assign({}, p, {
        frozenMs: p && p.freezeUntil ? Math.max(0, p.freezeUntil - nowMs) : 0
      });
    });
    return {
      phase: mapPhaseForRenderer(roomState.phase),
      arena: roomState.arena || 'playground',
      players: players,
      word: currentWord || null,
      crateActive: Boolean(currentWord && currentWord.hasCrate)
    };
  }

  function gameLoop(now) {
    if (!lastFrameMs) {
      lastFrameMs = now;
    }
    var dtMs = Math.min(50, Math.max(0, now - lastFrameMs));
    lastFrameMs = now;

    var UI = WSD.UI;
    var Engine = WSD.Engine;
    var Bot = WSD.Bot;
    var Renderer = WSD.Renderer;
    var State = WSD.State;
    var Daily = WSD.Daily;
    var Net = WSD.Net;

    var screen = UI.getCurrentScreen();
    var renderState = null;

    if (Net && Net.isOnline()) {
      Net.tick(dtMs);
      var rs = Net.getRoomState();
      var cw = Net.getCurrentWord();
      if (screen === 'PLAYING' || screen === 'COUNTDOWN') {
        UI.updateOnlineHud(dtMs);
        renderState = buildOnlineRenderState(rs, cw);
      } else if (rs && rs.arena) {
        renderState = { phase: 'MENU', arena: rs.arena };
      }
    } else if (screen === 'PLAYING' || screen === 'COUNTDOWN') {
      var matchState = Engine ? Engine.getMatchState() : null;
      if (matchState) {
        Engine.tick(dtMs);
        if (Bot && typeof Bot.update === 'function') {
          Bot.update(dtMs, matchState, Engine);
        }

        if (State && matchState.phase === State.PHASES.MATCH_END && !matchFinalized) {
          finalizeMatch(matchState);
        } else {
          renderState = Object.assign({}, matchState, {
            phase: mapPhaseForRenderer(matchState.phase)
          });
          UI.updateHud(matchState, dtMs);
        }
      }
    } else if (screen === 'DAILY') {
      if (Daily && typeof Daily.tick === 'function') {
        Daily.tick(dtMs);
        UI.updateDailyHud(dtMs);
      }
    }

    if (!renderState) {
      var eq = WSD.Storage && typeof WSD.Storage.getEquipped === 'function' ? WSD.Storage.getEquipped() : null;
      var idleArena = screen === 'LOBBY'
        ? UI.uiState.lobby.arena
        : (eq && eq.arena ? eq.arena : 'playground');
      renderState = { phase: 'MENU', arena: idleArena };
    }

    if (Renderer && typeof Renderer.render === 'function') {
      Renderer.render(dtMs, renderState);
    }

    root.requestAnimationFrame(gameLoop);
  }

  function handleRoomQueryParam() {
    if (typeof window === 'undefined' || !window.location || !window.location.search) {
      return;
    }
    try {
      var params = new URLSearchParams(window.location.search);
      var rawRoom = params.get('room');
      if (!rawRoom) return;
      var code = rawRoom.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
      if (!code) return;
      WSD.UI.uiState.lobby.joinCode = code;
      var inputEl = document.getElementById('input-room-code');
      if (inputEl) inputEl.value = code;
      var homeInputEl = document.getElementById('input-home-room-code');
      if (homeInputEl) homeInputEl.value = code;
      WSD.UI.showScreen('LOBBY');
      if (code.length === 4) {
        joinOnlineRoom(code);
      } else {
        WSD.UI.setLobbyBanner('Room "' + code + '" is invalid — create a new room or enter a 4-letter code!', 'error');
      }
    } catch (err) {
      // Ignore malformed URLSearchParams
    }
  }

  function bootstrap() {
    WSD.UI.init();
    bindNetEvents();

    if (WSD.Engine && typeof WSD.Engine.loadWords === 'function') {
      WSD.Engine.loadWords().then(function () {
        // Words ready (either data/words.json or embedded fallback)
      });
    }

    document.addEventListener('click', function (e) {
      unlockAudio();
      var target = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-action]')
        : null;
      if (target && !target.disabled) {
        handleActionClick(target);
      }
    });

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', function () {
      if (WSD.UI && typeof WSD.UI.updateFullscreenButtons === 'function') {
        WSD.UI.updateFullscreenButtons();
      }
      if (WSD.Renderer && typeof WSD.Renderer.resize === 'function') {
        WSD.Renderer.resize();
      }
    });

    handleRoomQueryParam();

    lastFrameMs = performance.now();
    root.requestAnimationFrame(gameLoop);
  }

  WSD.Main = {
    startMatch: startMatch,
    pauseActiveMatch: pauseActiveMatch,
    resumeActiveMatch: resumeActiveMatch
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(typeof window !== 'undefined' ? window : globalThis);
