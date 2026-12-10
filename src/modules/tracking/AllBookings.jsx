/** Tracking → All bookings. GET /api/admin/tracking/bookings (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function AllBookings() {
  return (
    <>
      <PageHeader title="All bookings" description="One list of every booking, merged from bookings, booking events and calendar bookings." />
      <TrackingList
        path={endpoints.tracking.bookings()}
        name="bookings"
        searchPlaceholder="Search bookings…"
        emptyTitle="No bookings recorded yet"
      />
    </>
  );
}
