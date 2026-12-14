import { useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AlertTriangle, Activity, ShieldAlert, Gauge } from 'lucide-react';
import {
  crashPointsData,
  macroStatsData,
  scienceDirectPapersData,
} from './data';
import type { DashboardFilters, PolicySliders } from './types/dashboard';
import {
  DEFAULT_FILTERS,
  DEFAULT_SLIDERS,
  computeSeverityIndex,
  filterCrashPoints,
  getFilterOptions,
  getHeroKPIs,
} from './utils/analytics';
import { Navbar } from './components/Navbar';
import { ScrollHero } from './components/ScrollHero';
import { FilterBar } from './components/FilterBar';
import { RollingNumber } from './components/ui/RollingNumber';
import { BlackspotMap } from './components/charts/BlackspotMap';
import { RiskSankey } from './components/charts/RiskSankey';
import { RadialClock } from './components/charts/RadialClock';
import { SeverityQuadrant } from './components/charts/SeverityQuadrant';
import { PolicySimulator } from './components/panels/PolicySimulator';
import { ResearchBridge } from './components/panels/ResearchBridge';
import { Footer } from './components/Footer';

export function App() {
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [sliders, setSliders] = useState<PolicySliders>(DEFAULT_SLIDERS);

  const heroKpis = useMemo(
    () => getHeroKPIs(macroStatsData, crashPointsData),
    []
  );

  const filterOptions = useMemo(() => getFilterOptions(crashPointsData), []);

  const filteredCrashes = useMemo(
    () => filterCrashPoints(crashPointsData, filters),
    [filters]
  );

  const sliceSummary = useMemo(() => {
    const total = filteredCrashes.length;
    const fatal = filteredCrashes.filter((c) => c.severity === 'Fatal').length;
    const serious = filteredCrashes.filter((c) => c.severity === 'Serious').length;
    const slight = filteredCrashes.filter((c) => c.severity === 'Slight').length;
    const fatalShare = total > 0 ? ((fatal / total) * 100).toFixed(1) : '0.0';
    const sevIdx = computeSeverityIndex(fatal, serious, slight, total);
    return { total, fatal, serious, slight, fatalShare, sevIdx };
  }, [filteredCrashes]);

  const scrollToDashboard = () => {
    const el = document.getElementById('dashboard-anchor');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#0B0F19] text-slate-100">
        {/* Floating Animated Section Navbar */}
        <Navbar />

        {/* Layer 0: Apple-Style 3D Scroll-Driven Hero */}
        <ScrollHero kpis={heroKpis} onExploreClick={scrollToDashboard} />

        {/* Sticky Global Cross-Filter Bar */}
        <FilterBar
          filters={filters}
          options={filterOptions}
          totalCount={crashPointsData.length}
          filteredCount={filteredCrashes.length}
          onChange={setFilters}
          onReset={() => setFilters(DEFAULT_FILTERS)}
        />

        {/* Main 3-Layer Analytics & Decision-Support Workspace */}
        <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-6 sm:px-6">
          {/* Live Filtered Telemetry Summary Strip with Rolling Spring KPIs */}
          <section
            aria-label="Filtered Slice Summary KPIs"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <div className="rounded-2xl border border-slate-800/90 bg-slate-950/75 p-4 transition hover:border-slate-700">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Filtered Incidents</span>
                <Activity className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-white">
                <RollingNumber value={sliceSummary.total} />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Slight: {sliceSummary.slight} · Serious: {sliceSummary.serious}
              </div>
            </div>

            <div className="rounded-2xl border border-red-500/30 bg-slate-950/75 p-4 transition hover:border-red-400/60">
              <div className="flex items-center justify-between text-xs text-red-300">
                <span>Fatal Crashes</span>
                <AlertTriangle className="h-4 w-4 text-red-400" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-red-400">
                <RollingNumber value={sliceSummary.fatal} />
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {sliceSummary.fatalShare}% fatality share in active slice
              </div>
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-slate-950/75 p-4 transition hover:border-amber-400/60">
              <div className="flex items-center justify-between text-xs text-amber-300">
                <span>Cohort Severity Index</span>
                <Gauge className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-amber-400">
                <RollingNumber value={sliceSummary.sevIdx} decimals={2} />
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Weighted scale 1.00 (Slight) – 3.00 (Fatal)
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/90 bg-slate-950/75 p-4 transition hover:border-slate-700">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Macro Benchmark ({heroKpis.latestYear})</span>
                <ShieldAlert className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-slate-100">
                <RollingNumber value={heroKpis.totalAccidents} />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {heroKpis.highwaySharePct}% highway exposure · {heroKpis.peakRiskWindow} peak
              </div>
            </div>
          </section>

          {/* Layer 1: Spatial Blackspots & Compound Risk Pathways */}
          <section
            aria-label="Spatial and Risk Flow Analytics"
            className="grid grid-cols-1 gap-6 xl:grid-cols-12"
          >
            <div id="section-blackspot" className="scroll-mt-36 xl:col-span-6">
              <BlackspotMap crashes={filteredCrashes} />
            </div>
            <div id="section-risk-flow" className="scroll-mt-36 xl:col-span-6">
              <RiskSankey crashes={filteredCrashes} />
            </div>
          </section>

          {/* Layer 2: Temporal Radial Clock & 4-Quadrant Severity Scatter */}
          <section
            aria-label="Temporal and Quadrant Analytics"
            className="grid grid-cols-1 gap-6 xl:grid-cols-12"
          >
            <div className="xl:col-span-5">
              <RadialClock crashes={filteredCrashes} />
            </div>
            <div className="xl:col-span-7">
              <SeverityQuadrant
                macroStats={macroStatsData}
                filteredCrashes={filteredCrashes}
                filters={filters}
              />
            </div>
          </section>

          {/* Layer 3: Decision-Support Policy Simulator & ScienceDirect Research Bridge */}
          <section
            aria-label="Decision Support Modules"
            className="grid grid-cols-1 gap-6 xl:grid-cols-12"
          >
            <div id="section-policy" className="scroll-mt-36 xl:col-span-6">
              <PolicySimulator
                filteredCrashes={filteredCrashes}
                allCrashes={crashPointsData}
                macroStats={macroStatsData}
                sliders={sliders}
                onChange={setSliders}
              />
            </div>
            <div id="section-research" className="scroll-mt-36 xl:col-span-6">
              <ResearchBridge
                papers={scienceDirectPapersData}
                filters={filters}
                filteredCrashes={filteredCrashes}
              />
            </div>
          </section>
        </main>

        <Footer />
      </div>
    </MotionConfig>
  );
}

export default App;
