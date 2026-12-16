import { useEffect, useMemo, useRef } from 'react'

/**
 * Animated wavy lines, with optional text repeated along each curve.
 *
 * Each line follows a sine curve with a varying (modulated) amplitude, drawn
 * as a thick stroke, tilted at a natural diagonal and drifting smoothly along
 * that diagonal. `text` (or a random pick from `texts`) is repeated at a fixed
 * spacing along every curve and rides the wave (tilting with the local tangent).
 * Animation is driven by requestAnimationFrame writing SVG attributes directly
 * (no React re-renders per frame => no lag).
 *
 * ---- Configuration ------------------------------------------------------
 * `DEFAULT_WAVE_LINES_CONFIG` below is the single place to tune the look.
 * Pass a partial object as the `config` prop to override any field, e.g.
 *   <WaveLines config={{ lines: 3, angle: -18, texts: ['HELLO', 'WORLD'] }} />
 *
 * `centerY` shifts the whole stack up/down (default: height / 2), which lets you
 * place lines above and below something drawn in the middle of the same canvas.
 * -------------------------------------------------------------------------
 */
export const DEFAULT_WAVE_LINES_CONFIG = {
  // canvas (viewBox units; the svg scales to cover its container)
  width: 1600,
  height: 900,
  overscan: 900, // extra length on both ends so tilted lines still span the frame
  centerY: null, // vertical centre of the stack (default: height / 2)

  // strokes
  lines: 4, // number of waves
  strokeWidth: 90, // thick stroke
  color: 'rgba(73, 43, 208, 1)',
  opacity: 1,
  lineCap: 'round',

  // orientation
  angle: 0, // diagonal inclination (degrees)
  spacing: 160, // distance between the lines (before rotation)
  strokeGap: null, // visible gap between parallel strokes; when set it overrides
                   // `spacing` as strokeWidth + strokeGap

  // sine shape
  amplitude: 46, // base amplitude (px)
  amplitudeVariance: 0.5, // 0..1  how strongly the amplitude varies along a line
  amplitudeScale: 0.0022, // spatial frequency of the amplitude envelope
  wavelength: 1500, // distance between crests (px)

  // motion
  speed: 24, // how fast the wave travels along the line (px/s)
  phaseStep: 1.2, // phase difference between consecutive lines
  resolution: 34, // sample spacing (px); smaller = smoother but heavier

  // text repeated across each curve
  text: 'WORD', // single string to repeat (used when `texts` is empty)
  texts: null, // optional pool of strings; a random one is used per label
  textColor: '#4a2bd0', // sits on the thick stroke
  textSize: 42,
  textWeight: 700,
  textLetterSpacing: 2,
  textOpacity: 0.9,
  textFont: 'var(--font)',
  textSpacing: 300, // distance between repeats along the curve (px)
  textScroll: 0, // px/s the text drifts along the curve (0 = just rides the wave)

  // advanced overrides (optional)
  shape: null,
  envelope: null,
}

/**
 * ---- Shared presets ------------------------------------------------------
 * Every wave line in the app is built from `WAVE` below. Tweak a value here
 * (amplitude, speed, colours, text …) and the landing bands AND the master
 * card strips all change together, so the motion stays uniform everywhere.
 * -------------------------------------------------------------------------
 */
export const WAVE = {
  text: 'WRAPPED',
  color: 'rgba(73, 43, 208, 1)',
  textColor: 'rgba(84, 63, 147, 0.72)',
  opacity: 1,
  amplitude: 34,
  wavelength: 1700,
  speed: 20,
  textSize: 10,
  textSpacing: 360,
  textScroll: 58,
}

/** Landing poster — four ribbons frame the year: one across the top, one along
 *  the bottom, and one down each side. A side band is simply a horizontal band
 *  rotated 90°, so its `centerY` is picked to land it on the left / right edge
 *  once the rotation about the canvas centre has been applied
 *  (`x' = 800 − (y − 450)`). `stackGap` offsets the three stacked shades that give
 *  every band its 3-D depth. */
export const LANDING_STRIP = {
  ...DEFAULT_WAVE_LINES_CONFIG,
  ...WAVE,
  // text riding the curve — drawn on the front shade only (see Landing.jsx)
  text: 'WRAPPED',
  texts: null,
  textColor: 'rgba(214, 199, 250, 0.55)',
  textSize: 10,
  textWeight: 800,
  textSpacing: 220,
  textScroll: 62,
  opacity: 1,
  // two parallel strokes per shade, separated by a visible gap
  lines: 1,
  strokeWidth: 150,
  strokeGap: 0, // gap between the parallel strokes (step = width + gap)
  // gap between the three stacked shades that give the ribbon its depth
  stackGap: 200, // ≈ (strokeWidth + strokeGap) / 3 → strokes stay evenly spaced
  amplitude: 50,
  amplitudeVariance: 1,
  amplitudeScale: 0.0018,
  wavelength: 1000,
}

export const LANDING_STRIPS = [
  { key: 'top', angle: 0, centerY: 120, speed: 24, stackGap: -102 },
  { key: 'bottom', angle: 0, centerY: 780, speed: -24, stackGap: 102 },
  { key: 'left', angle: 80, centerY: 980, speed: 20, stackGap: 102 },
  { key: 'right', angle: 90, centerY: -20, speed: -20, stackGap: -102 },
]

/** Master card — one thick diagonal band along the top and the bottom. */
export const MASTER_STRIPS = [
  { ...DEFAULT_WAVE_LINES_CONFIG, ...WAVE, lines: 1, angle: -14, centerY: 96, spacing: 0, strokeWidth: 130, textSpacing: 420 },
  { ...DEFAULT_WAVE_LINES_CONFIG, ...WAVE, lines: 1, angle: -14, centerY: 812, spacing: 0, strokeWidth: 130, textSpacing: 420, speed: -WAVE.speed },
]

/**
 * Three shades (light → dark) drawn one over the other, offset a little each
 * time, so a single ribbon reads as a stacked 3-D band.
 */
export const STRIP_STACK = ['#8a6cf2', '#5b38dc', '#2f1a86']

/**
 * First-prompt ribbons — a config of their own, tuned to run diagonally along
 * the corners rather than like the flat master strips: a steeper angle, a much
 * shorter wavelength (high frequency) and a flatter amplitude. `stackGap` is
 * the vertical offset between the three stacked shades, so the 3-D depth is
 * configurable from here.
 */
export const FP_STRIP = {
  ...DEFAULT_WAVE_LINES_CONFIG,
  ...WAVE,
  text: '',
  texts: null,
  textSpacing: 0,
  textScroll: 0,
  opacity: 1,
  lines: 1,
  color: STRIP_STACK[1],
  strokeWidth: 100,
  angle: 40, // clearly diagonal, sweeping in from the corners
  amplitude: 30, // flatter than the master strip
  amplitudeVariance: 1,
  amplitudeScale: 0.0058,
  wavelength: 540, // high frequency — tight, busy waves
  speed: 30,
  stackGap: -70, // px between the three stacked shades (the 3-D depth)
}

/** Two diagonal ribbons for the first-prompt poster: one near the top corner,
 *  one near the bottom corner. */
export const FIRST_PROMPT_STRIPS = [
  { key: 'tr', centerY: 50, speed: 50 },
  { key: 'br', centerY: 900, speed: -30 },
]

export default function WaveLines({ config, className = '' }) {
  const cfg = useMemo(
    () => ({ ...DEFAULT_WAVE_LINES_CONFIG, ...config }),
    [config],
  )
  const pathRefs = useRef([])
  const textRefs = useRef([])
  // Shared animation clock origin, kept across effect re-runs so the wave
  // animation never restarts from zero (see the animation effect below).
  const startRef = useRef(null)

  // Keep the latest config in a ref and key the animation on a *value-stable*
  // signature of it. The `config` prop is a fresh object on every render, but
  // its numbers rarely change — depending on the values (not the object) means
  // a re-render (a fade-in, a typewriter tick, a state change) never restarts
  // the dance: the waves keep flowing from exactly where they were.
  const cfgRef = useRef(cfg)
  cfgRef.current = cfg
  const cfgKey = JSON.stringify(cfg)

  const layout = useMemo(() => {
    const c = cfgRef.current
    const xStart = -c.overscan
    const xEnd = c.width + c.overscan
    const span = xEnd - xStart
    const labelsPerLine =
      (c.text || (c.texts && c.texts.length)) && c.textSpacing > 0
        ? Math.max(1, Math.ceil(span / c.textSpacing))
        : 0
    return { xStart, xEnd, span, labelsPerLine }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfgKey])

  // one (stable) random string per label so the lines read as scattered words
  const labelTexts = useMemo(() => {
    const pool = cfg.texts && cfg.texts.length ? cfg.texts : [cfg.text]
    const pick = () => pool[Math.floor(Math.random() * pool.length)]
    return Array.from({ length: cfg.lines }, () =>
      Array.from({ length: layout.labelsPerLine }, pick),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.text, cfg.texts, cfg.lines, layout.labelsPerLine])

  useEffect(() => {
    const cfg = cfgRef.current
    const {
      width,
      height,
      centerY,
      lines,
      spacing,
      strokeWidth,
      strokeGap,
      amplitude,
      amplitudeVariance,
      amplitudeScale,
      wavelength,
      speed,
      phaseStep,
      resolution,
      textScroll,
    } = cfg
    const { xStart, xEnd, span, labelsPerLine } = layout

    const k = (Math.PI * 2) / wavelength // spatial frequency
    const omega = (Math.PI * 2 * speed) / wavelength // temporal frequency
    const midY = centerY ?? height / 2
    // parallel strokes are spaced either explicitly (`spacing`) or by a visible
    // gap between their edges (`strokeGap`)
    const step = strokeGap != null ? strokeWidth + strokeGap : spacing
    const y0 = (i) => midY + (i - (lines - 1) / 2) * step

    const shape =
      cfg.shape || ((x, t, i) => Math.sin(k * x - omega * t + i * phaseStep))
    const envelope =
      cfg.envelope ||
      ((x, i) => amplitude * (1 + amplitudeVariance * Math.sin(amplitudeScale * x + i)))

    const waveY = (x, t, i) => y0(i) + envelope(x, i, cfg) * shape(x, t, i, cfg)

    const xs = []
    for (let x = xStart; x <= xEnd; x += resolution) xs.push(x)

    const draw = (t) => {
      for (let i = 0; i < lines; i++) {
        // line geometry
        const path = pathRefs.current[i]
        if (path) {
          let d = ''
          for (let j = 0; j < xs.length; j++) {
            const x = xs[j]
            d += (j ? 'L' : 'M') + x.toFixed(1) + ',' + waveY(x, t, i).toFixed(1)
          }
          path.setAttribute('d', d)
        }

        // repeated text riding the curve
        const row = textRefs.current[i]
        if (!row) continue
        const drift = textScroll * t
        for (let kk = 0; kk < labelsPerLine; kk++) {
          const el = row[kk]
          if (!el) continue
          const pos = (((kk * cfg.textSpacing + drift) % span) + span) % span
          const x = xStart + pos
          const y = waveY(x, t, i)
          const slope = (waveY(x + 1, t, i) - waveY(x - 1, t, i)) / 2
          const deg = (Math.atan(slope) * 180) / Math.PI
          el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg.toFixed(2)})`)
        }
      }
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (reduced) {
      draw(0)
      return
    }

    let raf
    // A persistent wall-clock origin so the wave never snaps back to the start
    // when the effect re-runs (e.g. a config tweak): it keeps flowing on the
    // same timeline instead of resetting the phase.
    if (startRef.current == null) startRef.current = performance.now()
    const start = startRef.current
    const tick = (now) => {
      draw((now - start) / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [cfgKey, layout])

  return (
    <svg
      className={`wave-lines ${className}`}
      viewBox={`0 0 ${cfg.width} ${cfg.height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g transform={`rotate(${cfg.angle} ${cfg.width / 2} ${cfg.height / 2})`}>
        {Array.from({ length: cfg.lines }).map((_, i) => (
          <g key={i}>
            <path
              ref={(el) => {
                pathRefs.current[i] = el
              }}
              fill="none"
              stroke={cfg.color}
              strokeWidth={cfg.strokeWidth}
              strokeLinecap={cfg.lineCap}
              opacity={cfg.opacity}
            />
            {layout.labelsPerLine > 0 &&
              Array.from({ length: layout.labelsPerLine }).map((__, kk) => (
                <text
                  key={kk}
                  ref={(el) => {
                    if (!textRefs.current[i]) textRefs.current[i] = []
                    textRefs.current[i][kk] = el
                  }}
                  fill={cfg.textColor}
                  fontSize={cfg.textSize}
                  fontWeight={cfg.textWeight}
                  letterSpacing={cfg.textLetterSpacing}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  opacity={cfg.textOpacity}
                  style={{ fontFamily: cfg.textFont }}
                >
                  {labelTexts[i]?.[kk] ?? cfg.text}
                </text>
              ))}
          </g>
        ))}
      </g>
    </svg>
  )
}
