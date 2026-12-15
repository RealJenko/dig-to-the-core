# Sound and music files

All of these are CC0 (public domain): free to use, no credit needed. The game itself
loads only the packed `*_snd.js` files made by `python tools/pack_audio.py`. Until a file is here,
the game plays its own code-made sound or tune in its place.

## Music (OpenGameArt, each marked CC0 on its own page)

Calm ambient, picked by the designer in `preview/audio.html` on 2026-12-15 (the first chiptune set is in `audio/music/old_chiptune/`).
Save each one in `audio/music/`, renamed as shown.

| Save as | Zone | Track | Page | File to download |
|---|---|---|---|---|
| `surface.mp3` | surface, town, layers 1–3 | "Forest Ambience" by TinyWorlds | https://opengameart.org/content/forest-ambience | `Forest_Ambience.mp3` (0.7 MB) |
| `shallow.mp3` | layers 4–6 | "Crystal Cave (song18)" by cynicmusic | https://opengameart.org/content/crystal-cave-song18 | `song18_0.mp3` (0.5 MB) |
| `deep.ogg` | layers 7–9 | "Dungeon Ambience" by yd | https://opengameart.org/content/dungeon-ambience | `dungeon002_0.ogg` (1.2 MB) |
| `core.ogg` | inner core | "Secrets of the Universe" by IgnasD | https://opengameart.org/content/secrets-of-the-universe | `Crystal_0.ogg` (0.9 MB) |
| `victory.ogg` | the ending | "Hanging in the Black" by VishwaJai | https://opengameart.org/content/hanging-in-the-black | `hanging_in_the_black_0.mp3` (4.5 MB; re-encoded to ogg q3, 1.8 MB) |

## Tool and upgrade sounds (real recordings, CC0)

the designer compared 2–4 candidates for each in `preview/audio.html` and picked these on 2026-12-15. All candidates are
downloaded to `audio/cand/` (not in git); `python tools/cut_audio.py` cuts the clips into `audio/cand/clips/`, and
`PICKS` in `tools/pack_audio.py` says which clip becomes which game sound. BigSoundBank (bigsoundbank.com) marks every
sound CC0; its files are at `https://bigsoundbank.com/UPLOAD/ogg/<number>.ogg`.

| Game sound | Clip | Recording | Source |
|---|---|---|---|
| teaspoon `t_spoon` | `spoon_A` | "Teaspoon, handled on a plate" | BigSoundBank 1196 |
| trowel `t_trowel` (also bare hands) | `trowel_B` | "Dig With a Shovel" (short bites) | BigSoundBank 1305 |
| spade `t_spade` | `spade_B` | "Shovel sound" by themightyglider | opengameart.org/content/shovel-sound (`shovel_0.ogg`) |
| pickaxe `t_pick` | `pick_A` | "Breaking rock" | opengameart.org/content/breaking-rock (`rock_break_0.ogg`) |
| power drill `loop_drill` | `drill_B` | "Drill" (corded, into wood), 4 s loop | BigSoundBank 0791 |
| jackhammer `loop_jack` | `jack_D` | "Pneumatic jackhammer #4", its steady middle as a 0.9 s loop, loudness evened out | BigSoundBank 3128 |
| plasma bore `loop_plasma` | `plasma_A` | "Long Welding #1" (arc buzz), 4 s loop | BigSoundBank 0950 |
| core breaker `t_core` | `core2_A` (round 2) | `shoot_01.ogg` from "50 CC0 Sci-Fi SFX" by rubberduck | opengameart.org/content/50-cc0-sci-fi-sfx |
| upgrade `buy_anvil` | `anvil_C` | "Hammer on anvil" | opengameart.org/content/hammer-on-anvil (`forger_0.ogg`) |
| upgrade `buy_coins` | `coins_B` | "Coin splash" | opengameart.org/content/coin-splash (`coinsplash_0.ogg`) |

The other candidates (and the music candidates) are listed in `preview/audio.html` and `tools/cut_audio.py`.

## Sound effects (Kenney, kenney.nl, CC0)

Download these four packs ("Download", then "Continue without donating...") and unzip each into
`audio/kenney/` (one folder per pack):

- Impact Sounds: https://kenney.nl/assets/impact-sounds (digging, footsteps, ladder)
- RPG Audio: https://kenney.nl/assets/rpg-audio (coins, footsteps in the shaft)
- Sci-fi Sounds: https://kenney.nl/assets/sci-fi-sounds (plasma bore zap, core breaker boom)
- Interface Sounds: https://kenney.nl/assets/interface-sounds (buttons, buying, gems)

Which file plays where is the list `SFX` in `tools/pack_audio.py`.

Downloaded 2026-12-15: Impact Sounds from kenney.nl; RPG Audio, Interface Sounds and Sci-fi Sounds from Kenney's own
CC0 uploads of the same packs on OpenGameArt (opengameart.org/content/50-rpg-sound-effects, /interface-sounds, /sci-fi-sounds).
Each pack's License.txt says CC0.

`audio/music/`, `audio/kenney/` and `audio/cand/` (the downloads) are not stored in git; the packed `*_snd.js` files are.
