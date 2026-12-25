# Still Got Time

Tells you if you can still max everyone in Persona 5 Royal, Persona 3 Reload or Metaphor: ReFantazio, and what to do with your next free slot.

Unofficial fan project, not connected to Atlus or Sega.

**Not released yet.** The planner works. Loading a save, scanning a QR code and editing saves are not built yet.

## How it works

You tell it the date, your stats and your ranks. It walks through every free slot left in the game and gives each one to the person with the fewest spare days. If not everyone fits, it gives up on as few people as it can, and never on someone you marked as "Must finish". The plan is an estimate, not the game's own maths. Facts that sources disagree on are listed in [docs/data-to-check.md](docs/data-to-check.md).

## Building it

`npm ci`, then `npm run check` for the tests and `npm run build` for the screens. The exe and the apk are built by [the build workflow](.github/workflows/apps.yml).

## Credits

- Dates and free time: [Megami Tensei Wiki](https://megamitensei.fandom.com)
- Requirements and answers, in our own words: [RPG Site](https://www.rpgsite.net), [Inverse](https://inverse.com), [ClutchPoints](https://clutchpoints.com)
- Reading saves: [Persona Save Lab](https://github.com/Luckyseer/p3r-save-editor) by Luckyseer, MIT licence, in `vendor/`
- QR codes: [qr](https://github.com/paulmillr/qr) by Paul Miller, MIT licence
- Fonts: Anton, Bowlby One, Barlow, Montserrat, Playfair Display SC and Spectral, SIL Open Font License
- Built with [Tauri](https://tauri.app)

MIT licence.
