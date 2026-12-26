// Web Worker: decrypting and inflating a save would block the main thread.
import { readSave } from "./saves.ts";
onmessage = async (e: MessageEvent<{ id: number; bytes: ArrayBuffer }>) => {
  const { id, bytes } = e.data;
  try {
    postMessage({ id, found: await readSave(new Uint8Array(bytes)) });
  } catch (x) {
    postMessage({ id, problem: (x as Error).message });
  }
};
