import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import ReactECharts from 'echarts-for-react';
import type {
  CrashPointRecord,
  DashboardFilters,
  MacroStatRecord,
} from '../../types/dashboard';
import { buildQuadrantPoints } from '../../utils/analytics';
import { BASE_ECHARTS_TOOLTIP } from '../../utils/theme';
import { useContainerResize } from '../../hooks/useContainerResize';

interface SeverityQuadrantProps {
  macroStats: MacroStatRecord[];
  filteredCrashes: CrashPointRecord[];
  filters: DashboardFilters;
}

export const SeverityQuadrant: React.FC<SeverityQuadrantProps> = ({
  macroStats,
  filteredCrashes,
  filters,
}) => {
  const chartRef = useRef<ReactECharts | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cohortMode, setCohortMode] = useState<'filtered' | 'macro'>('filtered');

  useContainerResize(chartRef, containerRef);

  const points = useMemo(
    () => buildQuadrantPoints(macroStats, filteredCrashes, cohortMode, filters),
    [macroStats, filteredCrashes, cohortMode, filters]
  );

  const option = useMemo(() => {
    if (points.length === 0) {
      return null;
    }

    const totals = points.map((p) => p.total);
    const severities = points.map((p) => p.severityIndex);

    const avgTotal =
      totals.reduce((s, v) => s + v, 0) / Math.max(1, totals.length);
    const avgSeverity =
      severities.reduce((s, v) => s + v, 0) / Math.max(1, severities.length);

    const maxX = Math.max(...totals) * 1.18;
    const minY = Math.max(0.75, Math.min(...severities) - 0.35);
    const maxY = Math.max(3.55, Math.max(...severities) + 0.55);

    const seriesPoints = points.map((p) => {
      const highFreq = p.total >= avgTotal;
      const highSev = p.severityIndex >= avgSeverity;
      const color =
        highFreq && highSev
          ? '#EF4444'
          : highSev || highFreq
          ? '#F59E0B'
          : '#64748B';

      return {
        name: p.name,
        value: [p.total, p.severityIndex, p.fatal, p.serious, p.slight],
        itemStyle: {
          color,
          shadowBlur: highFreq && highSev ? 14 : 6,
          shadowColor: highFreq && highSev ? 'rgba(239,68,68,0.55)' : 'rgba(0,0,0,0.35)',
        },
      };
    });

    return {
      backgroundColor: 'transparent',
      grid: {
        left: 56,
        right: 26,
        top: 34,
        bottom: 46,
      },
      tooltip: {
        ...BASE_ECHARTS_TOOLTIP,
        trigger: 'item',
        formatter: (params: {
          name: string;
          value: [number, number, number, number, number];
        }) => {
          const [total, sevIdx, fatal, serious, slight] = params.value;
          return `
            <div style="font-size:12px;">
              <div style="font-weight:700;color:#F8FAFC;margin-bottom:4px;">${params.name}</div>
              <div>Total Accidents: <strong>${total.toLocaleString()}</strong></div>
              <div>Severity Index: <strong style="color:#F59E0B;">${sevIdx.toFixed(2)}</strong> / 3.00</div>
              <div style="margin-top:4px;font-size:11px;color:#CBD5E1;">
                <span style="color:#EF4444;">Fatal ${fatal.toLocaleString()}</span> ·
                <span style="color:#F59E0B;">Serious ${serious.toLocaleString()}</span> ·
                <span style="color:#94A3B8;">Slight ${slight.toLocaleString()}</span>
              </div>
            </div>
          `;
        },
      },
      xAxis: {
        name: 'Total Accidents',
        nameLocation: 'middle',
        nameGap: 28,
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        type: 'value',
        min: 0,
        max: Number(maxX.toFixed(1)),
        axisLabel: { color: '#94A3B8', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.1)' } },
      },
      yAxis: {
        name: 'Severity Index',
        nameLocation: 'middle',
        nameGap: 38,
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        type: 'value',
        min: Number(minY.toFixed(2)),
        max: Number(maxY.toFixed(2)),
        axisLabel: { color: '#94A3B8', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.1)' } },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: (val: number[]) => {
            const total = val[0] ?? 1;
            const ratio = total / Math.max(1, maxX);
            return Math.round(13 + ratio * 18);
          },
          data: seriesPoints,
          label: {
            show: true,
            position: 'bottom',
            distance: 5,
            formatter: '{b}',
            color: '#CBD5E1',
            fontSize: 9.5,
          },
          labelLayout: {
            hideOverlap: true,
          },
          markLine: {
            silent: true,
            symbol: ['none', 'none'],
            lineStyle: {
              type: 'dashed',
              color: 'rgba(148, 163, 184, 0.42)',
              width: 1.2,
            },
            label: { show: false },
            data: [{ xAxis: avgTotal }, { yAxis: avgSeverity }],
          },
          markArea: {
            silent: true,
            data: [
              [
                {
                  name: 'High-Frequency / High-Fatality Priority Zone',
                  xAxis: avgTotal,
                  yAxis: avgSeverity,
                  itemStyle: { color: 'rgba(239, 68, 68, 0.11)' },
                  label: {
                    show: true,
                    position: 'insideTopRight',
                    color: '#FCA5A5',
                    fontSize: 10,
                    fontWeight: 600,
                    padding: [6, 8],
                  },
                },
                { xAxis: maxX, yAxis: maxY },
              ],
              [
                {
                  name: 'Low-Frequency / Acute Lethality',
                  xAxis: 0,
                  yAxis: avgSeverity,
                  itemStyle: { color: 'rgba(245, 158, 11, 0.07)' },
                  label: {
                    show: true,
                    position: 'insideTopLeft',
                    color: '#FCD34D',
                    fontSize: 10,
                    padding: [6, 8],
                  },
                },
                { xAxis: avgTotal, yAxis: maxY },
              ],
              [
                {
                  name: 'High-Frequency / Congestion Zone',
                  xAxis: avgTotal,
                  yAxis: minY,
                  itemStyle: { color: 'rgba(245, 158, 11, 0.05)' },
                  label: {
                    show: true,
                    position: 'insideBottomRight',
                    color: '#FDE68A',
                    fontSize: 10,
                    padding: [6, 8],
                  },
                },
                { xAxis: maxX, yAxis: avgSeverity },
              ],
              [
                {
                  name: 'Baseline Monitored Zone',
                  xAxis: 0,
                  yAxis: minY,
                  itemStyle: { color: 'rgba(100, 116, 139, 0.06)' },
                  label: {
                    show: true,
                    position: 'insideBottomLeft',
                    color: '#94A3B8',
                    fontSize: 10,
                    padding: [6, 8],
                  },
                },
                { xAxis: avgTotal, yAxis: avgSeverity },
              ],
            ],
          },
        },
      ],
    };
  }, [points]);

  return (
    <div
      ref={containerRef}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/75 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-white">
            4-Quadrant Severity Scatter Plot
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Severity Index = ((3×Fatal) + (2×Serious) + (1×Slight)) / Total
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
          <motion.button
            type="button"
            onClick={() => setCohortMode('filtered')}
            whileTap={{ scale: 0.96 }}
            className={`relative rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
              cohortMode === 'filtered'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {cohortMode === 'filtered' && (
              <motion.span
                layoutId="quadrant-mode-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg border border-slate-600/70 bg-slate-800"
              />
            )}
            <span className="relative z-10">Filtered Cohorts</span>
          </motion.button>
          <motion.button
            type="button"
            onClick={() => setCohortMode('macro')}
            whileTap={{ scale: 0.96 }}
            className={`relative rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
              cohortMode === 'macro'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {cohortMode === 'macro' && (
              <motion.span
                layoutId="quadrant-mode-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg border border-slate-600/70 bg-slate-800"
              />
            )}
            <span className="relative z-10">State Macro</span>
          </motion.button>
        </div>
      </div>

      <div className="relative h-[380px] min-h-[380px] w-full flex-1 p-2">
        {!option ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            No cohorts match the active filters.
          </div>
        ) : (
          <ReactECharts
            ref={chartRef}
            option={option}
            notMerge={true}
            style={{ height: '100%', width: '100%' }}
          />
        )}
      </div>
    </div>
  );
};
