/**
 * On-device face sampling.
 *
 * Frames never leave the browser. We crop the face box, reduce it to a 9x8
 * grayscale grid and keep only the sign of each horizontal neighbour pair — a
 * 64-bit dHash. Three samples are merged bit-wise by majority, so a little
 * sensor noise cannot flip the template. Liveness is the mean frame-to-frame
 * change of a 32x32 grid: a printed photo held still scores near zero.
 */

const HASH_W = 9;
const HASH_H = 8;
const MOTION_W = 32;
const MOTION_H = 32;
const FACE_BOX = 0.62;

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function faceCrop(video: HTMLVideoElement) {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const side = Math.min(vw, vh) * FACE_BOX;
  return { sx: (vw - side) / 2, sy: (vh - side) / 2 - vh * 0.04, side };
}

function grayGrid(video: HTMLVideoElement, w: number, h: number): number[] {
  const { sx, sy, side } = faceCrop(video);
  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(video, sx, sy, side, side, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    out.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  return out;
}

function hashFrom(gray: number[]): string {
  let bits = "";
  for (let y = 0; y < HASH_H; y += 1) {
    for (let x = 0; x < HASH_W - 1; x += 1) {
      bits += gray[y * HASH_W + x] > gray[y * HASH_W + x + 1] ? "1" : "0";
    }
  }
  let hex = "";
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

/** Mirrors the backend default (KAVACH_FACE_TTL); the server is the authority. */
export const FACE_TTL_SECONDS = 2 * 3600;

export interface Sample {
  hash: string;
  motion: number[];
  contrast: number;
}

export function sampleFrame(video: HTMLVideoElement): Sample {
  const hashGray = grayGrid(video, HASH_W, HASH_H);
  const motionGray = grayGrid(video, MOTION_W, MOTION_H);
  const mean = motionGray.reduce((a, b) => a + b, 0) / (motionGray.length || 1);
  const variance =
    motionGray.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (motionGray.length || 1);
  return {
    hash: hashFrom(hashGray),
    motion: motionGray,
    contrast: Math.sqrt(variance),
  };
}

export function motionBetween(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return 0;
  let total = 0;
  for (let i = 0; i < n; i += 1) total += Math.abs(a[i] - b[i]);
  return total / n;
}

export function majorityHash(hashes: string[]): string {
  if (hashes.length === 1) return hashes[0];
  const bits = hashes.map((h) =>
    h
      .split("")
      .map((c) => parseInt(c, 16).toString(2).padStart(4, "0"))
      .join("")
  );
  let out = "";
  for (let i = 0; i < 64; i += 1) {
    const ones = bits.reduce((acc, b) => acc + (b[i] === "1" ? 1 : 0), 0);
    out += ones * 2 >= bits.length ? "1" : "0";
  }
  let hex = "";
  for (let i = 0; i < 64; i += 4) hex += parseInt(out.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      diff += x & 1;
      x >>= 1;
    }
  }
  return diff;
}

/** Deterministic stand-in used only when the device has no usable camera. */
export function demoHash(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < seed.length; i += 1) {
    h1 = (h1 ^ seed.charCodeAt(i)) * 0x01000193;
    h2 = (h2 + seed.charCodeAt(i) * (i + 7)) >>> 0;
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return (part(h1) + part(h2)).slice(0, 16);
}
