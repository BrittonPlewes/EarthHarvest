import * as THREE from 'three';
import { PROTEST } from '../config/protest';

type SignDef = (typeof PROTEST.signs)[number];

/** Breaks text into lines that fit, at the largest size that fits them all. */
function fitText(g: CanvasRenderingContext2D, text: string, width: number, height: number, most: number): { lines: string[]; size: number } {
  for (let size = most; size > 10; size -= 2) {
    g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    if (lines.length * size * 1.05 <= height && lines.every((l) => g.measureText(l).width <= width)) return { lines, size };
  }
  return { lines: [text], size: 10 };
}

function writeText(g: CanvasRenderingContext2D, text: string, ink: string, cx: number, cy: number, width: number, height: number, most: number): void {
  const { lines, size } = fitText(g, text, width, height, most);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 1.05));
}

/** A grey alien head with big black eyes. */
function alien(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.fillStyle = '#7fd36b';
  g.beginPath();
  g.ellipse(cx, cy - r * 0.1, r * 0.75, r, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7fd36b';
  g.beginPath();
  g.moveTo(cx - r * 0.55, cy + r * 0.3);
  g.quadraticCurveTo(cx, cy + r * 1.25, cx + r * 0.55, cy + r * 0.3);
  g.fill();
  g.fillStyle = '#111';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + s * r * 0.33, cy + r * 0.05, r * 0.28, r * 0.15, s * 0.6, 0, Math.PI * 2);
    g.fill();
  }
}

/** A flying saucer with a dome and lights. */
function saucer(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.fillStyle = '#9fd7ff';
  g.beginPath();
  g.ellipse(cx, cy - r * 0.2, r * 0.42, r * 0.38, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#8a8f9e';
  g.beginPath();
  g.ellipse(cx, cy, r, r * 0.3, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffd23c';
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.arc(cx + i * r * 0.38, cy + r * 0.05, r * 0.08, 0, Math.PI * 2);
    g.fill();
  }
  // The beam.
  g.fillStyle = 'rgba(140, 255, 150, 0.6)';
  g.beginPath();
  g.moveTo(cx - r * 0.25, cy + r * 0.25);
  g.lineTo(cx + r * 0.25, cy + r * 0.25);
  g.lineTo(cx + r * 0.6, cy + r * 1.1);
  g.lineTo(cx - r * 0.6, cy + r * 1.1);
  g.fill();
}

/** The red ring with a line through it. */
function crossOut(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, ink: string): void {
  g.strokeStyle = ink;
  g.lineWidth = r * 0.17;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(cx - r * 0.7, cy - r * 0.7);
  g.lineTo(cx + r * 0.7, cy + r * 0.7);
  g.stroke();
}

const made = new Map<string, THREE.CanvasTexture>();

function texture(key: string, width: number, height: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const known = made.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  paint(g);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  made.set(key, t);
  return t;
}

/** A hand-made sign on cardboard. */
export function signTexture(sign: SignDef, index: number): THREE.CanvasTexture {
  return texture(`sign${index}`, 256, 192, (g) => {
    g.fillStyle = sign.color;
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 250, 186);
    const picture = sign.alien || sign.saucer;
    if (picture) {
      const [cx, cy, r] = sign.text ? [128, 72, 56] : [128, 96, 78];
      if (sign.alien) alien(g, cx, cy, r * 0.8);
      else saucer(g, cx, cy, r * 0.85);
      crossOut(g, cx, cy, r, sign.ink);
    }
    if (sign.text) writeText(g, sign.text, sign.ink, 128, picture ? 162 : 96, 232, picture ? 46 : 170, picture ? 40 : 52);
  });
}

/** The long banner across the back of the stage. */
export function bannerTexture(): THREE.CanvasTexture {
  return texture('banner', 1024, 192, (g) => {
    g.fillStyle = '#f4efe6';
    g.fillRect(0, 0, 1024, 192);
    g.fillStyle = '#d8231f';
    g.fillRect(0, 0, 1024, 18);
    g.fillRect(0, 174, 1024, 18);
    for (const x of [100, 924]) {
      alien(g, x, 92, 48);
      crossOut(g, x, 92, 62, '#d8231f');
    }
    writeText(g, PROTEST.banner, '#1d2a6b', 512, 96, 690, 150, 96);
  });
}
