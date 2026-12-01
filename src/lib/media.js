// Image/GIF processing. Static images go through sharp; animated GIF edits go through ffmpeg.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';
import { UserError } from './errors.js';

const run = promisify(execFile);

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_STATIC_WIDTH = 1200;
const MAX_GIF_WIDTH = 600; // keeps GIF output under Discord's upload limit

// ---------- input ----------

export async function downloadAttachment(attachment) {
  if (!attachment.contentType?.startsWith('image/')) {
    throw new UserError('That file is not an image or GIF.');
  }
  if (attachment.size > MAX_INPUT_BYTES) throw new UserError('That file is too big (max 25 MB).');

  const res = await fetch(attachment.url);
  if (!res.ok) throw new UserError("Couldn't download that file from Discord.");
  return Buffer.from(await res.arrayBuffer());
}

/** Returns { width, height, frames, animated } where height is a single frame's height. */
export async function inspect(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { animated: true }).metadata();
  } catch {
    throw new UserError("I couldn't read that image. It might be corrupted or an unsupported format.");
  }
  const frames = meta.pages ?? 1;
  return {
    width: meta.width,
    height: meta.pageHeight ?? meta.height,
    frames,
    animated: frames > 1,
    format: meta.format,
  };
}

// ---------- simple conversions ----------

/** Any image or GIF -> PNG of the first frame. */
export function toPng(buffer) {
  return sharp(buffer, { animated: false }).png().toBuffer();
}

/** Any image -> GIF. Animated inputs (GIF/WebP) keep their animation. */
export function toGif(buffer) {
  return sharp(buffer, { animated: true })
    .resize({ width: MAX_GIF_WIDTH, withoutEnlargement: true })
    .gif()
    .toBuffer();
}

// ---------- caption ----------

const escapeXml = (s) =>
  s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

function wrapText(text, maxChars) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      // Hard-split words longer than a full line.
      for (let i = 0; i < word.length; i += maxChars) {
        const chunk = word.slice(i, i + maxChars);
        if (!line) line = chunk;
        else if (line.length + 1 + chunk.length <= maxChars) line += ` ${chunk}`;
        else {
          lines.push(line);
          line = chunk;
        }
      }
    }
    lines.push(line);
  }
  return lines;
}

/** White bar with centered black text, sized to fit `width`. */
async function renderCaptionBar(text, width) {
  const fontSize = Math.max(18, Math.round(width / 12));
  const lineHeight = Math.round(fontSize * 1.2);
  const padding = Math.round(fontSize * 0.6);
  const maxChars = Math.max(8, Math.floor((width - padding * 2) / (fontSize * 0.58)));
  const lines = wrapText(text, maxChars);
  const height = lines.length * lineHeight + padding * 2;

  const tspans = lines
    .map((l, i) => `<tspan x="${width / 2}" y="${padding + fontSize + i * lineHeight - fontSize * 0.15}">${escapeXml(l)}</tspan>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="#fff"/>
    <text font-family="Futura, 'Arial Black', Impact, 'Helvetica Neue', Arial, sans-serif" font-weight="900"
          font-size="${fontSize}" fill="#000" text-anchor="middle">${tspans}</text>
  </svg>`;

  return { png: await sharp(Buffer.from(svg)).png().toBuffer(), height };
}

/** Adds a meme-style caption above the image. */
export async function caption(buffer, text, { gif }) {
  const info = await inspect(buffer);

  if (info.animated && gif) {
    const width = Math.min(info.width, MAX_GIF_WIDTH);
    const height = Math.round((info.height * width) / info.width);
    const bar = await renderCaptionBar(text, width);
    const filter =
      `[0:v]scale=${width}:${height}:flags=lanczos,pad=${width}:${height + bar.height}:0:${bar.height}:white[base];` +
      `[base][1:v]overlay=0:0`;
    return ffmpegGif(await ensureGif(buffer, info), bar.png, filter);
  }

  const base = await sharp(buffer, { animated: false })
    .resize({ width: gif ? MAX_GIF_WIDTH : MAX_STATIC_WIDTH, withoutEnlargement: true })
    .png()
    .toBuffer();
  const { width, height } = await sharp(base).metadata();
  const bar = await renderCaptionBar(text, width);

  const out = sharp({
    create: { width, height: height + bar.height, channels: 4, background: '#ffffff' },
  }).composite([
    { input: bar.png, top: 0, left: 0 },
    { input: base, top: bar.height, left: 0 },
  ]);
  return gif ? out.gif().toBuffer() : out.png().toBuffer();
}

// ---------- speech bubble ----------

/** SVG of the bubble shape (top ellipse + tail) in the given colors. */
function bubbleSvg(width, height, { tail, fill, background }) {
  const cx = width / 2;
  const rx = width * 0.7;
  const ry = height * 0.18;
  // Tail starts inside the ellipse and points down toward the speaker.
  const flip = (x) => (tail === 'right' ? width - x : x);
  const points = [
    [flip(width * 0.38), height * 0.15],
    [flip(width * 0.5), height * 0.15],
    [flip(width * 0.33), height * 0.33],
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    ${background ? `<rect width="100%" height="100%" fill="${background}"/>` : ''}
    <ellipse cx="${cx}" cy="0" rx="${rx}" ry="${ry}" fill="${fill}"/>
    <polygon points="${points}" fill="${fill}"/>
  </svg>`);
}

/**
 * Adds a speech bubble to the top of the image.
 * style "cutout" punches a transparent hole (the classic meme look); "white" paints it white.
 */
export async function speechBubble(buffer, { gif, tail = 'left', style = 'cutout' }) {
  const info = await inspect(buffer);

  if (info.animated && gif) {
    const width = Math.min(info.width, MAX_GIF_WIDTH);
    const height = Math.round((info.height * width) / info.width);
    const scale = `[0:v]scale=${width}:${height}:flags=lanczos,format=rgba`;

    if (style === 'white') {
      const overlay = await sharp(bubbleSvg(width, height, { tail, fill: '#fff' })).png().toBuffer();
      return ffmpegGif(await ensureGif(buffer, info), overlay, `${scale}[base];[base][1:v]overlay=0:0`);
    }
    // Mask: white = keep, black = transparent.
    const mask = await sharp(bubbleSvg(width, height, { tail, fill: '#000', background: '#fff' }))
      .grayscale()
      .png()
      .toBuffer();
    return ffmpegGif(await ensureGif(buffer, info), mask, `${scale}[base];[1:v]format=gray[mask];[base][mask]alphamerge`, {
      transparent: true,
    });
  }

  const base = await sharp(buffer, { animated: false })
    .resize({ width: gif ? MAX_GIF_WIDTH : MAX_STATIC_WIDTH, withoutEnlargement: true })
    .ensureAlpha()
    .png()
    .toBuffer();
  const { width, height } = await sharp(base).metadata();

  const out = sharp(base).composite([
    style === 'white'
      ? { input: bubbleSvg(width, height, { tail, fill: '#fff' }) }
      : { input: bubbleSvg(width, height, { tail, fill: '#000' }), blend: 'dest-out' },
  ]);
  return gif ? out.gif().toBuffer() : out.png().toBuffer();
}

// ---------- ffmpeg helpers ----------

/** ffmpeg can't decode animated WebP, so convert those to GIF first. */
async function ensureGif(buffer, info) {
  return info.format === 'gif' ? buffer : sharp(buffer, { animated: true }).gif().toBuffer();
}

/**
 * Runs `filter` with input 0 = the GIF and input 1 = `overlayPng`, and encodes the result
 * as a looping GIF with a per-GIF palette.
 */
async function ffmpegGif(gifBuffer, overlayPng, filter, { transparent = false } = {}) {
  if (!ffmpegPath) throw new Error('ffmpeg-static did not provide a binary for this platform.');

  const dir = await mkdtemp(path.join(os.tmpdir(), 'swift-'));
  try {
    const input = path.join(dir, 'in.gif');
    const overlay = path.join(dir, 'overlay.png');
    const output = path.join(dir, 'out.gif');
    await writeFile(input, gifBuffer);
    await writeFile(overlay, overlayPng);

    const palette = transparent
      ? 'split[a][b];[a]palettegen=reserve_transparent=1:stats_mode=diff[p];[b][p]paletteuse=alpha_threshold=128'
      : 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4';

    await run(
      ffmpegPath,
      ['-y', '-v', 'error', '-i', input, '-i', overlay, '-filter_complex', `${filter},${palette}`, '-loop', '0', output],
      { timeout: 60_000, windowsHide: true },
    );
    return await readFile(output);
  } catch (err) {
    if (err.killed) throw new UserError('That GIF took too long to process. Try a shorter or smaller one.');
    throw err;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
