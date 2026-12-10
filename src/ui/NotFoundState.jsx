/**
 * "Not found" for a detail route whose id does not exist.
 *
 * The API answers a malformed id with 500 "invalid input syntax for type uuid"
 * and a missing one with 404. Both mean the same thing to the person looking:
 * there is no such record. A real outage (network, auth, other 5xx) is not
 * this, and stays an error card.
 */

import { Link } from 'react-router-dom';
import { EmptyState } from './primitives.jsx';

export { isNotFoundError } from './notFound.js';

export default function NotFoundState({ what = 'record', backTo, backLabel }) {
  return (
    <EmptyState
      icon="🔍"
      title={`That ${what} was not found`}
      description="The link may be old, mistyped, or the record was removed."
      action={backTo ? <Link className="ui-btn ui-btn--primary ui-btn--md" to={backTo}>{backLabel || 'Go back'}</Link> : null}
    />
  );
}
