// Build-only derivatives. Keep the original data files for attribution, downloads,
// offline source previews and browsers without streaming decompression.
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { prepareRouteNames } = require('../nationalrail/route-names.mjs');

function packTracks(ways) {
  // A single JSON header interns repeated line combinations. The body is a
  // sequence of unsigned varints: style, vertex count, then signed (zigzag)
  // latitude/longitude deltas in the original six-decimal microdegrees.
  const styles = [],
    ids = new Map();
  const points = ways.reduce((n, way) => n + way.coordinates.length, 0);
  const bytes = Buffer.allocUnsafe((ways.length + points) * 10);
  let cursor = 0,
    lat = 0,
    lon = 0;
  function write(value) {
    while (value >= 128) {
      bytes[cursor++] = (value & 127) | 128;
      value >>>= 7;
    }
    bytes[cursor++] = value;
  }
  function delta(value, previous) {
    const next = Math.round(value * 1e6);
    if (next / 1e6 !== value) throw Error('Track coordinate exceeds six decimal places');
    const d = next - previous;
    write((d << 1) ^ (d >> 31));
    return next;
  }
  for (const { lines, minZoom = 0, coordinates } of ways) {
    const key = JSON.stringify([lines, minZoom]);
    if (!ids.has(key)) {
      ids.set(key, styles.length);
      styles.push({ lines, minZoom });
    }
    write(ids.get(key));
    write(coordinates.length);
    for (const [y, x] of coordinates) {
      lat = delta(y, lat);
      lon = delta(x, lon);
    }
  }
  const header = JSON.stringify({ version: 1, ways: ways.length, points, styles }) + '\n';
  return gzipSync(Buffer.concat([Buffer.from(header), bytes.subarray(0, cursor)]), { level: 9 });
}

function packRail(directory) {
  const file = (name) => path.join(directory, 'data', name);
  const read = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
  const write = (name, value) => fs.writeFileSync(file(name), JSON.stringify(value));
  fs.writeFileSync(file('tracks.bin'), packTracks(read('tracks.json')));

  // The game only needs the chosen polygon. Leave the ONS collection intact.
  const boundaries = {};
  for (const [index, feature] of read('regions.json').features.entries()) {
    const name = 'boundary-' + index + '.json';
    boundaries[feature.properties.name] = name;
    write(name, feature);
  }

  const network = read('network.json');
  const stations = network.stations.map(({ id, name, lat, lon, aliases, region, lines }) => ({
    id,
    name,
    lat,
    lon,
    aliases,
    region,
    lines,
  }));
  const lines = network.lines.map(({ id, name, network, color, stationIds }) => ({
    id,
    name,
    network,
    color,
    stationIds,
    members: new Set(stationIds),
  }));
  prepareRouteNames(stations, lines);
  for (const line of lines) delete line.members;
  const { expected, asOf } = read('coverage.json').checks.orr;
  write('play.json', { stations, lines, boundaries, orr: { expected, asOf } });

  const index = path.join(directory, 'index.html');
  const html = fs.readFileSync(index, 'utf8').replace('href="data/network.json"', 'href="data/play.json"');
  if (!html.includes('href="data/play.json"')) throw Error('Missing National Rail network preload');
  fs.writeFileSync(index, html);
}

module.exports = { packRail, packTracks };
