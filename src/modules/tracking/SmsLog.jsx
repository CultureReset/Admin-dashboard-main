/** Tracking → SMS log. GET /api/admin/tracking/sms-log (paged, searchable, date range, CSV). */

import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function SmsLog() {
  return (
    <>
      <PageHeader title="SMS log" description="Every text message sent or received." />
      <TrackingList
        path={endpoints.tracking.smsLog()}
        name="sms-log"
        searchPlaceholder="Search messages or numbers…"
        emptyTitle="No text messages logged yet"
      />
    </>
  );
}
