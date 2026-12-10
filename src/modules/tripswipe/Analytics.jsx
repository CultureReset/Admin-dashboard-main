/**
 * Trip Swipe analytics.
 *
 * GET /api/admin/tripswipe-analytics?period=today|week|month
 */

import { useState } from 'react';
import { Button, PageHeader } from '../../ui/primitives.jsx';
import { PayloadCard } from '../engagement/Analytics.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';

const PERIODS = [
  // The handler only knows today | week | month (week = last 7 days, month = last
  // calendar month). Any other value makes `since` = now, i.e. an empty result.
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last month' },
];

export default function TripSwipeAnalytics() {
  const [period, setPeriod] = useState('week');

  const query = useAsync(
    async () => api.get(endpoints.analytics.tripswipe(), { query: { period } }),
    [period],
    { initialData: null },
  );

  return (
    <>
      <PageHeader
        title="Swipe analytics"
        description="Swipe volume, saves, and conversion over the selected period."
        actions={
          <>
            <select
              className="ui-input ui-input--select"
              style={{ width: 'auto' }}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {PERIODS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <Button onClick={query.reload} disabled={query.loading}>Refresh</Button>
          </>
        }
      />

      <PayloadCard
        title="Trip Swipe"
        subtitle={`Period: ${PERIODS.find((p) => p.value === period)?.label}`}
        query={query}
      />
    </>
  );
}
