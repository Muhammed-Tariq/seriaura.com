import { ease } from './drawing.js';

// The red outline is the original closed SVG silhouette. The blue and green
// shapes use Photoshop's anchor, incoming handle and outgoing handle triples.
// Move both handles with their anchor to preserve each bend in the line.
function trace(ctx, { coords, stroke, color }, time, amount) {
  const step = stroke ? 6 : 2;
  ctx.beginPath();
  let firstX, firstY, endX, endY;
  for (let i = 0; i < coords.length; i += step) {
    const x = coords[i], y = coords[i+1];
    const dx = amount * (2.25 * Math.sin(y / 88 + time) + 1.05 * Math.sin(x / 57 - time * 1.34));
    const dy = amount * (2.45 * Math.cos(x / 93 - time * .94) + .91 * Math.sin(y / 59 + time * 1.51));
    if (i === 0) {
      ctx.moveTo(x + dx, y + dy);
      if (stroke) {
        firstX = coords[2] + dx;
        firstY = coords[3] + dy;
      }
    } else if (stroke) {
      ctx.bezierCurveTo(endX, endY, coords[i+2] + dx, coords[i+3] + dy, x + dx, y + dy);
    } else ctx.lineTo(x + dx, y + dy);
    if (stroke) {
      endX = coords[i+4] + dx;
      endY = coords[i+5] + dy;
    }
  }
  if (stroke) {
    ctx.bezierCurveTo(endX, endY, firstX, firstY, coords[0] + firstX - coords[2], coords[1] + firstY - coords[3]);
    ctx.closePath();
    ctx.lineWidth = stroke;
    ctx.strokeStyle = color;
    ctx.stroke();
  } else {
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

// Only the narrow strips beneath the original ink are present in the sheet.
// Keep the travelling waves under one pixel each way at the fitted 1080p size.
export function flexOutlines(ctx, sheet, lines, t, inView) {
  ctx.save();
  ctx.scale(.25, .25);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const { x, y, w, h, u, v, start } = line;
    const age = t - start;
    if (age < 0 || !inView(x / 4, y / 4, w / 4, h / 4)) continue;
    ctx.drawImage(sheet, u, v, w / 2, h / 2, x, y, w, h);
    trace(ctx, line, age * (.00148 + .00013 * i) + 2 * i, ease(age / 1760));
  }
  ctx.restore();
}
