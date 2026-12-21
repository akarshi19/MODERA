// What the wardrobe list was showing, kept for this tab so that coming back from
// an item opens the same search, filters, page and place.
export const SAVED_VIEW = 'wardrobe-view';
export const SAVED_SCROLL = 'wardrobe-scroll';
// Heard by the list when it is already open.
export const RESET_VIEW = 'wardrobe-reset';

export function resetWardrobeView() {
  try {
    sessionStorage.removeItem(SAVED_VIEW);
    sessionStorage.removeItem(SAVED_SCROLL);
  } catch {}
  window.dispatchEvent(new Event(RESET_VIEW));
}
