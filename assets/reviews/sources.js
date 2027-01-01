// Swapping a year uses the same metadata as a direct visit to its URL.
// The local file preview substitutes disk-backed versions of these loaders.
export const raster = url => url;

export async function scoreFor(folder) {
  const response = await fetch(folder + 'motion.json');
  if (!response.ok) throw new Error('Missing animation data');
  return response.json();
}

export async function pageFor(link) {
  const response = await fetch(link.href);
  if (!response.ok) throw new Error('Missing year page');
  return { html: await response.text(), url: link.href };
}
