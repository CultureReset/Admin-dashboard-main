/**
 * PUT /api/admin/settings/:key REPLACES the stored value with the body. A form
 * only holds the keys its schema declares, so saving it would silently delete
 * every other key under that setting (e.g. the popup_* keys the Trip Swipe
 * site reads from sms_config). This pairs ConfigCard's toFormValues /
 * toRequestBody so keys the form does not edit are sent back unchanged.
 */
export function preserveUnknownKeys() {
  let loaded = {};
  return {
    toFormValues: (config) => {
      loaded = config && typeof config === 'object' ? config : {};
      return loaded;
    },
    toRequestBody: (values) => ({ ...loaded, ...values }),
  };
}
