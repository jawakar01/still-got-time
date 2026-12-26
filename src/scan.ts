import { decodeQR } from "qr/decode.js";

/**
 * Streams the camera into `video` and calls `seen` for each decoded QR code. Returns a stop function.
 * Android's permission dialog pauses the app, so a second call can overtake this one. `wanted` reports
 * whether this call is still current, and a stale call never touches the newer stream.
 */
export async function startCamera(
  video: HTMLVideoElement,
  wanted: () => boolean,
  seen: (text: string) => void,
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  let on = true,
    timer = 0;
  const off = () => {
    on = false;
    clearTimeout(timer);
    stream.getTracks().forEach(t => t.stop());
    if (video.srcObject === stream) video.srcObject = null;
  };
  if (!wanted()) {
    off();
    return off;
  }
  try {
    video.srcObject = stream;
    await video.play();
  } catch (e) {
    off();
    throw e;
  }
  const canvas = document.createElement("canvas"),
    c = canvas.getContext("2d", { willReadFrequently: true })!;
  const look = () => {
    if (!on) return;
    const w = video.videoWidth,
      h = video.videoHeight,
      side = Math.min(w, h);
    if (side) {
      // Decode only the centre square, because CSS crops the preview to it.
      const n = (canvas.width = canvas.height = Math.min(side, 720));
      c.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, n, n);
      try {
        seen(decodeQR(c.getImageData(0, 0, n, n)));
      } catch {
        /* no QR code in this frame */
      }
    }
    if (on) timer = window.setTimeout(look, 90);
  };
  look();
  return off;
}
