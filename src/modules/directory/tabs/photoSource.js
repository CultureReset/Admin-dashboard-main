/** True for a Google Places photo URL (maps.googleapis.com/maps/api/place/photo), which 403s when its key is gone. */
export function isGooglePlacesPhoto(url) {
  return /maps\.googleapis\.com\/maps\/api\/place\/photo/i.test(String(url || ''));
}
