/**
 * "Not set up yet" state for a screen (or a card) whose database table does
 * not exist yet. See src/config/missingTables.js.
 */

import { EmptyState } from '../ui/primitives.jsx';
import { MISSING_TABLES } from '../config/missingTables.js';

export function NotSetUp({ table }) {
  const entry = MISSING_TABLES[table];
  if (!entry) return null;
  return (
    <EmptyState
      icon="🚧"
      title={`${entry.what}: not set up yet`}
      description={
        <>
          The <code className="mono">{entry.table}</code> table this needs hasn&rsquo;t been created in the
          database yet. {entry.detail} Nothing on this screen will be sent or saved until it exists.
        </>
      }
    />
  );
}

export default NotSetUp;
