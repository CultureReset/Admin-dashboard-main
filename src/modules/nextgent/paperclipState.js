/** True when the failure means "Paperclip is not connected / not signed in". */
export function isPaperclipUnavailable(error) {
  return Boolean(error) && [401, 403, 502, 503, 504].includes(Number(error.status));
}

