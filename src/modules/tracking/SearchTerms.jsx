/** Tracking → Search terms. GET /api/admin/tracking/search-terms → rows { term, count, last_seen }. */

import { Link } from 'react-router-dom';
import { PageHeader } from '../../ui/primitives.jsx';
import { endpoints } from '../../api/endpoints.js';
import TrackingList from './TrackingList.jsx';

export default function SearchTerms() {
  return (
    <>
      <PageHeader
        title="Search terms"
        description="What visitors typed into search, how often, and when it was last seen."
        actions={<Link to="/engagement/behaviour">Visitor behaviour →</Link>}
      />
      <TrackingList
        path={endpoints.tracking.searchTerms()}
        name="search-terms"
        searchPlaceholder="Search terms…"
        emptyTitle="No searches captured yet"
        emptyDescription="If visitors are searching but this stays empty, search capture is not deployed or not wired to the guide yet."
      />
    </>
  );
}
