(function (global) {
    'use strict';

    var WSD = global.WSD = global.WSD || {};

    var STORAGE_KEY = 'wsd_audio_v1';
    var BPM = 120;
    var STEP_SEC = (60 / BPM) / 2; // 8th-note grid = 0.25s at 120 BPM
    var LOOKAHEAD_SEC = 0.14;
    var SCHEDULER_INTERVAL_MS = 45;
    var MUSIC_BUS_GAIN = 0.14;
    var SFX_BUS_GAIN = 0.85;

    var state = {
        ctx: null,
        masterGain: null,
        sfxBus: null,
        musicBus: null,
        compressor: null,
        noiseBuffer: null,
        unlocked: false,
        muted: false,
        musicEnabled: true,
        wantsMusic: false,
        musicRunning: false,
        musicPaused: false,
        schedulerId: null,
        nextNoteTime: 0,
        stepIndex: 0
    };

    // -------------------------------------------------------------------------
    // Persistence helpers (safe on file://, private browsing, or missing Storage)
    // -------------------------------------------------------------------------
    function loadPreferences() {
        try {
            if (WSD.Storage && typeof WSD.Storage.getSettings === 'function') {
                var s = WSD.Storage.getSettings();
                if (s && typeof s === 'object') {
                    if (typeof s.muted === 'boolean') state.muted = s.muted;
                    if (typeof s.musicEnabled === 'boolean') state.musicEnabled = s.musicEnabled;
                    return;
                }
            }
        } catch (_) { /* ignore */ }

        try {
            if (global.localStorage) {
                var raw = global.localStorage.getItem(STORAGE_KEY);
                if (raw) {
                    var parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object') {
                        if (typeof parsed.muted === 'boolean') state.muted = parsed.muted;
                        if (typeof parsed.musicEnabled === 'boolean') state.musicEnabled = parsed.musicEnabled;
                    }
                }
            }
        } catch (_) { /* ignore */ }
    }

    function savePreferences() {
        try {
            if (global.localStorage) {
                global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                    muted: state.muted,
                    musicEnabled: state.musicEnabled
                }));
            }
        } catch (_) { /* ignore */ }

        try {
            if (WSD.Storage && typeof WSD.Storage.setAudioPrefs === 'function') {
                WSD.Storage.setAudioPrefs({
                    muted: state.muted,
                    musicEnabled: state.musicEnabled
                });
            }
        } catch (_) { /* ignore */ }
    }

    loadPreferences();

    // -------------------------------------------------------------------------
    // AudioContext Lifecycle & Safe Unlock
    // -------------------------------------------------------------------------
    function getAudioContextClass() {
        return global.AudioContext || global.webkitAudioContext || null;
    }

    function createNoiseBuffer(ctx) {
        try {
            var sampleRate = ctx.sampleRate || 44100;
            var length = Math.floor(sampleRate * 1.0);
            var buffer = ctx.createBuffer(1, length, sampleRate);
            var data = buffer.getChannelData(0);
            for (var i = 0; i < length; i++) {
                data[i] = Math.random() * 2 - 1;
            }
            return buffer;
        } catch (_) {
            return null;
        }
    }

    function ensureContext() {
        if (state.ctx) return state.ctx;
        var AudioCtx = getAudioContextClass();
        if (!AudioCtx) return null;

        try {
            var ctx = new AudioCtx();
            var masterGain = ctx.createGain();
            var sfxBus = ctx.createGain();
            var musicBus = ctx.createGain();

            masterGain.gain.value = state.muted ? 0 : 1;
            sfxBus.gain.value = SFX_BUS_GAIN;
            musicBus.gain.value = MUSIC_BUS_GAIN;

            var sfxTarget = masterGain;
            if (typeof ctx.createDynamicsCompressor === 'function') {
                var comp = ctx.createDynamicsCompressor();
                comp.threshold.value = -14;
                comp.knee.value = 18;
                comp.ratio.value = 6;
                comp.attack.value = 0.003;
                comp.release.value = 0.15;
                comp.connect(masterGain);
                state.compressor = comp;
                sfxTarget = comp;
            }

            sfxBus.connect(sfxTarget);
            musicBus.connect(masterGain);
            masterGain.connect(ctx.destination);

            state.ctx = ctx;
            state.masterGain = masterGain;
            state.sfxBus = sfxBus;
            state.musicBus = musicBus;
            state.noiseBuffer = createNoiseBuffer(ctx);
            return ctx;
        } catch (_) {
            return null;
        }
    }

    function syncMasterGain() {
        if (!state.ctx || !state.masterGain) return;
        try {
            var now = state.ctx.currentTime;
            state.masterGain.gain.cancelScheduledValues(now);
            state.masterGain.gain.setValueAtTime(state.masterGain.gain.value, now);
            state.masterGain.gain.linearRampToValueAtTime(state.muted ? 0 : 1, now + 0.03);
        } catch (_) { /* ignore */ }
    }

    function unlock() {
        var ctx = ensureContext();
        if (!ctx) return false;

        try {
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                var p = ctx.resume();
                if (p && typeof p.catch === 'function') {
                    p.catch(function () {});
                }
            }

            if (!state.unlocked) {
                // Silent 1-sample buffer tick to unlock iOS Safari / mobile WebKit
                var silent = ctx.createBuffer(1, 1, 22050);
                var src = ctx.createBufferSource();
                src.buffer = silent;
                src.connect(ctx.destination);
                src.start(0);
                state.unlocked = true;
            }

            if (state.wantsMusic && !state.musicPaused && !state.muted && state.musicEnabled && !state.musicRunning) {
                beginMusicScheduler();
            }
            return true;
        } catch (_) {
            return false;
        }
    }

    // Attach passive one-time unlock listeners for seamless first-interaction unlock
    (function bindAutoUnlock() {
        if (!global.addEventListener) return;
        var events = ['pointerdown', 'touchstart', 'keydown', 'click'];
        function onFirstInteract() {
            unlock();
            for (var i = 0; i < events.length; i++) {
                global.removeEventListener(events[i], onFirstInteract, true);
            }
        }
        for (var i = 0; i < events.length; i++) {
            try {
                global.addEventListener(events[i], onFirstInteract, { capture: true, passive: true });
            } catch (_) {
                global.addEventListener(events[i], onFirstInteract, true);
            }
        }
    })();

    // -------------------------------------------------------------------------
    // Low-Level Synthesis Primitives
    // -------------------------------------------------------------------------
    function playTone(opts) {
        var ctx = state.ctx;
        if (!ctx) return;

        var start = opts.start != null ? opts.start : ctx.currentTime;
        var dur = Math.max(0.015, opts.duration || 0.12);
        var freq = Math.max(20, opts.freq || 440);
        var endFreq = opts.endFreq != null ? Math.max(20, opts.endFreq) : null;
        var gainVal = opts.gain != null ? opts.gain : 0.25;
        var attack = opts.attack != null ? opts.attack : 0.005;
        var type = opts.type || 'triangle';
        var bus = opts.bus || state.sfxBus;

        var osc = ctx.createOscillator();
        var env = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);

        if (endFreq !== null) {
            if (opts.linearPitch) {
                osc.frequency.linearRampToValueAtTime(endFreq, start + dur);
            } else {
                osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
            }
        }

        if (opts.detune) {
            osc.detune.setValueAtTime(opts.detune, start);
        }

        var outputNode = env;
        if (opts.filterFreq) {
            var filter = ctx.createBiquadFilter();
            filter.type = opts.filterType || 'lowpass';
            filter.frequency.setValueAtTime(opts.filterFreq, start);
            if (opts.filterEndFreq) {
                filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEndFreq), start + dur);
            }
            if (opts.filterQ) filter.Q.value = opts.filterQ;
            osc.connect(filter);
            filter.connect(env);
        } else {
            osc.connect(env);
        }

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(gainVal, start + Math.min(attack, dur * 0.4));
        env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        outputNode.connect(bus);
        osc.start(start);
        osc.stop(start + dur + 0.02);
    }

    function playNoise(opts) {
        var ctx = state.ctx;
        if (!ctx || !state.noiseBuffer) return;

        var start = opts.start != null ? opts.start : ctx.currentTime;
        var dur = Math.max(0.02, opts.duration || 0.15);
        var gainVal = opts.gain != null ? opts.gain : 0.2;
        var attack = opts.attack != null ? opts.attack : 0.004;
        var bus = opts.bus || state.sfxBus;

        var src = ctx.createBufferSource();
        src.buffer = state.noiseBuffer;

        var filter = ctx.createBiquadFilter();
        filter.type = opts.filterType || 'bandpass';
        filter.frequency.setValueAtTime(opts.filterFreq || 1200, start);
        if (opts.filterEndFreq) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEndFreq), start + dur);
        }
        filter.Q.value = opts.filterQ != null ? opts.filterQ : 1.5;

        var env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(gainVal, start + Math.min(attack, dur * 0.4));
        env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        src.connect(filter);
        filter.connect(env);
        env.connect(bus);

        src.start(start);
        src.stop(start + dur + 0.02);
    }

    function midiToHz(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    // -------------------------------------------------------------------------
    // Procedural Arcade Sound Effects Library
    // -------------------------------------------------------------------------
    var SFX = {
        // Snappy tactile UI pop
        click: function (t) {
            playTone({ start: t, type: 'triangle', freq: 720, endFreq: 310, duration: 0.048, gain: 0.24, attack: 0.002 });
            playTone({ start: t, type: 'sine', freq: 1150, endFreq: 540, duration: 0.032, gain: 0.12, attack: 0.001 });
        },

        // Bright rising synth pip (3, 2, 1)
        countdown: function (t, opts) {
            var step = opts && typeof opts.step === 'number' ? opts.step : 0;
            var base = step === 1 ? 698.46 : step === 2 ? 622.25 : 587.33;
            playTone({ start: t, type: 'triangle', freq: base, endFreq: base * 1.28, duration: 0.13, gain: 0.28, attack: 0.004 });
            playTone({ start: t, type: 'square', freq: base * 2, endFreq: base * 2.25, duration: 0.09, gain: 0.07, attack: 0.003, filterFreq: 2800 });
        },

        // Energetic major chord fanfare (FIGHT!)
        fight: function (t) {
            var chord = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
            for (var i = 0; i < chord.length; i++) {
                playTone({
                    start: t + i * 0.035,
                    type: 'sawtooth',
                    freq: chord[i],
                    duration: 0.36 - i * 0.02,
                    gain: 0.12,
                    attack: 0.008,
                    filterFreq: 1400,
                    filterEndFreq: 4200
                });
                playTone({
                    start: t + i * 0.035,
                    type: 'triangle',
                    freq: chord[i],
                    duration: 0.38 - i * 0.02,
                    gain: 0.16,
                    attack: 0.006
                });
            }
            // Punchy sub kick underneath
            playTone({ start: t, type: 'sine', freq: 165, endFreq: 48, duration: 0.18, gain: 0.34, attack: 0.002 });
        },

        // Crisp game-show buzzer ding
        buzz: function (t) {
            playTone({ start: t, type: 'triangle', freq: 880, duration: 0.22, gain: 0.28, attack: 0.002 });
            playTone({ start: t, type: 'sine', freq: 1318.5, duration: 0.26, gain: 0.2, attack: 0.002 });
            playTone({ start: t, type: 'square', freq: 1760, duration: 0.08, gain: 0.08, attack: 0.002, filterFreq: 3500 });
        },

        // Bright two-note positive chime
        correct: function (t) {
            playTone({ start: t, type: 'triangle', freq: 587.33, duration: 0.11, gain: 0.26, attack: 0.003 }); // D5
            playTone({ start: t + 0.075, type: 'triangle', freq: 880, duration: 0.22, gain: 0.30, attack: 0.003 }); // A5
            playTone({ start: t + 0.075, type: 'sine', freq: 1760, duration: 0.18, gain: 0.11, attack: 0.004 });
        },

        // Funny descending cartoon "wah-wah / boing" fail buzz
        wrong: function (t) {
            playTone({
                start: t,
                type: 'sawtooth',
                freq: 310,
                endFreq: 195,
                duration: 0.17,
                gain: 0.18,
                attack: 0.005,
                filterFreq: 1100,
                filterEndFreq: 550
            });
            playTone({
                start: t + 0.13,
                type: 'sawtooth',
                freq: 225,
                endFreq: 115,
                duration: 0.26,
                gain: 0.2,
                attack: 0.005,
                filterFreq: 950,
                filterEndFreq: 380
            });
            playTone({ start: t + 0.13, type: 'triangle', freq: 112, endFreq: 75, duration: 0.24, gain: 0.18, attack: 0.005 });
        },

        // Cartoon whoosh + pitch sweep
        throw: function (t) {
            playNoise({ start: t, filterType: 'bandpass', filterFreq: 500, filterEndFreq: 2400, filterQ: 1.6, duration: 0.19, gain: 0.22, attack: 0.015 });
            playTone({ start: t, type: 'sine', freq: 340, endFreq: 920, duration: 0.09, gain: 0.18, attack: 0.005 });
            playTone({ start: t + 0.085, type: 'sine', freq: 920, endFreq: 460, duration: 0.11, gain: 0.14, attack: 0.002 });
        },

        // Punchy comic splat + low thump
        hit: function (t) {
            // Low comic impact thump
            playTone({ start: t, type: 'sine', freq: 165, endFreq: 42, duration: 0.17, gain: 0.42, attack: 0.002 });
            // Squelchy resonant splat noise
            playNoise({ start: t, filterType: 'bandpass', filterFreq: 1900, filterEndFreq: 420, filterQ: 3.2, duration: 0.15, gain: 0.30, attack: 0.002 });
            // Cartoon spring boing overtone
            playTone({ start: t + 0.015, type: 'triangle', freq: 240, endFreq: 410, duration: 0.1, gain: 0.14, attack: 0.003 });
        },

        // Crystalline crack + descending pop
        heart_break: function (t) {
            // Crisp shatter crack noise
            playNoise({ start: t, filterType: 'highpass', filterFreq: 2200, filterEndFreq: 1100, filterQ: 1.2, duration: 0.11, gain: 0.24, attack: 0.001 });
            // Glassy descending shards
            var shards = [1975.5, 1480.0, 1108.7, 740.0];
            for (var i = 0; i < shards.length; i++) {
                playTone({
                    start: t + i * 0.032,
                    type: 'triangle',
                    freq: shards[i],
                    endFreq: shards[i] * 0.86,
                    duration: 0.11,
                    gain: 0.16 - i * 0.02,
                    attack: 0.002
                });
            }
            // Hollow descending pop
            playTone({ start: t + 0.04, type: 'sine', freq: 440, endFreq: 135, duration: 0.19, gain: 0.25, attack: 0.003 });
        },

        // Shimmering sci-fi deflect boing
        shield_block: function (t) {
            playTone({ start: t, type: 'sine', freq: 340, endFreq: 960, duration: 0.12, gain: 0.26, attack: 0.003 });
            playTone({ start: t + 0.09, type: 'triangle', freq: 960, endFreq: 540, duration: 0.18, gain: 0.22, attack: 0.003 });
            playTone({ start: t + 0.03, type: 'sine', freq: 1320, endFreq: 1980, duration: 0.22, gain: 0.12, attack: 0.008 });
            playNoise({ start: t, filterType: 'bandpass', filterFreq: 2600, filterEndFreq: 4200, filterQ: 4, duration: 0.14, gain: 0.10, attack: 0.004 });
        },

        // Icy crystalline shimmer + descending sparkle
        freeze: function (t) {
            playNoise({ start: t, filterType: 'highpass', filterFreq: 3200, filterQ: 2.2, duration: 0.34, gain: 0.18, attack: 0.015 });
            var notes = [2349.3, 2093.0, 1760.0, 1567.98, 1318.51];
            for (var i = 0; i < notes.length; i++) {
                playTone({
                    start: t + i * 0.048,
                    type: 'sine',
                    freq: notes[i],
                    duration: 0.20,
                    gain: 0.16,
                    attack: 0.003
                });
            }
        },

        // Magical twinkling arpeggio
        reveal: function (t) {
            var notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]; // C5 E5 G5 B5 D6 G6
            for (var i = 0; i < notes.length; i++) {
                playTone({
                    start: t + i * 0.042,
                    type: i % 2 === 0 ? 'sine' : 'triangle',
                    freq: notes[i],
                    duration: 0.18,
                    gain: 0.17,
                    attack: 0.004
                });
            }
        },

        // Warm rising 3-note chime
        heal: function (t) {
            var notes = [392.0, 493.88, 587.33, 783.99]; // G4 B4 D5 G5
            for (var i = 0; i < notes.length; i++) {
                playTone({
                    start: t + i * 0.065,
                    type: 'sine',
                    freq: notes[i],
                    duration: 0.24,
                    gain: 0.22,
                    attack: 0.012
                });
                playTone({
                    start: t + i * 0.065,
                    type: 'triangle',
                    freq: notes[i] * 2,
                    duration: 0.16,
                    gain: 0.06,
                    attack: 0.015
                });
            }
        },

        // Power-up charge-up rising sweep
        double_throw: function (t) {
            playTone({
                start: t,
                type: 'sawtooth',
                freq: 220,
                endFreq: 880,
                duration: 0.28,
                gain: 0.15,
                attack: 0.01,
                filterFreq: 700,
                filterEndFreq: 3800
            });
            playTone({
                start: t,
                type: 'square',
                freq: 330,
                endFreq: 1320,
                duration: 0.28,
                gain: 0.08,
                attack: 0.01,
                filterFreq: 900,
                filterEndFreq: 4200
            });
            playTone({ start: t + 0.24, type: 'triangle', freq: 1046.5, duration: 0.16, gain: 0.22, attack: 0.003 });
        },

        // Cheerful mystery chime
        crate: function (t) {
            var notes = [392.0, 493.88, 587.33, 783.99]; // G4 B4 D5 G5
            for (var i = 0; i < notes.length; i++) {
                playTone({
                    start: t + i * 0.06,
                    type: 'triangle',
                    freq: notes[i],
                    duration: 0.14 + (i === 3 ? 0.14 : 0),
                    gain: 0.22,
                    attack: 0.004
                });
            }
            playTone({ start: t + 0.18, type: 'sine', freq: 1567.98, duration: 0.22, gain: 0.11, attack: 0.005 });
        },

        // Punchy mini-fanfare
        set_win: function (t) {
            var seq = [
                { f: 523.25, at: 0.00, d: 0.12 },
                { f: 659.25, at: 0.09, d: 0.12 },
                { f: 783.99, at: 0.18, d: 0.12 },
                { f: 1046.5, at: 0.28, d: 0.36 }
            ];
            for (var i = 0; i < seq.length; i++) {
                var n = seq[i];
                playTone({ start: t + n.at, type: 'triangle', freq: n.f, duration: n.d, gain: 0.24, attack: 0.005 });
                playTone({ start: t + n.at, type: 'square', freq: n.f, duration: n.d * 0.9, gain: 0.07, attack: 0.005, filterFreq: 2600 });
            }
            playTone({ start: t + 0.28, type: 'sine', freq: 130.81, duration: 0.32, gain: 0.26, attack: 0.004 });
        },

        // Celebratory arcade victory melody + sparkle chord
        victory: function (t) {
            var melody = [
                { f: 523.25, at: 0.00, d: 0.12 }, // C5
                { f: 659.25, at: 0.10, d: 0.12 }, // E5
                { f: 783.99, at: 0.20, d: 0.12 }, // G5
                { f: 1046.5, at: 0.32, d: 0.18 }, // C6
                { f: 783.99, at: 0.48, d: 0.12 }, // G5
                { f: 1046.5, at: 0.60, d: 0.55 }  // C6!
            ];
            for (var i = 0; i < melody.length; i++) {
                var m = melody[i];
                playTone({ start: t + m.at, type: 'triangle', freq: m.f, duration: m.d, gain: 0.22, attack: 0.005 });
                playTone({ start: t + m.at, type: 'sawtooth', freq: m.f, duration: m.d, gain: 0.07, attack: 0.008, filterFreq: 2600 });
            }
            // Sparkle chord bloom on final note
            var sparkle = [1318.5, 1567.98, 2093.0];
            for (var j = 0; j < sparkle.length; j++) {
                playTone({
                    start: t + 0.62 + j * 0.045,
                    type: 'sine',
                    freq: sparkle[j],
                    duration: 0.45,
                    gain: 0.12,
                    attack: 0.01
                });
            }
            playTone({ start: t + 0.60, type: 'sine', freq: 130.81, duration: 0.48, gain: 0.24, attack: 0.005 });
        },

        // Classic bright coin clink
        coin: function (t) {
            playTone({ start: t, type: 'square', freq: 987.77, duration: 0.075, gain: 0.14, attack: 0.002, filterFreq: 3800 }); // B5
            playTone({ start: t + 0.068, type: 'square', freq: 1318.51, duration: 0.24, gain: 0.15, attack: 0.002, filterFreq: 4000 }); // E6
            playTone({ start: t + 0.068, type: 'sine', freq: 1318.51, duration: 0.26, gain: 0.18, attack: 0.002 });
        }
    };

    function play(sfxName, opts) {
        if (state.muted) return false;
        var fn = SFX[sfxName];
        if (typeof fn !== 'function') return false;

        var ctx = ensureContext();
        if (!ctx) return false;

        try {
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                var p = ctx.resume();
                if (p && typeof p.catch === 'function') {
                    p.catch(function () {});
                }
            }
            fn(ctx.currentTime + 0.005, opts);
            return true;
        } catch (_) {
            return false;
        }
    }

    // -------------------------------------------------------------------------
    // Procedural 120 BPM Arcade Background Music Loop
    // -------------------------------------------------------------------------
    // 32-step (4-bar, 8th-note) cheerful C -> G -> Am -> F/G arcade progression
    // MIDI note numbers, 0 = rest
    var BASS_PATTERN = [
        // Bar 1: C major
        48, 0, 55, 0, 48, 0, 55, 48,
        // Bar 2: G major
        43, 0, 50, 0, 43, 0, 50, 43,
        // Bar 3: A minor
        45, 0, 52, 0, 45, 0, 52, 45,
        // Bar 4: F -> G turnaround
        41, 0, 48, 0, 43, 0, 50, 55
    ];

    var LEAD_PATTERN = [
        // Bar 1 (C)
        72, 0, 76, 79, 0, 76, 74, 0,
        // Bar 2 (G)
        71, 0, 74, 79, 0, 74, 72, 0,
        // Bar 3 (Am)
        69, 0, 72, 76, 0, 79, 76, 0,
        // Bar 4 (F -> G)
        77, 0, 76, 74, 79, 0, 74, 76
    ];

    function scheduleMusicStep(step, time) {
        if (!state.ctx || !state.musicBus || state.muted || !state.musicEnabled) return;

        var bassMidi = BASS_PATTERN[step];
        if (bassMidi > 0) {
            playTone({
                start: time,
                type: 'triangle',
                freq: midiToHz(bassMidi),
                duration: 0.19,
                gain: 0.42,
                attack: 0.008,
                filterFreq: 520,
                bus: state.musicBus
            });
        }

        var leadMidi = LEAD_PATTERN[step];
        if (leadMidi > 0) {
            playTone({
                start: time,
                type: 'square',
                freq: midiToHz(leadMidi),
                duration: 0.16,
                gain: 0.13,
                attack: 0.006,
                filterFreq: 1650,
                filterEndFreq: 900,
                bus: state.musicBus
            });
            playTone({
                start: time,
                type: 'sine',
                freq: midiToHz(leadMidi),
                duration: 0.17,
                gain: 0.18,
                attack: 0.006,
                bus: state.musicBus
            });
        }

        // Light off-beat arcade shaker tick
        if (step % 2 === 1) {
            playNoise({
                start: time,
                filterType: 'highpass',
                filterFreq: 6500,
                filterQ: 1.0,
                duration: 0.03,
                gain: 0.06,
                attack: 0.002,
                bus: state.musicBus
            });
        }
    }

    function schedulerTick() {
        if (!state.musicRunning || !state.ctx || state.muted || !state.musicEnabled || state.musicPaused) {
            return;
        }
        if (state.ctx.state === 'suspended') {
            return;
        }

        var now = state.ctx.currentTime;
        // Catch up cleanly if browser throttled background timer
        if (state.nextNoteTime < now - 0.5) {
            state.nextNoteTime = now + 0.02;
        }

        while (state.nextNoteTime < now + LOOKAHEAD_SEC) {
            scheduleMusicStep(state.stepIndex, state.nextNoteTime);
            state.nextNoteTime += STEP_SEC;
            state.stepIndex = (state.stepIndex + 1) % BASS_PATTERN.length;
        }
    }

    var _setInterval = typeof global.setInterval === 'function' ? global.setInterval.bind(global) : setInterval;
    var _clearInterval = typeof global.clearInterval === 'function' ? global.clearInterval.bind(global) : clearInterval;

    function beginMusicScheduler() {
        var ctx = ensureContext();
        if (!ctx) return false;
        if (state.musicRunning) return true;

        if (state.musicBus) {
            try {
                var now = ctx.currentTime;
                state.musicBus.gain.cancelScheduledValues(now);
                state.musicBus.gain.setValueAtTime(state.musicBus.gain.value, now);
                state.musicBus.gain.linearRampToValueAtTime(MUSIC_BUS_GAIN, now + 0.08);
            } catch (_) { /* ignore */ }
        }

        state.musicRunning = true;
        state.nextNoteTime = ctx.currentTime + 0.04;
        state.schedulerId = _setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
        schedulerTick();
        return true;
    }

    function haltMusicScheduler() {
        if (state.schedulerId !== null) {
            _clearInterval(state.schedulerId);
            state.schedulerId = null;
        }
        state.musicRunning = false;
        if (state.ctx && state.musicBus) {
            try {
                var now = state.ctx.currentTime;
                state.musicBus.gain.cancelScheduledValues(now);
                state.musicBus.gain.setValueAtTime(state.musicBus.gain.value, now);
                state.musicBus.gain.linearRampToValueAtTime(0, now + 0.05);
            } catch (_) { /* ignore */ }
        }
    }

    function startMusic() {
        state.wantsMusic = true;
        state.musicPaused = false;
        state.stepIndex = 0;

        if (state.muted || !state.musicEnabled) return false;
        return beginMusicScheduler();
    }

    function stopMusic() {
        state.wantsMusic = false;
        state.musicPaused = false;
        state.stepIndex = 0;
        haltMusicScheduler();
    }

    function pauseMusic() {
        state.musicPaused = true;
        haltMusicScheduler();
    }

    function resumeMusic() {
        state.musicPaused = false;
        if (state.wantsMusic && !state.muted && state.musicEnabled) {
            return beginMusicScheduler();
        }
        return false;
    }

    // -------------------------------------------------------------------------
    // Mute & Music Settings API
    // -------------------------------------------------------------------------
    function setMuted(bool) {
        state.muted = Boolean(bool);
        savePreferences();
        syncMasterGain();

        if (state.muted) {
            haltMusicScheduler();
        } else if (state.wantsMusic && !state.musicPaused && state.musicEnabled) {
            beginMusicScheduler();
        }
        return state.muted;
    }

    function isMuted() {
        return state.muted;
    }

    function toggleMute() {
        return setMuted(!state.muted);
    }

    function setMusicEnabled(bool) {
        state.musicEnabled = Boolean(bool);
        savePreferences();

        if (!state.musicEnabled) {
            haltMusicScheduler();
        } else if (state.wantsMusic && !state.musicPaused && !state.muted) {
            beginMusicScheduler();
        }
        return state.musicEnabled;
    }

    function isMusicEnabled() {
        return state.musicEnabled;
    }

    function toggleMusic() {
        return setMusicEnabled(!state.musicEnabled);
    }

    // -------------------------------------------------------------------------
    // Public Namespace Export
    // -------------------------------------------------------------------------
    WSD.Audio = {
        unlock: unlock,
        play: play,
        setMuted: setMuted,
        isMuted: isMuted,
        toggleMute: toggleMute,
        setMusicEnabled: setMusicEnabled,
        isMusicEnabled: isMusicEnabled,
        toggleMusic: toggleMusic,
        startMusic: startMusic,
        stopMusic: stopMusic,
        pauseMusic: pauseMusic,
        resumeMusic: resumeMusic,
        SFX_LIST: Object.keys(SFX)
    };
})(typeof window !== 'undefined' ? window : globalThis);
