'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const ROOT_DIR = __dirname;
const WORDS_PATH = path.join(ROOT_DIR, 'data', 'words.json');

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LEN = 4;

const MAX_HEARTS = 5;
const MAX_POWERUPS = 3;
const COUNTDOWN_MS = 2400;
const SET_END_MS = 1800;
const IMPACT_RESOLVE_MS = 650;
const SUDDEN_REVEAL_BONUS_MS = 5000;
const FREEZE_DURATION_MS = 3000;
const WRONG_COOLDOWN_MS = 500;
const CRATE_CHANCE = 0.30;
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 1000;

const TIER_TIMES_MS = {
  1: 14000,
  2: 11000,
  3: 9000
};

const POWERUP_IDS = [
  'double_throw',
  'shield',
  'freeze',
  'reveal',
  'heal'
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

// Load words database at startup
let WORDS_DATA = { categories: [], words: [] };
try {
  const raw = fs.readFileSync(WORDS_PATH, 'utf8');
  WORDS_DATA = JSON.parse(raw);
  console.log(`[Words] Loaded ${WORDS_DATA.words.length} words across ${WORDS_DATA.categories.length} categories.`);
} catch (err) {
  console.error('[Words] Failed to load data/words.json:', err.message);
  process.exit(1);
}

const rooms = new Map();

// ---------- Helpers ----------

const VALID_ARENAS = new Set(['playground', 'volcano', 'space', 'candy']);

function sanitizeArena(val, fallback = 'playground') {
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    if (VALID_ARENAS.has(trimmed)) return trimmed;
    if (trimmed === 'sunny_park') return 'playground';
    if (trimmed === 'volcano_dojo') return 'volcano';
    if (trimmed === 'space_deck') return 'space';
    if (trimmed === 'candy_castle') return 'candy';
  }
  return fallback;
}

function evaluateWordleGuess(wordStr, blankIndices, guessStr) {
  const evaluation = [];
  const lockedCorrect = {};
  const remainingCounts = {};
  const statuses = new Array(blankIndices.length);

  for (let i = 0; i < blankIndices.length; i++) {
    const guessChar = guessStr[i] || '';
    const targetChar = wordStr[blankIndices[i]] || '';
    if (guessChar && guessChar === targetChar) {
      statuses[i] = 'correct';
      lockedCorrect[blankIndices[i]] = guessChar;
    } else if (targetChar) {
      remainingCounts[targetChar] = (remainingCounts[targetChar] || 0) + 1;
    }
  }

  for (let i = 0; i < blankIndices.length; i++) {
    const guessChar = guessStr[i] || '';
    if (statuses[i] !== 'correct') {
      if (guessChar && remainingCounts[guessChar] > 0) {
        statuses[i] = 'present';
        remainingCounts[guessChar] -= 1;
      } else {
        statuses[i] = 'absent';
      }
    }
    evaluation.push({
      index: blankIndices[i],
      letter: guessChar,
      status: statuses[i]
    });
  }

  return { evaluation, lockedCorrect };
}

function sanitizeString(val, fallback, maxLen) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function generateRoomCode() {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LEN; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  throw new Error('Unable to generate unique room code');
}

function randomPowerup() {
  return POWERUP_IDS[Math.floor(Math.random() * POWERUP_IDS.length)];
}

function pickRematchCategories() {
  const pool = [...WORDS_DATA.categories];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [...pool.slice(0, 3), 'All'];
}

function send(ws, type, payload = {}) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify({ type, ...payload }));
  } catch (err) {
    console.error('[WS] Send error:', err.message);
  }
}

function broadcast(room, type, payload = {}) {
  for (const p of room.players) {
    if (p && p.ws) {
      send(p.ws, type, payload);
    }
  }
}

function clearRoomTimers(room) {
  if (room.roundTimer) {
    clearTimeout(room.roundTimer);
    room.roundTimer = null;
  }
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
}

function createPlayer(ws, playerIdx, data = {}) {
  return {
    ws,
    playerIdx,
    name: sanitizeString(data.name, `Player ${playerIdx + 1}`, 14),
    skin: sanitizeString(data.skin, playerIdx === 0 ? 'robo_wiz' : 'knight_bot', 32),
    throwable: sanitizeString(data.throwable, 'tomato', 32),
    heartStyle: sanitizeString(data.heartStyle, 'classic', 32),
    title: sanitizeString(data.title, 'Challenger', 32),
    ready: Boolean(data.ready),
    hearts: MAX_HEARTS,
    setsWon: 0,
    streak: 0,
    powerups: [],
    doubleThrowActive: false,
    shieldActive: false,
    freezeUntil: 0,
    lastWrongAt: 0,
    privateReveals: new Set()
  };
}

function serializePlayer(p) {
  return {
    playerIdx: p.playerIdx,
    name: p.name,
    skin: p.skin,
    throwable: p.throwable,
    heartStyle: p.heartStyle,
    title: p.title,
    ready: p.ready,
    hearts: p.hearts,
    setsWon: p.setsWon,
    streak: p.streak,
    powerups: [...p.powerups],
    doubleThrowActive: p.doubleThrowActive,
    shieldActive: p.shieldActive,
    freezeUntil: p.freezeUntil,
    connected: Boolean(p.ws && p.ws.readyState === WebSocket.OPEN)
  };
}

function serializeRoom(room) {
  return {
    code: room.code,
    phase: room.phase,
    bestOf: room.bestOf,
    setsToWin: room.setsToWin,
    currentSet: room.currentSet,
    category: room.category,
    arena: room.arena,
    players: room.players.map(serializePlayer),
    lastWinnerIdx: room.lastWinnerIdx,
    lastLoserIdx: room.lastLoserIdx
  };
}

function buildWordPattern(wordObj, revealedSet) {
  const chars = wordObj.word.split('');
  const blankSet = new Set(wordObj.blankIndices);
  return chars.map((ch, idx) => {
    if (!blankSet.has(idx) || revealedSet.has(idx)) {
      return ch;
    }
    return null;
  });
}

function drawNextWord(room) {
  const p0Hearts = room.players[0] ? room.players[0].hearts : MAX_HEARTS;
  const p1Hearts = room.players[1] ? room.players[1].hearts : MAX_HEARTS;
  const minHearts = Math.min(p0Hearts, p1Hearts);
  const tier = minHearts >= 4 ? 1 : (minHearts >= 2 ? 2 : 3);
  const timeLimitMs = TIER_TIMES_MS[tier];

  const catFilter = (w) => !room.category || room.category === 'All' || w.category === room.category;

  let candidates = WORDS_DATA.words.filter(
    (w) => catFilter(w) && w.tier === tier && !room.usedWordIds.has(w.id)
  );
  if (candidates.length === 0) {
    candidates = WORDS_DATA.words.filter((w) => catFilter(w) && !room.usedWordIds.has(w.id));
  }
  if (candidates.length === 0) {
    room.usedWordIds.clear();
    candidates = WORDS_DATA.words.filter((w) => catFilter(w) && w.tier === tier);
  }
  if (candidates.length === 0) {
    candidates = WORDS_DATA.words;
  }

  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  room.usedWordIds.add(picked.id);

  const sortedBlanks = [...picked.blankIndices].sort((a, b) => a - b);
  const hasCrate = picked.word.length >= 3 && Math.random() < CRATE_CHANCE;

  room.currentWord = {
    id: picked.id,
    word: picked.word.toUpperCase(),
    category: picked.category,
    tier,
    hint: picked.hint,
    blankIndices: sortedBlanks,
    revealedIndices: new Set(),
    suddenRevealUsed: false,
    hasCrate,
    timeLimitMs,
    startedAt: 0,
    expiresAt: 0
  };

  for (const p of room.players) {
    p.privateReveals.clear();
  }

  return room.currentWord;
}

// ---------- Game Loop & Transitions ----------

function resetPlayersForSet(room) {
  for (const p of room.players) {
    p.hearts = MAX_HEARTS;
    p.streak = 0;
    p.doubleThrowActive = false;
    p.shieldActive = false;
    p.freezeUntil = 0;
    p.privateReveals.clear();
  }
}

function resetPlayersForMatch(room) {
  room.currentSet = 1;
  room.usedWordIds.clear();
  room.lastWinnerIdx = null;
  room.lastLoserIdx = null;
  for (const p of room.players) {
    p.hearts = MAX_HEARTS;
    p.setsWon = 0;
    p.streak = 0;
    p.powerups = [];
    p.doubleThrowActive = false;
    p.shieldActive = false;
    p.freezeUntil = 0;
    p.privateReveals.clear();
  }
}

function startCountdown(room) {
  if (room.players.length < 2) return;
  clearRoomTimers(room);
  room.phase = 'COUNTDOWN';
  room.lastActivity = Date.now();

  broadcast(room, 'COUNTDOWN', {
    countdownMs: COUNTDOWN_MS,
    currentSet: room.currentSet,
    roomState: serializeRoom(room)
  });

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    if (!rooms.has(room.code) || room.players.length < 2) return;
    startWordRound(room);
  }, COUNTDOWN_MS);
}

function startWordRound(room) {
  if (room.players.length < 2) return;
  clearRoomTimers(room);
  room.phase = 'WORD_ACTIVE';
  room.lastActivity = Date.now();
  room.roundSeq += 1;

  const cw = drawNextWord(room);
  const now = Date.now();
  cw.startedAt = now;
  cw.expiresAt = now + cw.timeLimitMs;

  broadcast(room, 'WORD_ACTIVE', {
    roundSeq: room.roundSeq,
    wordId: cw.id,
    length: cw.word.length,
    pattern: buildWordPattern(cw, cw.revealedIndices),
    blankIndices: cw.blankIndices,
    revealedIndices: [...cw.revealedIndices],
    hint: cw.hint,
    category: cw.category,
    tier: cw.tier,
    hasCrate: cw.hasCrate,
    timeLimitMs: cw.timeLimitMs,
    remainingMs: cw.timeLimitMs,
    roomState: serializeRoom(room)
  });

  room.roundTimer = setTimeout(() => handleRoundTimeout(room, room.roundSeq), cw.timeLimitMs);
}

function handleRoundTimeout(room, roundSeq) {
  if (!rooms.has(room.code)) return;
  if (room.phase !== 'WORD_ACTIVE' || room.roundSeq !== roundSeq || !room.currentWord) return;

  const cw = room.currentWord;
  const unrevealed = cw.blankIndices.filter((idx) => !cw.revealedIndices.has(idx));

  // Sudden Reveal: first timeout with > 1 unrevealed blanks reveals 1 letter + adds 5s
  if (!cw.suddenRevealUsed && unrevealed.length > 1) {
    cw.suddenRevealUsed = true;
    const revealIdx = unrevealed[Math.floor(Math.random() * unrevealed.length)];
    cw.revealedIndices.add(revealIdx);
    cw.expiresAt = Date.now() + SUDDEN_REVEAL_BONUS_MS;

    broadcast(room, 'SUDDEN_REVEAL', {
      roundSeq: room.roundSeq,
      index: revealIdx,
      letter: cw.word[revealIdx],
      addedMs: SUDDEN_REVEAL_BONUS_MS,
      remainingMs: SUDDEN_REVEAL_BONUS_MS,
      pattern: buildWordPattern(cw, cw.revealedIndices),
      revealedIndices: [...cw.revealedIndices]
    });

    room.roundTimer = setTimeout(
      () => handleRoundTimeout(room, roundSeq),
      SUDDEN_REVEAL_BONUS_MS
    );
    return;
  }

  // Second expiry (or <= 1 unrevealed blanks): advance to fresh word
  room.phase = 'IMPACT_RESOLVE';
  broadcast(room, 'WORD_EXPIRED', {
    roundSeq: room.roundSeq,
    word: cw.word,
    roomState: serializeRoom(room)
  });

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    if (!rooms.has(room.code) || room.players.length < 2) return;
    startWordRound(room);
  }, IMPACT_RESOLVE_MS);
}

function grantPowerupsOnHit(attacker, hasCrate) {
  const granted = [];
  if (attacker.streak > 0 && attacker.streak % 2 === 0 && attacker.powerups.length < MAX_POWERUPS) {
    const p = randomPowerup();
    attacker.powerups.push(p);
    granted.push({ reason: 'streak', powerup: p });
  }
  if (hasCrate && attacker.powerups.length < MAX_POWERUPS) {
    const p = randomPowerup();
    attacker.powerups.push(p);
    granted.push({ reason: 'crate', powerup: p });
  }
  return granted;
}

// ---------- Message Handlers ----------

function handleCreateRoom(ws, msg) {
  if (ws.roomCode) {
    leaveCurrentRoom(ws);
  }
  const code = generateRoomCode();
  const bestOf = msg.bestOf === 5 ? 5 : 3;
  const category =
    typeof msg.category === 'string' &&
    (msg.category === 'All' || WORDS_DATA.categories.includes(msg.category))
      ? msg.category
      : 'All';
  const arena = sanitizeArena(msg.arena, 'playground');

  const player0 = createPlayer(ws, 0, msg);
  const room = {
    code,
    phase: 'LOBBY',
    bestOf,
    setsToWin: bestOf === 5 ? 3 : 2,
    currentSet: 1,
    category,
    arena,
    players: [player0],
    usedWordIds: new Set(),
    currentWord: null,
    roundSeq: 0,
    roundTimer: null,
    phaseTimer: null,
    lastWinnerIdx: null,
    lastLoserIdx: null,
    lastActivity: Date.now()
  };

  rooms.set(code, room);
  ws.roomCode = code;
  ws.playerIdx = 0;

  send(ws, 'ROOM_CREATED', {
    code,
    playerIdx: 0,
    roomState: serializeRoom(room)
  });
}

function handleJoinRoom(ws, msg) {
  const code = sanitizeString(msg.code, '', 8).toUpperCase();
  const room = rooms.get(code);

  if (!room) {
    send(ws, 'ERROR', { code: 'ROOM_NOT_FOUND', message: 'Room not found.' });
    return;
  }
  if (room.players.length >= 2) {
    send(ws, 'ERROR', { code: 'ROOM_FULL', message: 'Room is full.' });
    return;
  }
  if (room.phase !== 'LOBBY') {
    send(ws, 'ERROR', { code: 'MATCH_IN_PROGRESS', message: 'Match already in progress.' });
    return;
  }

  if (ws.roomCode) {
    leaveCurrentRoom(ws);
  }

  const player1 = createPlayer(ws, 1, msg);
  room.players.push(player1);
  room.lastActivity = Date.now();
  ws.roomCode = code;
  ws.playerIdx = 1;

  const roomState = serializeRoom(room);
  send(ws, 'ROOM_JOINED', {
    code,
    playerIdx: 1,
    roomState
  });
  broadcast(room, 'ROOM_UPDATE', { roomState });
}

function handleUpdateLoadout(ws, msg) {
  const room = rooms.get(ws.roomCode);
  if (!room || room.phase !== 'LOBBY') return;
  const player = room.players[ws.playerIdx];
  if (!player) return;

  room.lastActivity = Date.now();
  if (msg.name !== undefined) player.name = sanitizeString(msg.name, player.name, 14);
  if (msg.skin !== undefined) player.skin = sanitizeString(msg.skin, player.skin, 32);
  if (msg.throwable !== undefined) player.throwable = sanitizeString(msg.throwable, player.throwable, 32);
  if (msg.heartStyle !== undefined) player.heartStyle = sanitizeString(msg.heartStyle, player.heartStyle, 32);
  if (msg.title !== undefined) player.title = sanitizeString(msg.title, player.title, 32);
  if (typeof msg.ready === 'boolean') player.ready = msg.ready;

  // Host-only match settings
  if (ws.playerIdx === 0) {
    if (msg.bestOf === 3 || msg.bestOf === 5) {
      room.bestOf = msg.bestOf;
      room.setsToWin = msg.bestOf === 5 ? 3 : 2;
    }
    if (
      typeof msg.category === 'string' &&
      (msg.category === 'All' || WORDS_DATA.categories.includes(msg.category))
    ) {
      room.category = msg.category;
    }
    if (msg.arena !== undefined) {
      room.arena = sanitizeArena(msg.arena, room.arena);
    }
  }

  broadcast(room, 'ROOM_UPDATE', { roomState: serializeRoom(room) });

  // Auto-start when both players are ready
  if (room.players.length === 2 && room.players[0].ready && room.players[1].ready) {
    resetPlayersForMatch(room);
    startCountdown(room);
  }
}

function handleStartMatch(ws) {
  const room = rooms.get(ws.roomCode);
  if (!room || room.phase !== 'LOBBY') return;
  if (ws.playerIdx !== 0) {
    send(ws, 'ERROR', { code: 'NOT_HOST', message: 'Only the host can start the match.' });
    return;
  }
  if (room.players.length < 2) {
    send(ws, 'ERROR', { code: 'NEED_OPPONENT', message: 'Waiting for opponent to join.' });
    return;
  }

  resetPlayersForMatch(room);
  startCountdown(room);
}

function handleSubmitGuess(ws, msg) {
  const room = rooms.get(ws.roomCode);
  if (!room || room.phase !== 'WORD_ACTIVE' || !room.currentWord) return;

  const attackerIdx = ws.playerIdx;
  const attacker = room.players[attackerIdx];
  const defenderIdx = attackerIdx === 0 ? 1 : 0;
  const defender = room.players[defenderIdx];
  if (!attacker || !defender) return;

  const now = Date.now();
  room.lastActivity = now;

  // Reject if frozen or in brief wrong-guess cooldown
  if (attacker.freezeUntil > now) return;
  if (now - attacker.lastWrongAt < WRONG_COOLDOWN_MS) return;

  const cw = room.currentWord;
  let guessStr = '';
  if (Array.isArray(msg.guess)) {
    guessStr = msg.guess.map((c) => String(c || '').trim().toUpperCase()).join('');
  } else if (typeof msg.guess === 'string') {
    guessStr = msg.guess.replace(/\s+/g, '').toUpperCase();
  }

  const expected = cw.blankIndices.map((idx) => cw.word[idx]).join('');

  if (guessStr !== expected) {
    const { evaluation, lockedCorrect } = evaluateWordleGuess(cw.word, cw.blankIndices, guessStr);
    attacker.lastWrongAt = now;
    send(ws, 'GUESS_WRONG', {
      playerIdx: attackerIdx,
      cooldownMs: WRONG_COOLDOWN_MS,
      evaluation,
      lockedCorrect
    });
    return;
  }

  // Correct guess! Cancel round timer immediately
  clearRoomTimers(room);
  room.phase = 'IMPACT_RESOLVE';

  const usedDouble = attacker.doubleThrowActive;
  attacker.doubleThrowActive = false;
  const damage = usedDouble ? 2 : 1;

  attacker.streak += 1;
  defender.streak = 0;

  const grantedPowerups = grantPowerupsOnHit(attacker, cw.hasCrate);

  if (defender.shieldActive) {
    defender.shieldActive = false;
    broadcast(room, 'IMPACT_BLOCKED', {
      attackerIdx,
      defenderIdx,
      word: cw.word,
      grantedPowerups,
      roomState: serializeRoom(room)
    });

    room.phaseTimer = setTimeout(() => {
      room.phaseTimer = null;
      if (!rooms.has(room.code) || room.players.length < 2) return;
      startWordRound(room);
    }, IMPACT_RESOLVE_MS);
    return;
  }

  defender.hearts = Math.max(0, defender.hearts - damage);

  broadcast(room, 'IMPACT_HIT', {
    attackerIdx,
    defenderIdx,
    damage,
    doubleThrow: usedDouble,
    word: cw.word,
    hearts: [room.players[0].hearts, room.players[1].hearts],
    grantedPowerups,
    roomState: serializeRoom(room)
  });

  if (defender.hearts <= 0) {
    attacker.setsWon += 1;
    const setsWon = [room.players[0].setsWon, room.players[1].setsWon];

    if (attacker.setsWon >= room.setsToWin) {
      room.phase = 'MATCH_END';
      room.lastWinnerIdx = attackerIdx;
      room.lastLoserIdx = defenderIdx;
      broadcast(room, 'MATCH_END', {
        winnerIdx: attackerIdx,
        loserIdx: defenderIdx,
        setsWon,
        rematchCategories: pickRematchCategories(),
        roomState: serializeRoom(room)
      });
      return;
    }

    room.phase = 'SET_END';
    const finishedSet = room.currentSet;
    room.currentSet += 1;

    broadcast(room, 'SET_END', {
      winnerIdx: attackerIdx,
      setNumber: finishedSet,
      setsWon,
      roomState: serializeRoom(room)
    });

    room.phaseTimer = setTimeout(() => {
      room.phaseTimer = null;
      if (!rooms.has(room.code) || room.players.length < 2) return;
      resetPlayersForSet(room);
      startCountdown(room);
    }, SET_END_MS);
    return;
  }

  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    if (!rooms.has(room.code) || room.players.length < 2) return;
    startWordRound(room);
  }, IMPACT_RESOLVE_MS);
}

function handleUsePowerup(ws, msg) {
  const room = rooms.get(ws.roomCode);
  if (!room || room.phase !== 'WORD_ACTIVE' || !room.currentWord) return;

  const playerIdx = ws.playerIdx;
  const player = room.players[playerIdx];
  const opponentIdx = playerIdx === 0 ? 1 : 0;
  const opponent = room.players[opponentIdx];
  if (!player || !opponent) return;

  const slotIdx = Number(msg.slotIdx);
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= player.powerups.length) return;

  const powerup = player.powerups[slotIdx];
  if (powerup === 'heal' && player.hearts >= MAX_HEARTS) {
    send(ws, 'ERROR', { code: 'HEARTS_FULL', message: 'Hearts are already full.' });
    return;
  }

  room.lastActivity = Date.now();
  player.powerups.splice(slotIdx, 1);

  if (powerup === 'double_throw') {
    player.doubleThrowActive = true;
    broadcast(room, 'POWERUP_USED', {
      playerIdx,
      powerup,
      roomState: serializeRoom(room)
    });
  } else if (powerup === 'shield') {
    player.shieldActive = true;
    broadcast(room, 'POWERUP_USED', {
      playerIdx,
      powerup,
      roomState: serializeRoom(room)
    });
  } else if (powerup === 'freeze') {
    opponent.freezeUntil = Date.now() + FREEZE_DURATION_MS;
    broadcast(room, 'POWERUP_USED', {
      playerIdx,
      targetIdx: opponentIdx,
      powerup,
      durationMs: FREEZE_DURATION_MS,
      roomState: serializeRoom(room)
    });
  } else if (powerup === 'heal') {
    player.hearts = Math.min(MAX_HEARTS, player.hearts + 1);
    broadcast(room, 'POWERUP_USED', {
      playerIdx,
      powerup,
      hearts: [room.players[0].hearts, room.players[1].hearts],
      roomState: serializeRoom(room)
    });
  } else if (powerup === 'reveal') {
    const cw = room.currentWord;
    const candidates = cw.blankIndices.filter(
      (idx) => !cw.revealedIndices.has(idx) && !player.privateReveals.has(idx)
    );
    if (candidates.length > 0) {
      const revealIdx = candidates[Math.floor(Math.random() * candidates.length)];
      player.privateReveals.add(revealIdx);
      send(ws, 'REVEAL_LETTER', {
        index: revealIdx,
        letter: cw.word[revealIdx],
        slotIdx
      });
    }
    broadcast(room, 'POWERUP_USED', {
      playerIdx,
      powerup,
      roomState: serializeRoom(room)
    });
  }
}

function handleRematchCategory(ws, msg) {
  const room = rooms.get(ws.roomCode);
  if (!room || room.phase !== 'MATCH_END') return;
  if (room.players.length < 2) return;

  // Allow loser (or host if loserIdx unset) to pick rematch category
  const allowedIdx = room.lastLoserIdx !== null ? room.lastLoserIdx : 0;
  if (ws.playerIdx !== allowedIdx && ws.playerIdx !== 0) return;

  const category =
    typeof msg.category === 'string' &&
    (msg.category === 'All' || WORDS_DATA.categories.includes(msg.category))
      ? msg.category
      : 'All';

  room.category = category;
  room.lastActivity = Date.now();
  resetPlayersForMatch(room);
  broadcast(room, 'ROOM_UPDATE', { roomState: serializeRoom(room) });
  startCountdown(room);
}

function leaveCurrentRoom(ws) {
  const code = ws.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  ws.roomCode = null;
  if (!room) return;

  const leavingIdx = ws.playerIdx;
  const leavingPlayer = room.players[leavingIdx];
  clearRoomTimers(room);

  room.players = room.players.filter((p) => p.ws !== ws);
  if (room.players.length === 0) {
    rooms.delete(code);
    return;
  }

  // Remaining player becomes host (playerIdx 0) in lobby
  const remaining = room.players[0];
  remaining.playerIdx = 0;
  remaining.ws.playerIdx = 0;
  remaining.ready = false;
  room.phase = 'LOBBY';
  resetPlayersForMatch(room);

  send(remaining.ws, 'OPPONENT_LEFT', {
    playerIdx: leavingIdx,
    name: leavingPlayer ? leavingPlayer.name : 'Opponent',
    roomState: serializeRoom(room)
  });
}

// ---------- HTTP Static Server & Health ----------

const server = http.createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && rawUrl === '/health') {
    const body = JSON.stringify({ ok: true, rooms: rooms.size });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(body);
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(rawUrl);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (pathname === '/') {
    pathname = '/index.html';
  }

  const resolvedPath = path.resolve(ROOT_DIR, '.' + pathname);
  if (!resolvedPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const serveFile = (filePath) => {
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const headers = { 'Content-Type': mime };
      if (pathname.startsWith('/assets/')) {
        headers['Cache-Control'] = 'public, max-age=86400';
      } else {
        headers['Cache-Control'] = 'no-cache';
      }
      res.writeHead(200, headers);
      res.end(data);
    });
  };

  fs.stat(resolvedPath, (err, stats) => {
    if (!err && stats.isFile()) {
      serveFile(resolvedPath);
    } else {
      serveFile(path.join(ROOT_DIR, 'index.html'));
    }
  });
});

// ---------- WebSocket Server (/ws) ----------

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.roomCode = null;
  ws.playerIdx = -1;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      send(ws, 'ERROR', { code: 'BAD_JSON', message: 'Invalid JSON payload.' });
      return;
    }

    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'CREATE_ROOM':
        handleCreateRoom(ws, msg);
        break;
      case 'JOIN_ROOM':
        handleJoinRoom(ws, msg);
        break;
      case 'UPDATE_LOADOUT':
        handleUpdateLoadout(ws, msg);
        break;
      case 'START_MATCH':
        handleStartMatch(ws);
        break;
      case 'SUBMIT_GUESS':
        handleSubmitGuess(ws, msg);
        break;
      case 'USE_POWERUP':
        handleUsePowerup(ws, msg);
        break;
      case 'REMATCH_CATEGORY':
        handleRematchCategory(ws, msg);
        break;
      case 'PING':
        send(ws, 'PONG');
        break;
      default:
        send(ws, 'ERROR', { code: 'UNKNOWN_TYPE', message: `Unknown message type: ${msg.type}` });
    }
  });

  ws.on('close', () => {
    leaveCurrentRoom(ws);
  });

  ws.on('error', () => {
    leaveCurrentRoom(ws);
  });
});

// Stale room & dead socket cleanup
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const activePlayers = room.players.filter(
      (p) => p.ws && p.ws.readyState === WebSocket.OPEN
    );
    if (activePlayers.length === 0 || now - room.lastActivity > ROOM_IDLE_TTL_MS) {
      clearRoomTimers(room);
      rooms.delete(code);
    }
  }

  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, CLEANUP_INTERVAL_MS);

wss.on('close', () => {
  clearInterval(cleanupInterval);
});

server.listen(PORT, () => {
  console.log(`[Word Strike Duel] Server listening on http://localhost:${PORT}`);
});
