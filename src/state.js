(function (root) {
  'use strict';

  root.WSD = root.WSD || {};

  var SCREENS = Object.freeze({
    MENU: 'MENU',
    SETUP: 'SETUP',
    COUNTDOWN: 'COUNTDOWN',
    PLAYING: 'PLAYING',
    DAILY: 'DAILY',
    SHOP: 'SHOP',
    LEADERBOARD: 'LEADERBOARD',
    HOWTO: 'HOWTO',
    RESULTS: 'RESULTS'
  });

  var PHASES = Object.freeze({
    COUNTDOWN: 'COUNTDOWN',
    WORD_ACTIVE: 'WORD_ACTIVE',
    BUZZ_TYPING: 'BUZZ_TYPING',
    BUZZ_COUNTER: 'BUZZ_COUNTER',
    PROJECTILE_FLIGHT: 'PROJECTILE_FLIGHT',
    IMPACT_RESOLVE: 'IMPACT_RESOLVE',
    SET_END: 'SET_END',
    MATCH_END: 'MATCH_END',
    PAUSED: 'PAUSED'
  });

  var MODES = Object.freeze({
    QUICK_STRIKE: 'quick_strike',
    BUZZ_TYPE: 'buzz_type',
    QWERTY_DIRECT: 'qwerty_direct'
  });

  var CATEGORIES = Object.freeze([
    'Animals',
    'Food & Drink',
    'Science & Space',
    'Sports & Games',
    'Nature & World',
    'Everyday Tech'
  ]);

  var POWERUP_IDS = Object.freeze([
    'double_throw',
    'shield',
    'freeze',
    'reveal',
    'heal'
  ]);

  var CONSTANTS = Object.freeze({
    MAX_HEARTS: 5,
    MAX_NAME_LENGTH: 14,
    COUNTDOWN_MS: 1500,
    SET_END_MS: 1800,
    LOCKOUT_QUICK_MS: 1800,
    LOCKOUT_BUZZ_MS: 2000,
    BUZZ_WINDOW_MS: 5000,
    FREEZE_MS: 3000,
    SUDDEN_REVEAL_BONUS_MS: 5000,
    MISS_BANNER_MS: 900,
    FLIGHT_DURATION_MS: 440,
    IMPACT_RESOLVE_MS: 560,
    IMPACT_BLOCKED_MS: 650,
    SLOTS_FULL_BONUS_COINS: 5,
    CRATE_MIN_WORD: 3,
    CRATE_CHANCE: 0.30,
    TIER_TIMES_MS: Object.freeze({
      1: 14000,
      2: 11000,
      3: 9000
    }),
    DAILY_WORD_COUNT: 5,
    DAILY_PAR_TIME_MS: 35000,
    DAILY_WRONG_PENALTY_MS: 1500,
    DAILY_WOBBLE_MS: 800,
    XP_PER_LEVEL: 250
  });

  var CATALOG = Object.freeze({
    characters: Object.freeze([
      Object.freeze({
        id: 'robo_wiz',
        name: 'Robo-Wiz',
        price: 0,
        starter: true,
        asset: 'assets/characters/robo_wiz.png',
        accent: '#3B82F6',
        tagline: 'Arcane circuits & golden sparks'
      }),
      Object.freeze({
        id: 'knight_bot',
        name: 'Knight-Bot',
        price: 0,
        starter: true,
        asset: 'assets/characters/knight_bot.png',
        accent: '#F43F5E',
        tagline: 'Clockwork armor & buckler bash'
      }),
      Object.freeze({
        id: 'astro_cat',
        name: 'Astro Cat',
        price: 200,
        starter: false,
        asset: 'assets/characters/astro_cat.png',
        accent: '#FB923C',
        tagline: 'Zero-G reflexes & cosmic purr'
      }),
      Object.freeze({
        id: 'dino_champ',
        name: 'Dino Champ',
        price: 350,
        starter: false,
        asset: 'assets/characters/dino_champ.png',
        accent: '#22C55E',
        tagline: 'Prehistoric power & toothy grins'
      })
    ]),

    throwables: Object.freeze([
      Object.freeze({
        id: 'tomato',
        name: 'Splat Tomato',
        price: 0,
        starter: true,
        asset: 'assets/projectiles/tomato.png',
        color: '#F43F5E'
      }),
      Object.freeze({
        id: 'snowball',
        name: 'Frosty Snowball',
        price: 100,
        starter: false,
        asset: 'assets/projectiles/snowball.png',
        color: '#22D3EE'
      }),
      Object.freeze({
        id: 'pie',
        name: 'Cream Pie',
        price: 150,
        starter: false,
        asset: 'assets/projectiles/pie.png',
        color: '#FB923C'
      }),
      Object.freeze({
        id: 'paper_plane',
        name: 'Turbo Paper Plane',
        price: 200,
        starter: false,
        asset: 'assets/projectiles/paper_plane.png',
        color: '#3B82F6'
      }),
      Object.freeze({
        id: 'fireball',
        name: 'Blazing Fireball',
        price: 300,
        starter: false,
        asset: 'assets/projectiles/fireball.png',
        color: '#FACC15'
      }),
      Object.freeze({
        id: 'lightning',
        name: 'Volt Bolt',
        price: 450,
        starter: false,
        asset: 'assets/projectiles/lightning.png',
        color: '#FACC15'
      })
    ]),

    heartStyles: Object.freeze([
      Object.freeze({
        id: 'ruby',
        name: 'Classic Ruby',
        price: 0,
        starter: true,
        cssClass: 'heart-style-ruby',
        asset: 'assets/hearts/heart_full.png',
        color: '#F43F5E'
      }),
      Object.freeze({
        id: 'crystal',
        name: 'Crystal Ice',
        price: 120,
        starter: false,
        cssClass: 'heart-style-crystal',
        asset: 'assets/hearts/heart_full.png',
        color: '#22D3EE'
      }),
      Object.freeze({
        id: 'gold_star',
        name: 'Golden Star',
        price: 220,
        starter: false,
        cssClass: 'heart-style-gold_star',
        asset: 'assets/hearts/heart_full.png',
        color: '#FACC15'
      }),
      Object.freeze({
        id: 'neon_flame',
        name: 'Neon Flame',
        price: 320,
        starter: false,
        cssClass: 'heart-style-neon_flame',
        asset: 'assets/hearts/heart_full.png',
        color: '#FB923C'
      })
    ]),

    arenas: Object.freeze([
      Object.freeze({
        id: 'playground',
        name: 'Sunny Playground',
        price: 0,
        starter: true,
        asset: 'assets/arenas/sunny_park.png',
        accent: '#22C55E'
      }),
      Object.freeze({
        id: 'volcano',
        name: 'Volcano Dojo',
        price: 180,
        starter: false,
        asset: 'assets/arenas/volcano_dojo.png',
        accent: '#FB923C'
      }),
      Object.freeze({
        id: 'space',
        name: 'Space Deck',
        price: 0,
        starter: true,
        asset: 'assets/arenas/space_deck.png',
        accent: '#3B82F6'
      }),
      Object.freeze({
        id: 'candy',
        name: 'Candy Castle',
        price: 350,
        starter: false,
        asset: 'assets/arenas/candy_castle.png',
        accent: '#F43F5E'
      })
    ]),

    titles: Object.freeze([
      Object.freeze({
        id: 'word_rookie',
        name: 'Word Rookie',
        price: 0,
        starter: true,
        milestoneOnly: true,
        requirement: 'Unlocked at start'
      }),
      Object.freeze({
        id: 'streak_master',
        name: 'Streak Master',
        price: 0,
        starter: false,
        milestoneOnly: true,
        requirement: 'Reach a 3-Win Streak in Local Duel'
      }),
      Object.freeze({
        id: 'heartbreaker',
        name: 'Heartbreaker',
        price: 0,
        starter: false,
        milestoneOnly: true,
        requirement: 'Shatter 25 total opponent hearts'
      }),
      Object.freeze({
        id: 'grand_lexicon',
        name: 'Grand Lexicon',
        price: 0,
        starter: false,
        milestoneOnly: true,
        requirement: 'Solve 100 total words or reach Level 5'
      })
    ]),

    powerups: Object.freeze([
      Object.freeze({
        id: 'double_throw',
        name: 'Double Throw',
        icon: '💥',
        badge: '2x',
        asset: 'assets/powerups/double_throw.png',
        description: 'Next landed projectile deals 2 hearts damage'
      }),
      Object.freeze({
        id: 'shield',
        name: 'Shield',
        icon: '🛡️',
        badge: '🛡️',
        asset: 'assets/powerups/shield.png',
        description: 'Blocks 100% of the next incoming projectile'
      }),
      Object.freeze({
        id: 'freeze',
        name: 'Freeze',
        icon: '❄️',
        badge: '❄️',
        asset: 'assets/powerups/freeze.png',
        description: 'Freezes opponent inputs for 3.0s'
      }),
      Object.freeze({
        id: 'reveal',
        name: 'Reveal-a-Letter',
        icon: '🔍',
        badge: '🔍',
        asset: 'assets/powerups/reveal.png',
        description: 'Reveals 1 blank & eliminates 1 wrong option'
      }),
      Object.freeze({
        id: 'heal',
        name: 'Heart Heal',
        icon: '💚',
        badge: '+1♥',
        asset: 'assets/powerups/heal.png',
        description: 'Restores +1 lost heart (up to 5)'
      })
    ]),

    hearts: Object.freeze({
      full: 'assets/hearts/heart_full.png',
      cracked: 'assets/hearts/heart_cracked.png',
      broken: 'assets/hearts/heart_broken.png'
    }),

    fx: Object.freeze({
      splatBoom: 'assets/fx/splat_boom.png',
      shieldBubble: 'assets/fx/shield_bubble.png'
    }),

    ui: Object.freeze({
      logo: 'assets/ui/logo.png',
      trophy: 'assets/ui/trophy.png',
      coin: 'assets/ui/coin.png'
    })
  });

  function pickRandomPowerUp(rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    return POWERUP_IDS[Math.floor(rand() * POWERUP_IDS.length)];
  }

  function sanitizeName(name, fallback) {
    var trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed) {
      return fallback;
    }
    return trimmed.slice(0, CONSTANTS.MAX_NAME_LENGTH);
  }

  function getCatalogItem(category, itemId) {
    var list = CATALOG[category];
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

  function createPlayerState(index, config, rng) {
    var cfg = config || {};
    var isBot = Boolean(cfg.isBot && index === 1);
    var defaultName = index === 0 ? 'Player 1' : (isBot ? 'Robo-Bot' : 'Player 2');
    var defaultSkin = index === 0 ? 'robo_wiz' : 'knight_bot';

    return {
      index: index,
      name: sanitizeName(cfg.name, defaultName),
      isBot: isBot,
      botDifficulty: cfg.botDifficulty || 'medium',
      skin: cfg.skin || defaultSkin,
      throwable: cfg.throwable || 'tomato',
      heartStyle: cfg.heartStyle || 'ruby',
      title: cfg.title || 'word_rookie',
      hearts: CONSTANTS.MAX_HEARTS,
      setsWon: 0,
      slots: [pickRandomPowerUp(rng), null],
      streak: 0,
      doubleThrowActive: false,
      shieldActive: false,
      frozenMs: 0,
      lockoutMs: 0,
      revealedExtraIndices: [],
      eliminatedOptions: [],
      usedRevealOnWord: false,
      lockedBlanks: {},
      keyStates: {},
      wordsSolved: 0,
      heartsShattered: 0,
      fastestSolveMs: null,
      wrongAnswers: 0,
      bonusCoins: 0,
      hitFlashMs: 0,
      healFlashMs: 0,
      throwAnimMs: 0
    };
  }

  function createMatchState(config, rng) {
    var cfg = config || {};
    var bestOf = cfg.bestOf === 5 ? 5 : 3;
    var targetSets = bestOf === 5 ? 3 : 2;
    var mode = cfg.mode === MODES.BUZZ_TYPE
      ? MODES.BUZZ_TYPE
      : (cfg.mode === MODES.QWERTY_DIRECT ? MODES.QWERTY_DIRECT : MODES.QUICK_STRIKE);

    return {
      mode: mode,
      bestOf: bestOf,
      targetSets: targetSets,
      category: cfg.category || 'All Categories',
      arena: cfg.arena || 'playground',
      phase: PHASES.COUNTDOWN,
      pausedFromPhase: null,
      phaseTimerMs: CONSTANTS.COUNTDOWN_MS,
      currentSet: 1,
      setWordNumber: 0,
      totalWordsPlayed: 0,
      prevWordHadCrate: false,
      elapsedMatchMs: 0,
      sessionUsedWordIds: cfg.sessionUsedWordIds instanceof Set ? cfg.sessionUsedWordIds : new Set(),
      players: [
        createPlayerState(0, cfg.p1, rng),
        createPlayerState(1, cfg.p2, rng)
      ],
      word: null,
      projectile: null,
      resolveKind: null,
      bannerMessage: '',
      setWinnerIdx: null,
      winnerIdx: null,
      loserIdx: null,
      lastCountdownBeat: null
    };
  }

  function createAppState() {
    return {
      screen: SCREENS.MENU,
      isTransitioning: false,
      p2FlippedPortrait: true,
      lastSetup: {
        mode: MODES.QUICK_STRIKE,
        bestOf: 3,
        category: 'All Categories',
        p1Name: 'Player 1',
        p2Name: 'Player 2',
        p2IsBot: false,
        botDifficulty: 'medium'
      },
      match: null,
      daily: null,
      lastMatchSummary: null
    };
  }

  root.WSD.State = {
    SCREENS: SCREENS,
    PHASES: PHASES,
    MODES: MODES,
    CATEGORIES: CATEGORIES,
    POWERUP_IDS: POWERUP_IDS,
    CONSTANTS: CONSTANTS,
    CATALOG: CATALOG,
    sanitizeName: sanitizeName,
    getCatalogItem: getCatalogItem,
    pickRandomPowerUp: pickRandomPowerUp,
    createPlayerState: createPlayerState,
    createMatchState: createMatchState,
    createAppState: createAppState
  };
})(typeof window !== 'undefined' ? window : globalThis);
