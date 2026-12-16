const STEPS = [
  {
    title: 'Open ChatGPT and go to Settings',
    body: 'Sign in at chatgpt.com, click your profile picture at the bottom-left, then choose “Settings”.',
  },
  {
    title: 'Find “Data controls”',
    body: 'In Settings, open the “Data controls” section and click “Export data”.',
  },
  {
    title: 'Confirm the export',
    body: 'Click “Confirm export”. OpenAI prepares a copy of your conversations — this can take a few minutes.',
  },
  {
    title: 'Check your email for the download link',
    body: 'OpenAI emails you a download link (usually within minutes, sometimes a few hours). Open it and download the .zip file.',
  },
  {
    title: 'Upload it here',
    body: 'Come back to Wrapped and drop the .zip, or unzip it and drag in the whole folder. You can also pick the individual conversations.json files.',
  },
];

export default function Guide({ onBack, onUpload }) {
  return (
    <section className="screen guide active">
      <header className="landing-head">
        <button type="button" className="ghost-link" onClick={onBack}>← Back</button>
      </header>

      <main className="guide-main">
        <p className="eyebrow">Getting your data</p>
        <h1 className="guide-title">How to export from OpenAI</h1>
        <p className="guide-sub">
          ChatGPT keeps a full copy of your history. Ask it for an export, then upload the result here.
        </p>

        <ol className="guide-steps">
          {STEPS.map((step, i) => (
            <li key={step.title} className="guide-step">
              <span className="guide-num">{i + 1}</span>
              <div className="guide-step-body">
                <b>{step.title}</b>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="guide-tips">
          <h3 className="sub-head">What you can upload</h3>
          <ul>
            <li>The export <code>.zip</code> exactly as downloaded.</li>
            <li>The unzipped folder containing <code>conversations.json</code> or several <code>conversations-*.json</code> files.</li>
            <li>A single <code>conversations.json</code> file on its own.</li>
          </ul>
          <p className="guide-privacy">
            With AI insight off, your export is never uploaded — everything is computed in your browser.
          </p>
        </div>

        <button type="button" className="cta" onClick={onUpload}>
          <span>Got it — upload my export</span>
          <span className="cta-arrow">→</span>
        </button>
      </main>
    </section>
  );
}
