import React from 'react';
import { motion } from 'motion/react';
import { Filter, RotateCcw } from 'lucide-react';
import type { DashboardFilters, Severity } from '../types/dashboard';
import { SEVERITY_COLORS } from '../utils/theme';

interface FilterBarProps {
  filters: DashboardFilters;
  options: {
    roadTypes: string[];
    weatherLighting: string[];
    vehicleTypes: string[];
  };
  totalCount: number;
  filteredCount: number;
  onChange: (next: DashboardFilters) => void;
  onReset: () => void;
}

const SEVERITY_OPTIONS: Array<'All' | Severity> = ['All', 'Fatal', 'Serious', 'Slight'];

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  options,
  totalCount,
  filteredCount,
  onChange,
  onReset,
}) => {
  const isModified =
    filters.severity !== 'All' ||
    filters.roadType !== 'All' ||
    filters.weatherLighting !== 'All' ||
    filters.vehicleType !== 'All';

  return (
    <div
      id="dashboard-anchor"
      className="sticky top-[62px] z-40 border-y border-slate-800/80 bg-[#0B0F19]/88 backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Title + Live Cross-Filter Counter */}
        <div className="flex items-center justify-between gap-3 lg:justify-start">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-red-400">
              <Filter className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Global Cross-Filters
              </h2>
              <p className="text-[11px] text-slate-400">
                Showing{' '}
                <span className="font-mono-num font-semibold text-slate-100">
                  {filteredCount}
                </span>{' '}
                of{' '}
                <span className="font-mono-num text-slate-300">{totalCount}</span> geocoded
                crashes
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            onClick={onReset}
            disabled={!isModified}
            whileHover={isModified ? { scale: 1.03, borderColor: 'rgba(239,68,68,0.6)' } : undefined}
            whileTap={isModified ? { scale: 0.96 } : undefined}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 lg:hidden"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </motion.button>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Severity Segmented Pills with spring layoutId */}
          <div
            role="group"
            aria-label="Severity filter"
            className="inline-flex items-center rounded-xl border border-slate-800 bg-slate-950/90 p-1"
          >
            {SEVERITY_OPTIONS.map((sev) => {
              const active = filters.severity === sev;
              const dotColor = sev === 'All' ? '#94A3B8' : SEVERITY_COLORS[sev];
              return (
                <motion.button
                  key={sev}
                  type="button"
                  onClick={() => onChange({ ...filters, severity: sev })}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="severity-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg border border-slate-600/70 bg-slate-800 shadow-inner"
                    />
                  )}
                  <span
                    className="relative z-10 h-2 w-2 rounded-full"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span className="relative z-10">{sev}</span>
                </motion.button>
              );
            })}
          </div>

          {/* Road Type */}
          <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-400 transition hover:border-amber-500/40">
            <span className="hidden sm:inline">Road:</span>
            <select
              aria-label="Road Type"
              value={filters.roadType}
              onChange={(e) => onChange({ ...filters, roadType: e.target.value })}
              className="bg-transparent font-medium text-slate-100 outline-none [&>option]:bg-[#0B0F19]"
            >
              <option value="All">All Road Types</option>
              {options.roadTypes.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          </label>

          {/* Weather / Lighting */}
          <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-400 transition hover:border-amber-500/40">
            <span className="hidden sm:inline">Weather/Light:</span>
            <select
              aria-label="Weather and Lighting"
              value={filters.weatherLighting}
              onChange={(e) => onChange({ ...filters, weatherLighting: e.target.value })}
              className="bg-transparent font-medium text-slate-100 outline-none [&>option]:bg-[#0B0F19]"
            >
              <option value="All">All Conditions</option>
              {options.weatherLighting.map((wl) => (
                <option key={wl} value={wl}>
                  {wl}
                </option>
              ))}
            </select>
          </label>

          {/* Vehicle Type */}
          <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-400 transition hover:border-amber-500/40">
            <span className="hidden sm:inline">Vehicle:</span>
            <select
              aria-label="Vehicle Type"
              value={filters.vehicleType}
              onChange={(e) => onChange({ ...filters, vehicleType: e.target.value })}
              className="bg-transparent font-medium text-slate-100 outline-none [&>option]:bg-[#0B0F19]"
            >
              <option value="All">All Vehicles</option>
              {options.vehicleTypes.map((vt) => (
                <option key={vt} value={vt}>
                  {vt}
                </option>
              ))}
            </select>
          </label>

          {/* Reset Filters (Desktop) */}
          <motion.button
            type="button"
            onClick={onReset}
            disabled={!isModified}
            whileHover={
              isModified
                ? { scale: 1.03, boxShadow: '0 0 18px rgba(239, 68, 68, 0.28)' }
                : undefined
            }
            whileTap={isModified ? { scale: 0.96 } : undefined}
            className="hidden items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-red-400/60 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 lg:inline-flex"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </motion.button>
        </div>
      </div>
    </div>
  );
};
