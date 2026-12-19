(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var STORAGE_KEY = 'wsd_save_v1';
  var SCHEMA_VERSION = 1;
  var XP_PER_LEVEL = 250;

  var memoryFallback = null;

  var FALLBACK_CATALOG = {
    characters: [
      { id: 'robo_wiz', name: 'Robo-Wiz', price: 0, starter: true },
      { id: 'knight_bot', name: 'Knight-Bot', price: 0, starter: true },
      { id: 'astro_cat', name: 'Astro Cat', price: 200, starter: false },
      { id: 'dino_champ', name: 'Dino Champ', price: 350, starter: false }
    ],
    throwables: [
      { id: 'tomato', name: 'Splat Tomato', price: 0, starter: true },
      { id: 'snowball', name: 'Frosty Snowball', price: 100, starter: false },
      { id: 'pie', name: 'Cream Pie', price: 150, starter: false },
      { id: 'paper_plane', name: 'Turbo Paper Plane', price: 200, starter: false },
      { id: 'fireball', name: 'Blazing Fireball', price: 300, starter: false },
      { id: 'lightning', name: 'Volt Bolt', price: 450, starter: false }
    ],
    heartStyles: [
      { id: 'ruby', name: 'Classic Ruby', price: 0, starter: true },
      { id: 'crystal', name: 'Crystal Ice', price: 120, starter: false },
      { id: 'gold_star', name: 'Golden Star', price: 220, starter: false },
      { id: 'neon_flame', name: 'Neon Flame', price: 320, starter: false }
    ],
    arenas: [
      { id: 'playground', name: 'Sunny Playground', price: 0, starter: true },
      { id: 'volcano', name: 'Volcano Dojo', price: 180, starter: false },
      { id: 'space', name: 'Space Deck', price: 0, starter: true },
      { id: 'candy', name: 'Candy Castle', price: 350, starter: false }
    ],
    titles: [
      { id: 'word_rookie', name: 'Word Rookie', price: 0, starter: true, milestoneOnly: true },
      { id: 'streak_master', name: 'Streak Master', price: 0, starter: false, milestoneOnly: true },
      { id: 'heartbreaker', name: 'Heartbreaker', price: 0, starter: false, milestoneOnly: true },
      { id: 'grand_lexicon', name: 'Grand Lexicon', price: 0, starter: false, milestoneOnly: true }
    ]
  };

  function getCatalog() {
    if (root.WSD && root.WSD.State && root.WSD.State.CATALOG) {
      return root.WSD.State.CATALOG;
    }
    return FALLBACK_CATALOG;
  }

  function normalizeCategoryKey(category) {
    switch (category) {
      case 'character':
      case 'characters':
        return 'characters';
      case 'throwable':
      case 'throwables':
        return 'throwables';
      case 'heartStyle':
      case 'heartStyles':
      case 'heart':
      case 'hearts':
        return 'heartStyles';
      case 'arena':
      case 'arenas':
        return 'arenas';
      case 'title':
      case 'titles':
        return 'titles';
      default:
        return null;
    }
  }

  function getSingularEquipKey(pluralCategory) {
    switch (pluralCategory) {
      case 'characters':
        return 'character';
      case 'throwables':
        return 'throwable';
      case 'heartStyles':
        return 'heartStyle';
      case 'titles':
        return 'title';
      default:
        return null;
    }
  }

  function findCatalogItem(pluralCategory, itemId) {
    var catalog = getCatalog();
    var list = catalog[pluralCategory];
    if (!Array.isArray(list)) {
      return null;
    }
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === itemId) {
        return list[i];
      }
    }
    return null;
  }

  function createDefaultSave() {
    return {
      version: SCHEMA_VERSION,
      coins: 0,
      xp: 0,
      unlocked: {
        characters: ['robo_wiz', 'knight_bot'],
        throwables: ['tomato'],
        heartStyles: ['ruby'],
        arenas: ['playground', 'space'],
        titles: ['word_rookie']
      },
      equipped: {
        p1: {
          character: 'robo_wiz',
          throwable: 'tomato',
          heartStyle: 'ruby',
          title: 'word_rookie'
        },
        p2: {
          character: 'knight_bot',
          throwable: 'tomato',
          heartStyle: 'ruby',
          title: 'word_rookie'
        },
        arena: 'playground'
      },
      settings: {
        muted: false,
        musicEnabled: true,
        p2FlippedPortrait: true
      },
      stats: {
        totalWordsSolved: 0,
        totalHeartsShattered: 0,
        totalMatchesPlayed: 0,
        bestWinStreak: 0
      },
      leaderboard: {},
      daily: {
        completedDates: {},
        dailyStreak: 0,
        lastCompletedDate: null,
        bestDailyTimeMs: null
      }
    };
  }

  function uniqueArray(arr, fallback) {
    var base = Array.isArray(fallback) ? fallback.slice() : [];
    var seen = {};
    var out = [];
    var i;
    for (i = 0; i < base.length; i++) {
      if (!seen[base[i]]) {
        seen[base[i]] = true;
        out.push(base[i]);
      }
    }
    if (Array.isArray(arr)) {
      for (i = 0; i < arr.length; i++) {
        if (typeof arr[i] === 'string' && !seen[arr[i]]) {
          seen[arr[i]] = true;
          out.push(arr[i]);
        }
      }
    }
    return out;
  }

  function mergeSaveData(raw) {
    var def = createDefaultSave();
    if (!raw || typeof raw !== 'object') {
      return def;
    }

    var merged = createDefaultSave();
    merged.version = SCHEMA_VERSION;
    merged.coins = typeof raw.coins === 'number' && raw.coins >= 0 ? Math.floor(raw.coins) : 0;
    merged.xp = typeof raw.xp === 'number' && raw.xp >= 0 ? Math.floor(raw.xp) : 0;

    if (raw.unlocked && typeof raw.unlocked === 'object') {
      merged.unlocked.characters = uniqueArray(raw.unlocked.characters, def.unlocked.characters);
      merged.unlocked.throwables = uniqueArray(raw.unlocked.throwables, def.unlocked.throwables);
      merged.unlocked.heartStyles = uniqueArray(raw.unlocked.heartStyles, def.unlocked.heartStyles);
      merged.unlocked.arenas = uniqueArray(raw.unlocked.arenas, def.unlocked.arenas);
      merged.unlocked.titles = uniqueArray(raw.unlocked.titles, def.unlocked.titles);
    }

    if (raw.equipped && typeof raw.equipped === 'object') {
      if (raw.equipped.p1 && typeof raw.equipped.p1 === 'object') {
        merged.equipped.p1.character = raw.equipped.p1.character || def.equipped.p1.character;
        merged.equipped.p1.throwable = raw.equipped.p1.throwable || def.equipped.p1.throwable;
        merged.equipped.p1.heartStyle = raw.equipped.p1.heartStyle || def.equipped.p1.heartStyle;
        merged.equipped.p1.title = raw.equipped.p1.title || def.equipped.p1.title;
      }
      if (raw.equipped.p2 && typeof raw.equipped.p2 === 'object') {
        merged.equipped.p2.character = raw.equipped.p2.character || def.equipped.p2.character;
        merged.equipped.p2.throwable = raw.equipped.p2.throwable || def.equipped.p2.throwable;
        merged.equipped.p2.heartStyle = raw.equipped.p2.heartStyle || def.equipped.p2.heartStyle;
        merged.equipped.p2.title = raw.equipped.p2.title || def.equipped.p2.title;
      }
      merged.equipped.arena = raw.equipped.arena || def.equipped.arena;
    }

    if (raw.settings && typeof raw.settings === 'object') {
      merged.settings.muted = Boolean(raw.settings.muted);
      merged.settings.musicEnabled = raw.settings.musicEnabled !== undefined ? Boolean(raw.settings.musicEnabled) : true;
      merged.settings.p2FlippedPortrait = raw.settings.p2FlippedPortrait !== undefined ? Boolean(raw.settings.p2FlippedPortrait) : true;
    }

    if (raw.stats && typeof raw.stats === 'object') {
      merged.stats.totalWordsSolved = Number(raw.stats.totalWordsSolved) || 0;
      merged.stats.totalHeartsShattered = Number(raw.stats.totalHeartsShattered) || 0;
      merged.stats.totalMatchesPlayed = Number(raw.stats.totalMatchesPlayed) || 0;
      merged.stats.bestWinStreak = Number(raw.stats.bestWinStreak) || 0;
    }

    if (raw.leaderboard && typeof raw.leaderboard === 'object') {
      var lbKeys = Object.keys(raw.leaderboard);
      for (var i = 0; i < lbKeys.length; i++) {
        var key = lbKeys[i];
        var entry = raw.leaderboard[key];
        if (entry && typeof entry === 'object' && typeof entry.name === 'string') {
          merged.leaderboard[key] = {
            name: entry.name,
            wins: Number(entry.wins) || 0,
            losses: Number(entry.losses) || 0,
            currentStreak: Number(entry.currentStreak) || 0,
            bestStreak: Number(entry.bestStreak) || 0,
            wordsSolved: Number(entry.wordsSolved) || 0,
            fastestSolveMs: typeof entry.fastestSolveMs === 'number' ? entry.fastestSolveMs : null,
            lastPlayedAt: Number(entry.lastPlayedAt) || 0
          };
        }
      }
    }

    if (raw.daily && typeof raw.daily === 'object') {
      merged.daily.completedDates = raw.daily.completedDates && typeof raw.daily.completedDates === 'object'
        ? JSON.parse(JSON.stringify(raw.daily.completedDates))
        : {};
      merged.daily.dailyStreak = Number(raw.daily.dailyStreak) || 0;
      merged.daily.lastCompletedDate = typeof raw.daily.lastCompletedDate === 'string' ? raw.daily.lastCompletedDate : null;
      merged.daily.bestDailyTimeMs = typeof raw.daily.bestDailyTimeMs === 'number' ? raw.daily.bestDailyTimeMs : null;
    }

    return merged;
  }

  function hasLocalStorage() {
    try {
      return typeof root.localStorage !== 'undefined' && root.localStorage !== null;
    } catch (e) {
      return false;
    }
  }

  function load() {
    if (hasLocalStorage()) {
      try {
        var rawStr = root.localStorage.getItem(STORAGE_KEY);
        if (rawStr) {
          var parsed = JSON.parse(rawStr);
          var merged = mergeSaveData(parsed);
          memoryFallback = merged;
          return merged;
        }
      } catch (e) {
        // Ignore parse/storage errors and fall back safely
      }
    }
    if (!memoryFallback) {
      memoryFallback = createDefaultSave();
    }
    return mergeSaveData(memoryFallback);
  }

  function save(data) {
    var normalized = mergeSaveData(data);
    memoryFallback = normalized;
    if (hasLocalStorage()) {
      try {
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      } catch (e) {
        // QuotaExceededError or private mode restriction — memoryFallback stays intact
      }
    }
    return normalized;
  }

  function getLevel(xp) {
    var safeXp = typeof xp === 'number' && xp > 0 ? xp : 0;
    return Math.floor(safeXp / XP_PER_LEVEL) + 1;
  }

  function getLevelProgress(xp) {
    var safeXp = typeof xp === 'number' && xp > 0 ? xp : 0;
    var level = getLevel(safeXp);
    var currentXpInLevel = safeXp % XP_PER_LEVEL;
    return {
      level: level,
      xp: safeXp,
      currentXpInLevel: currentXpInLevel,
      xpPerLevel: XP_PER_LEVEL,
      progressRatio: currentXpInLevel / XP_PER_LEVEL
    };
  }

  function getCoins() {
    return load().coins;
  }

  function getXp() {
    return load().xp;
  }

  function addCoins(amount) {
    var data = load();
    var delta = Math.floor(Number(amount) || 0);
    data.coins = Math.max(0, data.coins + delta);
    save(data);
    return data.coins;
  }

  function addXp(amount) {
    var data = load();
    var oldLevel = getLevel(data.xp);
    var delta = Math.max(0, Math.floor(Number(amount) || 0));
    data.xp += delta;
    var newlyUnlockedTitles = checkAndAwardMilestones(data);
    save(data);
    var newLevel = getLevel(data.xp);
    return {
      xp: data.xp,
      oldLevel: oldLevel,
      newLevel: newLevel,
      leveledUp: newLevel > oldLevel,
      newlyUnlockedTitles: newlyUnlockedTitles
    };
  }

  function isUnlocked(category, itemId) {
    var catKey = normalizeCategoryKey(category);
    if (!catKey) {
      return false;
    }
    var data = load();
    return data.unlocked[catKey].indexOf(itemId) !== -1;
  }

  function buyItem(category, itemId) {
    var catKey = normalizeCategoryKey(category);
    if (!catKey) {
      return { ok: false, reason: 'invalid_category' };
    }
    var item = findCatalogItem(catKey, itemId);
    if (!item) {
      return { ok: false, reason: 'item_not_found' };
    }
    if (item.milestoneOnly) {
      return { ok: false, reason: 'milestone_only' };
    }

    var data = load();
    if (data.unlocked[catKey].indexOf(itemId) !== -1) {
      return { ok: false, reason: 'already_unlocked', coins: data.coins };
    }

    var price = Number(item.price) || 0;
    if (data.coins < price) {
      return { ok: false, reason: 'insufficient_coins', coins: data.coins, price: price };
    }

    data.coins -= price;
    data.unlocked[catKey].push(itemId);
    save(data);

    return {
      ok: true,
      item: item,
      category: catKey,
      coins: data.coins,
      unlocked: data.unlocked[catKey].slice()
    };
  }

  function equipItem(category, itemId, playerSlot) {
    var catKey = normalizeCategoryKey(category);
    if (!catKey) {
      return { ok: false, reason: 'invalid_category' };
    }
    var item = findCatalogItem(catKey, itemId);
    if (!item) {
      return { ok: false, reason: 'item_not_found' };
    }

    var data = load();
    if (data.unlocked[catKey].indexOf(itemId) === -1) {
      return { ok: false, reason: 'locked' };
    }

    if (catKey === 'arenas') {
      data.equipped.arena = itemId;
    } else {
      var slot = playerSlot === 'p2' ? 'p2' : 'p1';
      var equipKey = getSingularEquipKey(catKey);
      data.equipped[slot][equipKey] = itemId;
    }

    save(data);
    return {
      ok: true,
      equipped: JSON.parse(JSON.stringify(data.equipped))
    };
  }

  function getEquipped(playerSlot) {
    var data = load();
    if (playerSlot === 'p1' || playerSlot === 'p2') {
      return Object.assign({}, data.equipped[playerSlot]);
    }
    return JSON.parse(JSON.stringify(data.equipped));
  }

  function getAudioPrefs() {
    var settings = load().settings;
    return {
      muted: Boolean(settings.muted),
      musicEnabled: Boolean(settings.musicEnabled)
    };
  }

  function setAudioPrefs(prefs) {
    var data = load();
    if (prefs && typeof prefs === 'object') {
      if (prefs.muted !== undefined) {
        data.settings.muted = Boolean(prefs.muted);
      }
      if (prefs.musicEnabled !== undefined) {
        data.settings.musicEnabled = Boolean(prefs.musicEnabled);
      }
    }
    save(data);
    return getAudioPrefs();
  }

  function getSettings() {
    return Object.assign({}, load().settings);
  }

  function setSettings(partial) {
    var data = load();
    if (partial && typeof partial === 'object') {
      if (partial.muted !== undefined) {
        data.settings.muted = Boolean(partial.muted);
      }
      if (partial.musicEnabled !== undefined) {
        data.settings.musicEnabled = Boolean(partial.musicEnabled);
      }
      if (partial.p2FlippedPortrait !== undefined) {
        data.settings.p2FlippedPortrait = Boolean(partial.p2FlippedPortrait);
      }
    }
    save(data);
    return getSettings();
  }

  function upsertLeaderboardPlayer(data, rawName, fallbackName) {
    var trimmed = typeof rawName === 'string' ? rawName.trim() : '';
    var displayName = (trimmed || fallbackName || 'Player').slice(0, 14);
    var key = displayName.toLowerCase();
    var existing = data.leaderboard[key];
    if (!existing) {
      existing = {
        name: displayName,
        wins: 0,
        losses: 0,
        currentStreak: 0,
        bestStreak: 0,
        wordsSolved: 0,
        fastestSolveMs: null,
        lastPlayedAt: Date.now()
      };
      data.leaderboard[key] = existing;
    } else {
      // Preserve latest casing of the player's trimmed name
      existing.name = displayName;
      existing.lastPlayedAt = Date.now();
    }
    return existing;
  }

  function checkAndAwardMilestones(data) {
    var newlyUnlocked = [];
    var unlockedTitles = data.unlocked.titles;
    var level = getLevel(data.xp);

    function unlockTitle(id) {
      if (unlockedTitles.indexOf(id) === -1) {
        unlockedTitles.push(id);
        newlyUnlocked.push(id);
      }
    }

    unlockTitle('word_rookie');

    var maxLeaderboardStreak = 0;
    var keys = Object.keys(data.leaderboard || {});
    for (var i = 0; i < keys.length; i++) {
      var entry = data.leaderboard[keys[i]];
      if (entry && entry.bestStreak > maxLeaderboardStreak) {
        maxLeaderboardStreak = entry.bestStreak;
      }
    }
    var bestStreakOverall = Math.max(data.stats.bestWinStreak || 0, maxLeaderboardStreak);
    data.stats.bestWinStreak = bestStreakOverall;

    if (bestStreakOverall >= 3) {
      unlockTitle('streak_master');
    }
    if ((data.stats.totalHeartsShattered || 0) >= 25) {
      unlockTitle('heartbreaker');
    }
    if ((data.stats.totalWordsSolved || 0) >= 100 || level >= 5) {
      unlockTitle('grand_lexicon');
    }

    return newlyUnlocked;
  }

  function recordMatchResult(result) {
    var res = result || {};
    var data = load();
    var oldLevel = getLevel(data.xp);

    var winnerIdx = res.winnerIdx === 1 ? 1 : 0;
    var p1IsBot = Boolean(res.p1IsBot);
    var p2IsBot = Boolean(res.p2IsBot);

    var p1Stats = res.p1Stats || {};
    var p2Stats = res.p2Stats || {};

    var p1Rec = null;
    var p2Rec = null;

    if (!p1IsBot) {
      p1Rec = upsertLeaderboardPlayer(data, res.p1Name, 'Player 1');
      p1Rec.wordsSolved += Number(p1Stats.wordsSolved) || 0;
      if (typeof p1Stats.fastestSolveMs === 'number' && p1Stats.fastestSolveMs > 0) {
        p1Rec.fastestSolveMs = p1Rec.fastestSolveMs === null
          ? p1Stats.fastestSolveMs
          : Math.min(p1Rec.fastestSolveMs, p1Stats.fastestSolveMs);
      }
      data.stats.totalWordsSolved += Number(p1Stats.wordsSolved) || 0;
      data.stats.totalHeartsShattered += Number(p1Stats.heartsShattered) || 0;
    }

    if (!p2IsBot) {
      p2Rec = upsertLeaderboardPlayer(data, res.p2Name, 'Player 2');
      p2Rec.wordsSolved += Number(p2Stats.wordsSolved) || 0;
      if (typeof p2Stats.fastestSolveMs === 'number' && p2Stats.fastestSolveMs > 0) {
        p2Rec.fastestSolveMs = p2Rec.fastestSolveMs === null
          ? p2Stats.fastestSolveMs
          : Math.min(p2Rec.fastestSolveMs, p2Stats.fastestSolveMs);
      }
      data.stats.totalWordsSolved += Number(p2Stats.wordsSolved) || 0;
      data.stats.totalHeartsShattered += Number(p2Stats.heartsShattered) || 0;
    }

    var winnerRec = winnerIdx === 0 ? p1Rec : p2Rec;
    var loserRec = winnerIdx === 0 ? p2Rec : p1Rec;

    if (winnerRec) {
      winnerRec.wins += 1;
      winnerRec.currentStreak += 1;
      if (winnerRec.currentStreak > winnerRec.bestStreak) {
        winnerRec.bestStreak = winnerRec.currentStreak;
      }
      if (winnerRec.bestStreak > data.stats.bestWinStreak) {
        data.stats.bestWinStreak = winnerRec.bestStreak;
      }
    }

    if (loserRec) {
      loserRec.losses += 1;
      loserRec.currentStreak = 0;
    }

    data.stats.totalMatchesPlayed += 1;

    var humanWon = winnerIdx === 0 ? !p1IsBot : !p2IsBot;
    var baseCoinsEarned = humanWon ? 50 : 15;
    var streakBonusCoins = humanWon && winnerRec && winnerRec.currentStreak >= 2 ? 10 : 0;
    var inMatchBonusCoins = Math.max(0, Math.floor(Number(res.bonusCoins) || 0));
    var xpEarned = humanWon ? 100 : 40;
    var coinsEarned = baseCoinsEarned + streakBonusCoins + inMatchBonusCoins;

    data.coins += coinsEarned;
    data.xp += xpEarned;

    var newlyUnlockedTitles = checkAndAwardMilestones(data);
    save(data);

    var newLevel = getLevel(data.xp);

    return {
      humanWon: humanWon,
      baseCoinsEarned: baseCoinsEarned,
      streakBonusCoins: streakBonusCoins,
      inMatchBonusCoins: inMatchBonusCoins,
      coinsEarned: coinsEarned,
      xpEarned: xpEarned,
      totalCoins: data.coins,
      totalXp: data.xp,
      oldLevel: oldLevel,
      newLevel: newLevel,
      leveledUp: newLevel > oldLevel,
      newlyUnlockedTitles: newlyUnlockedTitles,
      winnerStreak: winnerRec ? winnerRec.currentStreak : 0,
      winnerRecord: winnerRec ? Object.assign({}, winnerRec) : null,
      loserRecord: loserRec ? Object.assign({}, loserRec) : null
    };
  }

  function getPreviousDateStr(dateStr) {
    var parts = String(dateStr || '').split('-');
    if (parts.length !== 3) {
      return null;
    }
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    if (!y || !m || !d) {
      return null;
    }
    var dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    var yy = dt.getFullYear();
    var mm = String(dt.getMonth() + 1).padStart(2, '0');
    var dd = String(dt.getDate()).padStart(2, '0');
    return yy + '-' + mm + '-' + dd;
  }

  function recordDailyResult(params) {
    var p = params || {};
    var dateStr = String(p.dateStr || '');
    var timeMs = Math.max(0, Math.round(Number(p.timeMs) || 0));
    var mistakes = Math.max(0, Math.floor(Number(p.mistakes) || 0));
    var parTimeMs = Number(p.parTimeMs) || 35000;
    var wordCount = Math.max(0, Math.floor(Number(p.wordCount) || 5));

    var data = load();
    var oldLevel = getLevel(data.xp);
    var parCleared = timeMs <= parTimeMs;
    var alreadyCompleted = Boolean(data.daily.completedDates[dateStr]);

    if (data.daily.bestDailyTimeMs === null || timeMs < data.daily.bestDailyTimeMs) {
      data.daily.bestDailyTimeMs = timeMs;
    }

    if (alreadyCompleted) {
      save(data);
      return {
        alreadyCompleted: true,
        parCleared: parCleared,
        coinsEarned: 0,
        parBonusCoins: 0,
        xpEarned: 0,
        dailyStreak: data.daily.dailyStreak,
        bestDailyTimeMs: data.daily.bestDailyTimeMs,
        totalCoins: data.coins,
        totalXp: data.xp,
        oldLevel: oldLevel,
        newLevel: oldLevel,
        leveledUp: false,
        newlyUnlockedTitles: []
      };
    }

    var baseCoins = 75;
    var parBonusCoins = parCleared ? 25 : 0;
    var coinsEarned = baseCoins + parBonusCoins;
    var xpEarned = 80;

    var prevDay = getPreviousDateStr(dateStr);
    if (data.daily.lastCompletedDate === prevDay) {
      data.daily.dailyStreak += 1;
    } else {
      data.daily.dailyStreak = 1;
    }
    data.daily.lastCompletedDate = dateStr;

    data.daily.completedDates[dateStr] = {
      completedAt: Date.now(),
      timeMs: timeMs,
      parCleared: parCleared,
      mistakes: mistakes,
      coinsEarned: coinsEarned,
      xpEarned: xpEarned
    };

    data.coins += coinsEarned;
    data.xp += xpEarned;
    data.stats.totalWordsSolved += wordCount;

    var newlyUnlockedTitles = checkAndAwardMilestones(data);
    save(data);
    var newLevel = getLevel(data.xp);

    return {
      alreadyCompleted: false,
      parCleared: parCleared,
      baseCoins: baseCoins,
      parBonusCoins: parBonusCoins,
      coinsEarned: coinsEarned,
      xpEarned: xpEarned,
      dailyStreak: data.daily.dailyStreak,
      bestDailyTimeMs: data.daily.bestDailyTimeMs,
      totalCoins: data.coins,
      totalXp: data.xp,
      oldLevel: oldLevel,
      newLevel: newLevel,
      leveledUp: newLevel > oldLevel,
      newlyUnlockedTitles: newlyUnlockedTitles
    };
  }

  function getDailyStatus(dateStr) {
    var data = load();
    return {
      completedToday: Boolean(dateStr && data.daily.completedDates[dateStr]),
      todayRecord: dateStr ? (data.daily.completedDates[dateStr] || null) : null,
      dailyStreak: data.daily.dailyStreak,
      bestDailyTimeMs: data.daily.bestDailyTimeMs,
      lastCompletedDate: data.daily.lastCompletedDate
    };
  }

  function getLeaderboard() {
    var data = load();
    var list = [];
    var keys = Object.keys(data.leaderboard);
    for (var i = 0; i < keys.length; i++) {
      var e = data.leaderboard[keys[i]];
      var total = e.wins + e.losses;
      var winRate = total > 0 ? Math.round((e.wins / total) * 100) : 0;
      list.push({
        name: e.name,
        wins: e.wins,
        losses: e.losses,
        matches: total,
        winRate: winRate,
        currentStreak: e.currentStreak,
        bestStreak: e.bestStreak,
        wordsSolved: e.wordsSolved,
        fastestSolveMs: e.fastestSolveMs
      });
    }

    list.sort(function (a, b) {
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }
      if (b.winRate !== a.winRate) {
        return b.winRate - a.winRate;
      }
      if (b.bestStreak !== a.bestStreak) {
        return b.bestStreak - a.bestStreak;
      }
      return b.wordsSolved - a.wordsSolved;
    });

    return list;
  }

  function resetLeaderboard() {
    var data = load();
    data.leaderboard = {};
    save(data);
    return true;
  }

  root.WSD.Storage = {
    STORAGE_KEY: STORAGE_KEY,
    load: load,
    save: save,
    getData: load,
    getLevel: getLevel,
    getLevelProgress: getLevelProgress,
    getCoins: getCoins,
    getXp: getXp,
    addCoins: addCoins,
    addXp: addXp,
    isUnlocked: isUnlocked,
    buyItem: buyItem,
    equipItem: equipItem,
    getEquipped: getEquipped,
    getAudioPrefs: getAudioPrefs,
    setAudioPrefs: setAudioPrefs,
    getSettings: getSettings,
    setSettings: setSettings,
    recordMatchResult: recordMatchResult,
    recordDailyResult: recordDailyResult,
    getDailyStatus: getDailyStatus,
    getLeaderboard: getLeaderboard,
    resetLeaderboard: resetLeaderboard,
    checkAndAwardMilestones: function () {
      var data = load();
      var newly = checkAndAwardMilestones(data);
      save(data);
      return newly;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
