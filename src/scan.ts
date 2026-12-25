// The camera, used only on the Scan screen and switched off as soon as it closes.
import { decodeQR } from "qr/decode.js";

/**
 * Shows the camera in `video` and calls `seen` with the text of each code. Returns the off switch.
 * Android's "Allow camera?" question hides the app for a moment, so a second start can overtake this one.
 * `wanted` says whether this start still counts, and an old one never touches the picture of a newer one.
 */
export async function startCamera(video: HTMLVideoElement, wanted: () => boolean, seen: (text: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
  let on = true, timer = 0; const off = () => { on = false; clearTimeout(timer); stream.getTracks().forEach(t => t.stop()); if (video.srcObject === stream) video.srcObject = null; };
  if (!wanted()) { off(); return off; }
  try { video.srcObject = stream; await video.play(); } catch (e) { off(); throw e; }
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d", { willReadFrequently: true })!;
  const look = () => {
    if (!on) return; const w = video.videoWidth, h = video.videoHeight, side = Math.min(w, h);
    if (side) {
      // Only the middle square, because that is what the screen shows.
      const n = canvas.width = canvas.height = Math.min(side, 720); c.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, n, n);
      try { seen(decodeQR(c.getImageData(0, 0, n, n))); } catch { /* no code in this picture, so look at the next one */ }
    }
    if (on) timer = window.setTimeout(look, 90);
  };
  look(); return off;
}
