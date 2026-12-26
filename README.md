# Still Got Time

Tells you if you can still max everyone in Persona 5 Royal, Persona 4 Golden, Persona 3 Reload or Metaphor: ReFantazio, and what to do with your next free slot.

Unofficial fan project, not connected to Atlus or Sega.

**Not released yet.** The app runs on Windows and Android, but there is no download so far.

## What it does

- **Plans the rest of your game.** You see who you can still max, what to do right now and why, and when each person gets finished.
- **Reads your save.** On Windows it finds your Steam saves for Persona 5 Royal, Persona 4 Golden and Persona 3 Reload. On Android you pick the file yourself. For Metaphor, or on a console, you type in where you are. It only reads saves and never changes them.
- **Tells you what to say.** Every person in all four games has answers for each rank, and you can read them without a save or a date.
- **Helps with Personas.** For each person you see every Persona that matches them, its level and one easy way to make it. For Caroline & Justine and for Margaret, who ask for certain Personas, each rank has the full steps.
- **Tells you what happens by itself.** Some bonds rank up with the story. You see which ones, and on which day.
- **Starts over when you want.** The "Start over" button at the top of the Today screen clears one game, so you can add a different save. You can undo it, and the save file in your game is never touched.
- **Moves to your phone.** The PC shows a QR code and the phone scans it. The code holds the game, date, time of day, stats and ranks, and nothing else.
- **Hides spoilers.** Late-game names and the best answers stay hidden until you ask for them.
- **Works offline.** Nothing you enter leaves your device, unless you show someone the code.

## Not finished

- Reading saves has only been tested with made-up files, not real ones. Check the values it shows before you use the plan.
- Persona 4 Golden saves have the least behind them. The app always asks you to check the date it read, and it only looks in the normal Steam folder.
- In Persona 4 Golden, only one of Dojima and Nanako is home each evening, and no guide lists every night. The plan can name the wrong one.
- A few answers come from a single guide. They are listed in [docs/data-to-check.md](docs/data-to-check.md).
- The Persona 5 Royal plan stops on 22 December, so the third semester isn't covered.
- Editing saves is not built.

## How it works

It starts from the date, your stats and your ranks. It walks through every free slot left in the game and gives each one to the person with the fewest spare days. If not everyone fits, it tries to give up on as few people as it can, and leaves anyone you marked as "Must finish" until last. The plan is an estimate, not the game's own maths. Facts that sources disagree on are listed in [docs/data-to-check.md](docs/data-to-check.md).

## Building it

`npm ci`, then `npm run check` for the tests and `npm run build` for the screens. The exe and the apk are built by [the build workflow](.github/workflows/apps.yml).

## Credits

- Dates and free time: [Megami Tensei Wiki](https://megamitensei.fandom.com)
- Requirements and answers, in our own words: [RPG Site](https://www.rpgsite.net), [Inverse](https://inverse.com), [ClutchPoints](https://clutchpoints.com), and for Persona 4 Golden the [Complete Social Link Schedule](https://steamcommunity.com/sharedfiles/filedetails/?id=2156615735) by HayateButler
- Persona 4 Golden's days are tested against the full walkthroughs on [SteamAH](https://steamah.com/persona-4-golden-100-walkthrough-day-by-day/) and [GameWith](https://gamewith.jp/persona4/540849)
- Persona levels, skills and fusion rules: [megaten-fusion-tool](https://github.com/aqiu384/megaten-fusion-tool) by aqiu384, public domain. The twins' and Margaret's requests are checked against RPG Site, [Samurai Gamers](https://samurai-gamers.com/persona-5/strength-confidant-justine-caroline/), [SegmentNext](https://segmentnext.com/persona-5-strength-confidant) and [GamePretty](https://gamepretty.com/persona-4-golden-margaret-social-link-fusion-guide/)
- More's tasks and Neuras's relics in Metaphor: [Sportskeeda](https://www.sportskeeda.com/esports/metaphor-refantazio-more-guide-how-to-unlock-bond-ranks-abilities), Gamer Guides and GameLeap
- Reading saves: [Persona Save Lab](https://github.com/Luckyseer/p3r-save-editor) by Luckyseer, MIT licence, in `vendor/`. Where things are in Persona 4 Golden saves: [P4G Save Tool](https://github.com/fendevel/P4G-Save-Tool) and [p4g-32bit-to-switch](https://github.com/nnesu/p4g-32bit-to-switch), both MIT
- QR codes: [qr](https://github.com/paulmillr/qr) by Paul Miller, MIT licence
- Game logos: trademarks of Atlus and Sega, copies from Wikimedia Commons, in `assets/logos/`. The MIT licence below doesn't cover them.
- Fonts: Anton, Bowlby One, Barlow, Montserrat, Playfair Display SC and Spectral, SIL Open Font License
- Built with [Tauri](https://tauri.app)

MIT licence.
