(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var QWERTY_ROWS = Object.freeze([
    Object.freeze(['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P']),
    Object.freeze(['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L']),
    Object.freeze(['Z', 'X', 'C', 'V', 'B', 'N', 'M'])
  ]);

  var ws = null;
  var connectPromise = null;
  var listeners = {};

  var state = {
    connected: false,
    roomCode: null,
    playerIdx: -1,
    roomState: null,
    currentWord: null,
    lastResult: null
  };

  function buildLetterRack() {
    return QWERTY_ROWS.map(function (row) {
      return row.slice();
    });
  }

  function emit(eventName, payload) {
    var list = listeners[eventName];
    if (Array.isArray(list) && list.length > 0) {
      var snapshot = list.slice();
      for (var i = 0; i < snapshot.length; i++) {
        try {
          snapshot[i](payload, getSnapshot());
        } catch (err) {
          // Never let UI/audio listener errors break network state handling
        }
      }
    }

    if (eventName !== 'state' && Array.isArray(listeners.state) && listeners.state.length > 0) {
      var stateListeners = listeners.state.slice();
      var snap = getSnapshot();
      for (var j = 0; j < stateListeners.length; j++) {
        try {
          stateListeners[j](snap, eventName, payload);
        } catch (err2) {
          // Ignore listener errors
        }
      }
    }
  }

  function on(eventName, handler) {
    if (typeof eventName !== 'string' || typeof handler !== 'function') {
      return function () {};
    }
    if (!listeners[eventName]) {
      listeners[eventName] = [];
    }
    listeners[eventName].push(handler);
    return function () {
      off(eventName, handler);
    };
  }

  function off(eventName, handler) {
    var list = listeners[eventName];
    if (!Array.isArray(list)) return;
    listeners[eventName] = list.filter(function (fn) {
      return fn !== handler;
    });
  }

  function getSnapshot() {
    return {
      connected: state.connected,
      roomCode: state.roomCode,
      playerIdx: state.playerIdx,
      roomState: state.roomState,
      currentWord: state.currentWord,
      lastResult: state.lastResult
    };
  }

  function getWebSocketUrl() {
    if (typeof root.location === 'undefined' || !root.location) {
      return null;
    }
    var proto = root.location.protocol;
    if (proto === 'file:' || !root.location.host) {
      return null;
    }
    var wsProto = proto === 'https:' ? 'wss://' : 'ws://';
    return wsProto + root.location.host + '/ws';
  }

  function createWordState(msg) {
    var blankIndices = Array.isArray(msg.blankIndices) ? msg.blankIndices.slice() : [];
    var revealedIndices = Array.isArray(msg.revealedIndices) ? msg.revealedIndices.slice() : [];
    var pattern = Array.isArray(msg.pattern) ? msg.pattern.slice() : [];

    return {
      roundSeq: msg.roundSeq || 0,
      wordId: msg.wordId || '',
      length: typeof msg.length === 'number' ? msg.length : pattern.length,
      pattern: pattern,
      blankIndices: blankIndices,
      revealedIndices: revealedIndices,
      privateReveals: {},
      lockedBlanks: {},
      keyStates: {},
      typedLetters: new Array(blankIndices.length).fill(null),
      letterRack: buildLetterRack(),
      hint: msg.hint || '',
      category: msg.category || 'All',
      tier: msg.tier || 1,
      hasCrate: Boolean(msg.hasCrate),
      timeLimitMs: typeof msg.timeLimitMs === 'number' ? msg.timeLimitMs : 14000,
      remainingMs: typeof msg.remainingMs === 'number' ? msg.remainingMs : (msg.timeLimitMs || 14000),
      wrongCooldownMs: 0
    };
  }

  function isSlotRevealed(cw, blankPos) {
    if (!cw) return false;
    var wordIdx = cw.blankIndices[blankPos];
    if (cw.revealedIndices.indexOf(wordIdx) !== -1) return true;
    if (cw.privateReveals && cw.privateReveals[wordIdx]) return true;
    return false;
  }

  function isSlotLocked(cw, blankPos) {
    if (!cw) return false;
    var wordIdx = cw.blankIndices[blankPos];
    return Boolean(cw.lockedBlanks && cw.lockedBlanks[wordIdx]);
  }

  function getSlotDisplayLetter(cw, blankPos) {
    if (!cw) return null;
    var wordIdx = cw.blankIndices[blankPos];
    if (cw.pattern && cw.pattern[wordIdx]) {
      return cw.pattern[wordIdx];
    }
    if (cw.privateReveals && cw.privateReveals[wordIdx]) {
      return cw.privateReveals[wordIdx];
    }
    if (cw.lockedBlanks && cw.lockedBlanks[wordIdx]) {
      return cw.lockedBlanks[wordIdx];
    }
    return cw.typedLetters[blankPos] || null;
  }

  function handleServerMessage(msg) {
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'ROOM_CREATED':
        state.roomCode = msg.code || (msg.roomState && msg.roomState.code) || null;
        state.playerIdx = typeof msg.playerIdx === 'number' ? msg.playerIdx : 0;
        state.roomState = msg.roomState || null;
        state.currentWord = null;
        state.lastResult = null;
        emit('room_created', msg);
        break;

      case 'ROOM_JOINED':
        state.roomCode = msg.code || (msg.roomState && msg.roomState.code) || null;
        state.playerIdx = typeof msg.playerIdx === 'number' ? msg.playerIdx : 1;
        state.roomState = msg.roomState || null;
        state.currentWord = null;
        state.lastResult = null;
        emit('room_joined', msg);
        break;

      case 'ROOM_UPDATE':
        if (msg.roomState) {
          state.roomState = msg.roomState;
          if (msg.roomState.code) {
            state.roomCode = msg.roomState.code;
          }
        }
        emit('room_update', msg);
        break;

      case 'OPPONENT_LEFT':
        state.playerIdx = 0;
        state.roomState = msg.roomState || null;
        state.currentWord = null;
        emit('opponent_left', msg);
        break;

      case 'COUNTDOWN':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.currentWord = null;
        emit('countdown', msg);
        break;

      case 'WORD_ACTIVE':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.currentWord = createWordState(msg);
        emit('word_active', msg);
        break;

      case 'SUDDEN_REVEAL':
        if (state.currentWord) {
          if (Array.isArray(msg.pattern)) {
            state.currentWord.pattern = msg.pattern.slice();
          } else if (typeof msg.index === 'number' && msg.letter) {
            state.currentWord.pattern[msg.index] = msg.letter;
          }
          if (Array.isArray(msg.revealedIndices)) {
            state.currentWord.revealedIndices = msg.revealedIndices.slice();
          } else if (typeof msg.index === 'number' && state.currentWord.revealedIndices.indexOf(msg.index) === -1) {
            state.currentWord.revealedIndices.push(msg.index);
          }
          if (typeof msg.remainingMs === 'number') {
            state.currentWord.remainingMs = msg.remainingMs;
          }
          if (typeof msg.addedMs === 'number') {
            state.currentWord.timeLimitMs = msg.addedMs;
          }
        }
        emit('sudden_reveal', msg);
        break;

      case 'REVEAL_LETTER':
        if (state.currentWord && typeof msg.index === 'number' && msg.letter) {
          state.currentWord.privateReveals[msg.index] = String(msg.letter).toUpperCase();
        }
        emit('reveal_letter', msg);
        break;

      case 'GUESS_WRONG': {
        var wrongPayload = msg;
        if (state.currentWord) {
          var cw = state.currentWord;
          cw.wrongCooldownMs = typeof msg.cooldownMs === 'number' ? msg.cooldownMs : 500;
          var evalList = Array.isArray(msg.evaluation) ? msg.evaluation : [];
          var priority = { absent: 1, present: 2, correct: 3 };
          for (var e = 0; e < evalList.length; e++) {
            var item = evalList[e];
            if (!item || !item.letter || !item.status) continue;
            var ltr = String(item.letter).toUpperCase();
            var prev = cw.keyStates[ltr];
            if (!prev || (priority[item.status] || 0) > (priority[prev] || 0)) {
              cw.keyStates[ltr] = item.status;
            }
          }
          if (msg.lockedCorrect && typeof msg.lockedCorrect === 'object') {
            var lockedKeys = Object.keys(msg.lockedCorrect);
            for (var lk = 0; lk < lockedKeys.length; lk++) {
              var k = lockedKeys[lk];
              if (msg.lockedCorrect[k]) {
                cw.lockedBlanks[k] = String(msg.lockedCorrect[k]).toUpperCase();
              }
            }
          }
          for (var bi = 0; bi < cw.blankIndices.length; bi++) {
            var wIdx = cw.blankIndices[bi];
            if (cw.lockedBlanks[wIdx]) {
              cw.typedLetters[bi] = cw.lockedBlanks[wIdx];
            } else {
              cw.typedLetters[bi] = null;
            }
          }
          wrongPayload = Object.assign({}, msg, {
            evaluation: evalList,
            keyStates: cw.keyStates,
            lockedBlanks: cw.lockedBlanks
          });
        }
        emit('guess_wrong', wrongPayload);
        break;
      }

      case 'IMPACT_HIT':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.lastResult = Object.assign({ kind: 'IMPACT_HIT' }, msg);
        emit('impact_hit', msg);
        break;

      case 'IMPACT_BLOCKED':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.lastResult = Object.assign({ kind: 'IMPACT_BLOCKED' }, msg);
        emit('impact_blocked', msg);
        break;

      case 'WORD_EXPIRED':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.lastResult = Object.assign({ kind: 'WORD_EXPIRED' }, msg);
        emit('word_expired', msg);
        break;

      case 'POWERUP_USED':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        emit('powerup_used', msg);
        break;

      case 'SET_END':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.lastResult = Object.assign({ kind: 'SET_END' }, msg);
        emit('set_end', msg);
        break;

      case 'MATCH_END':
        if (msg.roomState) {
          state.roomState = msg.roomState;
        }
        state.lastResult = Object.assign({ kind: 'MATCH_END' }, msg);
        emit('match_end', msg);
        break;

      case 'ERROR':
        emit('error', msg);
        break;

      case 'PONG':
        emit('pong', msg);
        break;

      default:
        emit('message', msg);
        break;
    }
  }

  function connect() {
    if (ws && ws.readyState === 1 && state.connected) {
      return Promise.resolve(true);
    }
    if (connectPromise) {
      return connectPromise;
    }

    var url = getWebSocketUrl();
    if (!url) {
      var fileErr = {
        code: 'FILE_PROTOCOL',
        message: 'Online 1v1 requires running the server over HTTP/HTTPS (cannot connect from file://).'
      };
      emit('error', fileErr);
      return Promise.reject(new Error(fileErr.message));
    }

    if (typeof root.WebSocket !== 'function') {
      var noWsErr = {
        code: 'NO_WEBSOCKET',
        message: 'WebSocket is not supported in this browser.'
      };
      emit('error', noWsErr);
      return Promise.reject(new Error(noWsErr.message));
    }

    connectPromise = new Promise(function (resolve, reject) {
      var settled = false;
      var socket;
      try {
        socket = new root.WebSocket(url);
      } catch (err) {
        connectPromise = null;
        var initErr = { code: 'WS_INIT_FAILED', message: err && err.message ? err.message : 'Failed to open WebSocket.' };
        emit('error', initErr);
        reject(err);
        return;
      }

      ws = socket;

      socket.addEventListener('open', function () {
        state.connected = true;
        connectPromise = null;
        if (!settled) {
          settled = true;
          emit('connected', { url: url });
          resolve(true);
        }
      });

      socket.addEventListener('message', function (ev) {
        var parsed;
        try {
          parsed = JSON.parse(ev.data);
        } catch (err) {
          return;
        }
        handleServerMessage(parsed);
      });

      socket.addEventListener('close', function (ev) {
        var wasConnected = state.connected;
        state.connected = false;
        if (ws === socket) {
          ws = null;
        }
        connectPromise = null;
        if (!settled) {
          settled = true;
          var closeErr = { code: 'WS_CLOSED', message: 'Unable to connect to game server.' };
          emit('error', closeErr);
          reject(new Error(closeErr.message));
        } else if (wasConnected) {
          emit('disconnected', { code: ev ? ev.code : 1000, reason: ev ? ev.reason : '' });
        }
      });

      socket.addEventListener('error', function () {
        if (!settled) {
          settled = true;
          connectPromise = null;
          var wsErr = { code: 'WS_ERROR', message: 'WebSocket connection error.' };
          emit('error', wsErr);
          reject(new Error(wsErr.message));
        }
      });
    });

    return connectPromise;
  }

  function sendRaw(type, payload) {
    if (!ws || ws.readyState !== 1) {
      return false;
    }
    try {
      var body = Object.assign({ type: type }, payload || {});
      ws.send(JSON.stringify(body));
      return true;
    } catch (err) {
      return false;
    }
  }

  function ensureAndSend(type, payload) {
    if (ws && ws.readyState === 1) {
      sendRaw(type, payload);
      return Promise.resolve(true);
    }
    return connect().then(function () {
      return sendRaw(type, payload);
    });
  }

  function createRoom(opts) {
    var o = opts || {};
    return ensureAndSend('CREATE_ROOM', {
      name: o.name,
      skin: o.skin,
      throwable: o.throwable,
      heartStyle: o.heartStyle,
      title: o.title,
      bestOf: o.bestOf,
      category: o.category,
      arena: o.arena,
      ready: Boolean(o.ready)
    });
  }

  function joinRoom(code, opts) {
    var o = opts || {};
    var cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    return ensureAndSend('JOIN_ROOM', {
      code: cleanCode,
      name: o.name,
      skin: o.skin,
      throwable: o.throwable,
      heartStyle: o.heartStyle,
      title: o.title,
      ready: Boolean(o.ready)
    });
  }

  function updateLoadout(opts) {
    var o = opts || {};
    return sendRaw('UPDATE_LOADOUT', o);
  }

  function startMatch() {
    return sendRaw('START_MATCH', {});
  }

  function buildGuessString() {
    var cw = state.currentWord;
    if (!cw) return '';
    var out = [];
    for (var i = 0; i < cw.blankIndices.length; i++) {
      var ch = getSlotDisplayLetter(cw, i);
      if (!ch) {
        return '';
      }
      out.push(ch);
    }
    return out.join('');
  }

  function submitGuess(guessStr) {
    var guess = typeof guessStr === 'string'
      ? guessStr.replace(/\s+/g, '').toUpperCase()
      : buildGuessString();
    if (!guess) {
      return false;
    }
    return sendRaw('SUBMIT_GUESS', { guess: guess });
  }

  function usePowerUp(slotIdx) {
    return sendRaw('USE_POWERUP', { slotIdx: Number(slotIdx) });
  }

  function sendRematchCategory(category) {
    return sendRaw('REMATCH_CATEGORY', { category: category });
  }

  function disconnect() {
    connectPromise = null;
    if (ws) {
      try {
        ws.close();
      } catch (err) {
        // Ignore close errors
      }
      ws = null;
    }
    state.connected = false;
    state.roomCode = null;
    state.playerIdx = -1;
    state.roomState = null;
    state.currentWord = null;
    state.lastResult = null;
    emit('disconnected', { manual: true });
  }

  function typeLetter(letter) {
    var cw = state.currentWord;
    if (!cw) return { accepted: false, reason: 'no_word' };
    if (cw.wrongCooldownMs > 0) return { accepted: false, reason: 'cooldown' };
    var ch = String(letter || '').trim().toUpperCase();
    if (ch.length !== 1 || ch < 'A' || ch > 'Z') {
      return { accepted: false, reason: 'invalid_letter' };
    }
    for (var i = 0; i < cw.blankIndices.length; i++) {
      if (!isSlotRevealed(cw, i) && !isSlotLocked(cw, i) && !cw.typedLetters[i]) {
        cw.typedLetters[i] = ch;
        emit('typed_changed', { slotPos: i, letter: ch, typedLetters: cw.typedLetters.slice() });
        return { accepted: true, slotPos: i, letter: ch, complete: isWordComplete() };
      }
    }
    return { accepted: false, reason: 'all_filled' };
  }

  function backspaceLetter() {
    var cw = state.currentWord;
    if (!cw) return { accepted: false, reason: 'no_word' };
    for (var i = cw.blankIndices.length - 1; i >= 0; i--) {
      if (!isSlotRevealed(cw, i) && !isSlotLocked(cw, i) && cw.typedLetters[i]) {
        cw.typedLetters[i] = null;
        emit('typed_changed', { slotPos: i, letter: null, typedLetters: cw.typedLetters.slice() });
        return { accepted: true, slotPos: i };
      }
    }
    return { accepted: false, reason: 'empty' };
  }

  function clearTyped() {
    var cw = state.currentWord;
    if (!cw) return;
    cw.typedLetters = cw.blankIndices.map(function (wordIdx) {
      return (cw.lockedBlanks && cw.lockedBlanks[wordIdx]) ? cw.lockedBlanks[wordIdx] : null;
    });
    emit('typed_changed', { slotPos: -1, letter: null, typedLetters: cw.typedLetters.slice() });
  }

  function isWordComplete() {
    var cw = state.currentWord;
    if (!cw) return false;
    for (var i = 0; i < cw.blankIndices.length; i++) {
      if (!getSlotDisplayLetter(cw, i)) {
        return false;
      }
    }
    return true;
  }

  function tick(dtMs) {
    if (typeof dtMs !== 'number' || !Number.isFinite(dtMs) || dtMs <= 0) return;
    var cw = state.currentWord;
    if (!cw) return;
    if (cw.remainingMs > 0) {
      cw.remainingMs = Math.max(0, cw.remainingMs - dtMs);
    }
    if (cw.wrongCooldownMs > 0) {
      cw.wrongCooldownMs = Math.max(0, cw.wrongCooldownMs - dtMs);
    }
  }

  function isOnline() {
    return Boolean(state.connected && state.roomCode);
  }

  function isConnected() {
    return state.connected;
  }

  function getRoomCode() {
    return state.roomCode;
  }

  function getRoomState() {
    return state.roomState;
  }

  function getPlayerIdx() {
    return state.playerIdx;
  }

  function getCurrentWord() {
    return state.currentWord;
  }

  function getLastResult() {
    return state.lastResult;
  }

  root.WSD.Net = {
    QWERTY_ROWS: QWERTY_ROWS,
    buildLetterRack: buildLetterRack,
    connect: connect,
    disconnect: disconnect,
    createRoom: createRoom,
    joinRoom: joinRoom,
    updateLoadout: updateLoadout,
    startMatch: startMatch,
    submitGuess: submitGuess,
    usePowerUp: usePowerUp,
    sendRematchCategory: sendRematchCategory,
    typeLetter: typeLetter,
    backspaceLetter: backspaceLetter,
    clearTyped: clearTyped,
    isWordComplete: isWordComplete,
    buildGuessString: buildGuessString,
    tick: tick,
    isOnline: isOnline,
    isConnected: isConnected,
    getRoomCode: getRoomCode,
    getRoomState: getRoomState,
    getPlayerIdx: getPlayerIdx,
    getCurrentWord: getCurrentWord,
    getLastResult: getLastResult,
    on: on,
    off: off
  };
})(typeof window !== 'undefined' ? window : globalThis);
