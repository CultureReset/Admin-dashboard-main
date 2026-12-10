/**
 * Tracking → Guest chat.
 *   GET /api/admin/tracking/chat-conversations        list
 *   GET /api/admin/tracking/chat-conversations/:id    conversation + messages
 */

import { useState } from 'react';
import { PageHeader, LoadingBlock, ErrorState, EmptyState } from '../../ui/primitives.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { formatDateTime } from '../../lib/fields.jsx';
import Drawer from './Drawer.jsx';
import TrackingList, { NotDeployed, RowDetails } from './TrackingList.jsx';
import { notDeployed, transcriptLines } from './trackingLib.js';

export function rowId(row) {
  return row?.id ?? row?.conversation_id ?? row?.session_id ?? null;
}

function Transcript({ id, summary }) {
  const detail = useAsync(async () => api.get(endpoints.tracking.chatConversation(id)), [id], { initialData: null });
  if (detail.loading && !detail.data) return <LoadingBlock label="Loading transcript…" />;
  if (notDeployed(detail.error) && detail.error.status === 404 && /not found/i.test(detail.error.message || '') && !/Endpoint not found/i.test(detail.error.message || '')) {
    return <EmptyState title="Conversation not found" description="It may have been removed." />;
  }
  if (notDeployed(detail.error)) return <NotDeployed path={endpoints.tracking.chatConversation(id)} onRetry={detail.reload} />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.reload} />;
  const lines = transcriptLines(detail.data);
  return (
    <>
      {lines.length === 0 ? (
        <EmptyState title="No messages" description="This conversation was opened but nothing was said." />
      ) : (
        <div className="trk-chat" aria-label="Transcript">
          {lines.map((m, i) => (
            <div key={i} className={`trk-chat__msg ${/user|guest|visitor|inbound|customer/i.test(m.role) ? 'is-guest' : 'is-bot'}`}>
              <div className="trk-chat__meta">{m.role}{m.at ? ` · ${formatDateTime(m.at)}` : ''}</div>
              {m.text || <span className="faint">(empty)</span>}
            </div>
          ))}
        </div>
      )}
      <h3 style={{ margin: 'var(--space-5) 0 var(--space-3)', fontSize: 13 }}>Conversation record</h3>
      <RowDetails row={detail.data?.conversation || summary} />
    </>
  );
}

export default function GuestChat() {
  const [open, setOpen] = useState(null);
  const id = rowId(open);
  return (
    <>
      <PageHeader title="Guest chat" description="Conversations guests had with the assistant. Click one to read the transcript." />
      <TrackingList
        path={endpoints.tracking.chatConversations()}
        name="chat-conversations"
        searchPlaceholder="Search conversations…"
        emptyTitle="No guest chats recorded yet"
        onOpen={setOpen}
      />
      <Drawer open={Boolean(open)} onClose={() => setOpen(null)} title="Conversation" subtitle={id ? `#${id}` : undefined}>
        {open && (id ? <Transcript id={id} summary={open} /> : <RowDetails row={open} />)}
      </Drawer>
    </>
  );
}
