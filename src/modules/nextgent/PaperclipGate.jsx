/**
 * What a NEXT GENT screen shows when Paperclip will not answer it.
 *
 * 401 and 403 ("Board access required") mean this browser is not signed in to
 * Paperclip; 502/503/504 mean the proxy cannot reach it. Either way the useful
 * thing is the same: say so plainly, offer the Paperclip sign-in, and retry.
 * Any other failure is a real error and stays an error card.
 */

import { useState } from 'react';
import { Button, Notice } from '../../ui/primitives.jsx';
import PaperclipSignIn from './SignIn.jsx';

export { isPaperclipUnavailable } from './paperclipState.js';

export default function PaperclipGate({ error, onRetry }) {
  const [signingIn, setSigningIn] = useState(false);
  const unreachable = [502, 503, 504].includes(Number(error?.status));
  return (
    <div className="stack" data-testid="paperclip-gate">
      <Notice tone="warning" title="Paperclip is not connected or you are not signed in to it">
        <p>
          {unreachable
            ? 'The dashboard could not reach the Paperclip server, or this deployment has no Paperclip address set.'
            : 'This section uses its own Paperclip sign-in, separate from the rest of the dashboard.'}{' '}
          Sign in to Paperclip below, then try again.
        </p>
        <p className="faint" style={{ marginTop: 6, fontSize: 12 }}>
          Server said: {error?.message || 'no answer'}{error?.status ? ` (${error.status})` : ''}
        </p>
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <Button size="sm" variant="primary" onClick={() => setSigningIn(true)} disabled={signingIn}>
            Paperclip sign-in
          </Button>
          {onRetry && <Button size="sm" onClick={onRetry}>Try again</Button>}
        </div>
      </Notice>
      {signingIn && <PaperclipSignIn onDone={() => { setSigningIn(false); onRetry?.(); }} />}
    </div>
  );
}
