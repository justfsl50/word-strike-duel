(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var VOWELS = ['A', 'E', 'I', 'O', 'U'];
  var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  var SIMILAR_CONSONANTS = {
    B: ['P', 'D', 'R', 'V'],
    C: ['K', 'S', 'G', 'Q'],
    D: ['T', 'B', 'P', 'G'],
    F: ['V', 'P', 'T', 'H'],
    G: ['C', 'J', 'K', 'Q'],
    H: ['N', 'M', 'K', 'R'],
    J: ['G', 'Y', 'L', 'K'],
    K: ['C', 'Q', 'X', 'G'],
    L: ['R', 'T', 'N', 'J'],
    M: ['N', 'W', 'H', 'B'],
    N: ['M', 'H', 'R', 'L'],
    P: ['B', 'R', 'F', 'T'],
    Q: ['G', 'K', 'C', 'W'],
    R: ['L', 'N', 'P', 'B'],
    S: ['Z', 'C', 'X', 'F'],
    T: ['D', 'L', 'F', 'P'],
    V: ['W', 'F', 'B', 'Z'],
    W: ['M', 'V', 'N', 'Y'],
    X: ['Z', 'K', 'S', 'C'],
    Y: ['V', 'J', 'T', 'W'],
    Z: ['S', 'X', 'N', 'T']
  };

  var wordPool = [];
  var wordsLoaded = false;
  var currentMatch = null;
  var eventHandler = null;

  function getStateModule() {
    return root.WSD && root.WSD.State ? root.WSD.State : null;
  }

  function emit(type, payload) {
    if (typeof eventHandler === 'function') {
      try {
        eventHandler(type, payload || {}, currentMatch);
      } catch (e) {
        // Never let UI/audio listener errors crash the gameplay loop
      }
    }
  }

  function normalizeWordEntry(raw, idx) {
    if (!raw || typeof raw.word !== 'string') {
      return null;
    }
    var cleanWord = raw.word.trim().toUpperCase();
    if (!cleanWord) {
      return null;
    }
    var tier = Number(raw.tier);
    if (tier !== 1 && tier !== 2 && tier !== 3) {
      tier = cleanWord.length <= 5 ? 1 : (cleanWord.length <= 7 ? 2 : 3);
    }
    return {
      id: raw.id ? String(raw.id) : 'w_' + idx + '_' + cleanWord,
      word: cleanWord,
      category: raw.category ? String(raw.category) : 'Everyday Tech',
      tier: tier,
      hint: raw.hint ? String(raw.hint) : '',
      blankPresets: Array.isArray(raw.blankPresets) ? raw.blankPresets : []
    };
  }

  function setWords(list) {
    var arr = Array.isArray(list) ? list : (list && Array.isArray(list.words) ? list.words : []);
    var normalized = [];
    for (var i = 0; i < arr.length; i++) {
      var item = normalizeWordEntry(arr[i], i);
      if (item) {
        normalized.push(item);
      }
    }
    wordPool = normalized;
    wordsLoaded = wordPool.length > 0;
    return wordPool;
  }

  function getWords() {
    return wordPool.slice();
  }

  function loadWords() {
    var useFallback = function () {
      var fb = root.WSD_WORDS_FALLBACK || [];
      setWords(fb);
      return getWords();
    };

    if (typeof root.fetch !== 'function' || (root.location && root.location.protocol === 'file:')) {
      return Promise.resolve(useFallback());
    }

    return root.fetch('data/words.json')
      .then(function (res) {
        if (!res || !res.ok) {
          throw new Error('Failed to fetch data/words.json');
        }
        return res.json();
      })
      .then(function (json) {
        var loaded = setWords(json);
        if (!loaded || loaded.length === 0) {
          return useFallback();
        }
        return getWords();
      })
      .catch(function () {
        return useFallback();
      });
  }

  function ensureWordsAvailable() {
    if (!wordsLoaded || wordPool.length === 0) {
      if (root.WSD_WORDS_FALLBACK) {
        setWords(root.WSD_WORDS_FALLBACK);
      }
    }
  }

  function isAllCategory(category) {
    return !category || category === 'All' || category === 'All Categories';
  }

  function drawWord(category, tier, sessionUsedWordIds, rng) {
    ensureWordsAvailable();
    if (wordPool.length === 0) {
      return null;
    }

    var rand = typeof rng === 'function' ? rng : Math.random;
    var usedSet = sessionUsedWordIds instanceof Set ? sessionUsedWordIds : new Set();
    var allCat = isAllCategory(category);
    var targetTier = Number(tier) || 1;

    function getBucket(cat, t) {
      return wordPool.filter(function (w) {
        return (allCat || w.category === cat) && w.tier === t;
      });
    }

    function filterUnused(bucket) {
      return bucket.filter(function (w) {
        return !usedSet.has(w.id);
      });
    }

    var bucket = getBucket(category, targetTier);
    var available = filterUnused(bucket);

    // Spec 4.3 rule 3: if a custom category has <5 words in a tier and is exhausted, try adjacent tier
    if (available.length === 0 && !allCat && bucket.length < 5) {
      var adjOrder = targetTier === 1 ? [2, 3] : (targetTier === 2 ? [1, 3] : [2, 1]);
      for (var a = 0; a < adjOrder.length; a++) {
        var adjBucket = getBucket(category, adjOrder[a]);
        var adjAvail = filterUnused(adjBucket);
        if (adjAvail.length > 0) {
          available = adjAvail;
          break;
        }
      }
    }

    // Spec 4.3 rule 2: reset only this (category, tier) bucket while keeping recent 5 excluded
    if (available.length === 0) {
      if (bucket.length === 0) {
        var fallbackOrder = targetTier === 1 ? [2, 3] : (targetTier === 2 ? [1, 3] : [2, 1]);
        for (var f = 0; f < fallbackOrder.length; f++) {
          var fb = getBucket(category, fallbackOrder[f]);
          if (fb.length > 0) {
            bucket = fb;
            break;
          }
        }
        if (bucket.length === 0) {
          bucket = wordPool.slice();
        }
      }

      var bucketIdMap = {};
      for (var b = 0; b < bucket.length; b++) {
        bucketIdMap[bucket[b].id] = true;
      }

      // Set preserves insertion order: collect bucket IDs in order used, keep last min(5, bucket.length - 1)
      var usedInBucketOrdered = [];
      usedSet.forEach(function (id) {
        if (bucketIdMap[id]) {
          usedInBucketOrdered.push(id);
        }
      });

      var keepRecentCount = Math.min(5, Math.max(0, bucket.length - 1));
      var clearCount = Math.max(0, usedInBucketOrdered.length - keepRecentCount);
      for (var c = 0; c < clearCount; c++) {
        usedSet.delete(usedInBucketOrdered[c]);
      }

      available = filterUnused(bucket);
      if (available.length === 0) {
        available = bucket;
      }
    }

    var chosen = available[Math.floor(rand() * available.length)];
    if (chosen) {
      usedSet.add(chosen.id);
    }
    return chosen;
  }

  function shuffleArray(arr, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function getBlankRangeForTier(tier, wordLength) {
    var minB = 1;
    var maxB = 2;
    if (tier === 2) {
      minB = 2;
      maxB = 3;
    } else if (tier === 3) {
      minB = 3;
      maxB = 4;
    }
    var hardCap = Math.max(1, wordLength - 2);
    if (wordLength <= 3) {
      hardCap = Math.max(1, wordLength - 1);
    }
    minB = Math.min(minB, hardCap);
    maxB = Math.min(maxB, hardCap);
    if (maxB < minB) {
      maxB = minB;
    }
    return { min: minB, max: maxB };
  }

  function selectBlankIndices(wordStr, tier, blankPresets, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var upper = String(wordStr || '').toUpperCase();
    var validPositions = [];
    for (var i = 0; i < upper.length; i++) {
      if (upper[i] >= 'A' && upper[i] <= 'Z') {
        validPositions.push(i);
      }
    }
    if (validPositions.length === 0) {
      return [];
    }

    var range = getBlankRangeForTier(tier, validPositions.length);

    if (Array.isArray(blankPresets) && blankPresets.length > 0) {
      var presetList = Array.isArray(blankPresets[0]) ? blankPresets : [blankPresets];
      var matchingPresets = [];
      for (var p = 0; p < presetList.length; p++) {
        var preset = presetList[p];
        if (!Array.isArray(preset)) {
          continue;
        }
        var clean = [];
        var seen = {};
        for (var k = 0; k < preset.length; k++) {
          var idx = Number(preset[k]);
          if (
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx < upper.length &&
            upper[idx] >= 'A' &&
            upper[idx] <= 'Z' &&
            !seen[idx]
          ) {
            seen[idx] = true;
            clean.push(idx);
          }
        }
        clean.sort(function (a, b) { return a - b; });
        if (clean.length >= range.min && clean.length <= range.max) {
          matchingPresets.push(clean);
        }
      }
      if (matchingPresets.length > 0) {
        return matchingPresets[Math.floor(rand() * matchingPresets.length)];
      }
    }

    var targetCount = range.min + Math.floor(rand() * (range.max - range.min + 1));
    var shuffled = shuffleArray(validPositions, rand);
    var picked = shuffled.slice(0, targetCount);
    picked.sort(function (a, b) { return a - b; });
    return picked;
  }

  function getSimilarCandidates(letter) {
    var ch = String(letter || 'A').toUpperCase();
    if (VOWELS.indexOf(ch) !== -1) {
      return VOWELS.filter(function (v) { return v !== ch; });
    }
    if (SIMILAR_CONSONANTS[ch]) {
      return SIMILAR_CONSONANTS[ch].slice();
    }
    return ALPHABET.filter(function (c) { return c !== ch && VOWELS.indexOf(c) === -1; });
  }

  function generateDistractors(word, blankIndices, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var upper = String(word || '').toUpperCase();
    var indices = Array.isArray(blankIndices) ? blankIndices : [];
    var k = indices.length;

    if (k === 0) {
      return ['', '', ''];
    }

    var answerLetters = [];
    for (var i = 0; i < k; i++) {
      var ch = upper[indices[i]] || 'A';
      answerLetters.push(ch >= 'A' && ch <= 'Z' ? ch : 'A');
    }
    var answerKey = answerLetters.join('');
    var used = {};
    used[answerKey] = true;
    var distractors = [];

    function tryAdd(lettersArr) {
      var key = lettersArr.join('');
      if (!used[key] && key.length === k) {
        used[key] = true;
        distractors.push(key);
        return true;
      }
      return false;
    }

    // Pass 1: Mutate 1 position with vowel->vowel / similar consonant->consonant (most plausible!)
    var singlePool = [];
    for (var pos = 0; pos < k; pos++) {
      var cands = getSimilarCandidates(answerLetters[pos]);
      for (var c = 0; c < cands.length; c++) {
        var copy = answerLetters.slice();
        copy[pos] = cands[c];
        singlePool.push(copy);
      }
    }
    singlePool = shuffleArray(singlePool, rand);
    for (var s = 0; s < singlePool.length && distractors.length < 3; s++) {
      tryAdd(singlePool[s]);
    }

    // Pass 2: Mutate 2 positions (if k >= 2 and still need distractors)
    if (distractors.length < 3 && k >= 2) {
      for (var attempt = 0; attempt < 40 && distractors.length < 3; attempt++) {
        var copy2 = answerLetters.slice();
        var p1 = Math.floor(rand() * k);
        var p2 = (p1 + 1 + Math.floor(rand() * (k - 1))) % k;
        var c1 = getSimilarCandidates(copy2[p1]);
        var c2 = getSimilarCandidates(copy2[p2]);
        copy2[p1] = c1[Math.floor(rand() * c1.length)];
        copy2[p2] = c2[Math.floor(rand() * c2.length)];
        tryAdd(copy2);
      }
    }

    // Pass 3: Guaranteed fallback using random A-Z swaps
    var safety = 0;
    while (distractors.length < 3 && safety < 200) {
      safety++;
      var copy3 = answerLetters.slice();
      var rPos = Math.floor(rand() * k);
      var pool = VOWELS.indexOf(copy3[rPos]) !== -1 ? VOWELS : ALPHABET;
      copy3[rPos] = pool[Math.floor(rand() * pool.length)];
      tryAdd(copy3);
    }

    return distractors.slice(0, 3);
  }

  function buildWordOptions(word, blankIndices, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var upper = String(word || '').toUpperCase();
    var answerLetters = blankIndices.map(function (idx) {
      return upper[idx] || 'A';
    });
    var answerKey = answerLetters.join('');
    var distractors = generateDistractors(upper, blankIndices, rand);

    var rawItems = [answerKey].concat(distractors).map(function (combo, idx) {
      var letters = combo.split('');
      return {
        key: combo,
        letters: letters,
        label: letters.join(' · '),
        isCorrect: idx === 0
      };
    });

    var shuffled = shuffleArray(rawItems, rand);
    var correctIdx = 0;
    for (var i = 0; i < shuffled.length; i++) {
      shuffled[i].optionIdx = i;
      if (shuffled[i].isCorrect) {
        correctIdx = i;
      }
    }

    return {
      options: shuffled,
      correctOptionIdx: correctIdx
    };
  }

  function buildLetterBank(word, remainingBlankIndices, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var upper = String(word || '').toUpperCase();
    var tiles = [];
    for (var i = 0; i < remainingBlankIndices.length; i++) {
      tiles.push(upper[remainingBlankIndices[i]] || 'A');
    }

    // Add plausible distractors until bank has 8 tiles
    var idx = 0;
    var safety = 0;
    while (tiles.length < 8 && safety < 100) {
      safety++;
      var baseChar = tiles[idx % Math.max(1, remainingBlankIndices.length)] || 'E';
      var cands = getSimilarCandidates(baseChar);
      var pick = cands[Math.floor(rand() * cands.length)];
      // Avoid flooding the same letter more than twice
      var count = 0;
      for (var t = 0; t < tiles.length; t++) {
        if (tiles[t] === pick) {
          count++;
        }
      }
      if (count < 2) {
        tiles.push(pick);
      } else {
        tiles.push(ALPHABET[Math.floor(rand() * ALPHABET.length)]);
      }
      idx++;
    }

    return shuffleArray(tiles.slice(0, 8), rand);
  }

  function getRemainingGlobalBlanks(wordState) {
    if (!wordState) {
      return [];
    }
    return wordState.blankIndices.filter(function (idx) {
      return wordState.globalRevealedIndices.indexOf(idx) === -1;
    });
  }

  function grantRandomPowerUp(player, rng) {
    var State = getStateModule();
    var powerUpId = State.pickRandomPowerUp(rng);
    return grantSpecificPowerUp(player, powerUpId);
  }

  function grantSpecificPowerUp(player, powerUpId) {
    var State = getStateModule();
    for (var i = 0; i < player.slots.length; i++) {
      if (player.slots[i] === null) {
        player.slots[i] = powerUpId;
        return { granted: true, slotIdx: i, powerUpId: powerUpId, bonusCoins: 0 };
      }
    }
    var bonus = State.CONSTANTS.SLOTS_FULL_BONUS_COINS;
    player.bonusCoins += bonus;
    return { granted: false, slotIdx: -1, powerUpId: powerUpId, bonusCoins: bonus };
  }

  function initMatch(config, onEvent) {
    ensureWordsAvailable();
    var State = getStateModule();
    eventHandler = typeof onEvent === 'function' ? onEvent : null;
    currentMatch = State.createMatchState(config);
    currentMatch.lastCountdownBeat = 3;
    emit('MATCH_START', {
      mode: currentMatch.mode,
      bestOf: currentMatch.bestOf,
      category: currentMatch.category,
      arena: currentMatch.arena
    });
    return currentMatch;
  }

  function startNextWord() {
    if (!currentMatch) {
      return null;
    }
    var State = getStateModule();
    var PHASES = State.PHASES;
    var CONSTANTS = State.CONSTANTS;

    var p1 = currentMatch.players[0];
    var p2 = currentMatch.players[1];
    var minHearts = Math.min(p1.hearts, p2.hearts);
    var tier = minHearts >= 4 ? 1 : (minHearts >= 2 ? 2 : 3);
    var roundTimeMs = CONSTANTS.TIER_TIMES_MS[tier] || 14000;

    currentMatch.setWordNumber += 1;
    currentMatch.totalWordsPlayed += 1;

    var rawWord = drawWord(currentMatch.category, tier, currentMatch.sessionUsedWordIds);
    if (!rawWord) {
      return null;
    }

    var blankIndices = selectBlankIndices(rawWord.word, tier, rawWord.blankPresets);
    var optionData = buildWordOptions(rawWord.word, blankIndices);
    var letterBank = buildLetterBank(rawWord.word, blankIndices);

    // Reset per-word player helpers
    for (var i = 0; i < 2; i++) {
      currentMatch.players[i].revealedExtraIndices = [];
      currentMatch.players[i].eliminatedOptions = [];
      currentMatch.players[i].usedRevealOnWord = false;
      currentMatch.players[i].lockedBlanks = {};
      currentMatch.players[i].keyStates = {};
    }

    // Mystery Crate check (Spec 5.1)
    var hasCrate = false;
    var cratePowerUp = null;
    var anyOpenSlot = (
      p1.slots[0] === null || p1.slots[1] === null ||
      p2.slots[0] === null || p2.slots[1] === null
    );
    if (
      currentMatch.setWordNumber >= CONSTANTS.CRATE_MIN_WORD &&
      anyOpenSlot &&
      !currentMatch.prevWordHadCrate &&
      Math.random() < CONSTANTS.CRATE_CHANCE
    ) {
      hasCrate = true;
      cratePowerUp = State.pickRandomPowerUp();
    }
    currentMatch.prevWordHadCrate = hasCrate;

    currentMatch.word = {
      id: rawWord.id,
      word: rawWord.word,
      category: rawWord.category,
      tier: tier,
      hint: rawWord.hint,
      blankIndices: blankIndices,
      globalRevealedIndices: [],
      options: optionData.options,
      correctOptionIdx: optionData.correctOptionIdx,
      letterBank: letterBank,
      typedLetters: new Array(blankIndices.length).fill(null),
      buzzedPlayerIdx: null,
      buzzTimerMs: 0,
      counterFlashIndex: null,
      roundTimerMs: roundTimeMs,
      roundMaxTimerMs: roundTimeMs,
      suddenRevealUsed: false,
      hasCrate: hasCrate,
      cratePowerUp: cratePowerUp,
      startMatchMs: currentMatch.elapsedMatchMs
    };

    currentMatch.projectile = null;
    currentMatch.resolveKind = null;
    currentMatch.bannerMessage = '';
    currentMatch.phase = PHASES.WORD_ACTIVE;

    emit('WORD_START', {
      word: currentMatch.word,
      setWordNumber: currentMatch.setWordNumber,
      tier: tier,
      hasCrate: hasCrate,
      cratePowerUp: cratePowerUp
    });

    return currentMatch.word;
  }

  function handleCorrectSolve(playerIdx, now) {
    var State = getStateModule();
    var PHASES = State.PHASES;
    var CONSTANTS = State.CONSTANTS;

    var attacker = currentMatch.players[playerIdx];
    var targetIdx = 1 - playerIdx;
    var word = currentMatch.word;

    // Immediately lock phase into PROJECTILE_FLIGHT to guarantee zero same-frame tie race
    currentMatch.phase = PHASES.PROJECTILE_FLIGHT;

    var solveMs = Math.max(1, Math.round(currentMatch.elapsedMatchMs - word.startMatchMs));
    if (typeof now === 'number' && word.startWallMs) {
      solveMs = Math.max(1, Math.round(now - word.startWallMs));
    }

    attacker.wordsSolved += 1;
    if (attacker.fastestSolveMs === null || solveMs < attacker.fastestSolveMs) {
      attacker.fastestSolveMs = solveMs;
    }

    attacker.streak += 1;
    attacker.throwAnimMs = 420;

    // 2-correct streak reward
    var streakReward = null;
    if (attacker.streak > 0 && attacker.streak % 2 === 0) {
      streakReward = grantRandomPowerUp(attacker);
      if (streakReward.granted) {
        emit('POWERUP_EARNED', {
          playerIdx: playerIdx,
          source: 'streak',
          slotIdx: streakReward.slotIdx,
          powerUpId: streakReward.powerUpId
        });
      } else {
        emit('SLOTS_FULL_BONUS', {
          playerIdx: playerIdx,
          coins: streakReward.bonusCoins
        });
      }
    }

    // Mystery Crate reward
    var crateReward = null;
    if (word.hasCrate && word.cratePowerUp) {
      crateReward = grantSpecificPowerUp(attacker, word.cratePowerUp);
      emit('CRATE_WON', {
        playerIdx: playerIdx,
        powerUpId: word.cratePowerUp,
        granted: crateReward.granted,
        slotIdx: crateReward.slotIdx,
        bonusCoins: crateReward.bonusCoins
      });
    }

    currentMatch.projectile = {
      attackerIdx: playerIdx,
      targetIdx: targetIdx,
      isDouble: Boolean(attacker.doubleThrowActive),
      throwable: attacker.throwable,
      elapsedMs: 0,
      durationMs: CONSTANTS.FLIGHT_DURATION_MS,
      progress: 0
    };

    emit('STRIKE_CORRECT', {
      playerIdx: playerIdx,
      solveMs: solveMs,
      streak: attacker.streak,
      word: word.word
    });
    emit('PROJECTILE_LAUNCH', {
      projectile: currentMatch.projectile
    });

    return {
      accepted: true,
      correct: true,
      solveMs: solveMs,
      streakReward: streakReward,
      crateReward: crateReward
    };
  }

  function submitQuickStrike(playerIdx, optionIdx, now) {
    if (!currentMatch) {
      return { accepted: false, reason: 'no_match' };
    }
    var State = getStateModule();
    var PHASES = State.PHASES;
    var MODES = State.MODES;
    var CONSTANTS = State.CONSTANTS;

    if (currentMatch.phase !== PHASES.WORD_ACTIVE) {
      return { accepted: false, reason: 'phase_locked' };
    }
    if (currentMatch.mode !== MODES.QUICK_STRIKE) {
      return { accepted: false, reason: 'wrong_mode' };
    }
    if (playerIdx !== 0 && playerIdx !== 1) {
      return { accepted: false, reason: 'invalid_player' };
    }

    var player = currentMatch.players[playerIdx];
    if (player.frozenMs > 0) {
      return { accepted: false, reason: 'frozen' };
    }
    if (player.lockoutMs > 0) {
      return { accepted: false, reason: 'locked' };
    }
    if (player.eliminatedOptions.indexOf(optionIdx) !== -1) {
      return { accepted: false, reason: 'eliminated_option' };
    }
    if (!currentMatch.word || optionIdx < 0 || optionIdx >= currentMatch.word.options.length) {
      return { accepted: false, reason: 'invalid_option' };
    }

    if (optionIdx === currentMatch.word.correctOptionIdx) {
      return handleCorrectSolve(playerIdx, now);
    }

    player.lockoutMs = CONSTANTS.LOCKOUT_QUICK_MS;
    player.streak = 0;
    player.wrongAnswers += 1;

    emit('STRIKE_WRONG', {
      playerIdx: playerIdx,
      optionIdx: optionIdx,
      lockoutMs: CONSTANTS.LOCKOUT_QUICK_MS
    });

    return {
      accepted: true,
      correct: false,
      lockoutMs: CONSTANTS.LOCKOUT_QUICK_MS
    };
  }

  function buzzIn(playerIdx) {
    if (!currentMatch) {
      return { accepted: false, reason: 'no_match' };
    }
    var State = getStateModule();
    var PHASES = State.PHASES;
    var MODES = State.MODES;
    var CONSTANTS = State.CONSTANTS;

    if (currentMatch.phase !== PHASES.WORD_ACTIVE) {
      return { accepted: false, reason: 'phase_locked' };
    }
    if (currentMatch.mode !== MODES.BUZZ_TYPE) {
      return { accepted: false, reason: 'wrong_mode' };
    }
    if (playerIdx !== 0 && playerIdx !== 1) {
      return { accepted: false, reason: 'invalid_player' };
    }

    var player = currentMatch.players[playerIdx];
    if (player.frozenMs > 0) {
      return { accepted: false, reason: 'frozen' };
    }
    if (player.lockoutMs > 0) {
      return { accepted: false, reason: 'locked' };
    }

    var remaining = getRemainingGlobalBlanks(currentMatch.word);
    currentMatch.phase = PHASES.BUZZ_TYPING;
    currentMatch.word.buzzedPlayerIdx = playerIdx;
    currentMatch.word.typedLetters = new Array(remaining.length).fill(null);
    currentMatch.word.buzzTimerMs = CONSTANTS.BUZZ_WINDOW_MS;
    currentMatch.word.counterFlashIndex = null;

    emit('BUZZ_IN', {
      playerIdx: playerIdx,
      buzzTimerMs: CONSTANTS.BUZZ_WINDOW_MS
    });

    return { accepted: true, playerIdx: playerIdx };
  }

  function isBuzzInputPhase() {
    if (!currentMatch) {
      return false;
    }
    var PHASES = getStateModule().PHASES;
    return currentMatch.phase === PHASES.BUZZ_TYPING || currentMatch.phase === PHASES.BUZZ_COUNTER;
  }

  function typeLetter(letter, playerIdx) {
    if (!isBuzzInputPhase() || !currentMatch.word) {
      return { accepted: false, reason: 'not_buzz_typing' };
    }
    if (playerIdx !== undefined && playerIdx !== currentMatch.word.buzzedPlayerIdx) {
      return { accepted: false, reason: 'not_buzzed_player' };
    }
    var ch = String(letter || '').trim().toUpperCase();
    if (ch.length !== 1 || ch < 'A' || ch > 'Z') {
      return { accepted: false, reason: 'invalid_letter' };
    }

    var typed = currentMatch.word.typedLetters;
    for (var i = 0; i < typed.length; i++) {
      if (typed[i] === null) {
        typed[i] = ch;
        emit('BUZZ_TYPE', {
          playerIdx: currentMatch.word.buzzedPlayerIdx,
          slotPos: i,
          letter: ch,
          typedLetters: typed.slice()
        });
        return { accepted: true, slotPos: i, letter: ch, typedLetters: typed.slice() };
      }
    }

    return { accepted: false, reason: 'all_blanks_filled' };
  }

  function backspaceLetter(playerIdx, slotPos) {
    if (!isBuzzInputPhase() || !currentMatch.word) {
      return { accepted: false, reason: 'not_buzz_typing' };
    }
    if (playerIdx !== undefined && playerIdx !== currentMatch.word.buzzedPlayerIdx) {
      return { accepted: false, reason: 'not_buzzed_player' };
    }
    var typed = currentMatch.word.typedLetters;
    if (typeof slotPos === 'number' && slotPos >= 0 && slotPos < typed.length) {
      if (typed[slotPos] !== null) {
        typed[slotPos] = null;
        emit('BUZZ_BACKSPACE', { slotPos: slotPos, typedLetters: typed.slice() });
        return { accepted: true, slotPos: slotPos, typedLetters: typed.slice() };
      }
      return { accepted: false, reason: 'slot_already_empty' };
    }

    for (var i = typed.length - 1; i >= 0; i--) {
      if (typed[i] !== null) {
        typed[i] = null;
        emit('BUZZ_BACKSPACE', { slotPos: i, typedLetters: typed.slice() });
        return { accepted: true, slotPos: i, typedLetters: typed.slice() };
      }
    }
    return { accepted: false, reason: 'nothing_to_delete' };
  }

  function handleBuzzFail(failedIdx) {
    var State = getStateModule();
    var PHASES = State.PHASES;
    var CONSTANTS = State.CONSTANTS;

    var failedPlayer = currentMatch.players[failedIdx];
    failedPlayer.lockoutMs = CONSTANTS.LOCKOUT_BUZZ_MS;
    failedPlayer.streak = 0;
    failedPlayer.wrongAnswers += 1;

    emit('BUZZ_FAIL', {
      playerIdx: failedIdx,
      phase: currentMatch.phase,
      lockoutMs: CONSTANTS.LOCKOUT_BUZZ_MS
    });

    if (currentMatch.phase === PHASES.BUZZ_TYPING) {
      var otherIdx = 1 - failedIdx;
      var otherPlayer = currentMatch.players[otherIdx];
      // Counter-Strike window is uncontested; ensure opponent isn't held by stale freeze
      otherPlayer.frozenMs = 0;

      var remaining = getRemainingGlobalBlanks(currentMatch.word);
      currentMatch.phase = PHASES.BUZZ_COUNTER;
      currentMatch.word.buzzedPlayerIdx = otherIdx;
      currentMatch.word.typedLetters = new Array(remaining.length).fill(null);
      currentMatch.word.buzzTimerMs = CONSTANTS.BUZZ_WINDOW_MS;
      currentMatch.word.counterFlashIndex = remaining.length > 0 ? remaining[0] : null;

      emit('BUZZ_COUNTER_START', {
        playerIdx: otherIdx,
        buzzTimerMs: CONSTANTS.BUZZ_WINDOW_MS,
        flashIndex: currentMatch.word.counterFlashIndex
      });
      return { counterStarted: true, nextPlayerIdx: otherIdx };
    }

    // Counter-Strike also failed -> MISS! NEXT WORD (900ms)
    currentMatch.phase = PHASES.IMPACT_RESOLVE;
    currentMatch.resolveKind = 'ROUND_MISS';
    currentMatch.bannerMessage = 'MISS! NEXT WORD';
    currentMatch.phaseTimerMs = CONSTANTS.MISS_BANNER_MS;

    emit('ROUND_MISS', {
      bannerMessage: currentMatch.bannerMessage,
      durationMs: CONSTANTS.MISS_BANNER_MS
    });
    return { counterStarted: false, roundMiss: true };
  }

  function submitBuzzWord(playerIdx) {
    if (!isBuzzInputPhase() || !currentMatch.word) {
      return { accepted: false, reason: 'not_buzz_typing' };
    }
    var buzzedIdx = currentMatch.word.buzzedPlayerIdx;
    if (playerIdx !== undefined && playerIdx !== buzzedIdx) {
      return { accepted: false, reason: 'not_buzzed_player' };
    }

    var typed = currentMatch.word.typedLetters;
    for (var i = 0; i < typed.length; i++) {
      if (!typed[i]) {
        emit('BUZZ_INCOMPLETE', { playerIdx: buzzedIdx });
        return { accepted: false, reason: 'incomplete' };
      }
    }

    var remaining = getRemainingGlobalBlanks(currentMatch.word);
    var expected = remaining.map(function (idx) {
      return currentMatch.word.word[idx];
    }).join('');
    var submitted = typed.join('');

    if (submitted === expected) {
      return handleCorrectSolve(buzzedIdx);
    }

    var failResult = handleBuzzFail(buzzedIdx);
    return {
      accepted: true,
      correct: false,
      counterStarted: Boolean(failResult.counterStarted),
      roundMiss: Boolean(failResult.roundMiss)
    };
  }

  function buildQwertyMode() {
    var rows = [
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
      ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
    ];
    return {
      type: 'qwerty_direct',
      rows: rows,
      flat: 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('')
    };
  }

  function evaluateWordleGuess(wordStr, blankIndices, guessStr) {
    var evaluation = [];
    var lockedCorrect = {};
    var remainingCounts = {};
    var statuses = new Array(blankIndices.length);

    for (var i = 0; i < blankIndices.length; i++) {
      var guessChar = guessStr[i] || '';
      var targetChar = wordStr[blankIndices[i]] || '';
      if (guessChar && guessChar === targetChar) {
        statuses[i] = 'correct';
        lockedCorrect[blankIndices[i]] = guessChar;
      } else if (targetChar) {
        remainingCounts[targetChar] = (remainingCounts[targetChar] || 0) + 1;
      }
    }

    for (var j = 0; j < blankIndices.length; j++) {
      var gChar = guessStr[j] || '';
      if (statuses[j] !== 'correct') {
        if (gChar && remainingCounts[gChar] > 0) {
          statuses[j] = 'present';
          remainingCounts[gChar] -= 1;
        } else {
          statuses[j] = 'absent';
        }
      }
      evaluation.push({
        index: blankIndices[j],
        letter: gChar,
        status: statuses[j]
      });
    }

    return {
      evaluation: evaluation,
      lockedCorrect: lockedCorrect
    };
  }

  function submitDirectGuess(playerIdx, guessStr, now) {
    if (!currentMatch) {
      return { accepted: false, reason: 'no_match' };
    }
    var State = getStateModule();
    var PHASES = State.PHASES;

    if (currentMatch.phase !== PHASES.WORD_ACTIVE) {
      return { accepted: false, reason: 'phase_locked' };
    }
    if (playerIdx !== 0 && playerIdx !== 1) {
      return { accepted: false, reason: 'invalid_player' };
    }

    var player = currentMatch.players[playerIdx];
    if (player.frozenMs > 0) {
      return { accepted: false, reason: 'frozen' };
    }
    if (player.lockoutMs > 0) {
      return { accepted: false, reason: 'locked' };
    }
    if (!currentMatch.word) {
      return { accepted: false, reason: 'no_word' };
    }

    var cleanGuess = '';
    if (Array.isArray(guessStr)) {
      cleanGuess = guessStr.map(function (c) {
        return String(c || '').trim().toUpperCase();
      }).join('');
    } else if (typeof guessStr === 'string') {
      cleanGuess = guessStr.replace(/\s+/g, '').toUpperCase();
    }

    if (!cleanGuess) {
      return { accepted: false, reason: 'empty_guess' };
    }

    var word = currentMatch.word;
    var remaining = getRemainingGlobalBlanks(word);
    var expectedRemaining = remaining.map(function (idx) {
      return word.word[idx];
    }).join('');
    var expectedAll = word.blankIndices.map(function (idx) {
      return word.word[idx];
    }).join('');

    if (
      cleanGuess === expectedRemaining ||
      (cleanGuess.length === word.blankIndices.length && cleanGuess === expectedAll)
    ) {
      return handleCorrectSolve(playerIdx, now);
    }

    var evalIndices = (cleanGuess.length === remaining.length && remaining.length !== word.blankIndices.length)
      ? remaining
      : word.blankIndices;
    var evalResult = evaluateWordleGuess(word.word, evalIndices, cleanGuess);
    var priority = { absent: 1, present: 2, correct: 3 };
    if (!player.keyStates) player.keyStates = {};
    if (!player.lockedBlanks) player.lockedBlanks = {};

    for (var e = 0; e < evalResult.evaluation.length; e++) {
      var item = evalResult.evaluation[e];
      if (!item || !item.letter || !item.status) continue;
      var ltr = String(item.letter).toUpperCase();
      var prev = player.keyStates[ltr];
      if (!prev || (priority[item.status] || 0) > (priority[prev] || 0)) {
        player.keyStates[ltr] = item.status;
      }
    }
    var lockedKeys = Object.keys(evalResult.lockedCorrect);
    for (var lk = 0; lk < lockedKeys.length; lk++) {
      var k = lockedKeys[lk];
      player.lockedBlanks[k] = evalResult.lockedCorrect[k];
    }

    var cooldownMs = 500;
    player.lockoutMs = cooldownMs;
    player.streak = 0;
    player.wrongAnswers += 1;

    emit('STRIKE_WRONG', {
      playerIdx: playerIdx,
      guess: cleanGuess,
      lockoutMs: cooldownMs,
      evaluation: evalResult.evaluation,
      lockedCorrect: evalResult.lockedCorrect,
      lockedBlanks: player.lockedBlanks,
      keyStates: player.keyStates
    });

    return {
      accepted: true,
      correct: false,
      lockoutMs: cooldownMs,
      evaluation: evalResult.evaluation,
      lockedCorrect: evalResult.lockedCorrect,
      lockedBlanks: player.lockedBlanks,
      keyStates: player.keyStates
    };
  }

  function activatePowerUp(playerIdx, slotIdx) {
    if (!currentMatch) {
      return { ok: false, reason: 'no_match' };
    }
    var State = getStateModule();
    var PHASES = State.PHASES;
    var MODES = State.MODES;
    var CONSTANTS = State.CONSTANTS;

    if (playerIdx !== 0 && playerIdx !== 1) {
      return { ok: false, reason: 'invalid_player' };
    }
    if (slotIdx !== 0 && slotIdx !== 1) {
      return { ok: false, reason: 'invalid_slot' };
    }

    var player = currentMatch.players[playerIdx];
    var opponent = currentMatch.players[1 - playerIdx];
    var powerUpId = player.slots[slotIdx];

    if (!powerUpId) {
      return { ok: false, reason: 'empty_slot' };
    }
    if (player.frozenMs > 0) {
      return { ok: false, reason: 'frozen' };
    }
    if (player.lockoutMs > 0) {
      return { ok: false, reason: 'locked' };
    }
    if (currentMatch.phase === PHASES.BUZZ_TYPING || currentMatch.phase === PHASES.BUZZ_COUNTER) {
      return { ok: false, reason: 'blocked_during_buzz' };
    }
    if (currentMatch.phase !== PHASES.WORD_ACTIVE) {
      return { ok: false, reason: 'phase_locked' };
    }

    var word = currentMatch.word;

    switch (powerUpId) {
      case 'double_throw':
        if (player.doubleThrowActive) {
          emit('POWERUP_REJECTED', { playerIdx: playerIdx, slotIdx: slotIdx, powerUpId: powerUpId, message: 'ALREADY 2X!' });
          return { ok: false, reason: 'already_active' };
        }
        player.slots[slotIdx] = null;
        player.doubleThrowActive = true;
        break;

      case 'shield':
        if (player.shieldActive) {
          emit('POWERUP_REJECTED', { playerIdx: playerIdx, slotIdx: slotIdx, powerUpId: powerUpId, message: 'SHIELD UP!' });
          return { ok: false, reason: 'already_active' };
        }
        player.slots[slotIdx] = null;
        player.shieldActive = true;
        break;

      case 'freeze':
        player.slots[slotIdx] = null;
        // Refreshes back to 3000ms without stacking
        opponent.frozenMs = CONSTANTS.FREEZE_MS;
        break;

      case 'reveal': {
        if (!word || player.usedRevealOnWord) {
          emit('POWERUP_REJECTED', { playerIdx: playerIdx, slotIdx: slotIdx, powerUpId: powerUpId, message: 'ALREADY USED!' });
          return { ok: false, reason: 'already_used_on_word' };
        }
        var unrevealed = word.blankIndices.filter(function (idx) {
          return word.globalRevealedIndices.indexOf(idx) === -1 &&
            player.revealedExtraIndices.indexOf(idx) === -1;
        });
        if (unrevealed.length <= 0) {
          emit('POWERUP_REJECTED', { playerIdx: playerIdx, slotIdx: slotIdx, powerUpId: powerUpId, message: 'NO BLANKS!' });
          return { ok: false, reason: 'no_blanks_left' };
        }
        var revealIdx = unrevealed[Math.floor(Math.random() * unrevealed.length)];
        player.revealedExtraIndices.push(revealIdx);
        player.usedRevealOnWord = true;

        if (currentMatch.mode === MODES.QUICK_STRIKE) {
          var wrongOptionIndices = [];
          for (var o = 0; o < word.options.length; o++) {
            if (o !== word.correctOptionIdx && player.eliminatedOptions.indexOf(o) === -1) {
              wrongOptionIndices.push(o);
            }
          }
          if (wrongOptionIndices.length > 0) {
            var elim = wrongOptionIndices[Math.floor(Math.random() * wrongOptionIndices.length)];
            player.eliminatedOptions.push(elim);
          }
        }
        player.slots[slotIdx] = null;
        break;
      }

      case 'heal':
        if (player.hearts >= CONSTANTS.MAX_HEARTS) {
          emit('POWERUP_REJECTED', { playerIdx: playerIdx, slotIdx: slotIdx, powerUpId: powerUpId, message: 'FULL ♥' });
          return { ok: false, reason: 'full_hearts' };
        }
        player.slots[slotIdx] = null;
        player.hearts = Math.min(CONSTANTS.MAX_HEARTS, player.hearts + 1);
        player.healFlashMs = 600;
        break;

      default:
        return { ok: false, reason: 'unknown_powerup' };
    }

    emit('POWERUP_ACTIVATED', {
      playerIdx: playerIdx,
      slotIdx: slotIdx,
      powerUpId: powerUpId
    });

    return { ok: true, powerUpId: powerUpId };
  }

  function resolveImpact() {
    if (!currentMatch || !currentMatch.projectile) {
      return null;
    }
    var State = getStateModule();
    var PHASES = State.PHASES;
    var CONSTANTS = State.CONSTANTS;

    var proj = currentMatch.projectile;
    var attacker = currentMatch.players[proj.attackerIdx];
    var target = currentMatch.players[proj.targetIdx];

    var rawDamage = (attacker.doubleThrowActive || proj.isDouble) ? 2 : 1;
    attacker.doubleThrowActive = false;

    if (target.shieldActive) {
      target.shieldActive = false;
      currentMatch.projectile = null;
      currentMatch.phase = PHASES.IMPACT_RESOLVE;
      currentMatch.resolveKind = 'BLOCKED';
      currentMatch.bannerMessage = 'BLOCKED!';
      currentMatch.phaseTimerMs = CONSTANTS.IMPACT_BLOCKED_MS;

      emit('IMPACT_BLOCKED', {
        attackerIdx: attacker.index,
        targetIdx: target.index,
        blockedDamage: rawDamage
      });
      return { blocked: true, damage: 0, blockedDamage: rawDamage };
    }

    var actualDamage = Math.min(target.hearts, rawDamage);
    target.hearts = Math.max(0, target.hearts - rawDamage);
    attacker.heartsShattered += actualDamage;
    target.hitFlashMs = 520;
    target.streak = 0;

    currentMatch.projectile = null;

    emit('IMPACT_HIT', {
      attackerIdx: attacker.index,
      targetIdx: target.index,
      damage: actualDamage,
      isDouble: rawDamage === 2,
      remainingHearts: target.hearts
    });

    if (target.hearts <= 0) {
      attacker.setsWon += 1;
      currentMatch.setWinnerIdx = attacker.index;

      // Clear active buffs and statuses between sets; slots & streak carry over per Spec 2.1
      for (var i = 0; i < 2; i++) {
        currentMatch.players[i].doubleThrowActive = false;
        currentMatch.players[i].shieldActive = false;
        currentMatch.players[i].frozenMs = 0;
        currentMatch.players[i].lockoutMs = 0;
      }

      if (attacker.setsWon >= currentMatch.targetSets) {
        currentMatch.phase = PHASES.MATCH_END;
        currentMatch.winnerIdx = attacker.index;
        currentMatch.loserIdx = target.index;
        currentMatch.bannerMessage = attacker.name + ' WINS!';

        emit('SET_END', {
          setNumber: currentMatch.currentSet,
          winnerIdx: attacker.index,
          matchEnded: true
        });
        emit('MATCH_END', {
          winnerIdx: attacker.index,
          loserIdx: target.index,
          sets: [currentMatch.players[0].setsWon, currentMatch.players[1].setsWon]
        });
      } else {
        currentMatch.phase = PHASES.SET_END;
        currentMatch.phaseTimerMs = CONSTANTS.SET_END_MS;
        currentMatch.bannerMessage = 'SET ' + currentMatch.currentSet + ' WON!';

        emit('SET_END', {
          setNumber: currentMatch.currentSet,
          winnerIdx: attacker.index,
          matchEnded: false
        });
      }
      return { blocked: false, damage: actualDamage, setEnded: true };
    }

    currentMatch.phase = PHASES.IMPACT_RESOLVE;
    currentMatch.resolveKind = 'HIT';
    currentMatch.bannerMessage = '';
    currentMatch.phaseTimerMs = CONSTANTS.IMPACT_RESOLVE_MS;

    return { blocked: false, damage: actualDamage, setEnded: false };
  }

  function triggerSuddenReveal() {
    var State = getStateModule();
    var CONSTANTS = State.CONSTANTS;
    var word = currentMatch.word;
    var remaining = getRemainingGlobalBlanks(word);

    if (word.suddenRevealUsed || remaining.length <= 1) {
      return false;
    }

    var revealIndex = remaining[0];
    word.globalRevealedIndices.push(revealIndex);
    word.suddenRevealUsed = true;
    word.roundTimerMs = CONSTANTS.SUDDEN_REVEAL_BONUS_MS;
    word.roundMaxTimerMs = CONSTANTS.SUDDEN_REVEAL_BONUS_MS;

    var newRemaining = getRemainingGlobalBlanks(word);
    var optionData = buildWordOptions(word.word, newRemaining);
    word.options = optionData.options;
    word.correctOptionIdx = optionData.correctOptionIdx;
    word.letterBank = buildLetterBank(word.word, newRemaining);
    word.typedLetters = new Array(newRemaining.length).fill(null);

    // Clear eliminatedOptions since Quick-Strike options were regenerated for remaining blanks
    for (var i = 0; i < 2; i++) {
      currentMatch.players[i].eliminatedOptions = [];
      currentMatch.players[i].revealedExtraIndices = currentMatch.players[i].revealedExtraIndices.filter(function (idx) {
        return idx !== revealIndex;
      });
    }

    emit('SUDDEN_REVEAL', {
      revealedIndex: revealIndex,
      letter: word.word[revealIndex],
      bonusMs: CONSTANTS.SUDDEN_REVEAL_BONUS_MS
    });
    return true;
  }

  function tick(dtMs) {
    if (!currentMatch || typeof dtMs !== 'number' || !Number.isFinite(dtMs) || dtMs <= 0) {
      return;
    }
    var State = getStateModule();
    var PHASES = State.PHASES;
    var CONSTANTS = State.CONSTANTS;

    if (currentMatch.phase === PHASES.PAUSED || currentMatch.phase === PHASES.MATCH_END) {
      return;
    }

    // Visual flash timers decay smoothly across active phases
    for (var p = 0; p < 2; p++) {
      var pl = currentMatch.players[p];
      if (pl.hitFlashMs > 0) {
        pl.hitFlashMs = Math.max(0, pl.hitFlashMs - dtMs);
      }
      if (pl.healFlashMs > 0) {
        pl.healFlashMs = Math.max(0, pl.healFlashMs - dtMs);
      }
      if (pl.throwAnimMs > 0) {
        pl.throwAnimMs = Math.max(0, pl.throwAnimMs - dtMs);
      }
    }

    if (currentMatch.phase !== PHASES.COUNTDOWN && currentMatch.phase !== PHASES.SET_END) {
      currentMatch.elapsedMatchMs += dtMs;
    }

    switch (currentMatch.phase) {
      case PHASES.COUNTDOWN: {
        currentMatch.phaseTimerMs -= dtMs;
        var beat = currentMatch.phaseTimerMs > 1000 ? 3 : (currentMatch.phaseTimerMs > 500 ? 2 : 1);
        if (beat !== currentMatch.lastCountdownBeat && currentMatch.phaseTimerMs > 0) {
          currentMatch.lastCountdownBeat = beat;
          emit('COUNTDOWN_BEAT', { beat: beat });
        }
        if (currentMatch.phaseTimerMs <= 0) {
          emit('COUNTDOWN_FIGHT', { setNumber: currentMatch.currentSet });
          startNextWord();
        }
        break;
      }

      case PHASES.WORD_ACTIVE: {
        for (var i = 0; i < 2; i++) {
          var player = currentMatch.players[i];
          if (player.frozenMs > 0) {
            player.frozenMs = Math.max(0, player.frozenMs - dtMs);
            if (player.frozenMs === 0) {
              emit('FREEZE_EXPIRED', { playerIdx: i });
            }
          }
          if (player.lockoutMs > 0) {
            player.lockoutMs = Math.max(0, player.lockoutMs - dtMs);
            if (player.lockoutMs === 0) {
              emit('LOCKOUT_EXPIRED', { playerIdx: i });
            }
          }
        }

        var word = currentMatch.word;
        if (word) {
          word.roundTimerMs -= dtMs;
          if (word.roundTimerMs <= 0) {
            if (!triggerSuddenReveal()) {
              word.roundTimerMs = 0;
              currentMatch.phase = PHASES.IMPACT_RESOLVE;
              currentMatch.resolveKind = 'TIME_UP';
              currentMatch.bannerMessage = 'TIME UP! FRESH WORD';
              currentMatch.phaseTimerMs = CONSTANTS.MISS_BANNER_MS;
              emit('ROUND_TIME_UP', {
                bannerMessage: currentMatch.bannerMessage,
                durationMs: CONSTANTS.MISS_BANNER_MS
              });
            }
          }
        }
        break;
      }

      case PHASES.BUZZ_TYPING:
      case PHASES.BUZZ_COUNTER: {
        for (var j = 0; j < 2; j++) {
          if (currentMatch.players[j].lockoutMs > 0) {
            currentMatch.players[j].lockoutMs = Math.max(0, currentMatch.players[j].lockoutMs - dtMs);
          }
        }
        if (currentMatch.word) {
          currentMatch.word.buzzTimerMs -= dtMs;
          if (currentMatch.word.buzzTimerMs <= 0) {
            handleBuzzFail(currentMatch.word.buzzedPlayerIdx);
          }
        }
        break;
      }

      case PHASES.PROJECTILE_FLIGHT: {
        if (currentMatch.projectile) {
          currentMatch.projectile.elapsedMs += dtMs;
          currentMatch.projectile.progress = Math.min(
            1,
            currentMatch.projectile.elapsedMs / currentMatch.projectile.durationMs
          );
          if (currentMatch.projectile.progress >= 1) {
            resolveImpact();
          }
        }
        break;
      }

      case PHASES.IMPACT_RESOLVE: {
        currentMatch.phaseTimerMs -= dtMs;
        if (currentMatch.phaseTimerMs <= 0) {
          startNextWord();
        }
        break;
      }

      case PHASES.SET_END: {
        currentMatch.phaseTimerMs -= dtMs;
        if (currentMatch.phaseTimerMs <= 0) {
          currentMatch.currentSet += 1;
          currentMatch.setWordNumber = 0;
          currentMatch.prevWordHadCrate = false;
          for (var s = 0; s < 2; s++) {
            currentMatch.players[s].hearts = CONSTANTS.MAX_HEARTS;
            currentMatch.players[s].doubleThrowActive = false;
            currentMatch.players[s].shieldActive = false;
            currentMatch.players[s].frozenMs = 0;
            currentMatch.players[s].lockoutMs = 0;
          }
          currentMatch.phase = PHASES.COUNTDOWN;
          currentMatch.phaseTimerMs = CONSTANTS.COUNTDOWN_MS;
          currentMatch.lastCountdownBeat = 3;
          emit('SET_START', { setNumber: currentMatch.currentSet });
        }
        break;
      }
    }
  }

  function pauseMatch() {
    if (!currentMatch) {
      return false;
    }
    var PHASES = getStateModule().PHASES;
    if (currentMatch.phase === PHASES.PAUSED || currentMatch.phase === PHASES.MATCH_END) {
      return false;
    }
    currentMatch.pausedFromPhase = currentMatch.phase;
    currentMatch.phase = PHASES.PAUSED;
    emit('MATCH_PAUSED', { fromPhase: currentMatch.pausedFromPhase });
    return true;
  }

  function resumeMatch() {
    if (!currentMatch) {
      return false;
    }
    var PHASES = getStateModule().PHASES;
    if (currentMatch.phase !== PHASES.PAUSED) {
      return false;
    }
    currentMatch.phase = currentMatch.pausedFromPhase || PHASES.WORD_ACTIVE;
    currentMatch.pausedFromPhase = null;
    emit('MATCH_RESUMED', { phase: currentMatch.phase });
    return true;
  }

  function getMaskedWordForPlayer(playerIdx) {
    if (!currentMatch || !currentMatch.word) {
      return [];
    }
    var word = currentMatch.word;
    var player = currentMatch.players[playerIdx];
    var out = [];
    for (var i = 0; i < word.word.length; i++) {
      var isBlank = word.blankIndices.indexOf(i) !== -1;
      var isGlobalRev = word.globalRevealedIndices.indexOf(i) !== -1;
      var isPlayerRev = player ? player.revealedExtraIndices.indexOf(i) !== -1 : false;
      var isRevealed = !isBlank || isGlobalRev || isPlayerRev;
      out.push({
        index: i,
        char: word.word[i],
        displayChar: isRevealed ? word.word[i] : '_',
        isBlank: isBlank,
        isRevealed: isRevealed,
        isExtraRevealed: isBlank && (isGlobalRev || isPlayerRev)
      });
    }
    return out;
  }

  function getMatchState() {
    return currentMatch;
  }

  function clearMatch() {
    currentMatch = null;
    eventHandler = null;
  }

  root.WSD.Engine = {
    loadWords: loadWords,
    setWords: setWords,
    getWords: getWords,
    drawWord: drawWord,
    selectBlankIndices: selectBlankIndices,
    generateDistractors: generateDistractors,
    buildWordOptions: buildWordOptions,
    buildLetterBank: buildLetterBank,
    initMatch: initMatch,
    startNextWord: startNextWord,
    submitQuickStrike: submitQuickStrike,
    buzzIn: buzzIn,
    typeLetter: typeLetter,
    backspaceLetter: backspaceLetter,
    submitBuzzWord: submitBuzzWord,
    buildQwertyMode: buildQwertyMode,
    submitDirectGuess: submitDirectGuess,
    activatePowerUp: activatePowerUp,
    resolveImpact: resolveImpact,
    tick: tick,
    pauseMatch: pauseMatch,
    resumeMatch: resumeMatch,
    getMaskedWordForPlayer: getMaskedWordForPlayer,
    getMatchState: getMatchState,
    clearMatch: clearMatch
  };
})(typeof window !== 'undefined' ? window : globalThis);
