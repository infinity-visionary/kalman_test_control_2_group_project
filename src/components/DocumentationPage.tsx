import { useMemo, useState } from 'react';
import { runBallisticExactSimulation } from '../utils/ballisticExactMath';

// Helper to compute Gaussian PDF for the 1D Bayesian Fusion visualization
function gaussianPdf(x: number, mean: number, sigma: number): number {
  const z = (x - mean) / sigma;
  return (1 / (sigma * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * z * z);
}

export function DocumentationPage() {
  // Interactive sliders for the live Bayesian Gaussian Fusion diagram in Section 3
  const [predMean, setPredMean] = useState(82);
  const [predSigma, setPredSigma] = useState(8);
  const [measVal, setMeasVal] = useState(96);
  const [measSigma, setMeasSigma] = useState(10);

  // Real simulations comparing different Q values (Low, Balanced, High)
  const qComparison = useMemo(() => {
    const base = { dt: 0.1, N: 80, g: 9.81, sigmaR: 12, seed: 42 };
    return {
      lowQ: runBallisticExactSimulation({ ...base, q: 0.2 }),
      midQ: runBallisticExactSimulation({ ...base, q: 10 }),
      highQ: runBallisticExactSimulation({ ...base, q: 60 }),
    };
  }, []);

  // Real simulations comparing different R (sensor noise) values
  const rComparison = useMemo(() => {
    const base = { dt: 0.1, N: 80, g: 9.81, q: 10, seed: 42 };
    return {
      lowR: runBallisticExactSimulation({ ...base, sigmaR: 2 }),
      highR: runBallisticExactSimulation({ ...base, sigmaR: 15 }),
    };
  }, []);

  // Real Innovation sequence & 2*sqrt(S) bounds from baseline q=10, sigmaR=12
  const innovationData = useMemo(() => {
    const dt = 0.1;
    const sim = qComparison.midQ;
    const Q00 = 0.25 * Math.pow(dt, 4) * 10;
    const R = 12 * 12;
    return sim.steps.map((s) => {
      // Innovation y_k = z_k - H*x_pred ≈ (estH - predH) / k1; compute cleanly from step diffs
      const prev = sim.steps[Math.max(0, s.k - 1)];
      const xPred = s.k === 0 ? 115 + 10 * dt - 0.5 * 9.81 * dt * dt : prev.estH + prev.estV * dt - 0.5 * 9.81 * dt * dt;
      const innov = s.z - xPred;
      const twoSigmaS = 2 * Math.sqrt(s.sigmaH * s.sigmaH + Q00 + R);
      return { t: s.t, innov, twoSigmaS };
    });
  }, [qComparison.midQ]);

  // Gaussian Fusion math (1-step scalar Kalman update)
  const fusion = useMemo(() => {
    const pVar = predSigma * predSigma;
    const rVar = measSigma * measSigma;
    const kGain = pVar / (pVar + rVar);
    const postMean = predMean + kGain * (measVal - predMean);
    const postSigma = Math.sqrt((1 - kGain) * pVar);

    const minX = 45;
    const maxX = 135;
    const xs = Array.from({ length: 120 }, (_, i) => minX + (i / 119) * (maxX - minX));
    const maxPdf = Math.max(
      gaussianPdf(postMean, postMean, postSigma),
      gaussianPdf(predMean, predMean, predSigma),
      gaussianPdf(measVal, measVal, measSigma)
    );
    return { kGain, postMean, postSigma, xs, minX, maxX, maxPdf };
  }, [predMean, predSigma, measVal, measSigma]);

  const W = 540;
  const H = 240;
  const PAD = { top: 18, right: 18, bottom: 34, left: 48 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="space-y-2 max-w-3xl">
        <div className="text-xs text-slate-500">
          Complete Theoretical Documentation · Kalman Filter Tracking &amp; State Estimation · MATLAB Reference
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Kalman Filter Theory, Inputs &amp; Visual Guide
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Everything you need to understand how a Kalman filter tracks moving objects, what each
          input parameter controls, and how every graph behaves when implemented in MATLAB.
        </p>
      </div>

      {/* 01. Architecture & Input/Output Signal Flow */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-slate-900">
            01. What Is a Kalman Filter &amp; How Inputs Flow
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            A real sensor (radar, GPS, or altimeter) always contains random measurement noise. At
            the same time, physical objects follow laws of motion (kinematics), though wind or turns
            add small disturbances. The Kalman filter fuses a <strong>physics prediction</strong>{' '}
            with a <strong>noisy sensor measurement</strong> to produce an estimate more accurate
            than either source alone.
          </p>
        </div>

        {/* Clean SVG Block Diagram of Inputs & Outputs */}
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50/60 p-3">
          <svg viewBox="0 0 820 215" className="w-full min-w-[640px] h-auto" role="img" aria-label="Kalman Filter Input and Signal Flow Diagram">
            <defs>
              <marker id="arrow-slate" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
              </marker>
              <marker id="arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb" />
              </marker>
            </defs>

            {/* Input u_k */}
            <rect x="16" y="24" width="150" height="58" rx="6" fill="#ffffff" stroke="#cbd5e1" />
            <text x="91" y="46" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Control Input (uₖ)</text>
            <text x="91" y="64" textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">u = -g = -9.81 m/s²</text>

            {/* Process Noise Q */}
            <rect x="16" y="128" width="150" height="58" rx="6" fill="#ffffff" stroke="#cbd5e1" />
            <text x="91" y="150" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Process Noise (Q)</text>
            <text x="91" y="168" textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">Random accel q · dt</text>

            {/* Predict Block */}
            <rect x="220" y="34" width="185" height="142" rx="6" fill="#ffffff" stroke="#94a3b8" />
            <text x="312" y="58" textAnchor="middle" className="fill-slate-900 text-[13px] font-bold">1. Predict Step</text>
            <text x="312" y="84" textAnchor="middle" className="fill-slate-700 text-[11px] font-mono">x̂ₖ|ₖ₋₁ = F·x̂ + B·uₖ</text>
            <text x="312" y="108" textAnchor="middle" className="fill-slate-700 text-[11px] font-mono">Pₖ|ₖ₋₁ = F·P·Fᵀ + Q</text>
            <text x="312" y="144" textAnchor="middle" className="fill-slate-500 text-[10px]">Uses F, B, dt, Q</text>
            <text x="312" y="160" textAnchor="middle" className="fill-slate-500 text-[10px]">Projects state forward</text>

            {/* Sensor Measurement z_k + R */}
            <rect x="460" y="14" width="160" height="54" rx="6" fill="#fffbeb" stroke="#f59e0b" />
            <text x="540" y="35" textAnchor="middle" className="fill-amber-900 text-[12px] font-semibold">Measurement (zₖ, R)</text>
            <text x="540" y="53" textAnchor="middle" className="fill-amber-700 text-[10px] font-mono">zₖ = H·xₖ + vₖ (σᵣ)</text>

            {/* Update Block */}
            <rect x="455" y="92" width="185" height="104" rx="6" fill="#eff6ff" stroke="#2563eb" />
            <text x="547" y="114" textAnchor="middle" className="fill-blue-950 text-[13px] font-bold">2. Update Step</text>
            <text x="547" y="136" textAnchor="middle" className="fill-blue-900 text-[10.5px] font-mono">K = P·Hᵀ·(H·P·Hᵀ + R)⁻¹</text>
            <text x="547" y="156" textAnchor="middle" className="fill-blue-900 text-[10.5px] font-mono">x̂ₖ|ₖ = x̂ + K·(zₖ - H·x̂)</text>
            <text x="547" y="176" textAnchor="middle" className="fill-blue-800 text-[10px]">Computes optimal gain K</text>

            {/* Output */}
            <rect x="688" y="110" width="116" height="68" rx="6" fill="#ecfdf5" stroke="#059669" />
            <text x="746" y="136" textAnchor="middle" className="fill-emerald-950 text-[12px] font-bold">Output (x̂ₖ|ₖ)</text>
            <text x="746" y="154" textAnchor="middle" className="fill-emerald-800 text-[10px] font-mono">Filtered Pos &amp; Vel</text>
            <text x="746" y="168" textAnchor="middle" className="fill-emerald-800 text-[10px] font-mono">+ Covariance P</text>

            {/* Arrows */}
            <line x1="166" y1="53" x2="218" y2="68" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />
            <line x1="166" y1="157" x2="218" y2="142" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />
            <line x1="405" y1="132" x2="453" y2="132" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />
            <line x1="540" y1="68" x2="540" y2="90" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />
            <line x1="640" y1="144" x2="686" y2="144" stroke="#2563eb" strokeWidth="1.8" markerEnd="url(#arrow-blue)" />
          </svg>
        </div>

        {/* Complete Variable & Input Dictionary Table */}
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Symbol / Input</th>
                <th className="px-4 py-2.5 font-semibold">MATLAB Variable</th>
                <th className="px-4 py-2.5 font-semibold">Meaning &amp; Physical Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">xₖ</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">x_hat</td>
                <td className="px-4 py-2.5">State vector we want to estimate—for example <span className="font-mono">[altitude; velocity]</span> or <span className="font-mono">[px; vx; py; vy]</span>.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">uₖ, B</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">u, B</td>
                <td className="px-4 py-2.5">Known external control input (e.g., gravity <span className="font-mono">u = -9.81 m/s²</span>) mapped into state space via <span className="font-mono">B = [0.5·dt²; dt]</span>.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">dt</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">dt</td>
                <td className="px-4 py-2.5">Sampling time between consecutive sensor readings (in seconds). Smaller <span className="font-mono">dt</span> gives smoother tracking.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">F</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">F</td>
                <td className="px-4 py-2.5">State transition matrix propagating position and velocity forward: <span className="font-mono">p_next = p + v·dt</span>.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">H</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">H</td>
                <td className="px-4 py-2.5">Observation matrix selecting what the sensor measures (<span className="font-mono">[1, 0]</span> means position only; velocity is unmeasured).</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">zₖ</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">z(k)</td>
                <td className="px-4 py-2.5">Raw noisy measurement arriving from the sensor at step <span className="font-mono">k</span>.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">Q (q)</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">Q, q</td>
                <td className="px-4 py-2.5">Process noise covariance. Controls how much unexpected motion (wind, turns, bounces) the filter expects.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">R (σᵣ)</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">R = sigma_r^2</td>
                <td className="px-4 py-2.5">Measurement noise covariance (variance of sensor error). Larger <span className="font-mono">R</span> tells the filter to trust the sensor less.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">Pₖ</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">P</td>
                <td className="px-4 py-2.5">Error covariance matrix storing uncertainty in our state estimate (<span className="font-mono">σ = √P</span> gives the 95% confidence bounds).</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">Kₖ</td>
                <td className="px-4 py-2.5 font-mono text-blue-700">K</td>
                <td className="px-4 py-2.5">Kalman Gain (<span className="font-mono">0 to 1</span>). Decides the exact weight placed on the new sensor measurement vs. the physics prediction.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 02. Separate Graphs for Every Key Parameter */}
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            02. Separate Visual Graphs for Each Parameter &amp; Concept
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Each graph below isolates one specific part of the Kalman filter so you can see exactly
            how changing <span className="font-mono">Q</span>, <span className="font-mono">R</span>,
            and Gaussian fusion affects estimation accuracy.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Graph A: Effect of Process Noise Q */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Graph A: Effect of Process Noise (Q) on Tracking &amp; Bounce Lag
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Same noisy data (<span className="font-mono">σᵣ = 12 m</span>), three different{' '}
                <span className="font-mono">q</span> settings.
              </p>
            </div>

            {(() => {
              const maxT = 7.9;
              const minY = -20;
              const maxY = 165;
              const toX = (t: number) => PAD.left + (t / maxT) * plotW;
              const toY = (v: number) => PAD.top + plotH - ((v - minY) / (maxY - minY)) * plotH;
              const pathOf = (steps: typeof qComparison.midQ.steps, fn: (s: (typeof steps)[0]) => number) =>
                steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(fn(s)).toFixed(1)}`).join(' ');

              return (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Effect of Q Graph">
                  <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="#fafbfd" stroke="#e2e8f0" />
                  {[0, 40, 80, 120, 160].map((v) => (
                    <g key={v}>
                      <line x1={PAD.left} y1={toY(v)} x2={PAD.left + plotW} y2={toY(v)} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x={PAD.left - 6} y={toY(v) + 3.5} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">{v}</text>
                    </g>
                  ))}
                  <path d={pathOf(qComparison.midQ.steps, (s) => s.trueH)} fill="none" stroke="#059669" strokeWidth={2} />
                  <path d={pathOf(qComparison.lowQ.steps, (s) => s.estH)} fill="none" stroke="#d97706" strokeWidth={1.8} strokeDasharray="5 3" />
                  <path d={pathOf(qComparison.highQ.steps, (s) => s.estH)} fill="none" stroke="#94a3b8" strokeWidth={1.4} />
                  <path d={pathOf(qComparison.midQ.steps, (s) => s.estH)} fill="none" stroke="#2563eb" strokeWidth={2.2} />
                  <text x={PAD.left + plotW / 2} y={H - 6} textAnchor="middle" className="fill-slate-600 text-[11px]">Time (s)</text>
                </svg>
              );
            })()}

            <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-emerald-600" /> True Path</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 border-t-2 border-dashed border-amber-600" /> Too Low (q=0.2, lags bounce)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-blue-600" /> Balanced (q=10)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-slate-400" /> Too High (q=60, jittery)</span>
            </div>
          </div>

          {/* Graph B: Effect of Measurement Noise R */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Graph B: Effect of Sensor Noise (R = σᵣ²) on Kalman Gain K₁
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Higher sensor noise <span className="font-mono">R</span> automatically lowers gain{' '}
                <span className="font-mono">K₁</span> so noisy spikes are ignored.
              </p>
            </div>

            {(() => {
              const maxT = 7.9;
              const toX = (t: number) => PAD.left + (t / maxT) * plotW;
              const toY = (v: number) => PAD.top + plotH - v * plotH;
              const pathOf = (steps: typeof rComparison.lowR.steps) =>
                steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.k1).toFixed(1)}`).join(' ');

              return (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Effect of R on Kalman Gain">
                  <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="#fafbfd" stroke="#e2e8f0" />
                  {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                    <g key={v}>
                      <line x1={PAD.left} y1={toY(v)} x2={PAD.left + plotW} y2={toY(v)} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x={PAD.left - 6} y={toY(v) + 3.5} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">{v.toFixed(2)}</text>
                    </g>
                  ))}
                  <path d={pathOf(rComparison.lowR.steps)} fill="none" stroke="#059669" strokeWidth={2.2} />
                  <path d={pathOf(qComparison.midQ.steps)} fill="none" stroke="#2563eb" strokeWidth={2.2} />
                  <path d={pathOf(rComparison.highR.steps)} fill="none" stroke="#dc2626" strokeWidth={2.2} />
                  <text x={PAD.left + plotW / 2} y={H - 6} textAnchor="middle" className="fill-slate-600 text-[11px]">Time (s)</text>
                </svg>
              );
            })()}

            <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-emerald-600" /> Low Noise (σᵣ = 2 m, trusts sensor)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-blue-600" /> Moderate (σᵣ = 12 m)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-red-600" /> High Noise (σᵣ = 15 m, smooths heavily)</span>
            </div>
          </div>

          {/* Graph C: Interactive Gaussian Bayesian Fusion */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Graph C: How Predict &amp; Measurement Fuse (Gaussian Bell Curves)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Posterior uncertainty is always smaller than both the prediction and the sensor!
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-blue-600 shrink-0">
                K = {fusion.kGain.toFixed(2)}
              </span>
            </div>

            {(() => {
              const toX = (x: number) =>
                PAD.left + ((x - fusion.minX) / (fusion.maxX - fusion.minX)) * plotW;
              const toY = (pdf: number) =>
                PAD.top + plotH - (pdf / (fusion.maxPdf * 1.1)) * plotH;

              const makeCurve = (mean: number, sigma: number) =>
                fusion.xs
                  .map((x, i) => `${i === 0 ? 'M' : 'L'} ${toX(x).toFixed(1)} ${toY(gaussianPdf(x, mean, sigma)).toFixed(1)}`)
                  .join(' ');

              return (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Gaussian Fusion Graph">
                  <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="#fafbfd" stroke="#e2e8f0" />
                  {[50, 70, 90, 110, 130].map((v) => (
                    <g key={v}>
                      <line x1={toX(v)} y1={PAD.top} x2={toX(v)} y2={PAD.top + plotH} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x={toX(v)} y={PAD.top + plotH + 15} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">{v}m</text>
                    </g>
                  ))}
                  <path d={makeCurve(predMean, predSigma)} fill="none" stroke="#64748b" strokeWidth={2} strokeDasharray="5 3" />
                  <path d={makeCurve(measVal, measSigma)} fill="none" stroke="#d97706" strokeWidth={2} />
                  <path d={makeCurve(fusion.postMean, fusion.postSigma)} fill="#2563eb" fillOpacity={0.12} stroke="#2563eb" strokeWidth={2.4} />
                </svg>
              );
            })()}

            <div className="grid grid-cols-2 gap-3 text-[11px] pt-1">
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Prediction Mean (σ={predSigma}m)</span>
                  <span className="font-mono">{predMean} m</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={105}
                  value={predMean}
                  onChange={(e) => setPredMean(Number(e.target.value))}
                  className="kalman-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Sensor Reading (σᵣ={measSigma}m)</span>
                  <span className="font-mono">{measVal} m</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={115}
                  value={measVal}
                  onChange={(e) => setMeasVal(Number(e.target.value))}
                  className="kalman-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Prediction Std</span>
                  <span className="font-mono">{predSigma} m</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={16}
                  value={predSigma}
                  onChange={(e) => setPredSigma(Number(e.target.value))}
                  className="kalman-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Sensor Std (σᵣ)</span>
                  <span className="font-mono">{measSigma} m</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={16}
                  value={measSigma}
                  onChange={(e) => setMeasSigma(Number(e.target.value))}
                  className="kalman-slider w-full"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 border-t-2 border-dashed border-slate-500" /> Prior Prediction</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-amber-600" /> Sensor Measurement</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-blue-600" /> Fused Posterior (mean={fusion.postMean.toFixed(1)}m, σ={fusion.postSigma.toFixed(1)}m)</span>
            </div>
          </div>

          {/* Graph D: Innovation / Residual Sequence */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Graph D: Innovation Residual (yₖ = zₖ - H·x̂ₖ|ₖ₋₁) vs. ±2√Sₖ
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                How engineers check filter health when ground truth is unknown in real systems.
              </p>
            </div>

            {(() => {
              const maxT = 7.9;
              const lim = 40;
              const toX = (t: number) => PAD.left + (t / maxT) * plotW;
              const toY = (v: number) => PAD.top + plotH - ((v + lim) / (2 * lim)) * plotH;

              const innovPath = innovationData
                .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(d.t).toFixed(1)} ${toY(d.innov).toFixed(1)}`)
                .join(' ');
              const upPath = innovationData
                .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(d.t).toFixed(1)} ${toY(d.twoSigmaS).toFixed(1)}`)
                .join(' ');
              const dnPath = innovationData
                .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(d.t).toFixed(1)} ${toY(-d.twoSigmaS).toFixed(1)}`)
                .join(' ');

              return (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Innovation Residual Graph">
                  <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="#fafbfd" stroke="#e2e8f0" />
                  {[-30, 0, 30].map((v) => (
                    <g key={v}>
                      <line x1={PAD.left} y1={toY(v)} x2={PAD.left + plotW} y2={toY(v)} stroke={v === 0 ? '#94a3b8' : '#e2e8f0'} strokeDasharray={v === 0 ? undefined : '3 3'} />
                      <text x={PAD.left - 6} y={toY(v) + 3.5} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">{v}</text>
                    </g>
                  ))}
                  <path d={upPath} fill="none" stroke="#dc2626" strokeWidth={1.3} strokeDasharray="4 3" />
                  <path d={dnPath} fill="none" stroke="#dc2626" strokeWidth={1.3} strokeDasharray="4 3" />
                  <path d={innovPath} fill="none" stroke="#0f172a" strokeWidth={1.6} />
                  <text x={PAD.left + plotW / 2} y={H - 6} textAnchor="middle" className="fill-slate-600 text-[11px]">Time (s)</text>
                </svg>
              );
            })()}

            <p className="text-xs text-slate-600 leading-relaxed">
              The innovation is the surprise between what the sensor saw and what the model predicted.
              Because ~95% of residuals stay inside <span className="font-mono">±2√Sₖ</span> centered around zero, the filter is unbiased.
            </p>
          </div>
        </div>
      </section>

      {/* 03. Predict & Update Equations + MATLAB Steps */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">03. Five Core Kalman Equations</h2>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs space-y-2 text-slate-800">
            <div className="text-slate-500">Predict (Time Update):</div>
            <div>1. x̂ₖ|ₖ₋₁ = F · x̂ₖ₋₁|ₖ₋₁ + B · uₖ</div>
            <div>2. Pₖ|ₖ₋₁ = F · Pₖ₋₁|ₖ₋₁ · Fᵀ + Q</div>
            <div className="text-slate-500 pt-2 border-t border-slate-200">Update (Measurement Correction):</div>
            <div>3. Kₖ = Pₖ|ₖ₋₁ · Hᵀ · (H · Pₖ|ₖ₋₁ · Hᵀ + R)⁻¹</div>
            <div>4. x̂ₖ|ₖ = x̂ₖ|ₖ₋₁ + Kₖ · (zₖ - H · x̂ₖ|ₖ₋₁)</div>
            <div>5. Pₖ|ₖ = (I - Kₖ · H) · Pₖ|ₖ₋₁ · (I - Kₖ · H)ᵀ + Kₖ · R · Kₖᵀ</div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">04. MATLAB Implementation Checklist</h2>
          <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <li>
              Define your state-space matrices <span className="font-mono text-xs">F, B, H, Q, R</span> and sampling time <span className="font-mono text-xs">dt</span>.
            </li>
            <li>
              Initialize <span className="font-mono text-xs">x_hat</span> and initial covariance <span className="font-mono text-xs">P</span> before the <span className="font-mono text-xs">for k = 1:N</span> loop.
            </li>
            <li>
              Run Predict → Compute Kalman Gain <span className="font-mono text-xs">K</span> → Update <span className="font-mono text-xs">x_hat</span> and <span className="font-mono text-xs">P</span> inside each time step.
            </li>
            <li>
              Use <span className="font-mono text-xs">sqrt(mean((est - true).^2))</span> to report RMSE reduction in your MATLAB project report.
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}
