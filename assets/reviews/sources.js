// Swapping a year uses the same metadata as a direct visit to its URL.
// The local file preview substitutes disk-backed versions of these loaders.
export const raster = url => url;

export async function photoMap(folder) {
  const response = await fetch(folder + 'photos.json');
  if (!response.ok) throw new Error('Missing photo map');
  return response.json();
}

export async function scoreFor(folder) {
  const response = await fetch(folder + 'motion.json');
  if (!response.ok) throw new Error('Missing animation data');
  return response.json();
}

export async function pageFor(link) {
  // Production carries a copy of the changing fields in the viewer.
  // The source preview reads edits straight from the selected page.
  if (typeof REVIEW_PAGES !== 'undefined') {
    const html = REVIEW_PAGES[link.textContent.trim()];
    if (html) return { html, url: link.href };
  }
  const response = await fetch(link.href);
  if (!response.ok) throw new Error('Missing year page');
  return { html: await response.text(), url: link.href };
}
