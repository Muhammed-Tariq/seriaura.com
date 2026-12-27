// Keep all coordinates at source precision. A flat array avoids retaining a
// Leaflet Point, LatLng and nested arrays for each of the 820k track vertices.
function geometry(ways, count) {
  const points = new Float64Array(count * 2);
  const offsets = new Uint32Array(ways + 1);
  const styles = new Array(ways);
  const bounds = new Float64Array(ways * 4);
  let cursor = 0,
    way = 0;
  // Leaflet's EPSG:3857 projection at zoom zero, in fractions of the world.
  const radius = 6378137,
    radians = Math.PI / 180,
    scale = 0.5 / (Math.PI * radius);
  function point(lat, lon) {
    const sin = Math.sin(lat * radians);
    points[cursor++] = scale * (radius * lon * radians) + 0.5;
    points[cursor++] = -scale * ((radius * Math.log((1 + sin) / (1 - sin))) / 2) + 0.5;
  }
  function finish(style) {
    let west = Infinity,
      north = Infinity,
      east = -Infinity,
      south = -Infinity;
    for (let i = offsets[way]; i < cursor; i += 2) {
      west = Math.min(west, points[i]);
      north = Math.min(north, points[i + 1]);
      east = Math.max(east, points[i]);
      south = Math.max(south, points[i + 1]);
    }
    const at = way * 4;
    bounds[at] = west;
    bounds[at + 1] = north;
    bounds[at + 2] = east;
    bounds[at + 3] = south;
    styles[way] = style;
    offsets[++way] = cursor;
  }
  return { point, finish, result: { points, offsets, styles, bounds } };
}

// Decode tools/pack-rail.cjs without ever constructing the original JSON tree.
export function decodeTracks(bytes) {
  let cursor = bytes.indexOf(10);
  if (cursor < 0) throw Error('Missing track header');
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(0, cursor++)));
  if (header.version !== 1) throw Error('Unknown track format');
  const tracks = geometry(header.ways, header.points);
  function read() {
    let result = 0,
      shift = 0;
    while (cursor < bytes.length && shift < 35) {
      const value = bytes[cursor++];
      result |= (value & 127) << shift;
      if (value < 128) return result;
      shift += 7;
    }
    throw Error('Incomplete track data');
  }
  function delta() {
    const value = read();
    return (value >>> 1) ^ -(value & 1);
  }
  let lat = 0,
    lon = 0,
    count = 0;
  for (let i = 0; i < header.ways; i++) {
    const style = header.styles[read()],
      length = read();
    count += length;
    if (!style || length < 2 || count > header.points) throw Error('Invalid track way');
    for (let j = 0; j < length; j++) {
      lat += delta();
      lon += delta();
      tracks.point(lat / 1e6, lon / 1e6);
    }
    tracks.finish(style);
  }
  if (count !== header.points || cursor !== bytes.length) throw Error('Inconsistent track data');
  return tracks.result;
}

export function projectTracks(ways) {
  const count = ways.reduce((n, way) => n + way.coordinates.length, 0);
  const tracks = geometry(ways.length, count),
    styles = new Map();
  for (const { coordinates, lines, minZoom = 0 } of ways) {
    for (const [lat, lon] of coordinates) tracks.point(lat, lon);
    const key = minZoom + ' ' + lines.join(' ');
    if (!styles.has(key)) styles.set(key, { lines, minZoom });
    tracks.finish(styles.get(key));
  }
  return tracks.result;
}

async function loadGeometry(packed) {
  if (packed && typeof DecompressionStream === 'function') {
    try {
      const response = await fetch(new URL('data/tracks.bin', import.meta.url));
      if (!response.ok) throw Error('Missing packed geometry');
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
      return decodeTracks(new Uint8Array(await new Response(stream).arrayBuffer()));
    } catch {
      // A partial deploy or an older browser can still play from the public JSON.
    }
  }
  const response = await fetch(new URL('data/tracks.json', import.meta.url));
  if (!response.ok) throw Error('Could not load track geometry');
  return projectTracks(await response.json());
}

// Preserve the previous north-to-south, west-to-east painting order. A way
// spanning multiple cells is emitted only once, even in a whole-country tile.
function spatialIndex(bounds, styles) {
  const cells = 256,
    buckets = new Map();
  const cell = (n) => Math.floor(n * cells);
  for (let way = 0; way < styles.length; way++) {
    const i = way * 4;
    for (let y = cell(bounds[i + 1]); y <= cell(bounds[i + 3]); y++) {
      for (let x = cell(bounds[i]); x <= cell(bounds[i + 2]); x++) {
        const key = y * cells + x;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(way);
      }
    }
  }
  const visited = new Uint32Array(styles.length);
  let tile = 0;
  return (left, top, right, bottom, zoom, draw) => {
    tile++;
    for (let y = cell(top); y <= cell(bottom); y++) {
      for (let x = cell(left); x <= cell(right); x++) {
        const ways = buckets.get(y * cells + x);
        if (!ways) continue;
        for (const way of ways) {
          if (visited[way] === tile || styles[way].minZoom > zoom) continue;
          visited[way] = tile;
          const i = way * 4;
          if (bounds[i + 2] >= left && bounds[i] <= right && bounds[i + 3] >= top && bounds[i + 1] <= bottom)
            draw(way);
        }
      }
    }
  };
}

export async function loadRenderer({ packed, colors }) {
  const { points, offsets, styles, bounds } = await loadGeometry(packed);
  const visible = spatialIndex(bounds, styles);
  for (const style of new Set(styles)) {
    const palette = new Set(style.lines.map((id) => colors.get(id)).filter(Boolean));
    style.colours = palette.size ? [...palette].slice(0, 4) : ['#8393aa'];
  }

  return ({ x, y, z, line }) => {
    const scale = 256 * 2 ** z,
      left = x * 256,
      top = y * 256;
    const detail = Math.max(0, Math.min(1, (z - 10) / 2));
    const width = 0.8 + 0.9 * Math.max(0, Math.min(1, (z - 6) / 7));
    const batches = new Map();
    function draw(way) {
      const style = styles[way],
        active = !line || style.lines.includes(line.id);
      const palette = line && active ? [line.color] : style.colours;
      const count = detail ? palette.length : 1;
      const start = offsets[way],
        end = offsets[way + 1];
      for (let k = 0; k < count; k++) {
        const offset = (k - (count - 1) / 2) * (width + 0.35) * detail;
        const colour = palette[k],
          opacity = (active ? (style.lines.length ? 0.78 : 0.38) : 0.1) * (k ? detail : 1);
        const key = colour + ' ' + opacity;
        let path = '',
          lastX,
          lastY;
        for (let i = start; i < end; i += 2) {
          let px = points[i] * scale - left,
            py = points[i + 1] * scale - top;
          if (i > start && i + 2 < end && Math.abs(px - lastX) + Math.abs(py - lastY) < 0.45) continue;
          lastX = px;
          lastY = py;
          if (offset) {
            const a = Math.max(start, i - 2),
              b = Math.min(end - 2, i + 2);
            const dx = points[b] - points[a],
              dy = points[b + 1] - points[a + 1];
            const len = Math.hypot(dx, dy) || 1;
            px -= (dy / len) * offset;
            py += (dx / len) * offset;
          }
          path += (i > start ? 'L' : 'M') + px.toFixed(2) + ' ' + py.toFixed(2);
        }
        if (!batches.has(key)) batches.set(key, { colour, opacity, width, paths: [] });
        batches.get(key).paths.push(path);
      }
    }
    visible((left - 8) / scale, (top - 8) / scale, (left + 264) / scale, (top + 264) / scale, z, draw);
    return [...batches.values()].map(({ paths, ...style }) => ({ ...style, d: paths.join('') }));
  };
}
