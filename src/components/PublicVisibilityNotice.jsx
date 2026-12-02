/**
 * Banner above a settings screen whose values the public site ignores, or
 * uses only partly. Driven entirely by src/config/publicVisibility.js.
 */

import { Badge } from '../ui/primitives.jsx';
import { publicVisibilityFor } from '../config/publicVisibility.js';

export function PublicVisibilityNotice({ moduleId }) {
  const entry = publicVisibilityFor(moduleId);
  if (!entry) return null;
  const partial = entry.level === 'partial';
  return (
    <div
      className={`ui-notice ui-notice--${partial ? 'info' : 'warning'}`}
      role="note"
      style={{ marginBottom: 'var(--space-4)' }}
    >
      <div className="ui-notice__title">
        <Badge tone={partial ? 'info' : 'warning'}>
          {partial ? 'Partly shown on public site' : 'Not shown on public site'}
        </Badge>
      </div>
      <div className="ui-notice__body">
        <p>{entry.reason}</p>
        <p className="muted" style={{ marginTop: 4 }}>
          You can still edit and save here. The values are stored, but the public site won&rsquo;t show them until it&rsquo;s updated.
        </p>
      </div>
    </div>
  );
}

export default PublicVisibilityNotice;
