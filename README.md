<p align="center">
  <img src="docs/images/banner.webp" alt="Still Got Time: can you still max everyone? Four screens of the app, one for each game." width="100%">
</p>

<p align="center">
  <b>Tells you if you can still max everyone, and what to do with your next free slot.</b><br>
  For Persona 5 Royal, Persona 4 Golden, Persona 3 Reload and Metaphor: ReFantazio.
</p>

<p align="center">
  <a href="https://still-got-time.github.io/"><img src="docs/images/open-web.png" alt="Use it in your browser" width="290"></a>
</p>

<p align="center">
  <a href="https://github.com/jawakar01/still-got-time/releases/latest/download/StillGotTime.exe"><img src="docs/images/download-windows.png" alt="Download for Windows" width="290"></a>
  &nbsp;
  <a href="https://github.com/jawakar01/still-got-time/releases/latest/download/StillGotTime.apk"><img src="docs/images/download-android.png" alt="Download for Android" width="290"></a>
</p>

<p align="center">
  <a href="https://github.com/jawakar01/still-got-time/actions/workflows/check.yml"><img src="https://github.com/jawakar01/still-got-time/actions/workflows/check.yml/badge.svg" alt="Tests"></a>
</p>

![Demo: open a save, see the plan, look up answers and Personas, then switch between the four games](docs/images/demo.webp)

Pick your save, and the app plans every free day you have left. The apps work offline, and nothing ever changes your save. The saves in these pictures are test data.

## What you get

![Four screens. Who is left and when to finish them, a plan for every day, Personas that match a person and how to make them, and the best answers for each rank](docs/images/features.webp)

- The first screen tells you what to do right now, and why.
- Caroline & Justine and Margaret ask for certain Personas, so each of their ranks has the fusion recipe.
- The Persona 5 Royal plan runs to 1 February if you can still unlock January. If you can't, it says so.
- Some bonds rank up with the story. You can see which ones, and on which day.
- To move your progress to your phone, scan the QR code on your PC.
- Late-game names and answers stay hidden until you ask for them.
- If you load the wrong save, one button clears that game. You can undo it.

## The games

| Game | People to max | How you add your progress |
| --- | :---: | --- |
| Persona 5 Royal | 19 | Open your save, or type it in |
| Persona 4 Golden | 19 | Open your save, or type it in |
| Persona 3 Reload | 19 | Open your save, or type it in |
| Metaphor: ReFantazio | 12 | Type it in |

Bonds that only move with the story aren't counted here, but the app shows them too. Playing on a console? Type in your date, stats and ranks. It takes about two minutes.

## Get started

**In your browser**

Open [the web version](https://still-got-time.github.io/) on any PC or phone. Open your save or type in where you are. The page tells you where Steam keeps your saves. Your save is read on your device and isn't uploaded.

**On Windows**

1. Download [StillGotTime.exe](https://github.com/jawakar01/still-got-time/releases/latest/download/StillGotTime.exe) and open it. There is nothing to install.
2. Choose your game. The app looks for your Steam saves and lists them.
3. Pick a save, check the numbers, then choose **Show my plan**.

The app isn't signed, so Windows may show a blue warning the first time. If you downloaded it from this page, choose **More info**, then **Run anyway**.

**On Android**

1. Download [StillGotTime.apk](https://github.com/jawakar01/still-got-time/releases/latest/download/StillGotTime.apk) and open it. Android will ask you to allow installs from your browser.
2. Scan the code from your PC, open a save file, or type in where you are.

To update, uninstall the old version first. That clears your progress in the app, so scan or load your save again afterwards.

## Questions

<details>
<summary><b>Can it damage my save?</b></summary>

It only reads saves and never writes to them. "Start over" clears what the app remembers about one game, and "Delete everything" in Settings clears all of it. Neither touches your save.
</details>

<details>
<summary><b>Does it send anything online?</b></summary>

No. Nothing you enter leaves your device, unless you show someone the QR code. The code holds the game, date, time of day, stats and ranks, and nothing else. There are no cookies, ads or tracking. More in [privacy and terms](https://still-got-time.github.io/about.html).
</details>

<details>
<summary><b>How does the plan work?</b></summary>

It starts from the date, your stats and your ranks. It walks through every free slot left in the game and gives each one to the person with the fewest spare days. If not everyone fits, it tries to give up on as few people as it can, and leaves anyone you marked as "Must finish" until last. The plan is an estimate, not the game's own maths.
</details>

<details>
<summary><b>Can I just look up answers?</b></summary>

Yes. Pick your game, then choose **Show me the Confidant answers** on the first screen. It says Social Link or Bond for the other games. You don't need a save or a date.
</details>

## Good to know

This is an early version.

- Save reading works on my own Steam saves: 16 from Persona 5 Royal and 15 from Persona 3 Reload. They all opened, but nobody has compared every value with the game, so check the numbers before you use the plan. Persona 4 Golden has only been tested with synthetic saves and needs the most care.
- The Android app has run on one real phone and on the Android emulator. The web version is tested in WebKit, the engine behind Safari, but not on a real iPhone.
- The Persona recipes follow each game's fusion rules, but they haven't been tried in the real games.
- In Persona 4 Golden, only one of Dojima and Nanako is home each evening, and no guide lists every night. The plan can name the wrong one.
- Persona 5 Royal's third semester is planned up to 1 February, but who is around on each of those days comes from one guide.
- Some facts come from one guide, or from guides that disagree. They are listed in [docs/data-to-check.md](docs/data-to-check.md).

Found something wrong? [Open an issue](https://github.com/jawakar01/still-got-time/issues) and say which game, person and rank.

## Build it yourself

You need [Node.js](https://nodejs.org) 24.

```
git clone https://github.com/jawakar01/still-got-time.git
cd still-got-time
npm ci
npm run check
npm run build
```

| Command | What it does |
| --- | --- |
| `npm run check` | Checks formatting and types, then runs the tests. On a PC with Steam saves, it tests those too, without changing them |
| `npm run format` | Formats the code with Prettier |
| `npm run build` | Builds the front end into `dist/` |
| `npm run smoke` | Builds the website and runs the end-to-end test in a real browser, at five screen sizes. Set `SMOKE_CHANNEL` to `chrome` or `msedge` to use the one you have |
| `npx tauri build --no-bundle` | Builds the Windows app. This also needs [Rust](https://rustup.rs) |

GitHub Actions builds both apps with [this workflow](.github/workflows/apps.yml). The web version is deployed from [a separate repo](https://github.com/still-got-time/still-got-time.github.io). [docs/running-it.md](docs/running-it.md) covers deploying and rolling back.

```
data/        dates, ranks, answers and Personas for each game
src/         the planner, the save readers and the screens
src-tauri/   the Tauri shell for Windows and Android
test/        tests for the plans, saves and recipes
docs/        data sources and save file formats
```

## Credits

I ([jawakar01](https://github.com/jawakar01)) designed and directed this, and [Claude](https://claude.com/claude-code) wrote most of the code. The dates and answers come from guides, all credited below.

<details>
<summary>Guides, tools, fonts and logos this project uses</summary>

- Requirements and answers, in our own words: [RPG Site](https://www.rpgsite.net), with [Inverse](https://inverse.com), [ClutchPoints](https://clutchpoints.com), and for Persona 4 Golden the [Complete Social Link Schedule](https://steamcommunity.com/sharedfiles/filedetails/?id=2156615735) by HayateButler
- Dates and free time: [Megami Tensei Wiki](https://megamitensei.fandom.com)
- January in Persona 5 Royal: checked against [Samurai Gamers](https://samurai-gamers.com/persona-5/p5r-january-walkthrough/), [TheGamer](https://www.thegamer.com/persona-5-royal-p5r-how-to-romance-kasumi-sumire-yoshizawa/) and [kamigame](https://kamigame.jp/P5R/). Who is free on each day comes from [this schedule](https://www.gamekimagure.work/entry/persona5r-event-schedule)
- Persona 4 Golden's days are tested against the full walkthroughs on [SteamAH](https://steamah.com/persona-4-golden-100-walkthrough-day-by-day/) and [GameWith](https://gamewith.jp/persona4/540849)
- Persona levels, skills and fusion rules: [megaten-fusion-tool](https://github.com/aqiu384/megaten-fusion-tool) by aqiu384, public domain. The twins' and Margaret's requests are checked against RPG Site, [Samurai Gamers](https://samurai-gamers.com/persona-5/strength-confidant-justine-caroline/), [SegmentNext](https://segmentnext.com/persona-5-strength-confidant) and [GamePretty](https://gamepretty.com/persona-4-golden-margaret-social-link-fusion-guide/)
- More's tasks and Neuras's relics in Metaphor: [Sportskeeda](https://www.sportskeeda.com/esports/metaphor-refantazio-more-guide-how-to-unlock-bond-ranks-abilities), Gamer Guides and GameLeap
- Reading saves: [Persona Save Lab](https://github.com/Luckyseer/p3r-save-editor) by Luckyseer, MIT licence, in `vendor/`. Persona 4 Golden save offsets: [P4G Save Tool](https://github.com/fendevel/P4G-Save-Tool) and [p4g-32bit-to-switch](https://github.com/nnesu/p4g-32bit-to-switch), both MIT
- QR codes: [qr](https://github.com/paulmillr/qr) by Paul Miller, MIT licence
- Game logos: trademarks of Atlus and Sega, copies from Wikimedia Commons, in `assets/logos/`. The MIT licence below doesn't cover them.
- Fonts: Anton, Bowlby One, Barlow, Montserrat, Playfair Display SC and Spectral, SIL Open Font License
- Built with [Tauri](https://tauri.app)
</details>

## Licence

The code uses the [MIT licence](LICENSE). It doesn't cover the game logos, which are trademarks of Atlus and Sega.

Unofficial fan project, not connected to Atlus or Sega.
