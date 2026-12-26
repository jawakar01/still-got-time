# Still Got Time

Tells you if you can still max everyone in Persona 5 Royal, Persona 3 Reload or Metaphor: ReFantazio, and what to do with your next free slot.

Unofficial fan project, not connected to Atlus or Sega.

**Not released yet.** The app runs on Windows and Android, but there is no download so far.

## What it does

- **Plans the rest of your game.** You see who you can still max, what to do right now and why, and when each person gets finished.
- **Reads your save.** On Windows it finds your Steam saves for Persona 5 Royal and Persona 3 Reload. On Android you pick the file yourself. For Metaphor, or on a console, you type in where you are. It only reads saves and never changes them.
- **Moves to your phone.** The PC shows a QR code and the phone scans it. The code holds the game, date, time of day, stats and ranks, and nothing else.
- **Hides spoilers.** Late-game names and the best answers stay hidden until you ask for them.
- **Works offline.** Nothing you enter leaves your device, unless you show someone the code.

## Not finished

- Reading saves has only been tested with made-up files, not real ones. Check the values it shows before you use the plan.
- Persona 5 Royal has answers for 4 of its 19 people so far. Persona 3 Reload has all 19, and Metaphor has 11 of 12. A few ranks are still missing.
- The Persona 5 Royal plan stops on 22 December, so the third semester isn't covered.
- Editing saves is not built.

## How it works

It starts from the date, your stats and your ranks. It walks through every free slot left in the game and gives each one to the person with the fewest spare days. If not everyone fits, it tries to give up on as few people as it can, and leaves anyone you marked as "Must finish" until last. The plan is an estimate, not the game's own maths. Facts that sources disagree on are listed in [docs/data-to-check.md](docs/data-to-check.md).

## Building it

`npm ci`, then `npm run check` for the tests and `npm run build` for the screens. The exe and the apk are built by [the build workflow](.github/workflows/apps.yml).

## Credits

- Dates and free time: [Megami Tensei Wiki](https://megamitensei.fandom.com)
- Requirements and answers, in our own words: [RPG Site](https://www.rpgsite.net), [Inverse](https://inverse.com), [ClutchPoints](https://clutchpoints.com)
- Reading saves: [Persona Save Lab](https://github.com/Luckyseer/p3r-save-editor) by Luckyseer, MIT licence, in `vendor/`
- QR codes: [qr](https://github.com/paulmillr/qr) by Paul Miller, MIT licence
- Game logos: trademarks of Atlus and Sega, copies from Wikimedia Commons, in `assets/logos/`. The MIT licence below doesn't cover them.
- Fonts: Anton, Bowlby One, Barlow, Montserrat, Playfair Display SC and Spectral, SIL Open Font License
- Built with [Tauri](https://tauri.app)

MIT licence.
