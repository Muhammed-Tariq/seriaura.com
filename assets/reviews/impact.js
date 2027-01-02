import { canvas, clamp, ease, glow } from './drawing.js';

// Work in the 2279 × 746 coordinates of the original transparent wordmark.
// The small inverted mark sits at (109, 101). The other stem begins at x=308.
const atX = 308, atY = 182;
const cycle = 8180, hit = 2510;
const tau = 2 * Math.PI;

function grain(i) {
  const x = Math.sin(i * 37.517 + 217.715) * 6412.373;
  return x - Math.floor(x);
}

function cloud(ctx, atlas, which, x, y, size, rotation, opacity) {
  if (opacity < .004) return;
  ctx.save();
  ctx.globalAlpha = Math.min(opacity, 1);
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.drawImage(atlas, 302 + which * 248, 760, 230, 230, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function badge(ctx, atlas, strength, point) {
  if (!strength) return;
  ctx.globalAlpha = strength;
  if (point === 1) {
    ctx.drawImage(atlas, 4, 4, 2279, 746, 0, 0, 2279, 746);
  } else {
    // Keep every letter at the same subpixel position when the dot lifts.
    ctx.drawImage(atlas, 244, 4, 2039, 746, 240, 0, 2039, 746);
    ctx.drawImage(atlas, 4, 229, 240, 521, 0, 225, 240, 521);
    if (point > 0) {
      ctx.globalAlpha = strength * point;
      ctx.drawImage(atlas, 4, 4, 240, 225, 0, 0, 240, 225);
    }
  }
  ctx.globalAlpha = 1;
}

// A shallow turn takes the dot away from the paper. It grows as it
// returns from the left, hitting the upright stroke with its leading rim.
function travel(ms) {
  if (ms < -606) {
    const u = ease((ms + 1360) / 754);
    return [109 - 1150 * u, 101 - 594 * u + 96 * Math.sin(u * Math.PI), 132 - 49 * u];
  }
  const u = clamp(1 + ms / 606);
  const d = u * u * (1.81 - .81 * u);
  return [-1041 + d * 1205, -493 + d * 625 - 28 * Math.sin(d * Math.PI), 83 + d * 116];
}

function incoming(ctx, atlas, rock, ms) {
  const fade = ease((ms + 1540) / 340) * (1 - ease(ms / 85));
  if (!fade) return;
  const [x, y, radius] = travel(ms);
  const heating = ease((ms + 582) / 510);
  const spin = Math.floor(40 * (1 + (ms + 1540) / 1315 + .33 * heating)) % 40;
  if (heating) {
    // Each parcel is emitted at an earlier position on the trajectory.
    // Faster gas cools first. Ash expands and falls slightly behind it.
    for (let i = 17; i > 0; i--) {
      const delay = i * 22;
      const [px, py] = travel(ms - delay);
      const q = i / 18, drift = 80 * Math.sin(ms * .017 - i * .61);
      cloud(ctx, atlas, i % 3, px - q * 84, py + q * drift, 320 + q * 360,
        i * 1.73 + ms * .002, .28 * (1 - q) * heating);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 21; i > 0; i--) {
      const [px, py] = travel(ms - i * 13);
      const p = i / 22, side = (i & 1 ? 1 : -1) * radius * (.64 + .23 * grain(i));
      const curl = 46 * Math.sin(ms * .033 - i * .64);
      cloud(ctx, atlas, 3 + (i % 4), px - side * .38, py + side + p * curl, 142 + 248 * (1 - p),
        ms * .004 - i * 1.1, .93 * heating * (1 - p));
    }
    ctx.restore();
  }
  glow(ctx, x, y, radius * 2.5, '#ff7332', fade * (.19 + heating * .51));
  ctx.globalAlpha = fade;
  ctx.drawImage(rock, (spin % 8) * 192, Math.floor(spin / 8) * 192, 192, 192,
    x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
  if (heating) {
    glow(ctx, x + radius * .58, y + radius * .25, radius * .87, '#ffb24c', .59 * heating);
    glow(ctx, x + radius * .61, y + radius * .22, radius * .39, '#fff1ad', .53 * heating);
  }
}

function fracture([u, v, w, h, x, y], i) {
  const dx = x - atX, dy = y - atY, distance = Math.hypot(dx, dy);
  const jitter = g => grain(i * 7 + g);
  const azimuth = Math.atan2(dy, dx) + (jitter(1) - .5) * 1.4;
  const impulse = (710 + jitter(2) * 1570) / (1 + distance * .0011);
  const weight = .74 + .65 * jitter(3);
  return { u, v, w, h, x, y,
    delay: distance * .132 + jitter(0) * 17,
    vx: Math.cos(azimuth) * impulse + 246 + jitter(4) * 410,
    vy: Math.sin(azimuth) * impulse - 852 + jitter(5) * 920,
    vz: (jitter(6) - .55) * .83, spin: (jitter(1) - .5) * 10,
    roll: (jitter(4) - .5) * 12, weight, life: 742 + jitter(0) * 393,
  };
}

// Both the heated faces and the backs use the actual shapes of the chips.
// Only make the two small tint maps when a visitor inspects a close-up.
function facets(atlas) {
  const c = canvas(1152, 734).getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(atlas, 0, 1010, 2304, 734, 0, 0, 1152, 367);
  c.drawImage(c.canvas, 0, 0, 1152, 367, 0, 367, 1152, 367);
  c.globalCompositeOperation = 'source-in';
  const colour = c.createLinearGradient(0, 366, 0, 368);
  colour.addColorStop(0, '#ffce73');
  colour.addColorStop(1, '#381114');
  c.fillStyle = colour;
  c.fillRect(0, 0, 1152, 734);
  return c.canvas;
}

function fragments(ctx, atlas, shards, ms, material) {
  // The front crosses the full logo in 260 ms. Pieces farther from the
  // contact point receive less momentum. Edge-on pieces almost disappear.
  for (const p of shards) {
    const age = ms - p.delay;
    let dx = 0, dy = 0, turn = 0, scale = 1, thickness = 1, opacity = 1, light = 0;
    if (age > 0 && age < p.life) {
      const t = age / 1000, drag = 1 - Math.exp(-1.83 * t), life = age / p.life;
      dx = p.vx * drag;
      dy = p.vy * drag + 1480 * t * t * p.weight;
      turn = p.spin * drag;
      thickness = Math.cos(p.roll * t);
      scale = 1 / (1 - p.vz * drag);
      opacity = (1 - ease((life - .49) * 1.96)) * (.73 + .27 * Math.abs(thickness));
      if (material) {
        // The flash falls off with distance. Tumbling exposes the darker underside.
        const warm = Math.exp(-t * 6.7) / (1 + p.delay * .009);
        light = warm * (.67 + .29 * Math.sin(p.roll * t)) - .35 * (1 - thickness);
      }
    } else if (age >= p.life) {
      const settle = ease((age - 1190) / 550);
      if (!settle) continue;
      const dist = (1 - settle) ** 2;
      dx = -p.vx * .22 * dist;
      dy = (p.vy * .23 - 145) * dist;
      turn = p.spin * dist * .42;
      thickness = .55 + .45 * settle;
      scale = .45 + .55 * settle;
      opacity = settle * (1 - ease((ms - 1870) / 185));
    }
    if (opacity < .01) continue;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(p.x + dx, p.y + dy);
    ctx.rotate(turn);
    ctx.scale(scale * thickness, scale);
    ctx.drawImage(atlas, p.u, p.v, p.w, p.h, -p.w / 2, -p.h / 2, p.w, p.h);
    if (Math.abs(light) > .035) {
      ctx.globalAlpha = opacity * Math.abs(light);
      ctx.drawImage(material, p.u / 2, (p.v - 1010) / 2 + (light < 0 ? 367 : 0),
        p.w / 2, p.h / 2, -p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }
}

// A flash of hot gas followed by expanding cooler dust. Incandescent
// grains are much smaller than the red pieces and feel more drag.
function plume(ctx, atlas, ms) {
  const t = ms / 1000;
  if (t < 0 || t > 1.95) return;
  ctx.save();
  ctx.translate(atX, atY);
  const drag = 1 - Math.exp(-4 * t);
  for (let i = 0; i < 21; i++) {
    const a = i * 2.39996, life = t / (1.15 + .8 * grain(i));
    const radius = 790 * grain(i + 22) * drag;
    const x = radius * Math.cos(a) + 610 * t, y = radius * Math.sin(a) - 456 * t;
    cloud(ctx, atlas, i % 3, x, y, 310 + t * 836, a + t * Math.sin(i),
      .46 * ease(t * 7) * (1 - ease(life)));
  }
  const heat = (1 - ease(t * 1.83)) ** 2;
  glow(ctx, 0, 0, 930 + 330 * drag, '#ff7122', .7 * heat);
  ctx.globalCompositeOperation = 'lighter';
  if (t < .56) {
    cloud(ctx, atlas, 7, 0, 0, 2700 * (1 - Math.exp(-5.43 * t)), .45,
      .46 * (1 - ease(t / .42)));
    for (let i = 0; i < 23; i++) {
      const a = i * 2.39996;
      const radius = (270 + 650 * grain(i)) * drag;
      cloud(ctx, atlas, 3 + i % 4, radius * Math.cos(a) + 380 * t, radius * Math.sin(a) - 160 * t,
        256 + 523 * grain(i + 3) * drag, a + t * Math.sin(i) * 2.5,
        (.51 + .31 * grain(i)) * (1 - ease(t / .5)));
    }
    glow(ctx, 0, 0, 458 + drag * 150, '#fff1c8', 1 - ease(t * 4.2));
    glow(ctx, 0, 0, 252, '#ffffff', 1 - ease(t * 5.4));
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 108; i++) {
    const a = i * 2.39996, life = t / (.23 + 1.21 * grain(i + 140));
    if (life >= 1) continue;
    const v = 565 + 2320 * grain(i + 204), p = 1 - Math.exp(-2.25 * t);
    const vx = v * Math.cos(a) + 560, vy = v * Math.sin(a) - 513;
    const x = vx * p, y = vy * p + 1280 * t * t;
    const exposure = (.016 + .059 * grain(i + 4)) * (1 - p);
    ctx.globalAlpha = .98 * (1 - ease(life));
    ctx.lineWidth = (3 + 11 * grain(i + 124)) * (1 - .65 * life);
    ctx.strokeStyle = life < .26 && i % 3 ? '#fffad0' : i & 1 ? '#ffab44' : '#ff6220';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - vx * exposure, y - (vy + 1550 * t) * exposure);
    ctx.stroke();
  }
  ctx.restore();
}

export function impact(atlas, rock, pieces) {
  const shards = pieces.map(fracture).sort((a, b) => a.vz - b.vz);
  let material;
  return function explode(ctx, time) {
    if (time < 8384) return;
    const ms = (time - 8384) % cycle - hit;
    ctx.save();
    ctx.scale(.25, .25);
    // Only the underlying ink is replaced. All surrounding pixels keep
    // their own zoom level, including the edge of the Pendolino photo.
    ctx.drawImage(atlas, 4, 758, 280, 192, 818, 2944, 280, 192);
    // Exact Photoshop placement of the official red artwork.
    ctx.transform(.07024368, .01089934, -.010902, .07020546, 882.0211, 3005.89357);
    if (ms < 0 || ms >= 2055) {
      badge(ctx, atlas, 1, ms < 0 ? 1 - ease((ms + 1520) / 228) : 1);
    } else {
      if (!material && Math.abs(ctx.getTransform().a) > .07) material = facets(atlas);
      fragments(ctx, atlas, shards, ms, material);
      badge(ctx, atlas, ease((ms - 1870) / 185), 1);
    }
    if (ms >= -1540 && ms <= 85) incoming(ctx, atlas, rock, ms);
    plume(ctx, atlas, ms);
    ctx.restore();
  };
}
