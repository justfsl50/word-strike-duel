(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var DIFFICULTY_CONFIG = Object.freeze({
    easy: Object.freeze({
      quickMinMs: 3200,
      quickMaxMs: 5200,
      quickAccuracy: 0.68,
      buzzMinMs: 2600,
      buzzMaxMs: 4200,
      buzzAccuracy: 0.65,
      powerUpMode: 'never',
      typeIntervalMinMs: 420,
      typeIntervalMaxMs: 620
    }),
    medium: Object.freeze({
      quickMinMs: 1900,
      quickMaxMs: 3300,
      quickAccuracy: 0.84,
      buzzMinMs: 1600,
      buzzMaxMs: 2700,
      buzzAccuracy: 0.82,
      powerUpMode: 'chance',
      powerUpChance: 0.40,
      typeIntervalMinMs: 300,
      typeIntervalMaxMs: 460
    }),
    hard: Object.freeze({
      quickMinMs: 1000,
      quickMaxMs: 2000,
      quickAccuracy: 0.94,
      buzzMinMs: 850,
      buzzMaxMs: 1600,
      buzzAccuracy: 0.93,
      powerUpMode: 'smart',
      typeIntervalMinMs: 210,
      typeIntervalMaxMs: 340
    })
  });

  var botRuntime = {
    lastWordKey: null,
    reactionTimerMs: 0,
    powerUpTimerMs: 0,
    powerUpCheckedThisWord: false,
    buzzQueue: [],
    buzzPhaseActive: null,
    typeStepTimerMs: 0,
    readyToSubmit: false
  };

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function getConfig(difficulty) {
    return DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.medium;
  }

  function reset() {
    botRuntime.lastWordKey = null;
    botRuntime.reactionTimerMs = 0;
    botRuntime.powerUpTimerMs = 0;
    botRuntime.powerUpCheckedThisWord = false;
    botRuntime.buzzQueue = [];
    botRuntime.buzzPhaseActive = null;
    botRuntime.typeStepTimerMs = 0;
    botRuntime.readyToSubmit = false;
  }

  function scheduleWordReaction(matchState) {
    var bot = matchState.players[1];
    var cfg = getConfig(bot.botDifficulty);
    var State = root.WSD.State;
    var isBuzz = matchState.mode === State.MODES.BUZZ_TYPE;

    botRuntime.reactionTimerMs = isBuzz
      ? randomRange(cfg.buzzMinMs, cfg.buzzMaxMs)
      : randomRange(cfg.quickMinMs, cfg.quickMaxMs);

    botRuntime.powerUpTimerMs = randomRange(450, 1150);
    botRuntime.powerUpCheckedThisWord = false;
    botRuntime.buzzQueue = [];
    botRuntime.buzzPhaseActive = null;
    botRuntime.typeStepTimerMs = 0;
    botRuntime.readyToSubmit = false;
  }

  function onNewWord(matchState) {
    if (!matchState || !matchState.word) {
      reset();
      return;
    }
    botRuntime.lastWordKey =
      matchState.currentSet + '-' + matchState.setWordNumber + '-' + matchState.word.id;
    scheduleWordReaction(matchState);
  }

  function chooseSmartPowerUp(matchState) {
    var bot = matchState.players[1];
    var human = matchState.players[0];
    var word = matchState.word;
    var slots = bot.slots;

    function findSlot(id) {
      for (var i = 0; i < slots.length; i++) {
        if (slots[i] === id) {
          return i;
        }
      }
      return -1;
    }

    // Priority 1: Heal when <= 3 hearts
    var healSlot = findSlot('heal');
    if (healSlot !== -1 && bot.hearts <= 3) {
      return healSlot;
    }

    // Priority 2: Shield when <= 2 hearts or opponent has Double Throw armed
    var shieldSlot = findSlot('shield');
    if (shieldSlot !== -1 && !bot.shieldActive && (bot.hearts <= 2 || human.doubleThrowActive)) {
      return shieldSlot;
    }

    // Priority 3: Freeze on Tier 2 or Tier 3 when opponent is not frozen
    var freezeSlot = findSlot('freeze');
    if (freezeSlot !== -1 && word && word.tier >= 2 && human.frozenMs <= 0) {
      return freezeSlot;
    }

    // Priority 4: Double Throw if not active and opponent has >= 2 hearts
    var doubleSlot = findSlot('double_throw');
    if (doubleSlot !== -1 && !bot.doubleThrowActive && human.hearts >= 2) {
      return doubleSlot;
    }

    // Priority 5: Reveal on Tier 2/3 if not used
    var revealSlot = findSlot('reveal');
    if (revealSlot !== -1 && word && word.tier >= 2 && !bot.usedRevealOnWord) {
      return revealSlot;
    }

    return -1;
  }

  function chooseMediumPowerUp(matchState) {
    var bot = matchState.players[1];
    var cfg = getConfig('medium');
    if (Math.random() > cfg.powerUpChance) {
      return -1;
    }
    var eligible = [];
    for (var i = 0; i < bot.slots.length; i++) {
      var id = bot.slots[i];
      if (!id) {
        continue;
      }
      if (id === 'heal' && bot.hearts >= 5) {
        continue;
      }
      if (id === 'shield' && bot.shieldActive) {
        continue;
      }
      if (id === 'double_throw' && bot.doubleThrowActive) {
        continue;
      }
      if (id === 'reveal' && bot.usedRevealOnWord) {
        continue;
      }
      eligible.push(i);
    }
    if (eligible.length === 0) {
      return -1;
    }
    return eligible[Math.floor(Math.random() * eligible.length)];
  }

  function tryBotPowerUp(matchState, engine) {
    var bot = matchState.players[1];
    var cfg = getConfig(bot.botDifficulty);
    if (cfg.powerUpMode === 'never') {
      return;
    }
    var slotIdx = -1;
    if (cfg.powerUpMode === 'smart') {
      slotIdx = chooseSmartPowerUp(matchState);
    } else if (cfg.powerUpMode === 'chance') {
      slotIdx = chooseMediumPowerUp(matchState);
    }
    if (slotIdx !== -1) {
      engine.activatePowerUp(1, slotIdx);
    }
  }

  function planBuzzTyping(matchState) {
    var bot = matchState.players[1];
    var cfg = getConfig(bot.botDifficulty);
    var word = matchState.word;

    var remaining = word.blankIndices.filter(function (idx) {
      return word.globalRevealedIndices.indexOf(idx) === -1;
    });
    var answerLetters = remaining.map(function (idx) {
      return word.word[idx];
    });

    var willBeAccurate = Math.random() < cfg.buzzAccuracy;
    if (!willBeAccurate && answerLetters.length > 0) {
      var mutatePos = Math.floor(Math.random() * answerLetters.length);
      var wrongBank = (word.letterBank || []).filter(function (ch) {
        return ch !== answerLetters[mutatePos];
      });
      if (wrongBank.length > 0) {
        answerLetters[mutatePos] = wrongBank[Math.floor(Math.random() * wrongBank.length)];
      } else {
        answerLetters[mutatePos] = answerLetters[mutatePos] === 'A' ? 'E' : 'A';
      }
    }

    botRuntime.buzzQueue = answerLetters;
    botRuntime.typeStepTimerMs = randomRange(cfg.typeIntervalMinMs, cfg.typeIntervalMaxMs);
    botRuntime.readyToSubmit = false;
  }

  function pickQuickStrikeOption(matchState) {
    var bot = matchState.players[1];
    var cfg = getConfig(bot.botDifficulty);
    var word = matchState.word;

    var isCorrect = Math.random() < cfg.quickAccuracy;
    if (isCorrect) {
      return word.correctOptionIdx;
    }

    var wrongChoices = [];
    for (var i = 0; i < word.options.length; i++) {
      if (i !== word.correctOptionIdx && bot.eliminatedOptions.indexOf(i) === -1) {
        wrongChoices.push(i);
      }
    }
    if (wrongChoices.length === 0) {
      return word.correctOptionIdx;
    }
    return wrongChoices[Math.floor(Math.random() * wrongChoices.length)];
  }

  function update(dtMs, matchState, engine) {
    var eng = engine || root.WSD.Engine;
    var State = root.WSD.State;
    if (!matchState || !eng || !State) {
      return;
    }
    if (typeof dtMs !== 'number' || dtMs <= 0) {
      return;
    }

    var bot = matchState.players[1];
    if (!bot || !bot.isBot) {
      return;
    }

    var PHASES = State.PHASES;
    var MODES = State.MODES;

    if (
      matchState.phase !== PHASES.WORD_ACTIVE &&
      matchState.phase !== PHASES.BUZZ_TYPING &&
      matchState.phase !== PHASES.BUZZ_COUNTER
    ) {
      botRuntime.buzzPhaseActive = null;
      return;
    }

    if (!matchState.word) {
      return;
    }

    var wordKey =
      matchState.currentSet + '-' + matchState.setWordNumber + '-' + matchState.word.id;
    if (wordKey !== botRuntime.lastWordKey) {
      onNewWord(matchState);
    }

    // Strictly respect Freeze and Lockout timers identically to a human player
    if (bot.frozenMs > 0 || bot.lockoutMs > 0) {
      return;
    }

    if (matchState.phase === PHASES.WORD_ACTIVE) {
      botRuntime.buzzPhaseActive = null;

      if (!botRuntime.powerUpCheckedThisWord) {
        botRuntime.powerUpTimerMs -= dtMs;
        if (botRuntime.powerUpTimerMs <= 0) {
          botRuntime.powerUpCheckedThisWord = true;
          tryBotPowerUp(matchState, eng);
        }
      }

      botRuntime.reactionTimerMs -= dtMs;
      if (botRuntime.reactionTimerMs <= 0) {
        if (matchState.mode === MODES.QUICK_STRIKE) {
          var chosenIdx = pickQuickStrikeOption(matchState);
          var res = eng.submitQuickStrike(1, chosenIdx);
          if (res && res.accepted && !res.correct) {
            // Re-schedule a reaction delay for after lockout expires
            var cfg = getConfig(bot.botDifficulty);
            botRuntime.reactionTimerMs = randomRange(cfg.quickMinMs * 0.55, cfg.quickMaxMs * 0.75);
          }
        } else {
          eng.buzzIn(1);
        }
      }
      return;
    }

    // Mode B: Bot is typing during BUZZ_TYPING or BUZZ_COUNTER
    if (
      (matchState.phase === PHASES.BUZZ_TYPING || matchState.phase === PHASES.BUZZ_COUNTER) &&
      matchState.word.buzzedPlayerIdx === 1
    ) {
      if (botRuntime.buzzPhaseActive !== matchState.phase) {
        botRuntime.buzzPhaseActive = matchState.phase;
        planBuzzTyping(matchState);
      }

      var cfgBuzz = getConfig(bot.botDifficulty);
      botRuntime.typeStepTimerMs -= dtMs;
      if (botRuntime.typeStepTimerMs <= 0) {
        if (botRuntime.buzzQueue.length > 0) {
          var nextLetter = botRuntime.buzzQueue.shift();
          eng.typeLetter(nextLetter, 1);
          botRuntime.typeStepTimerMs = botRuntime.buzzQueue.length > 0
            ? randomRange(cfgBuzz.typeIntervalMinMs, cfgBuzz.typeIntervalMaxMs)
            : 220;
        } else if (!botRuntime.readyToSubmit) {
          botRuntime.readyToSubmit = true;
          eng.submitBuzzWord(1);
        }
      }
    }
  }

  root.WSD.Bot = {
    DIFFICULTY_CONFIG: DIFFICULTY_CONFIG,
    reset: reset,
    onNewWord: onNewWord,
    update: update
  };
})(typeof window !== 'undefined' ? window : globalThis);
