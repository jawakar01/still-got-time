# Still Got Time

A save-aware planner for four RPGs. TypeScript UI and planner in `src/`, Tauri shell in `src-tauri/`, game data in `data/`.

`npm run check` runs the formatter check, the type checker and the tests. `npm run format` fixes formatting.

## Writing

- README and docs: no emojis in headings, no "Key Features" marketing, no "it's not just X, it's Y".
- Use the standard technical term in code, comments, docs and commits: emulator, timeout, Web Worker, Content Security Policy, fixture.
- Text shown in the app is the exception. Players read it, so keep it free of technical terms.
- Comments say why, never what the code does.
- Commits: short, lowercase, imperative. `fix token refresh bug`, not `feat(auth): enhance JWT lifecycle resilience`.
- When rewriting the README, ask for a few paragraphs the owner wrote and match that voice.

## Accuracy

- Say what was tested and how. Don't claim a check that didn't happen.
- Real saves contain a name and Steam ID. Never commit one, and never print either.
