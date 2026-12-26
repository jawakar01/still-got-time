# Keeping it running

There is no server, no database, no account and no AI call. The website is a set of files on GitHub Pages, and it costs nothing. So there is nothing to back up, no bill, and no key to keep safe.

## How a change goes online
1. Push to `main`. The **Check** workflow runs the tests, a dependency audit, and the finished website in Chromium, Firefox and WebKit at five screen sizes.
2. The **Website** workflow in [still-got-time.github.io](https://github.com/still-got-time/still-got-time.github.io) picks it up within six hours, or run it by hand. It tests again first, and a failed test stops it.
3. After it's online, the same workflow uses the live site to make sure it works.

## How to know it's down
**Watch the website** uses the live site every three hours. When it fails, GitHub emails the owner. GitHub disables scheduled workflows after 60 days without a change to the project, and emails first. Press "Enable workflow" on the Actions page to start it again.

## How to undo a bad change
1. Run the **Website** workflow by hand and put the last good commit in "version". It is online again in a few minutes. This works for 0.2.0 and later.
2. Then undo the bad commit on `main` with `git revert`, because the scheduled run deploys `main` again.

For the apps, delete the bad release on GitHub. The download buttons then point to the one before it.

## Making a new version of the apps
Change the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then push a tag like `v0.2.0`. **Build apps** makes both and tests the Android one. Put the two files on a GitHub release with the same tag.

## What it doesn't do, on purpose
No analytics, error reports or cookies. The site's Content Security Policy blocks requests to other sites. If something breaks for someone, they have to say so in an issue.
