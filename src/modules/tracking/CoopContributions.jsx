/** Tracking → Co-op contributions. GET /api/admin/tracking/cooperative-contributions (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function CoopContributions() {
  return (
    <>
      <PageHeader title="Co-op contributions" description="Contributions to the cooperative." />
      <TrackingList
        path={endpoints.tracking.cooperativeContributions()}
        name="cooperative-contributions"
        searchPlaceholder="Search contributions…"
        emptyTitle="No contributions recorded yet"
      />
    </>
  );
}
