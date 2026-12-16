import { useCallback, useEffect, useState } from 'react';
import Landing from './components/Landing.jsx';
import Upload from './components/Upload.jsx';
import Processing from './components/Processing.jsx';
import Deck, { PANE_IDS } from './components/Deck.jsx';
import Guide from './components/Guide.jsx';
import { computeLocal, computeServer } from './lib/api.js';
import { useRoute } from './lib/router.js';

/**
 * Flow controller — a tiny URL router so every step of the journey is its own
 * page with its own address, and moving between them never reloads the app:
 *   /             → landing poster
 *   /upload       → pick / drop your export (+ AI toggle)
 *   /guide        → how to export from OpenAI
 *   /processing   → compute (server with AI, or in the browser without)
 *   /wrapped/:id  → the wrapped panes, one page each
 *
 * The built report lives in component state, so it survives route changes
 * without any storage and is only lost on a genuine reload.
 */
export default function App() {
  const [path, navigate] = useRoute();
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [aiEnabled, setAiEnabled] = useState(true);

  const wrapped = path.startsWith('/wrapped');
  const paneId = wrapped ? path.split('/')[2] || PANE_IDS[0] : null;

  const handleSubmit = useCallback(async (files, ai) => {
    setError('');
    setAiEnabled(ai);
    navigate('/processing');
    try {
      const data = ai ? await computeServer(files) : await computeLocal(files);
      setReport(data);
      navigate(`/wrapped/${PANE_IDS[0]}`, { replace: true });
    } catch (err) {
      setError(err?.message || 'Something went wrong while building your Wrapped.');
      navigate('/upload', { replace: true });
    }
  }, [navigate]);

  // A wrapped URL visited without a report (direct link, or after a reload)
  // has nothing to show — send the visitor to the upload page instead.
  useEffect(() => {
    if (wrapped && !report) navigate('/upload', { replace: true });
  }, [wrapped, report, navigate]);

  if (wrapped) {
    if (report) {
      const safePane = PANE_IDS.includes(paneId) ? paneId : PANE_IDS[0];
      return (
        <Deck
          report={report}
          paneId={safePane}
          onNavigate={(id) => navigate(`/wrapped/${id}`)}
        />
      );
    }
    return <Upload onSubmit={handleSubmit} error={error} onBack={() => navigate('/')} onGuide={() => navigate('/guide')} />;
  }

  if (path === '/upload') {
    return <Upload onSubmit={handleSubmit} error={error} onBack={() => navigate('/')} onGuide={() => navigate('/guide')} />;
  }
  if (path === '/guide') {
    return <Guide onBack={() => navigate('/')} onUpload={() => navigate('/upload')} />;
  }
  if (path === '/processing') {
    return <Processing ai={aiEnabled} />;
  }
  return <Landing onGetWrapped={() => navigate('/upload')} />;
}
