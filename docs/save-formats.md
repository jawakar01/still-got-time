# Save format notes

Collected on 26 Dec 2026 by reading other people's open-source work. The app reads Persona 5 Royal, Persona 4 Golden and Persona 3 Reload saves.

Tested on 26 Dec 2026 against one player's Steam saves: 16 from Persona 5 Royal and 15 from Persona 3 Reload. All of them opened, no rank or playtime went backwards from one date to the next, and each save inside the planning window gave a valid plan. The values were not compared with the in-game screens one by one. Persona 4 Golden has only been tested with synthetic fixtures. `test/real-saves.test.ts` repeats the check on any PC that has Steam saves, and `test/save-fixtures.ts` builds the synthetic ones.

Main reference: https://github.com/Luckyseer/p3r-save-editor (Persona Save Lab, MIT). It already reads and writes Persona 5 Royal and Persona 3 Reload saves in the browser. If its code is reused, keep its LICENSE, including the P3R-Save-EnDecryptor notice inside it.

## Persona 5 Royal, Steam

- Location: %APPDATA%\SEGA\P5R\Steam\<steam id>\savedata\DATAnn\DATA.DAT
- Wrapper: "DATA", file CRC, timestamp, flags, IV, then an AES-256-CBC body. Inside: a 0x20 block with sizes and a payload CRC, then a zlib header (0x190 bytes) and a zlib payload. CRC is CRC-32/MPEG-2. See p5r/js/container.js and constants.js. First documented by https://github.com/zarroboogs/fiber-saveutil
- Payload version 0x31 is native Steam. 0x2D is PS4, big-endian.
- The payload is a list of numbered blocks. Always go through the block table. The offsets below are the Steam ones.
- Block id + 0x8000 is an older copy. Only update it where it matched before the edit.
- Header: day number is u16 at +4 (day 0 is 1 April 2016), time of day is u8 at +6 (3 afternoon, 4 after school, 5 evening).
- The planner treats 3 and 4 as daytime and 5 as evening. Any other number is not confirmed, so the app asks the person to check.
- Confidants: 0x136a0, 23 slots of 16 bytes. ID is u16 at +6, rank is u16 at +8, progress at +10. Unmet people have no slot.
- Confidant IDs: 1 Igor, 2 Morgana, 3/23 Makoto, 4/24 Haru, 5 Yusuke, 6 Sojiro, 7/25 Ann, 8 Ryuji, 9 Akechi, 10/26 Futaba, 11/27 Chihaya, 12 Twins, 13 Iwai, 14/28 Takemi, 15/29 Kawakami, 16/30 Ohya, 17 Shinya, 18/31 Hifumi, 19 Mishima, 20 Yoshida, 21/32 Sae, 33/34/36/37 Kasumi, 35 Maruki. 22 is the World and has no rank to edit.
- Social stats: 0x139e0, u16 each, in the order Knowledge, Charm, Proficiency, Guts, Kindness.
- Points needed for levels 2 to 5: Knowledge 34 82 126 192. Charm 6 52 92 132. Proficiency 12 34 60 87. Guts 11 38 68 113. Kindness 14 47 94 136.
- Money: u32 at 0x35c0, max 9,999,999.
- Party: 10 members from 0x2c, 0x2b0 bytes apart. HP u32 +0, SP u32 +4, Joker's level +0x0c and EXP +0x10, member ID +0x14, Personas from +0x38. A teammate's level and EXP belong to their Persona.
- Items: one byte per item, tables in p5r/js/constants.js. Key items control the story and must stay read-only.
- Day counter: u16 at 0x3d70, according to docs/FORMAT.md in https://github.com/j0nnyDiGITAL/change-of-heart (MIT). The SAME project's SAFETY.md says never to edit it, because day transitions freeze. The header also holds a day number. Treat date editing as unproven.
- That project disagrees with Persona Save Lab on a few details, such as the money mirror. Check both and trust only what a real save confirms. Its SAFETY.md is worth reading in full.
- https://www.nexusmods.com/persona5royal/mods/57 says it can set any day while the game runs, and warns that only the date moves, not the story.

## Persona 3 Reload, Steam

- Location: %APPDATA%\SEGA\P3R\Steam\<steam id>\SaveDataNNN.sav
- XOR with a repeating key plus a bit swap. Underneath is an Unreal GVAS file. See p3r/js/steam-crypto.js.
- Data is a sparse array called SaveDataArea. A missing index means zero. See p3r/js/gvas-save.js.
- A game update inserted words without changing the version number, so there are two layouts: indexes from 1511 move by 3 and from 1925 by 4. The reference code detects which one a save uses from the party formation.
- Header has Month, Day and TimeZone. TimeZone is one of EarlyMorning, Morning, AM, Noon, PM, AfterSchool, Night, Shadow or Midnight (names from https://github.com/rirurin/p3rpc.nativetypes). The planner treats Night as evening and the ones before it as daytime. For Shadow and Midnight it starts from the next day and asks the person to check.
- Social links (original layout), rank in the low byte: Fool 5300, then +2 for each arcana in this order: Magician, Priestess, Empress, Emperor, Hierophant, Lovers, Chariot, Justice, Hermit, Fortune, Strength, Hanged Man, Death, Temperance, Devil, Tower, Star, Moon, Sun, Judgement, Aeon.
- Stat points: Academics 5352, Charm 5354, Courage 5356.
- Points needed for levels 2 to 6: Academics 20 55 100 155 230. Charm 15 30 45 70 100. Courage 15 30 45 60 80.
- Money: 7257.
- Date, original layout: day counter 1928, time of day 1929, day skip flag 1930. Updated layout: 1932, 1933, 1934. Found in RealDarkCraft/persona-3-reload-save-editor and mp-pinheiro/persona-3-reload-save-editor, and the shift of 4 matches Persona Save Lab. Neither of those two repos has a licence file that was found, so use the facts and do not copy the code. The header's Month and Day must match.
- Party HP, SP, level and EXP indexes, items and Personas: see p3r/js/constants.js in Persona Save Lab.
- Episode Aigis saves share the container but have no social links. Reject them politely.

## Persona 4 Golden, Steam

- Location: <Steam>\userdata\<steam id>\1113000\remote\data0001.bin to data0016.bin. The app only looks in the default Steam folder.
- Not encrypted. Little-endian. 216,381 bytes in the 2020 version, 217,937 in the 2023 version. The newer one adds 1,556 bytes at 0x19D10, so everything below is in the same place in both. Source: convert.py in https://github.com/nnesu/p4g-32bit-to-switch (MIT).
- Places, from https://github.com/fendevel/P4G-Save-Tool (MIT): level u8 at 3290. Social stats u16 each at 3336, in the order Courage, Knowledge, Diligence, Understanding, Expression. Day number at 6484. Time of day u8 at 6486, where 5 is evening and 0 to 4 are earlier. Social Links at 6512, 23 slots of 16 bytes: ID u8 at +0, rank u8 at +2, progress u8 at +4.
- Social Link IDs: 1 Investigation Team, 2 Nanako, 3/4 Rise, 5/6 Yukiko, 7 Yosuke, 8 Dojima, 9 Sayoko, 10 Kanji, 11/12 Chie, 13 Fox, 14/15 Naoto, 16 Kou, 17 Daisuke, 18 Naoki, 19 Hisano, 20 Margaret, 21/22 Ai, 23 Shu, 24 Teddie, 25/26 Yumi, 27/28 Ayane, 29 Eri, 30 Seekers of Truth, 31/32 Adachi, 33/34 Marie.
- Points needed for levels 2 to 5: Courage 16 40 80 140. Knowledge 30 80 150 240. Diligence 16 40 80 130. Understanding 16 40 80 140. Expression 13 33 53 85.
- NOT CONFIRMED: that day 0 is 1 April 2011, as in Persona 5 Royal, and that the day number takes two bytes. The app always asks the person to check the date.

## Metaphor: ReFantazio, Steam

- Location: %APPDATA%\SEGA\METAPHOR\Steam\<steam id>\saveNNNN.sav
- NOT MAPPED. No source was found for follower ranks.
- Clue 1: https://www.nexusmods.com/metaphorrefantazio/mods/31 describes changing bytes at 0x450 in a plain hex editor and the game loading it. That suggests no encryption and no checksum. Unconfirmed.
- Clue 2: a tool at github.com/el-emmoe/metaphor-save-editor is said to edit MAG, money, virtues and party stats. The repo could not be opened on 26 Dec 2026.
- Clue 3: Cheat Engine tables describe the day as a counter where 11 means 12 June, and time of day as 0 to 6 (daybreak to late night). That is memory, not the save file, but the save may use the same numbers: https://fearlessrevolution.com/viewtopic.php?t=31583
- The same page warns that changing follower ranks can break cutscenes.
- Plan: compare controlled save pairs, one change at a time.
