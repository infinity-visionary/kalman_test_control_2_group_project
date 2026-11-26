import { useMemo } from 'react';
import { SimulationResult } from '../types/kalman';
import { SCENARIO_META } from '../utils/kalmanMath';

interface TrajectoryStageProps {
  result: SimulationResult;
  currentStep: number;
  showEllipse: boolean;
}

export function TrajectoryStage({
  result,
  currentStep,
  showEllipse,
}: TrajectoryStageProps) {
  const width = 760;
  const height = 420;
  const pad = { top: 24, right: 24, bottom: 44, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const meta = SCENARIO_META[result.params.scenario];
  const visibleSteps = useMemo(
    () => result.steps.slice(0, currentStep + 1),
    [result.steps, currentStep]
  );

  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const s of result.steps) {
      for (const x of [s.trueX, s.measX, s.estX]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
      for (const y of [s.trueY, s.measY, s.estY]) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    const spanX = Math.max(10, maxX - minX);
    const spanY = Math.max(10, maxY - minY);
    return {
      minX: minX - spanX * 0.1,
      maxX: maxX + spanX * 0.1,
      minY: minY - spanY * 0.12,
      maxY: maxY + spanY * 0.12,
    };
  }, [result.steps]);

  const toPxX = (x: number) =>
    pad.left + ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * plotW;
  const toPxY = (y: number) =>
    pad.top + plotH - ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * plotH;

  const scaleXPerUnit = plotW / (bounds.maxX - bounds.minX);
  const scaleYPerUnit = plotH / (bounds.maxY - bounds.minY);

  const truePathD = useMemo(
    () =>
      visibleSteps
        .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toPxX(s.trueX).toFixed(1)} ${toPxY(s.trueY).toFixed(1)}`)
        .join(' '),
    [visibleSteps, bounds]
  );

  const estPathD = useMemo(
    () =>
      visibleSteps
        .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toPxX(s.estX).toFixed(1)} ${toPxY(s.estY).toFixed(1)}`)
        .join(' '),
    [visibleSteps, bounds]
  );

  const xTicks = useMemo(
    () => Array.from({ length: 6 }, (_, i) => bounds.minX + (i / 5) * (bounds.maxX - bounds.minX)),
    [bounds]
  );
  const yTicks = useMemo(
    () => Array.from({ length: 5 }, (_, i) => bounds.minY + (i / 4) * (bounds.maxY - bounds.minY)),
    [bounds]
  );

  const activeStep = result.steps[currentStep] || result.steps[0];
  const ellipseCx = toPxX(activeStep.ellipse.cx);
  const ellipseCy = toPxY(activeStep.ellipse.cy);
  const ellipseRx = Math.max(2, activeStep.ellipse.rx * scaleXPerUnit);
  const ellipseRy = Math.max(2, activeStep.ellipse.ry * scaleYPerUnit);

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <span className="font-semibold text-slate-900">{meta.title}</span>
        <span className="font-mono tabular-nums">
          Step {activeStep.k} / {result.steps.length - 1} · t = {activeStep.t.toFixed(1)} s
        </span>
      </div>

      <div className="p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label={meta.title}
        >
          <defs>
            <clipPath id="simple-plot-clip">
              <rect x={pad.left} y={pad.top} width={plotW} height={plotH} />
            </clipPath>
          </defs>

          <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="#fafbfd" stroke="#e2e8f0" />

          {xTicks.map((tick, idx) => {
            const x = toPxX(tick);
            return (
              <g key={`x-${idx}`}>
                <line x1={x} y1={pad.top} x2={x} y2={pad.top + plotH} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={x} y={pad.top + plotH + 17} textAnchor="middle" className="fill-slate-500 text-[11px] font-mono tabular-nums">
                  {tick.toFixed(0)}
                </text>
              </g>
            );
          })}

          {yTicks.map((tick, idx) => {
            const y = toPxY(tick);
            return (
              <g key={`y-${idx}`}>
                <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-500 text-[11px] font-mono tabular-nums">
                  {tick.toFixed(0)}
                </text>
              </g>
            );
          })}

          <text x={pad.left + plotW / 2} y={height - 8} textAnchor="middle" className="fill-slate-600 text-[12px]">
            {meta.xAxisLabel}
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
            className="fill-slate-600 text-[12px]"
          >
            {meta.yAxisLabel}
          </text>

          <g clipPath="url(#simple-plot-clip)">
            {truePathD && (
              <path d={truePathD} fill="none" stroke="#059669" strokeWidth={2.25} strokeLinecap="round" />
            )}

            {visibleSteps.map((s) => (
              <circle
                key={s.k}
                cx={toPxX(s.measX)}
                cy={toPxY(s.measY)}
                r={s.k === currentStep ? 4.5 : 2.8}
                fill="#f59e0b"
                fillOpacity={s.k === currentStep ? 1 : 0.7}
                stroke="#ffffff"
                strokeWidth={0.75}
              />
            ))}

            {showEllipse && (
              <ellipse
                cx={ellipseCx}
                cy={ellipseCy}
                rx={ellipseRx}
                ry={ellipseRy}
                transform={`rotate(${-activeStep.ellipse.angleDeg} ${ellipseCx} ${ellipseCy})`}
                fill="#2563eb"
                fillOpacity={0.12}
                stroke="#2563eb"
                strokeWidth={1.3}
                strokeDasharray="4 3"
              />
            )}

            {estPathD && (
              <path d={estPathD} fill="none" stroke="#2563eb" strokeWidth={2.5} strokeLinecap="round" />
            )}

            <circle cx={toPxX(activeStep.trueX)} cy={toPxY(activeStep.trueY)} r={4.5} fill="#059669" stroke="#ffffff" strokeWidth={1.5} />
            <circle cx={toPxX(activeStep.estX)} cy={toPxY(activeStep.estY)} r={5.2} fill="#2563eb" stroke="#ffffff" strokeWidth={1.8} />
          </g>
        </svg>

        {/* Simple Legend */}
        <div className="mt-2 flex flex-wrap items-center gap-5 border-t border-slate-100 px-2 pt-2.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="h-0.5 w-4 bg-emerald-600 inline-block" /> True Path
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500 inline-block" /> Noisy Sensor
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-0.5 w-4 bg-blue-600 inline-block" /> Kalman Estimate
          </span>
          {showEllipse && (
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-3.5 rounded-full border border-dashed border-blue-600 bg-blue-600/10 inline-block" /> 95% Uncertainty
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
