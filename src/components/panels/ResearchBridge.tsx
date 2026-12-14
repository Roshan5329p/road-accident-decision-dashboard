import React, { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, ExternalLink, Sparkles, Wrench } from 'lucide-react';
import type {
  CrashPointRecord,
  DashboardFilters,
  ScienceDirectPaper,
} from '../../types/dashboard';
import { matchResearchPapers } from '../../utils/analytics';

interface ResearchBridgeProps {
  papers: ScienceDirectPaper[];
  filters: DashboardFilters;
  filteredCrashes: CrashPointRecord[];
}

export const ResearchBridge: React.FC<ResearchBridgeProps> = ({
  papers,
  filters,
  filteredCrashes,
}) => {
  const prefersReduced = useReducedMotion();

  const matchedPapers = useMemo(
    () => matchResearchPapers(papers, filters, filteredCrashes),
    [papers, filters, filteredCrashes]
  );

  const activeFilterSummary = useMemo(() => {
    const tags: string[] = [];
    if (filters.severity !== 'All') tags.push(filters.severity);
    if (filters.vehicleType !== 'All') tags.push(filters.vehicleType);
    if (filters.roadType !== 'All') tags.push(filters.roadType);
    if (filters.weatherLighting !== 'All') tags.push(filters.weatherLighting);
    return tags;
  }, [filters]);

  const visiblePapers = matchedPapers.slice(0, 6);

  return (
    <section
      aria-label="Evidence-to-Action ScienceDirect Bridge"
      className="flex h-full flex-col rounded-2xl border border-slate-800/90 bg-slate-950/75 p-5 shadow-xl sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-white">
              Evidence-to-Action ScienceDirect Bridge
            </h3>
            <p className="text-xs text-slate-400">
              Peer-reviewed engineering countermeasures matched to live dashboard filters
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-1 font-mono-num text-[11px] text-slate-300">
          <Sparkles className="h-3 w-3 text-amber-400" />
          {visiblePapers.length} / {papers.length} Ranked Studies
        </span>
      </div>

      {/* Active Filter Context Bar */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-400">Active Context:</span>
        {activeFilterSummary.length === 0 ? (
          <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
            All Corridors · Dominant Cohort Risk Ranking
          </span>
        ) : (
          activeFilterSummary.map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
            >
              {tag}
            </span>
          ))
        )}
      </div>

      {/* Staggered AnimatePresence Matched Studies List (50ms stagger) */}
      <div className="mt-4 grid max-h-[455px] grid-cols-1 gap-3 overflow-y-auto pr-1">
        <AnimatePresence mode="popLayout" initial={false}>
          {visiblePapers.map((paper, idx) => (
            <motion.article
              key={paper.id}
              layout={!prefersReduced}
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{
                duration: prefersReduced ? 0 : 0.24,
                delay: prefersReduced ? 0 : idx * 0.05,
                ease: 'easeOut',
              }}
              whileHover={
                prefersReduced
                  ? undefined
                  : { borderColor: 'rgba(245, 158, 11, 0.45)' }
              }
              className="group rounded-xl border border-slate-800/90 bg-slate-900/55 p-4 transition-colors hover:bg-slate-900/90"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono-num font-semibold text-slate-200">
                    {paper.year}
                  </span>
                  <span className="font-medium text-amber-400">{paper.journal}</span>
                </div>

                <a
                  href={paper.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-white"
                >
                  DOI / Source
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <h4 className="mt-2 text-xs font-semibold leading-snug text-slate-100 sm:text-sm">
                {paper.title}
              </h4>
              <p className="mt-1 text-[11px] text-slate-400">{paper.authors}</p>

              {/* Engineering Countermeasure Box */}
              <div className="mt-3 rounded-lg border border-slate-800 bg-[#0B0F19]/85 p-2.5">
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-red-400">
                  <Wrench className="h-3 w-3" />
                  Key Engineering Countermeasure
                </div>
                <p className="text-xs leading-relaxed text-slate-200">
                  {paper.keyIntervention}
                </p>
              </div>

              {/* Matched Tags */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-slate-500">Tags:</span>
                <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-300">
                  {paper.riskFactorTag}
                </span>
                {paper.matchedTokens.slice(0, 3).map((tok) => (
                  <span
                    key={tok}
                    className="rounded border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-300"
                  >
                    Match: {tok}
                  </span>
                ))}
              </div>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
};
