/** Detail routes: does this ApiError mean the id names no record? */
export function isNotFoundError(error) {
  if (!error) return false;
  const message = String(error.message || '');
  if (/invalid input syntax for type uuid/i.test(message)) return true;
  // A 404 from a route that exists ("Automation not found") — not a missing endpoint.
  return error.status === 404 && !/^Endpoint not found/i.test(message) && /not found|no such|does not exist/i.test(message);
}

