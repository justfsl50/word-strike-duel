(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var PAR_TIME_MS = 35000;
  var WRONG_PENALTY_MS = 1500;
  var WOBBLE_MS = 800;

  var dailyState = null;
  var eventHandler = null;

  function emit(type, payload) {
    if (typeof eventHandler === 'function') {
      try {
        eventHandler(type, payload || {}, dailyState);
      } catch (e) {
        // Ignore listener errors
      }
    }
  }

  function getLocalDateKey(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date();
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  function fnv1aHash(str) {
    var h = 2166136261 >>> 0;
    var input = String(str || '');
    for (var i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickDistinctFromPool(pool, count, rng, excludeIds) {
    var copy = pool.filter(function (w) {
      return !excludeIds[w.id];
    });
    // Deterministic Fisher-Yates using seeded rng
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    var picked = copy.slice(0, count);
    for (var p = 0; p < picked.length; p++) {
      excludeIds[picked[p].id] = true;
    }
    return picked;
  }

  function getDailyWords(dateStr, wordsSource) {
    var Engine = root.WSD.Engine;
    var pool = Array.isArray(wordsSource) && wordsSource.length > 0
      ? wordsSource.slice()
      : (Engine ? Engine.getWords() : []);

    if (pool.length === 0 && root.WSD_WORDS_FALLBACK) {
      pool = Array.isArray(root.WSD_WORDS_FALLBACK)
        ? root.WSD_WORDS_FALLBACK.slice()
        : (root.WSD_WORDS_FALLBACK.words || []).slice();
    }

    // Normalize and sort by id so output is strictly deterministic regardless of source order
    var normalized = pool
      .filter(function (w) { return w && w.word; })
      .map(function (w, idx) {
        return {
          id: w.id ? String(w.id) : 'daily_' + idx + '_' + w.word,
          word: String(w.word).trim().toUpperCase(),
          category: w.category || 'Everyday Tech',
          tier: Number(w.tier) || 1,
          hint: w.hint || '',
          blankPresets: Array.isArray(w.blankPresets) ? w.blankPresets : []
        };
      })
      .sort(function (a, b) {
        return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
      });

    var seed = fnv1aHash('WSD-DAILY-' + String(dateStr || getLocalDateKey()));
    var rng = mulberry32(seed);

    var tier1 = normalized.filter(function (w) { return w.tier === 1; });
    var tier2 = normalized.filter(function (w) { return w.tier === 2; });
    var tier3 = normalized.filter(function (w) { return w.tier === 3; });

    var used = {};
    var selected = []
      .concat(pickDistinctFromPool(tier1, 2, rng, used))
      .concat(pickDistinctFromPool(tier2, 2, rng, used))
      .concat(pickDistinctFromPool(tier3, 1, rng, used));

    // Safe fallback if a custom test pool lacks enough words in a specific tier
    if (selected.length < 5) {
      var extra = pickDistinctFromPool(normalized, 5 - selected.length, rng, used);
      selected = selected.concat(extra);
    }

    return selected.map(function (raw, index) {
      var blankIndices = Engine.selectBlankIndices(raw.word, raw.tier, raw.blankPresets, rng);
      var optionData = Engine.buildWordOptions(raw.word, blankIndices, rng);
      return {
        index: index,
        id: raw.id,
        word: raw.word,
        category: raw.category,
        tier: raw.tier,
        hint: raw.hint,
        blankIndices: blankIndices,
        options: optionData.options,
        correctOptionIdx: optionData.correctOptionIdx
      };
    });
  }

  function initDaily(wordsSource, onEvent, dateStr) {
    var key = dateStr || getLocalDateKey();
    eventHandler = typeof onEvent === 'function' ? onEvent : null;
    var puzzles = getDailyWords(key, wordsSource);

    dailyState = {
      dateStr: key,
      phase: 'READY',
      words: puzzles,
      currentIndex: 0,
      elapsedMs: 0,
      penaltyMs: 0,
      mistakes: 0,
      wobbleMs: 0,
      parTimeMs: PAR_TIME_MS,
      results: null
    };

    emit('DAILY_READY', {
      dateStr: key,
      wordCount: puzzles.length,
      parTimeMs: PAR_TIME_MS
    });

    return dailyState;
  }

  function startDaily() {
    if (!dailyState) {
      return false;
    }
    dailyState.phase = 'PLAYING';
    emit('DAILY_START', {
      dateStr: dailyState.dateStr,
      word: dailyState.words[dailyState.currentIndex] || null
    });
    return true;
  }

  function tick(dtMs) {
    if (!dailyState || dailyState.phase !== 'PLAYING') {
      return;
    }
    if (typeof dtMs !== 'number' || !Number.isFinite(dtMs) || dtMs <= 0) {
      return;
    }

    dailyState.elapsedMs += dtMs;
    if (dailyState.wobbleMs > 0) {
      dailyState.wobbleMs = Math.max(0, dailyState.wobbleMs - dtMs);
    }
  }

  function submitOption(optionIdx) {
    if (!dailyState || dailyState.phase !== 'PLAYING') {
      return { accepted: false, reason: 'not_playing' };
    }
    if (dailyState.wobbleMs > 0) {
      return { accepted: false, reason: 'wobble_cooldown' };
    }
    var current = dailyState.words[dailyState.currentIndex];
    if (!current) {
      return { accepted: false, reason: 'no_word' };
    }
    if (optionIdx < 0 || optionIdx >= current.options.length) {
      return { accepted: false, reason: 'invalid_option' };
    }

    if (optionIdx === current.correctOptionIdx) {
      emit('DAILY_CORRECT', {
        index: dailyState.currentIndex,
        word: current.word
      });

      dailyState.currentIndex += 1;
      if (dailyState.currentIndex >= dailyState.words.length) {
        dailyState.phase = 'FINISHED';
        var totalTimeMs = Math.round(dailyState.elapsedMs + dailyState.penaltyMs);
        var parCleared = totalTimeMs <= dailyState.parTimeMs;
        dailyState.results = {
          dateStr: dailyState.dateStr,
          elapsedMs: Math.round(dailyState.elapsedMs),
          penaltyMs: Math.round(dailyState.penaltyMs),
          totalTimeMs: totalTimeMs,
          mistakes: dailyState.mistakes,
          parTimeMs: dailyState.parTimeMs,
          parCleared: parCleared,
          wordCount: dailyState.words.length
        };

        emit('DAILY_FINISH', dailyState.results);
        return {
          accepted: true,
          correct: true,
          finished: true,
          results: dailyState.results
        };
      }

      emit('DAILY_NEXT_WORD', {
        index: dailyState.currentIndex,
        word: dailyState.words[dailyState.currentIndex]
      });
      return {
        accepted: true,
        correct: true,
        finished: false,
        nextIndex: dailyState.currentIndex
      };
    }

    // Wrong answer: +1.5s time penalty + 0.8s quick wobble
    dailyState.mistakes += 1;
    dailyState.penaltyMs += WRONG_PENALTY_MS;
    dailyState.wobbleMs = WOBBLE_MS;

    emit('DAILY_WRONG', {
      index: dailyState.currentIndex,
      optionIdx: optionIdx,
      penaltyAddedMs: WRONG_PENALTY_MS,
      totalPenaltyMs: dailyState.penaltyMs,
      wobbleMs: WOBBLE_MS
    });

    return {
      accepted: true,
      correct: false,
      penaltyAddedMs: WRONG_PENALTY_MS,
      totalPenaltyMs: dailyState.penaltyMs,
      wobbleMs: WOBBLE_MS
    };
  }

  function getTotalTimeMs() {
    if (!dailyState) {
      return 0;
    }
    return Math.round(dailyState.elapsedMs + dailyState.penaltyMs);
  }

  function getState() {
    return dailyState;
  }

  function getCurrentWord() {
    if (!dailyState || dailyState.currentIndex >= dailyState.words.length) {
      return null;
    }
    return dailyState.words[dailyState.currentIndex];
  }

  root.WSD.Daily = {
    PAR_TIME_MS: PAR_TIME_MS,
    WRONG_PENALTY_MS: WRONG_PENALTY_MS,
    WOBBLE_MS: WOBBLE_MS,
    getLocalDateKey: getLocalDateKey,
    fnv1aHash: fnv1aHash,
    mulberry32: mulberry32,
    getDailyWords: getDailyWords,
    initDaily: initDaily,
    startDaily: startDaily,
    tick: tick,
    submitOption: submitOption,
    getTotalTimeMs: getTotalTimeMs,
    getCurrentWord: getCurrentWord,
    getState: getState
  };
})(typeof window !== 'undefined' ? window : globalThis);
