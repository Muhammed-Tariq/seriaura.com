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

// Leave a few texels for interpolation at the viewport edges. Passing only
// the intersection matters in WebKit, where a transformed paper or halo can
// otherwise ask the compositor to scale a rectangle tens of thousands of
// pixels across before it is clipped by the output canvas.
export function drawWindow(ctx, image, sx, sy, sw, sh, x, y, w, h) {
  const { a,b,c,d,e,f } = ctx.getTransform();
  const width = ctx.canvas.width, height = ctx.canvas.height;
  if (Math.abs(a*w) < width && Math.abs(d*h) < height) {
    ctx.drawImage(image, sx,sy,sw,sh, x,y,w,h);
    return;
  }
  const det = a*d - b*c;
  const l = (d*(width/2-e) - c*(height/2-f)) / det - x;
  const t = (a*(height/2-f) - b*(width/2-e)) / det - y;
  const rx = (Math.abs(d*width) + Math.abs(c*height)) / (2*Math.abs(det));
  const ry = (Math.abs(b*width) + Math.abs(a*height)) / (2*Math.abs(det));
  const left = Math.max(0, Math.floor((l-rx)*sw/w)-3);
  const top = Math.max(0, Math.floor((t-ry)*sh/h)-3);
  const srcW = Math.min(sw, Math.ceil((l+rx)*sw/w)+3) - left;
  const srcH = Math.min(sh, Math.ceil((t+ry)*sh/h)+3) - top;
  if (srcW > 0 && srcH > 0) {
    ctx.drawImage(image, sx+left, sy+top, srcW, srcH,
      x+left*w/sw, y+top*h/sh, srcW*w/sw, srcH*h/sh);
  }
}
