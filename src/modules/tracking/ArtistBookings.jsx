/** Tracking → Artist bookings. GET /api/admin/tracking/artist-bookings (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function ArtistBookings() {
  return (
    <>
      <PageHeader title="Artist bookings" description="Requests to book an artist." />
      <TrackingList
        path={endpoints.tracking.artistBookings()}
        name="artist-bookings"
        searchPlaceholder="Search artist bookings…"
        emptyTitle="No artist bookings recorded yet"
      />
    </>
  );
}
