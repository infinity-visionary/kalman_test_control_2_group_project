import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { MatlabStyle, SimulationResult } from '../types/kalman';
import { generateMatlabFilename, generateMatlabScript } from '../utils/matlabGenerator';

interface MatlabStudioProps {
  result: SimulationResult;
  style: MatlabStyle;
  onStyleChange: (style: MatlabStyle) => void;
  onDownloadMatlab: () => void;
}

const MATLAB_KEYWORDS = new Set([
  'clear',
  'clc',
  'close',
  'for',
  'end',
  'if',
  'else',
  'hold',
  'on',
  'grid',
  'axis',
  'equal',
]);

function highlightMatlabLine(line: string): React.ReactNode {
  const commentIdx = line.indexOf('%');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  // Match MATLAB single-quoted strings (not preceded by identifier/closing paren/bracket which are transpose operators)
  const tokens = codePart.split(/((?<![a-zA-Z0-9_)\]])'[^']*'|\b[a-zA-Z_][a-zA-Z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g);

  return (
    <>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (tok.startsWith("'") && tok.endsWith("'") && tok.length >= 2) {
          return <span key={i} className="text-amber-700">{tok}</span>;
        }
        if (MATLAB_KEYWORDS.has(tok)) {
          return <span key={i} className="text-blue-700 font-semibold">{tok}</span>;
        }
        if (/^\d+(\.\d+)?$/.test(tok)) {
          return <span key={i} className="text-indigo-700">{tok}</span>;
        }
        return <span key={i}>{tok}</span>;
      })}
      {commentPart && <span className="text-emerald-700">{commentPart}</span>}
    </>
  );
}

export function MatlabStudio({
  result,
  style,
  onStyleChange,
  onDownloadMatlab,
}: MatlabStudioProps) {
  const [copied, setCopied] = useState(false);
  const script = useMemo(() => generateMatlabScript(result, style), [result, style]);
  const filename = useMemo(() => generateMatlabFilename(result, style), [result, style]);
  const lines = useMemo(() => script.split('\n'), [script]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => onStyleChange('pure_matrix')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              style === 'pure_matrix' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Standard MATLAB (No Toolbox)
          </button>
          <button
            type="button"
            onClick={() => onStyleChange('sensor_fusion')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              style === 'sensor_fusion' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sensor Fusion (trackingKF)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Code</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDownloadMatlab}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download {filename}</span>
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-mono text-slate-600">
          <span>{filename}</span>
          <span>
            Expected RMSE: {result.metrics.kalmanPosRmse.toFixed(2)} m ({result.metrics.noiseReductionPct.toFixed(0)}% noise reduced)
          </span>
        </div>

        <div className="max-h-[480px] overflow-auto p-4 font-mono text-xs leading-6 text-slate-800">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="w-9 pr-4 text-right select-none text-slate-400 tabular-nums align-top">
                    {idx + 1}
                  </td>
                  <td className="whitespace-pre font-mono">{highlightMatlabLine(line)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
