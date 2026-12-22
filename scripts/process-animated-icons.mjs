#!/usr/bin/env node
/**
 * Kelasi 360 - retrait du fond blanc et teinte des icônes animées.
 *
 * Les PNG/GIF Flaticon ont un fond BLANC OPAQUE (coin 255,255,255,255) qui
 * s'affiche comme un carré blanc dans l'interface sombre.
 *
 * Traitement :
 *   1. remplissage depuis les bords : le blanc CONNECTÉ au bord devient
 *      transparent (le blanc intérieur d'une icône est conservé) ;
 *   2. les pixels restants sont teintés en ambre de la plateforme (#f5a623).
 * Les GIF animés sont convertis en WebP animés (même nombre de frames).
 *
 * Usage : node scripts/process-animated-icons.mjs
 */
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const DIR = 'public/icons/animated';
const AMBER = [245, 166, 35];
const WHITE_MIN = 240;

function processFrames(data, width, frameHeight, pages) {
  for (let page = 0; page < pages; page++) {
    const base = page * frameHeight * width * 4;
    const index = (x, y) => base + (y * width + x) * 4;
    const isWhite = (x, y) => {
      const i = index(x, y);
      return data[i + 3] > 0 && data[i] >= WHITE_MIN && data[i + 1] >= WHITE_MIN && data[i + 2] >= WHITE_MIN;
    };

    // Remplissage 4-connexe depuis les bords de la frame.
    const visited = new Uint8Array(width * frameHeight);
    const stack = [];
    for (let x = 0; x < width; x++) {
      if (isWhite(x, 0)) stack.push([x, 0]);
      if (frameHeight > 1 && isWhite(x, frameHeight - 1)) stack.push([x, frameHeight - 1]);
    }
    for (let y = 0; y < frameHeight; y++) {
      if (isWhite(0, y)) stack.push([0, y]);
      if (width > 1 && isWhite(width - 1, y)) stack.push([width - 1, y]);
    }
    while (stack.length) {
      const [x, y] = stack.pop();
      const k = y * width + x;
      if (visited[k]) continue;
      visited[k] = 1;
      if (!isWhite(x, y)) continue;
      data[index(x, y) + 3] = 0; // transparent
      if (x > 0) stack.push([x - 1, y]);
      if (x < width - 1) stack.push([x + 1, y]);
      if (y > 0) stack.push([x, y - 1]);
      if (y < frameHeight - 1) stack.push([x, y + 1]);
    }

    // Couleurs : traits neutres (noir/gris) → ambre de la plateforme ; accents
    // colorés d'origine conservés → chaque icône a plusieurs couleurs.
    for (let y = 0; y < frameHeight; y++) {
      for (let x = 0; x < width; x++) {
        const i = index(x, y);
        if (data[i + 3] === 0) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const saturation = max === 0 ? 0 : (max - min) / max;
        if (saturation < 0.3) {
          data[i] = AMBER[0];
          data[i + 1] = AMBER[1];
          data[i + 2] = AMBER[2];
          // Anticrénelage : plus le pixel est clair, plus il est transparent.
          data[i + 3] = Math.round((data[i + 3] * (255 - min)) / 255);
        }
      }
    }
  }
}

const files = fs.readdirSync(DIR).filter((f) => /\.(png|gif)$/i.test(f));
let done = 0;
for (const file of files) {
  const full = path.join(DIR, file);
  const isGif = file.toLowerCase().endsWith('.gif');
  const meta = await sharp(full, isGif ? { animated: true } : {}).metadata();
  const pages = meta.pages || 1;
  const { data, info } = await sharp(full, isGif ? { animated: true } : {})
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const frameHeight = info.height / pages;

  processFrames(data, info.width, frameHeight, pages);

  if (isGif) {
    const out = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4, pageHeight: frameHeight },
    })
      .webp({ loop: 0, quality: 85, effort: 4 })
      .toBuffer();
    fs.writeFileSync(full.replace(/\.gif$/i, '.webp'), out);
  } else {
    const out = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    fs.writeFileSync(full, out);
  }
  done++;
}
console.log(`Icônes traitées : ${done} (PNG retouchés, GIF → WebP animés)`);
