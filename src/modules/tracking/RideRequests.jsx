/** Tracking → Ride requests. GET /api/admin/tracking/transportation-requests (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function RideRequests() {
  return (
    <>
      <PageHeader title="Ride requests" description="Transportation requests guests have made." />
      <TrackingList
        path={endpoints.tracking.transportationRequests()}
        name="transportation-requests"
        searchPlaceholder="Search ride requests…"
        emptyTitle="No ride requests recorded yet"
      />
    </>
  );
}
