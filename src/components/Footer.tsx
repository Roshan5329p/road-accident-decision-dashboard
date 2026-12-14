import React from 'react';
import { Database, MapPin, BookMarked } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-12 border-t border-slate-800/80 bg-[#0B0F19] py-8">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
              Data Provenance &amp; Python ETL Pipeline
            </h4>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure <code className="text-slate-300">etl/.env</code> from{' '}
              <code className="text-slate-300">etl/.env.example</code> and run{' '}
              <code className="text-slate-300">python etl/fetch_real_data.py --all</code> to populate{' '}
              <code className="text-slate-300">src/data/</code> automatically.
            </p>
          </div>
          <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 font-mono-num text-[11px] text-slate-400">
            ETL Schema v1.0 · Zero Paid Map Keys
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Database className="h-3.5 w-3.5 text-amber-400" />
              Macro Corridor Statistics
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Authority: <span className="text-slate-200">MoRTH / NCRB via data.gov.in API</span>
            </p>
            <p className="mt-1 font-mono-num text-[11px] text-slate-500">
              Output: src/data/macroStats.json · Starter Placeholder (36 records)
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-red-400" />
              Incident Crash Log Source
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Authority: <span className="text-slate-200">UK STATS19 / NYC Open Data / Police GIS</span>
            </p>
            <p className="mt-1 font-mono-num text-[11px] text-slate-500">
              Output: src/data/crashPoints.json · Basemap: CartoDB Dark Matter
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <BookMarked className="h-3.5 w-3.5 text-slate-300" />
              ScienceDirect Evidence Corpus
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Authority: <span className="text-slate-200">Elsevier ScienceDirect API (X-ELS-APIKey)</span>
            </p>
            <p className="mt-1 font-mono-num text-[11px] text-slate-500">
              Extraction Date: 2026-12-14 (Placeholder) · src/data/scienceDirectPapers.json
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
