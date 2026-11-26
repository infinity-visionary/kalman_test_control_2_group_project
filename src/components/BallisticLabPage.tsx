import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import {
  BallisticExactParams,
  BallisticStep,
  generateBallisticExactMatlabCode,
  runBallisticExactSimulation,
} from '../utils/ballisticExactMath';

interface BallisticLabPageProps {
  params: BallisticExactParams;
  onParamsChange: React.Dispatch<React.SetStateAction<BallisticExactParams>>;
  onDownloadExactMatlab: (code: string) => void;
}

function ChartAxes({
  width,
  height,
  pad,
  minX,
  maxX,
  minY,
  maxY,
  xLabel,
  yLabel,
}: {
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  xLabel: string;
  yLabel: string;
}) {
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const toX = (x: number) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
  const toY = (y: number) => pad.top + plotH - ((y - minY) / (maxY - minY)) * plotH;

  const xTicks = Array.from({ length: 5 }, (_, i) => minX + (i / 4) * (maxX - minX));
  const yTicks = Array.from({ length: 5 }, (_, i) => minY + (i / 4) * (maxY - minY));

  return (
    <>
      <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="#fafbfd" stroke="#e2e8f0" />
      {xTicks.map((v, i) => {
        const x = toX(v);
        return (
          <g key={`xt-${i}`}>
            <line x1={x} y1={pad.top} x2={x} y2={pad.top + plotH} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={x} y={pad.top + plotH + 16} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono tabular-nums">
              {v.toFixed(1)}
            </text>
          </g>
        );
      })}
      {yTicks.map((v, i) => {
        const y = toY(v);
        return (
          <g key={`yt-${i}`}>
            <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={pad.left - 7} y={y + 3.5} textAnchor="end" className="fill-slate-500 text-[10px] font-mono tabular-nums">
              {Math.abs(maxY - minY) < 2 ? v.toFixed(2) : v.toFixed(0)}
            </text>
          </g>
        );
      })}
      <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-600 text-[11px]">
        {xLabel}
      </text>
      <text
        x={14}
        y={pad.top + plotH / 2}
        textAnchor="middle"
        transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
        className="fill-slate-600 text-[11px]"
      >
        {yLabel}
      </text>
    </>
  );
}

export function BallisticLabPage({
  params,
  onParamsChange: setParams,
  onDownloadExactMatlab,
}: BallisticLabPageProps) {
  const [currentStep, setCurrentStep] = useState<number>(79);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showCode, setShowCode] = useState<boolean>(false);

  const result = useMemo(() => runBallisticExactSimulation(params), [params]);
  const matlabCode = useMemo(() => generateBallisticExactMatlabCode(params), [params]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= result.steps.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 65);
    return () => window.clearInterval(timer);
  }, [isPlaying, result.steps.length]);

  const visibleSteps = useMemo(
    () => result.steps.slice(0, currentStep + 1),
    [result.steps, currentStep]
  );

  const handlePlayToggle = () => {
    if (currentStep >= result.steps.length - 1) {
      setCurrentStep(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(matlabCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  // Shared chart dimensions
  const W = 520;
  const H = 260;
  const PAD = { top: 18, right: 18, bottom: 38, left: 50 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const maxT = (params.N - 1) * params.dt;

  // Bounds for all 4 graphs
  const bounds = useMemo(() => {
    let minAlt = Infinity;
    let maxAlt = -Infinity;
    let maxAbsErr = 5;
    let minVel = Infinity;
    let maxVel = -Infinity;
    let maxGain = 0.5;

    for (const s of result.steps) {
      minAlt = Math.min(minAlt, s.trueH, s.z, s.estH - 2 * s.sigmaH);
      maxAlt = Math.max(maxAlt, s.trueH, s.z, s.estH + 2 * s.sigmaH);
      maxAbsErr = Math.max(maxAbsErr, Math.abs(s.errH), 2 * s.sigmaH);
      minVel = Math.min(minVel, s.trueV, s.estV - 2 * s.sigmaV);
      maxVel = Math.max(maxVel, s.trueV, s.estV + 2 * s.sigmaV);
      maxGain = Math.max(maxGain, s.k1, s.k2);
    }

    return {
      minAlt: Math.floor(minAlt - 10),
      maxAlt: Math.ceil(maxAlt + 10),
      errLim: Math.ceil(maxAbsErr * 1.15),
      minVel: Math.floor(minVel - 6),
      maxVel: Math.ceil(maxVel + 6),
      minGain: -0.1,
      maxGain: Math.ceil(maxGain * 10) / 10 + 0.1,
    };
  }, [result.steps]);

  const makeMapper = (minY: number, maxY: number) => ({
    x: (t: number) => PAD.left + (t / maxT) * plotW,
    y: (v: number) => PAD.top + plotH - ((v - minY) / (maxY - minY)) * plotH,
  });

  const m1 = makeMapper(bounds.minAlt, bounds.maxAlt);
  const m2 = makeMapper(-bounds.errLim, bounds.errLim);
  const m3 = makeMapper(bounds.minVel, bounds.maxVel);
  const m4 = makeMapper(bounds.minGain, bounds.maxGain);

  const buildLine = (
    steps: BallisticStep[],
    getY: (s: BallisticStep) => number,
    map: { x: (t: number) => number; y: (v: number) => number }
  ) =>
    steps
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${map.x(s.t).toFixed(1)} ${map.y(getY(s)).toFixed(1)}`)
      .join(' ');

  const buildBand = (
    steps: BallisticStep[],
    getUpper: (s: BallisticStep) => number,
    getLower: (s: BallisticStep) => number,
    map: { x: (t: number) => number; y: (v: number) => number }
  ) => {
    if (steps.length < 2) return '';
    const topPts = steps.map((s) => `${map.x(s.t).toFixed(1)},${map.y(getUpper(s)).toFixed(1)}`);
    const botPts = [...steps]
      .reverse()
      .map((s) => `${map.x(s.t).toFixed(1)},${map.y(getLower(s)).toFixed(1)}`);
    return `M ${topPts.join(' L ')} L ${botPts.join(' L ')} Z`;
  };

  const active = result.steps[currentStep] || result.steps[0];

  return (
    <div className="space-y-6">
      {/* Page Intro + Action Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="text-xs text-slate-500">
            Dedicated MATLAB Experiment · State x = [altitude, vz]ᵀ · Gravity u = -9.81 m/s²
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            1D Ballistic Altitude &amp; Velocity Lab
          </h1>
          <p className="text-sm text-slate-600">
            Live simulation of your MATLAB script (4 graphs + bounce restitution). Even though the
            altimeter only measures height, the Kalman filter estimates velocity automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showCode ? 'Hide MATLAB Script' : 'View MATLAB Script'}
          </button>

          <button
            type="button"
            onClick={() => onDownloadExactMatlab(matlabCode)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download ballistic_1d.m</span>
          </button>
        </div>
      </div>

      {/* Controls & Metrics Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-lg border border-slate-200 bg-white p-4 items-center">
        {/* Playback + Sliders */}
        <div className="lg:col-span-7 flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePlayToggle}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Run Graphs'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentStep(0);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setParams((p) => ({
                  ...p,
                  seed: ((p.seed * 1664525 + 1013904223) % 9000) + 100,
                }))
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>New Noise</span>
            </button>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-5 min-w-[240px]">
            <div className="flex-1 min-w-[120px]">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">Process Noise (q)</span>
                <span className="font-mono tabular-nums font-semibold">{params.q}</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={20}
                step={0.5}
                value={params.q}
                onChange={(e) => setParams((p) => ({ ...p, q: Number(e.target.value) }))}
                className="kalman-slider w-full"
              />
            </div>

            <div className="flex-1 min-w-[120px]">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">Altimeter Std (σᵣ)</span>
                <span className="font-mono tabular-nums font-semibold">{params.sigmaR} m</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={params.sigmaR}
                onChange={(e) => setParams((p) => ({ ...p, sigmaR: Number(e.target.value) }))}
                className="kalman-slider w-full"
              />
            </div>
          </div>
        </div>

        {/* Quantitative Metrics (matching fprintf output) */}
        <div className="lg:col-span-5 grid grid-cols-3 gap-3 border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-4">
          <div>
            <div className="text-[11px] text-slate-500">Raw Altimeter RMSE</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900">
              {result.metrics.rmseMeas.toFixed(2)} <span className="text-xs font-normal text-slate-400">m</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Kalman Altitude RMSE</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-blue-600">
              {result.metrics.rmseKalman.toFixed(2)} <span className="text-xs font-normal text-slate-400">m</span>
            </div>
            <div className="text-[11px] font-mono text-emerald-700">
              {result.metrics.noiseReductionPct.toFixed(1)}% reduced
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Kalman Velocity RMSE</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-fuchsia-700">
              {result.metrics.rmseVel.toFixed(2)} <span className="text-xs font-normal text-slate-400">m/s</span>
            </div>
          </div>
        </div>
      </div>

      {/* Optional Collapsible Fixed MATLAB Code Box */}
      {showCode && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="text-xs font-mono text-slate-700">
              ballistic_1d.m (Cleaned &amp; Ready for MATLAB · rng({params.seed}, 'twister'))
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Script</span>
                </>
              )}
            </button>
          </div>
          <pre className="max-h-80 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-800">
            {matlabCode}
          </pre>
        </div>
      )}

      {/* 2x2 Dashboard of All 4 Graphs from the MATLAB Script */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Graph 1: Altitude Estimation */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Graph 1: Altitude Estimation (95% Confidence Band)
            </h2>
            <span className="text-xs font-mono tabular-nums text-blue-600">
              ĥ = {active.estH.toFixed(1)} m
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Graph 1 Altitude Estimation">
            <ChartAxes
              width={W}
              height={H}
              pad={PAD}
              minX={0}
              maxX={maxT}
              minY={bounds.minAlt}
              maxY={bounds.maxAlt}
              xLabel="Time (s)"
              yLabel="Altitude (m)"
            />
            <path
              d={buildBand(visibleSteps, (s) => s.estH + 2 * s.sigmaH, (s) => s.estH - 2 * s.sigmaH, m1)}
              fill="#2563eb"
              fillOpacity={0.14}
            />
            <path d={buildLine(visibleSteps, (s) => s.trueH, m1)} fill="none" stroke="#059669" strokeWidth={2} />
            {visibleSteps.map((s) => (
              <circle
                key={s.k}
                cx={m1.x(s.t)}
                cy={m1.y(s.z)}
                r={2.5}
                fill="#d97706"
                fillOpacity={0.75}
              />
            ))}
            <path d={buildLine(visibleSteps, (s) => s.estH, m1)} fill="none" stroke="#2563eb" strokeWidth={2.2} />
          </svg>

          <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-emerald-600" /> True Altitude</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-600" /> Noisy Measurement</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-blue-600" /> Kalman Estimate</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3 bg-blue-600/20" /> ±2σ Band</span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">
            <strong>What this shows:</strong> Even when the altimeter jumps by ±{params.sigmaR} m, the blue Kalman curve smoothly tracks the true parabolic flight and ground bounce at 0 m.
          </p>
        </div>

        {/* Graph 2: Altitude Estimation Error */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Graph 2: Altitude Error vs. ±2σ Bounds
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-700">
              err = {active.errH >= 0 ? '+' : ''}{active.errH.toFixed(2)} m
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Graph 2 Altitude Error">
            <ChartAxes
              width={W}
              height={H}
              pad={PAD}
              minX={0}
              maxX={maxT}
              minY={-bounds.errLim}
              maxY={bounds.errLim}
              xLabel="Time (s)"
              yLabel="Altitude Error (m)"
            />
            <line
              x1={PAD.left}
              y1={m2.y(0)}
              x2={PAD.left + plotW}
              y2={m2.y(0)}
              stroke="#94a3b8"
              strokeWidth={1}
            />
            <path d={buildLine(visibleSteps, (s) => 2 * s.sigmaH, m2)} fill="none" stroke="#dc2626" strokeWidth={1.4} strokeDasharray="4 3" />
            <path d={buildLine(visibleSteps, (s) => -2 * s.sigmaH, m2)} fill="none" stroke="#dc2626" strokeWidth={1.4} strokeDasharray="4 3" />
            <path d={buildLine(visibleSteps, (s) => s.errH, m2)} fill="none" stroke="#2563eb" strokeWidth={2} />
          </svg>

          <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-blue-600" /> Altitude Error (Est - True)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 border-t border-dashed border-red-600" /> ±2σ Theoretical Bound</span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">
            <strong>What this shows:</strong> About 95% of the blue error line stays inside the red dashed ±2σ lines—proving the filter’s uncertainty estimate <span className="font-mono">P(1,1)</span> is mathematically consistent.
          </p>
        </div>

        {/* Graph 3: Velocity Estimation (Unmeasured State) */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Graph 3: Velocity Estimation (No Velocity Sensor)
            </h2>
            <span className="text-xs font-mono tabular-nums text-fuchsia-700">
              v̂ = {active.estV.toFixed(1)} m/s
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Graph 3 Velocity Estimation">
            <ChartAxes
              width={W}
              height={H}
              pad={PAD}
              minX={0}
              maxX={maxT}
              minY={bounds.minVel}
              maxY={bounds.maxVel}
              xLabel="Time (s)"
              yLabel="Velocity (m/s)"
            />
            <path
              d={buildBand(visibleSteps, (s) => s.estV + 2 * s.sigmaV, (s) => s.estV - 2 * s.sigmaV, m3)}
              fill="#c026d3"
              fillOpacity={0.14}
            />
            <path d={buildLine(visibleSteps, (s) => s.trueV, m3)} fill="none" stroke="#059669" strokeWidth={2} />
            <path d={buildLine(visibleSteps, (s) => s.estV, m3)} fill="none" stroke="#c026d3" strokeWidth={2.2} />
          </svg>

          <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-emerald-600" /> True Velocity</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-fuchsia-600" /> Kalman Velocity Estimate</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3 bg-fuchsia-600/20" /> ±2σ Bound</span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">
            <strong>What this shows:</strong> Your sensor only measures altitude (<span className="font-mono">H = [1, 0]</span>), yet the Kalman filter infers vertical speed using gravity (<span className="font-mono">u = -9.81</span>) and altitude changes.
          </p>
        </div>

        {/* Graph 4: Kalman Gain Convergence */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Graph 4: Kalman Gain Convergence (K₁ &amp; K₂)
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-700">
              K₁={active.k1.toFixed(3)} · K₂={active.k2.toFixed(3)}
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Graph 4 Kalman Gain Convergence">
            <ChartAxes
              width={W}
              height={H}
              pad={PAD}
              minX={0}
              maxX={maxT}
              minY={bounds.minGain}
              maxY={bounds.maxGain}
              xLabel="Time (s)"
              yLabel="Kalman Gain (K)"
            />
            <path d={buildLine(visibleSteps, (s) => s.k1, m4)} fill="none" stroke="#2563eb" strokeWidth={2} />
            <path d={buildLine(visibleSteps, (s) => s.k2, m4)} fill="none" stroke="#dc2626" strokeWidth={2} />
          </svg>

          <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-blue-600" /> K₁ (Altitude Gain)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-red-600" /> K₂ (Velocity Gain)</span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">
            <strong>What this shows:</strong> Both gains start slightly higher when initial uncertainty <span className="font-mono">P</span> is large, then settle within ~1.5 seconds into steady-state values balancing <span className="font-mono">Q</span> and <span className="font-mono">R</span>.
          </p>
        </div>
      </div>

      {/* Clear Concept Breakdown for Teacher / Viva Explanation */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Simple Explanation (To Present to Your Teacher)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-slate-600 leading-relaxed">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900">1. Why 2 States with 1 Sensor?</div>
            <p>
              Even though the altimeter only measures height (<span className="font-mono">H = [1, 0]</span>),
              the state transition matrix <span className="font-mono">F = [1 dt; 0 1]</span> links
              altitude and velocity together. So every altitude error correction also updates the hidden velocity estimate via <span className="font-mono">K₂</span>.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900">2. What Happens at the Ground Bounce?</div>
            <p>
              When the falling object hits 0 m and bounces back up with <span className="font-mono">0.65</span> restitution,
              true velocity jumps instantaneously. Because <span className="font-mono">q = {params.q}</span> gives the filter enough responsiveness, the estimate quickly catches up after the bounce.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900">3. Why Joseph Form in MATLAB?</div>
            <p>
              Using <span className="font-mono">P = (I-KH)*P_pred*(I-KH)&apos; + K*R*K&apos;</span> instead of
              simply <span className="font-mono">(I-KH)*P_pred</span> keeps the covariance matrix symmetric and positive-definite against floating-point rounding errors.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
