import { Fragment, useEffect, useRef, useState } from 'react';

/** Respect the user's motion preference: when "reduce" is set we skip the
 *  animation entirely and jump straight to the final state. */
function prefersReduced() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reveal `text` one character at a time, as if it were being typed.
 *
 * With `active` false the whole string is shown at once, so text sitting behind
 * a deck still reads as complete. Pass `hideInactive` to instead render nothing
 * while inactive — used so cards at the back of a deck stay blank until they are
 * dealt to the front. `onDone` fires once the last letter lands, which lets one
 * typewriter kick off the next so a block of text loads in sequence.
 */
export function useTypewriter(
  text,
  { speed = 55, delay = 0, active = true, hideInactive = false, onDone } = {},
) {
  const full = String(text ?? '');
  // keep the latest callback in a ref so changing it never restarts the timer
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // start already "typed" unless we're going to animate, so the first paint
  // never flashes the finished string
  const [count, setCount] = useState(() => {
    if (hideInactive && !active) return 0;
    return active && !prefersReduced() ? 0 : full.length;
  });

  useEffect(() => {
    if (!active) {
      // blank while a card waits behind the deck; otherwise show it whole
      setCount(hideInactive ? 0 : full.length);
      return undefined;
    }
    if (prefersReduced()) {
      setCount(full.length);
      doneRef.current?.();
      return undefined;
    }
    setCount(0);
    let i = 0;
    let intervalId;
    const startId = setTimeout(() => {
      intervalId = setInterval(() => {
        i += 1;
        setCount(i);
        if (i >= full.length) {
          clearInterval(intervalId);
          doneRef.current?.();
        }
      }, speed);
    }, delay);
    return () => {
      clearTimeout(startId);
      clearInterval(intervalId);
    };
  }, [full, speed, delay, active, hideInactive]);

  return full.slice(0, count);
}

/** Count a number up from 0 to `target` with an ease-out curve. */
export function useCountUp(target, { duration = 4500, delay = 0 } = {}) {
  const end = Number(target ?? 0);
  const [value, setValue] = useState(() => (prefersReduced() ? end : 0));

  useEffect(() => {
    if (prefersReduced()) {
      setValue(end);
      return undefined;
    }
    setValue(0);
    let raf;
    let startTs;
    const startId = setTimeout(() => {
      const step = (ts) => {
        if (startTs == null) startTs = ts;
        const p = Math.min(1, (ts - startTs) / duration);
        const eased = 1 - (1 - p) ** 3;
        setValue(Math.round(end * eased));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(startId);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [end, duration, delay]);

  return value;
}

/**
 * `<Typewriter>` renders `text`, typing it in one letter at a time. A `\n`
 * becomes a line break, so multi-line headlines still work.
 *
 * With `reserve` the finished string is painted invisibly underneath the typed
 * copy, so the element always keeps the height of the full text and never
 * reflows the layout line-by-line as the letters arrive.
 */
export function Typewriter({
  text,
  className = '',
  speed = 55,
  delay = 0,
  active = true,
  hideInactive = false,
  reserve = false,
  onDone,
  as: Tag = 'span',
  ...rest
}) {
  const full = String(text ?? '');
  const shown = useTypewriter(text, { speed, delay, active, hideInactive, onDone });

  const render = (str) => str.split('\n').map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));

  if (reserve) {
    return (
      <Tag className={`tw-reserve ${className}`.trim()} {...rest}>
        <span className="tw-ghost" aria-hidden="true">{render(full)}</span>
        <span className="tw-live">{render(shown)}</span>
      </Tag>
    );
  }

  return <Tag className={className} {...rest}>{render(shown)}</Tag>;
}
