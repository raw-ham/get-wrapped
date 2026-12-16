import { useEffect, useState } from 'react';
import { Flower } from './panes/Developer.jsx';

const AI_STEPS = [
  'Reading your export',
  'Crunching local statistics',
  'Asking Gemini for your insight',
  'Unwrapping your year',
];
const LOCAL_STEPS = [
  'Reading your export',
  'Crunching local statistics',
  'Building your highlights',
  'Unwrapping your year',
];

export default function Processing({ ai }) {
  const steps = ai ? AI_STEPS : LOCAL_STEPS;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((i) => (i + 1 < steps.length ? i + 1 : i));
    }, 1400);
    return () => clearInterval(timer);
  }, [steps.length]);

  return (
    <section className="processing">
      <span className="processing-brand">WRAPPED</span>

      <div className="processing-inner">
        <span className="processing-flower" aria-hidden="true">
          <Flower className="processing-spin" color="#ff7fd0" center="#ffd60a" size={120} glow={false} />
        </span>

        <h2 className="processing-title">Hang tight — we are cooking your wrapped</h2>
        <p className="processing-log">{steps[index]}</p>

        <div className="processing-box">
          <span className="processing-box-label">{ai ? 'AI mode' : 'Local mode'}</span>
          <p>
            {ai
              ? 'AI insight is on — this can take a little longer.'
              : 'Everything runs locally — nothing leaves your device.'}
          </p>
        </div>
      </div>
    </section>
  );
}
