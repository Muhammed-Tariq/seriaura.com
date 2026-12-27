import { loadRenderer } from './tracks.mjs';

let render;
self.onmessage = async ({ data: { id, init, tile } }) => {
  try {
    if (init) render = await loadRenderer(init);
    self.postMessage({ id, batches: tile && render(tile) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
