// Web Worker: precomputes the next plans, because planning can block the main thread for most of a second.
import { advance, type Game, type Plan, type Save } from "./planner.ts";
onmessage = (e: MessageEvent<{ key: string; game: Game; save: Save; plan: Plan }>) => {
  const { key, game, save, plan } = e.data;
  postMessage({
    key,
    followed: advance(game, save, plan, true),
    other: advance(game, save, plan, false),
  });
};
