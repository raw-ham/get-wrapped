import { formatNumber } from '../../lib/format.js';

export default function Prompts({ report }) {
  const hl = report.local_statistics?.highlights || {};
  const top = hl.top_conversations || [];

  return (
    <div className="pane-inner">
      <h2 className="pane-title">Your conversations</h2>

      
    </div>
  );
}
