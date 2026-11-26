import { Download } from 'lucide-react';

export type ActiveTab = 'ballistic_lab' | 'simulator' | 'matlab' | 'docs';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onDownloadMatlab: () => void;
}

export function Navbar({ activeTab, onSelectTab, onDownloadMatlab }: NavbarProps) {
  const linkClass = (tab: ActiveTab) =>
    `py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      activeTab === tab
        ? 'border-blue-600 text-slate-900 font-semibold'
        : 'border-transparent text-slate-600 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 py-3.5">
        <button
          type="button"
          onClick={() => onSelectTab('ballistic_lab')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          KalmanLab
        </button>

        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7 text-sm">
          <button type="button" onClick={() => onSelectTab('ballistic_lab')} className={linkClass('ballistic_lab')}>
            1D Ballistic Lab
          </button>
          <button type="button" onClick={() => onSelectTab('simulator')} className={linkClass('simulator')}>
            2D Simulator
          </button>
          <button type="button" onClick={() => onSelectTab('matlab')} className={linkClass('matlab')}>
            MATLAB Code
          </button>
          <button type="button" onClick={() => onSelectTab('docs')} className={linkClass('docs')}>
            Theory &amp; Docs
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadMatlab}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .m</span>
          </button>
        </div>
      </div>
    </header>
  );
}
