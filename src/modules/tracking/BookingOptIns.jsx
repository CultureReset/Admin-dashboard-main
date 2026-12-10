/** Tracking → Booking opt-ins. GET /api/admin/tracking/booking-opt-ins (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function BookingOptIns() {
  return (
    <>
      <PageHeader title="Booking opt-ins" description="Guests who agreed to be contacted about a booking." />
      <TrackingList
        path={endpoints.tracking.bookingOptIns()}
        name="booking-opt-ins"
        searchPlaceholder="Search opt-ins…"
        emptyTitle="No booking opt-ins recorded yet"
      />
    </>
  );
}
