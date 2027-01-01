export const W = 1920, H = 1080;
export const clamp = x => Math.max(0, Math.min(1, x));
export const ease = x => (x = clamp(x), x * x * (3 - 2 * x));
export const pulse = x => Math.sin(Math.PI * clamp(x));

export function canvas(width = W, height = H) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

export function glow(ctx, x, y, radius, color, intensity, blend = 'lighter') {
  if (intensity < .005) return;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.save();
  ctx.globalCompositeOperation = blend;
  ctx.globalAlpha = clamp(intensity);
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

