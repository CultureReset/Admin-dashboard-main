/** Tracking → Waivers. GET /api/admin/tracking/waivers (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function Waivers() {
  return (
    <>
      <PageHeader title="Waivers" description="Signed waivers, newest first." />
      <TrackingList
        path={endpoints.tracking.waivers()}
        name="waivers"
        searchPlaceholder="Search waivers…"
        emptyTitle="No waivers recorded yet"
      />
    </>
  );
}
