/** Tracking → Groups. GET /api/admin/tracking/tourist-groups (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function Groups() {
  return (
    <>
      <PageHeader title="Groups" description="Tourist groups that have been formed." />
      <TrackingList
        path={endpoints.tracking.touristGroups()}
        name="tourist-groups"
        searchPlaceholder="Search groups…"
        emptyTitle="No groups recorded yet"
      />
    </>
  );
}
