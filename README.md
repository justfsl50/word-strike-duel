# Word Strike Duel

*Solve fast. Strike hard. Shatter hearts.*

**Word Strike Duel** is a bright, Saturday-morning-cartoon two-player head-to-head word battle game built with HTML5, CSS3, Canvas, and Web Audio. Race across an arcade arena to fill in missing-letter words, hurl unlockable projectiles, trigger clutch power-ups, and smash your opponent's hearts before they smash yours!

---

## How to Run

### Option 1: Local Web Server (Recommended)
Run any static server inside the `word-strike-duel` directory:

```bash
# Python 3
python -m http.server 8080
```
Then open `http://localhost:8080` in Chrome, Edge, Firefox, or Safari.

Or with Node.js:
```bash
npx serve .
```

### Option 2: Direct Browser Open (`file://`)
Double-click `index.html` to open it directly in any modern browser. An embedded fallback (`src/wordsFallback.js`) automatically mirrors `data/words.json` so all 216 words load cleanly with zero CORS errors.

---

## Controls

### Quick-Strike Race *(Default Mode)*
| Action | Player 1 (Left / Bottom) | Player 2 (Right / Top) |
|---|---|---|
| **Choose Answer 1–4** | `A` `S` `D` `F` *(or tap pads)* | `J` `K` `L` `;` or `←` `↑` `↓` `→` *(or tap pads)* |
| **Power-Up Slot 1 / 2** | `Q` / `E` *(or tap slot)* | `U` / `O` *(or tap slot)* |
| **Pause / Resume** | `Esc` *(or `Space`)* | `Esc` |

### Buzz & Type *(Selectable Mode)*
| Action | Player 1 | Player 2 |
|---|---|---|
| **Buzz In** | `Left Shift` or `Q` *(or tap **BUZZ!**)* | `Right Shift` or `P` *(or tap **BUZZ!**)* |
| **Pre-Buzz Power-Up 1 / 2** | `1` / `2` | `9` / `0` |
| **Type Missing Letters** | `A–Z`, `Backspace`, `Enter` *(or tap 8-tile Letter Bank + **STRIKE!**)* | `A–Z`, `Backspace`, `Enter` *(or tap 8-tile Letter Bank + **STRIKE!**)* |

### Mobile & Tablet Touch
- On portrait screens (`width < 768px`), Player 2's HUD and controls sit at the top **rotated 180°** so two players can face each other across a single phone or tablet.
- Tap **🔄 Flip P2** in the arena bar (or inside the Pause menu) anytime to toggle Player 2's orientation between face-to-face (`180°`) and upright side-by-side play.

---

## Features

- **Two Local 2P Modes + CPU Bot:** Play simultaneous **Quick-Strike Race** or **Buzz & Type** (with 5-second Counter-Strike windows), or toggle Player 2 to **CPU Bot** (`Easy`, `Medium`, `Hard`) for solo play.
- **Best-of-3 & Best-of-5 Matches:** 5 hearts per player per set, with 60fps canvas projectile arcs, `splat_boom` comic impacts, screen shake, and heart crack/shatter animations.
- **Dynamic Difficulty & Anti-Deadlock:** Words scale from **Tier 1** (`14s`, 4–6 letters) to **Tier 2** (`11s`, 6–8 letters) and **Tier 3** (`9s`, 7–10 letters) as hearts drop. Timer expiry triggers **Sudden Reveal** (+1 letter, +5.0s) before advancing cleanly.
- **216 Curated Words (`data/words.json`):** Family-friendly clues across **6 categories** (*Animals*, *Food & Drink*, *Science & Space*, *Sports & Games*, *Nature & World*, *Everyday Tech*) with session-wide non-repeating tracking.
- **5 Tactical Power-Ups:** **Double Throw** (2-heart hit), **Shield** (blocks 100% of next hit), **Freeze** (3.0s opponent lockout), **Reveal-a-Letter** (fills 1 blank + eliminates 1 wrong choice), and **Heart Heal** (+1 heart). Earned via 2-correct streaks or mid-round **Mystery Crates**.
- **Procedural Web Audio & Music:** 18 synthesized cartoon SFX cues and an upbeat 120 BPM arcade music loop with independent Sound Mute and Music toggles.
- **Rewards, Locker & Retention (`localStorage`):**
  - Coins, XP, Level progression, and milestone **Titles/Badges** (*Word Rookie*, *Streak Master*, *Heartbreaker*, *Grand Lexicon*).
  - **Locker & Shop:** 6 Throwables (*Splat Tomato*, *Frosty Snowball*, *Cream Pie*, *Turbo Paper Plane*, *Blazing Fireball*, *Volt Bolt*), 4 Character Skins (*Robo-Wiz*, *Knight-Bot*, *Astro Cat*, *Dino Champ*), 4 Heart Styles, and 4 Arenas (*Sunny Playground*, *Volcano Dojo*, *Space Deck*, *Candy Castle*).
  - **Daily Challenge:** Deterministic date-seeded 5-word gauntlet against a `35.0s` Par Time for bonus coins and daily streaks.
  - **Local Leaderboard** & **"Loser Picks Next Category!"** instant rematch twist.

---

## Project Structure

```text
word-strike-duel/
├── index.html                  # App shell, screens, modals, script bundle
├── README.md                   # Run instructions, controls, features, roadmap
├── data/
│   └── words.json              # 216 curated words across 6 categories & 3 tiers
├── styles/
│   ├── main.css                # Design tokens, menus, shop, leaderboard, modals
│   ├── arena.css               # Desktop 3-column & mobile 180° split duel HUD
│   └── animations.css          # Comic wobble, shake, shatter, crate, confetti keyframes
├── src/
│   ├── wordsFallback.js        # Zero-server file:// mirror of data/words.json
│   ├── storage.js              # localStorage persistence (wsd_save_v1)
│   ├── state.js                # Catalog, constants, and state factories
│   ├── audio.js                # Procedural Web Audio API SFX & 120 BPM music loop
│   ├── engine.js               # Core game loop, timers, power-ups, combat resolution
│   ├── bot.js                  # Easy / Medium / Hard CPU Bot AI
│   ├── daily.js                # Date-seeded 5-word Daily Challenge runner
│   ├── renderer.js             # 60fps HTML5 Canvas stage, sprites, particles, confetti
│   ├── ui.js                   # DOM screen router, HUD updates, Shop, Leaderboard
│   └── main.js                 # Bootstrap, keyboard/touch bindings, rAF loop
└── assets/
    ├── arenas/                 # 4 battle stage backdrops (1280x720)
    ├── characters/             # 4 cartoon fighter sprites (256x256 RGBA)
    ├── fx/                     # splat_boom.png & shield_bubble.png (256x256 RGBA)
    ├── hearts/                 # heart_full, heart_cracked, heart_broken (128x128 RGBA)
    ├── images/                 # favicon.svg
    ├── powerups/               # 5 power-up icons (128x128 RGBA)
    ├── projectiles/            # 6 throwable sprites (128x128 RGBA)
    └── ui/                     # logo.png (800x360), trophy.png (256x256), coin.png (128x128)
```

---

## Ideas for Future Updates

1. **Real-Time Online PvP Mode:** Room-code matchmaking over WebRTC DataChannels or a lightweight WebSocket relay so friends can duel across separate devices.
2. **Custom Word Packs & Editor:** Allow players or teachers to import/export custom JSON word lists (e.g., classroom vocabulary, trivia themes, or multiple languages) and share pack codes.
3. **2v2 Tag-Team & Tournament Bracket:** 4-player couch pass-the-pad bracket mode with round-robin standings and spectator power-up voting.
4. **Hazard Arenas & Weather Events:** Arena-specific twists such as Volcano meteor gusts, Space low-gravity projectile arcs, or Candy sticky slowdowns.
5. **Accessibility & Localization Pack:** Colorblind-safe symbol badges on pads, adjustable font scaling, screen-reader announcements for clues, and multi-language word banks.
