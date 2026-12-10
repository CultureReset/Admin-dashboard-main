/** Tracking → Calendar bookings. GET /api/admin/tracking/entity-bookings (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function CalendarBookings() {
  return (
    <>
      <PageHeader title="Calendar bookings" description="Bookings made on a business's calendar." />
      <TrackingList
        path={endpoints.tracking.entityBookings()}
        name="entity-bookings"
        searchPlaceholder="Search bookings…"
        emptyTitle="No calendar bookings recorded yet"
      />
    </>
  );
}
