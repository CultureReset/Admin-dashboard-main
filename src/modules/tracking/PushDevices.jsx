/** Tracking → Push devices. GET /api/admin/tracking/device-tokens (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function PushDevices() {
  return (
    <>
      <PageHeader title="Push devices" description="Phones registered for push notifications." />
      <TrackingList
        path={endpoints.tracking.deviceTokens()}
        name="device-tokens"
        searchPlaceholder="Search devices…"
        emptyTitle="No devices registered yet"
      />
    </>
  );
}
