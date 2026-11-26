import { Component, ErrorInfo, lazy, ReactNode, Suspense, useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import { ActiveTab, Navbar } from './components/Navbar';
import { MatlabStyle, ScenarioId, SimulationParams } from './types/kalman';
import { BallisticExactParams, generateBallisticExactMatlabCode } from './utils/ballisticExactMath';
import { runKalmanSimulation, SCENARIO_META } from './utils/kalmanMath';
import { generateMatlabFilename, generateMatlabScript } from './utils/matlabGenerator';

const BallisticLabPage = lazy(() =>
  import('./components/BallisticLabPage').then((m) => ({ default: m.BallisticLabPage }))
);
const TrajectoryStage = lazy(() =>
  import('./components/TrajectoryStage').then((m) => ({ default: m.TrajectoryStage }))
);
const DocumentationPage = lazy(() =>
  import('./components/DocumentationPage').then((m) => ({ default: m.DocumentationPage }))
);
const MatlabStudio = lazy(() =>
  import('./components/MatlabStudio').then((m) => ({ default: m.MatlabStudio }))
);

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully by fallback UI
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl my-12 rounded-lg border border-slate-200 bg-white p-6 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Display Reset Needed</h2>
          <p className="text-xs text-slate-600">
            Something went wrong while updating the plot. Click below to reload cleanly.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Reload View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ballistic_lab');
  const [params, setParams] = useState<SimulationParams>({
    scenario: 'cv_2d',
    dt: 0.1,
    numSteps: 80,
    processNoiseQ: 0.5,
    measurementNoiseR: 3.5,
    seed: 42,
  });

  const [ballisticParams, setBallisticParams] = useState<BallisticExactParams>({
    dt: 0.1,
    N: 80,
    g: 9.81,
    q: 10,
    sigmaR: 12,
    seed: 42,
  });

  const [matlabStyle, setMatlabStyle] = useState<MatlabStyle>('pure_matrix');
  const [currentStep, setCurrentStep] = useState<number>(79);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showEllipse, setShowEllipse] = useState<boolean>(true);

  const result = useMemo(() => runKalmanSimulation(params), [params]);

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

  const handleScenarioChange = (scenario: ScenarioId) => {
    const meta = SCENARIO_META[scenario];
    setIsPlaying(false);
    setParams((prev) => ({
      ...prev,
      scenario,
      dt: meta.defaultDt,
      processNoiseQ: meta.defaultQ,
      measurementNoiseR: meta.defaultR,
    }));
    setCurrentStep(params.numSteps - 1);
  };

  const handlePlayToggle = () => {
    if (currentStep >= result.steps.length - 1) {
      setCurrentStep(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const handleDownloadMatlab = () => {
    if (activeTab === 'ballistic_lab') {
      const code = generateBallisticExactMatlabCode(ballisticParams);
      downloadTextFile('ballistic_1d_kalman.m', code);
      return;
    }
    const script = generateMatlabScript(result, matlabStyle);
    const filename = generateMatlabFilename(result, matlabStyle);
    downloadTextFile(filename, script);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadMatlab={handleDownloadMatlab}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-7 space-y-6">
        {/* Mobile Tab Switcher */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1">
          {(
            [
              ['ballistic_lab', '1D Ballistic Lab'],
              ['simulator', '2D Simulator'],
              ['matlab', 'MATLAB Code'],
              ['docs', 'Theory & Docs'],
            ] as [ActiveTab, string][]
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Loading view...
              </div>
            }
          >
            {/* Dedicated Page 1: User's 1D Ballistic MATLAB Script & 4 Live Graphs */}
            {activeTab === 'ballistic_lab' && (
              <BallisticLabPage
                params={ballisticParams}
                onParamsChange={setBallisticParams}
                onDownloadExactMatlab={(code) => downloadTextFile('ballistic_1d_kalman.m', code)}
              />
            )}

        {/* Page 2: Simple 2D & 1D Simulator */}
        {activeTab === 'simulator' && (
          <div className="space-y-6">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                2D &amp; 1D Kalman Filter Simulator
              </h1>
              <p className="text-sm text-slate-600">
                Test target tracking under noisy measurements and export matching MATLAB code.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <aside className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-5 space-y-5">
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-slate-900">1. Choose Scenario</h2>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(['cv_2d', 'turn_2d', 'ballistic_1d'] as ScenarioId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleScenarioChange(id)}
                        className={`w-full text-left rounded-md border px-3 py-2 text-xs transition-colors cursor-pointer ${
                          params.scenario === id
                            ? 'border-blue-600 bg-blue-50 text-blue-950 font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {SCENARIO_META[id].shortTitle}
                      </button>
                    ))}
                  </div>
                </div>

                <hr className="border-slate-200" />

                <div className="space-y-4">
                  <h2 className="text-sm font-semibold text-slate-900">2. Tune Noise</h2>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="simple-q" className="text-slate-700">
                        Process Noise (<span className="font-mono">Q</span>)
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {params.processNoiseQ.toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="simple-q"
                      type="range"
                      min={0.05}
                      max={10}
                      step={0.05}
                      value={params.processNoiseQ}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, processNoiseQ: Number(e.target.value) }))
                      }
                      className="kalman-slider w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="simple-r" className="text-slate-700">
                        Sensor Noise (<span className="font-mono">σᵣ</span>)
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {params.measurementNoiseR.toFixed(2)} m
                      </span>
                    </div>
                    <input
                      id="simple-r"
                      type="range"
                      min={0.5}
                      max={12}
                      step={0.25}
                      value={params.measurementNoiseR}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, measurementNoiseR: Number(e.target.value) }))
                      }
                      className="kalman-slider w-full"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showEllipse}
                      onChange={(e) => setShowEllipse(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>Show 95% uncertainty ellipse</span>
                  </label>
                </div>

                <hr className="border-slate-200" />

                <div className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-slate-900">3. Playback</h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePlayToggle}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentStep(0);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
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
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>New Noise</span>
                    </button>
                  </div>
                </div>
              </aside>

              <div className="lg:col-span-8 space-y-4">
                <TrajectoryStage
                  result={result}
                  currentStep={currentStep}
                  showEllipse={showEllipse}
                />

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="text-xs text-slate-500">Raw Sensor Error</div>
                    <div className="mt-0.5 text-xl font-mono font-semibold tabular-nums text-slate-900">
                      {result.metrics.rawMeasRmse.toFixed(2)}{' '}
                      <span className="text-xs font-normal text-slate-400">m</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="text-xs text-slate-500">Kalman Filter Error</div>
                    <div className="mt-0.5 text-xl font-mono font-semibold tabular-nums text-blue-600">
                      {result.metrics.kalmanPosRmse.toFixed(2)}{' '}
                      <span className="text-xs font-normal text-slate-400">m</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="text-xs text-slate-500">Noise Reduced</div>
                    <div className="mt-0.5 text-xl font-mono font-semibold tabular-nums text-emerald-700">
                      {result.metrics.noiseReductionPct.toFixed(0)}{' '}
                      <span className="text-xs font-normal text-slate-400">%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Page 3: MATLAB Code */}
        {activeTab === 'matlab' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                MATLAB Script Generator
              </h1>
              <p className="text-sm text-slate-600">
                Synced to your active 2D/1D simulator parameters. Ready to copy or download as a <span className="font-mono">.m</span> file.
              </p>
            </div>
            <MatlabStudio
              result={result}
              style={matlabStyle}
              onStyleChange={setMatlabStyle}
              onDownloadMatlab={handleDownloadMatlab}
            />
          </div>
        )}

            {/* Page 4: Complete Theory & Documentation */}
            {activeTab === 'docs' && <DocumentationPage />}
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
