import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { SlidersHorizontal, HeartPulse, IndianRupee, ShieldCheck, RotateCcw } from 'lucide-react';
import type {
  CrashPointRecord,
  MacroStatRecord,
  PolicySliders,
} from '../../types/dashboard';
import { DEFAULT_SLIDERS, simulatePolicyImpact } from '../../utils/analytics';
import { RollingNumber } from '../ui/RollingNumber';

interface PolicySimulatorProps {
  filteredCrashes: CrashPointRecord[];
  allCrashes: CrashPointRecord[];
  macroStats: MacroStatRecord[];
  sliders: PolicySliders;
  onChange: (next: PolicySliders) => void;
}

export const PolicySimulator: React.FC<PolicySimulatorProps> = ({
  filteredCrashes,
  allCrashes,
  macroStats,
  sliders,
  onChange,
}) => {
  const impact = useMemo(
    () => simulatePolicyImpact(filteredCrashes, allCrashes, macroStats, sliders),
    [filteredCrashes, allCrashes, macroStats, sliders]
  );

  const totalContribution = Math.max(
    1,
    impact.helmetLivesSaved + impact.speedLivesSaved + impact.lightingLivesSaved
  );

  return (
    <section
      aria-label="What-If Policy Simulator"
      className="flex h-full flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-950/75 p-5 shadow-xl sm:p-6"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-white">
                What-If Policy Simulator
              </h3>
              <p className="text-xs text-slate-400">
                Elasticity model scaled to active filter cohort ({filteredCrashes.length} incidents)
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            onClick={() => onChange(DEFAULT_SLIDERS)}
            whileHover={{ scale: 1.03, borderColor: 'rgba(245, 158, 11, 0.5)' }}
            whileTap={{ scale: 0.96 }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 transition hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Default Policy
          </motion.button>
        </div>

        {/* Projected Outcomes KPI Strip with Rolling Odometer Counters */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-red-500/25 bg-gradient-to-br from-red-500/10 to-slate-900/60 p-4 transition hover:border-red-400/50">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-red-300">
              <HeartPulse className="h-3.5 w-3.5 text-red-400" />
              Projected Lives Saved
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white sm:text-3xl">
              <RollingNumber value={impact.projectedLivesSaved} />
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              of {impact.baselineAnnualFatalities.toLocaleString()} cohort annual fatalities
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 to-slate-900/60 p-4 transition hover:border-amber-400/50">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-300">
              <IndianRupee className="h-3.5 w-3.5 text-amber-400" />
              Est. Economic Cost Saved
            </div>
            <div className="mt-1.5 text-2xl font-bold text-amber-300 sm:text-3xl">
              <RollingNumber
                value={impact.economicCostSavedCrores}
                prefix="₹"
                suffix=" Cr"
              />
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              MoRTH socio-economic valuation
            </div>
          </div>

          <div className="rounded-xl border border-slate-700/80 bg-slate-900/60 p-4 transition hover:border-slate-500/70">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
              Serious Injuries Prevented
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-100 sm:text-3xl">
              <RollingNumber value={impact.seriousInjuriesPrevented} />
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Hospitalization &amp; trauma avoided
            </div>
          </div>
        </div>

        {/* Interactive Policy Sliders */}
        <div className="mt-6 space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="slider-helmet" className="font-medium text-slate-200">
                Helmet / Seatbelt Compliance
              </label>
              <span className="font-mono-num font-semibold text-red-400">
                +{sliders.helmetSeatbeltPct}%
              </span>
            </div>
            <input
              id="slider-helmet"
              type="range"
              min={0}
              max={50}
              step={1}
              value={sliders.helmetSeatbeltPct}
              onChange={(e) =>
                onChange({ ...sliders, helmetSeatbeltPct: Number(e.target.value) })
              }
              className="obsidian-slider"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>+0% Baseline</span>
              <span>
                Est. contribution: {impact.helmetLivesSaved.toLocaleString()} lives
              </span>
              <span>+50% Universal</span>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="slider-speed" className="font-medium text-slate-200">
                Over-Speeding Reduction
              </label>
              <span className="font-mono-num font-semibold text-amber-400">
                -{sliders.speedReductionPct}%
              </span>
            </div>
            <input
              id="slider-speed"
              type="range"
              min={0}
              max={40}
              step={1}
              value={sliders.speedReductionPct}
              onChange={(e) =>
                onChange({ ...sliders, speedReductionPct: Number(e.target.value) })
              }
              className="obsidian-slider"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>0% Baseline</span>
              <span>
                Est. contribution: {impact.speedLivesSaved.toLocaleString()} lives
              </span>
              <span>40% Section Control</span>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="slider-lighting" className="font-medium text-slate-200">
                Highway Lighting Upgrades
              </label>
              <span className="font-mono-num font-semibold text-slate-200">
                +{sliders.lightingUpgradePct}%
              </span>
            </div>
            <input
              id="slider-lighting"
              type="range"
              min={0}
              max={50}
              step={1}
              value={sliders.lightingUpgradePct}
              onChange={(e) =>
                onChange({ ...sliders, lightingUpgradePct: Number(e.target.value) })
              }
              className="obsidian-slider"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>0% Unlit</span>
              <span>
                Est. contribution: {impact.lightingLivesSaved.toLocaleString()} lives
              </span>
              <span>50% High-Mast LED</span>
            </div>
          </div>
        </div>
      </div>

      {/* Stacked Contribution Attribution Bar */}
      <div className="mt-6 border-t border-slate-800/80 pt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
          <span>Projected Mitigation Attribution</span>
          <span className="font-mono-num text-slate-300">
            Helmet {Math.round((impact.helmetLivesSaved / totalContribution) * 100)}% ·
            Speed {Math.round((impact.speedLivesSaved / totalContribution) * 100)}% ·
            Lighting {Math.round((impact.lightingLivesSaved / totalContribution) * 100)}%
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className="bg-red-500 transition-all duration-200"
            style={{
              width: `${(impact.helmetLivesSaved / totalContribution) * 100}%`,
            }}
          />
          <div
            className="bg-amber-500 transition-all duration-200"
            style={{
              width: `${(impact.speedLivesSaved / totalContribution) * 100}%`,
            }}
          />
          <div
            className="bg-slate-400 transition-all duration-200"
            style={{
              width: `${(impact.lightingLivesSaved / totalContribution) * 100}%`,
            }}
          />
        </div>
      </div>
    </section>
  );
};
