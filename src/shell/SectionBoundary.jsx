/**
 * Per-section error boundary.
 *
 * One section throwing must not blank the whole dashboard — the shell and the
 * sidebar stay usable and only the failed panel reports the problem.
 */

import { Component } from 'react';
import { Button, Card } from '../ui/primitives.jsx';

/**
 * A lazy section whose JS chunk failed to load (a deploy replaced the file
 * names, or the network dropped). React caches the rejected import, so
 * "Retry" would re-throw the same error forever; only a page reload helps.
 */
const CHUNK_ERROR = /dynamically imported module|importing a module script|ChunkLoadError|Loading chunk|Failed to fetch dynamically/i;

export class SectionBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep the stack in the console for debugging; the UI stays calm.
    console.error(`[${this.props.moduleId}] section crashed`, error, info);
  }

  componentDidUpdate(prevProps) {
    // Clear the error when the user navigates to a different section.
    if (prevProps.moduleId !== this.props.moduleId && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    if (CHUNK_ERROR.test(error.message || String(error))) {
      return (
        <Card title={`${this.props.label || 'This section'} could not be loaded`}>
          <div className="stack">
            <p className="muted">
              The dashboard was probably updated while this tab was open, so the file for this
              section is no longer where this page expects it. Reloading fetches the new version.
            </p>
            <div>
              <Button variant="primary" onClick={() => window.location.reload()}>
                Reload the dashboard
              </Button>
            </div>
          </div>
        </Card>
      );
    }

    return (
      <Card title={`${this.props.label || 'This section'} could not be displayed`}>
        <div className="stack">
          <p className="muted">{error.message || String(error)}</p>
          <p className="faint mono" style={{ whiteSpace: 'pre-wrap' }}>
            {(error.stack || '').split('\n').slice(0, 4).join('\n')}
          </p>
          <div>
            <Button variant="primary" onClick={() => this.setState({ error: null })}>
              Retry
            </Button>
          </div>
        </div>
      </Card>
    );
  }
}

export default SectionBoundary;
