import { drawWindow } from './drawing.js';

// The arrow and both faces of the text came from a 4× Photoshop object.
// The helix follows the actual measured ink, in that object's coordinates.
const turn = 2 * Math.PI;
// Keep the first and last glyph anchored while giving each one more room.
const perTurn = 38;
const pitch = perTurn * 144 / 43;
const coilRadius = 175;
const revolution = 11800;
const samples = 128;

// Uniform angles would squeeze several letters into the same pixel at
// each turn. Space the type by projected arc length, allowing a little
// less room for the smaller letters on the far side.
function projectTurn() {
  const positions = [];
  let total = 0;
  for (let i = 0; i < perTurn * samples; i++) {
    const phase = i * turn / (perTurn * samples);
    const z = Math.cos(phase);
    const radius = coilRadius * Math.sin(phase);
    const offset = phase - .17 * Math.sin(2 * phase) + .085 * Math.sin(4 * phase);
    const dy = coilRadius * z;
    const dx = (1 - .34 * Math.cos(2 * phase) + .34 * Math.cos(4 * phase)) * pitch / turn;
    const distance = Math.hypot(dx, dy);
    const spacing = (.54 + .46 * Math.abs(z)) * (1 + .17 * z);
    positions.push({ radius, offset, dx: dx / distance, dy: dy / distance, z, spacing, total });
    total += distance / spacing * turn / (perTurn * samples);
  }
  let j = 0;
  return positions.map((_, i) => {
    const u = i / positions.length;
    while (j + 1 < positions.length && positions[j + 1].total <= u * total) j++;
    const { radius, offset, dx, dy, z, spacing } = positions[j];
    return { radius, dx, dy, z, along: (offset / turn - u) * pitch,
      w: total / perTurn * spacing / 65, h: .353 + .071 * z - .080 * (1 - Math.abs(z)) };
  });
}

export function spiral(sheet, { lines, alphabet, axis }) {
  const loop = projectTurn();
  const letters = [];
  for (let i = 0; i < lines.length; i++) {
    const slot = alphabet.indexOf(lines[i]);
    if (slot < 0) continue;
    // Arc-length samples every 36 pixels along the original curved arrow.
    const u = (90 + (i - 7) * pitch / perTurn) / 36 - 1;
    const j = Math.floor(u), f = u - j;
    const a = axis[j], b = axis[j + 1];
    const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    const before = axis[j - 1] || a, after = axis[j + 2] || b;
    const dx = (b[0] - before[0]) * (1 - f) + (after[0] - a[0]) * f;
    const dy = (b[1] - before[1]) * (1 - f) + (after[1] - a[1]) * f;
    const length = Math.hypot(dx, dy);
    letters.push({
      x, y, tx: dx / length, ty: dy / length,
      u: slot % 12 * 96, v: 1520 + Math.floor(slot / 12) * 120,
      start: ((i + perTurn - 7) % perTurn) * samples,
    });
  }
  return function wind(ctx, t) {
    if (t <= 5610) return;
    const roll = Math.floor((t - 5610) / revolution * loop.length) % loop.length;
    ctx.save();
    ctx.translate(2417 / 4, 1045 / 4);
    ctx.scale(1 / 16, 1 / 16);
    // The camera only translates and scales. Combine it with each letter's
    // tangent in one step and skip glyphs entirely outside the close-up.
    const origin = ctx.getTransform();
    const { a: sx, d: sy, e: left, f: top } = origin;
    const right = ctx.canvas.width, bottom = ctx.canvas.height;
    for (const near of [false, true]) {
      if (near) {
        ctx.setTransform(origin);
        ctx.globalAlpha = 1;
        drawWindow(ctx, sheet, 0, 0, 1200, 1520, 384, 244, 1200, 1520);
      }
      for (const l of letters) {
        const p = loop[(l.start + loop.length - roll) % loop.length];
        if ((p.z >= 0) !== near) continue;
        const x = l.x + l.tx * p.along + l.ty * p.radius;
        const y = l.y + l.ty * p.along - l.tx * p.radius;
        const px = left + sx * x, py = top + sy * y;
        if (px < -42 * sx || px > right + 42 * sx || py < -42 * sy || py > bottom + 42 * sy) continue;
        const dx = l.tx * p.dx + l.ty * p.dy, dy = l.ty * p.dx - l.tx * p.dy;
        ctx.setTransform(sx * dx * p.w, sy * dy * p.w, -sx * dy * p.h, sy * dx * p.h, px, py);
        ctx.globalAlpha = .84 + .16 * p.z;
        ctx.drawImage(sheet, l.u, l.v, 96, 120, -48, -51, 96, 120);
      }
    }
    ctx.restore();
  };
}
