// Generates a crisp 1080x1350 PNG Share Card of the player's 7 scribbles + score + emoji strip
import { getScoreEmoji, getTier } from './reactions.js';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function buildShareText(dayNumber, results, totalScore, url) {
  const emojis = results.map((r) => getScoreEmoji(r.score)).join('');
  const tier = getTier(totalScore).title;
  return [
    `Ten Second Sketch · Day #${dayNumber}`,
    `${emojis}  ${totalScore}/700`,
    `Rank: ${tier}`,
    `Can you beat my 10s scribbles?`,
    url,
  ].join('\n');
}

export async function generateShareCardBlob({ dayNumber, date, results, totalScore, siteUrl }) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Cream dot-grid paper background
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#DBD4C6';
  for (let y = 24; y < H; y += 34) {
    for (let x = 24; x < W; x += 34) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Top coral stripe
  ctx.fillStyle = '#FF4D2E';
  ctx.fillRect(0, 0, W, 18);

  // Header Card
  const hx = 56, hy = 52, hw = W - 112, hh = 215;
  ctx.fillStyle = '#141414';
  roundRect(ctx, hx + 8, hy + 8, hw, hh, 28);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, hx, hy, hw, hh, 28);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#141414';
  ctx.stroke();

  // Day pill
  ctx.fillStyle = '#FACC15';
  roundRect(ctx, hx + 30, hy + 28, 220, 44, 22);
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#141414';
  ctx.font = '800 22px "Space Grotesk", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY #${dayNumber} · ${date}`, hx + 140, hy + 58);

  // Title
  ctx.textAlign = 'left';
  ctx.font = '900 46px "Space Grotesk", Arial, sans-serif';
  ctx.fillStyle = '#141414';
  ctx.fillText('TEN SECOND SKETCH', hx + 30, hy + 130);

  // Tier + Emojis
  const tier = getTier(totalScore).title;
  const emojis = results.map((r) => getScoreEmoji(r.score)).join(' ');
  ctx.font = '700 26px "Space Grotesk", Arial, sans-serif';
  ctx.fillStyle = '#FF4D2E';
  ctx.fillText(tier, hx + 30, hy + 178);

  // Score box on right
  const sx = hx + hw - 240, sy = hy + 30, sw = 210, sh = 155;
  ctx.fillStyle = '#141414';
  roundRect(ctx, sx, sy, sw, sh, 20);
  ctx.fill();
  ctx.fillStyle = '#FACC15';
  ctx.textAlign = 'center';
  ctx.font = '900 68px "Space Grotesk", Arial, sans-serif';
  ctx.fillText(String(totalScore), sx + sw / 2, sy + 88);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px "Space Grotesk", Arial, sans-serif';
  ctx.fillText('OUT OF 700', sx + sw / 2, sy + 128);

  // Emoji bar
  ctx.textAlign = 'center';
  ctx.font = '38px Arial, sans-serif';
  ctx.fillText(emojis, W / 2, hy + hh + 62);

  // 7 Scribble Tiles: 3 on row 1, 3 on row 2, 1 centered on row 3 (or 3 + 4 — 3/3/1 looks super clean!)
  const tileW = 296;
  const tileH = 270;
  const gapX = 36;
  const gapY = 26;
  const startY = 365;
  const startX = (W - (tileW * 3 + gapX * 2)) / 2;

  const imgs = await Promise.all(results.map((r) => loadImage(r.thumb)));

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    let col, row;
    if (i < 6) {
      row = Math.floor(i / 3);
      col = i % 3;
    } else {
      row = 2;
      col = 1; // Centered 7th tile
    }
    const tx = startX + col * (tileW + gapX);
    const ty = startY + row * (tileH + gapY);

    // Shadow
    ctx.fillStyle = '#141414';
    roundRect(ctx, tx + 6, ty + 6, tileW, tileH, 20);
    ctx.fill();

    // Card
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, tx, ty, tileW, tileH, 20);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#141414';
    ctx.stroke();

    // Drawing image
    ctx.save();
    roundRect(ctx, tx + 4, ty + 4, tileW - 8, tileH - 58, 16);
    ctx.clip();
    const imgSize = tileH - 64;
    ctx.drawImage(imgs[i], tx + (tileW - imgSize) / 2, ty + 6, imgSize, imgSize);
    ctx.restore();

    // Footer divider
    ctx.beginPath();
    ctx.moveTo(tx, ty + tileH - 52);
    ctx.lineTo(tx + tileW, ty + tileH - 52);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#141414';
    ctx.stroke();

    // Prompt text
    ctx.fillStyle = '#141414';
    ctx.font = '700 18px "Space Grotesk", Arial, sans-serif';
    ctx.textAlign = 'left';
    const shortPrompt = r.prompt.length > 20 ? r.prompt.slice(0, 19) + '…' : r.prompt;
    ctx.fillText(shortPrompt, tx + 14, ty + tileH - 19);

    // Score badge
    const badgeColor = r.score >= 85 ? '#10B981' : r.score >= 65 ? '#FACC15' : r.score >= 40 ? '#FDBA74' : '#FCA5A5';
    ctx.fillStyle = badgeColor;
    roundRect(ctx, tx + tileW - 72, ty + tileH - 43, 60, 32, 9);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#141414';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(r.score), tx + tileW - 42, ty + tileH - 21);
  }

  // Bottom CTA footer
  ctx.fillStyle = '#141414';
  ctx.font = '800 28px "Space Grotesk", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Can you beat ${totalScore}/700?  ·  ${siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}`, W / 2, H - 38);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
