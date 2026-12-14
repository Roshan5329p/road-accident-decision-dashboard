import React, { useMemo, useRef } from 'react';
import ReactECharts from 'echarts-for-react';
import * as echarts from 'echarts';
import type { CrashPointRecord } from '../../types/dashboard';
import { buildRadialClockMatrix } from '../../utils/analytics';
import { BASE_ECHARTS_TOOLTIP } from '../../utils/theme';
import { useContainerResize } from '../../hooks/useContainerResize';

interface RadialClockProps {
  crashes: CrashPointRecord[];
}

const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

export const RadialClock: React.FC<RadialClockProps> = ({ crashes }) => {
  const chartRef = useRef<ReactECharts | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useContainerResize(chartRef, containerRef);

  const cells = useMemo(() => buildRadialClockMatrix(crashes), [crashes]);

  const maxScore = useMemo(() => {
    const peak = cells.reduce((m, c) => (c.weightedScore > m ? c.weightedScore : m), 0);
    return Math.max(3, peak);
  }, [cells]);

  const option = useMemo(() => {
    // [hourIndex, ringIndex, weightedScore, total, fatal, serious, slight]
    const seriesData = cells.map((c) => [
      c.hour,
      c.ringIndex,
      c.weightedScore,
      c.total,
      c.fatal,
      c.serious,
      c.slight,
    ]);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        ...BASE_ECHARTS_TOOLTIP,
        trigger: 'item',
        formatter: (params: { value: number[] }) => {
          const [hour, ringIdx, , total, fatal, serious, slight] = params.value;
          const ringName = ringIdx === 1 ? 'Weekend' : 'Weekday';
          const hStr = `${String(hour).padStart(2, '0')}:00–${String(hour).padStart(2, '0')}:59`;
          return `
            <div style="font-size:12px;">
              <div style="font-weight:700;color:#F8FAFC;margin-bottom:4px;">${ringName} · ${hStr}</div>
              <div>Total Crashes: <strong>${total}</strong></div>
              <div style="color:#EF4444;">Fatal: <strong>${fatal}</strong></div>
              <div style="color:#F59E0B;">Serious: <strong>${serious}</strong></div>
              <div style="color:#94A3B8;">Slight: <strong>${slight}</strong></div>
            </div>
          `;
        },
      },
      polar: {
        radius: ['28%', '84%'],
        center: ['50%', '52%'],
      },
      angleAxis: {
        type: 'category',
        data: HOUR_LABELS,
        startAngle: 90,
        clockwise: true,
        axisLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.25)' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#94A3B8',
          fontSize: 10,
          interval: 2,
          fontFamily: 'JetBrains Mono, monospace',
        },
        splitLine: {
          show: true,
          lineStyle: { color: 'rgba(148, 163, 184, 0.12)' },
        },
      },
      radiusAxis: {
        type: 'category',
        data: ['Weekday', 'Weekend'],
        z: 10,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: '#E2E8F0',
          fontSize: 10,
          fontWeight: 600,
          backgroundColor: 'rgba(11, 15, 25, 0.78)',
          padding: [2, 5],
          borderRadius: 4,
        },
      },
      visualMap: {
        show: true,
        min: 0,
        max: maxScore,
        dimension: 2,
        orient: 'horizontal',
        left: 'center',
        bottom: 6,
        itemWidth: 10,
        itemHeight: 90,
        text: ['Peak Risk', 'Low'],
        textStyle: { color: '#94A3B8', fontSize: 10 },
        inRange: {
          color: ['#111827', '#64748B', '#F59E0B', '#EF4444'],
        },
      },
      series: [
        {
          name: '24h Temporal Heatmap',
          type: 'custom',
          coordinateSystem: 'polar',
          renderItem: (
            params: {
              coordSys: { cx: number; cy: number; r0: number; r: number };
            },
            api: {
              value: (idx: number) => number;
              visual: (key: string) => string;
            }
          ) => {
            const hourIdx = api.value(0);
            const ringIdx = api.value(1);
            const { cx, cy, r0, r } = params.coordSys;
            const bandThickness = (r - r0) / 2;
            const padR = 3;
            const innerR = r0 + ringIdx * bandThickness + padR;
            const outerR = r0 + (ringIdx + 1) * bandThickness - padR;

            const sliceRad = (Math.PI * 2) / 24;
            const gap = 0.022;
            const startAngle = -Math.PI / 2 + hourIdx * sliceRad + gap;
            const endAngle = -Math.PI / 2 + (hourIdx + 1) * sliceRad - gap;

            const fillColor = api.visual('color');

            return {
              type: 'sector',
              shape: {
                cx,
                cy,
                r0: innerR,
                r: outerR,
                startAngle,
                endAngle,
              },
              style: {
                fill: fillColor,
                stroke: '#0B0F19',
                lineWidth: 1.5,
              },
              emphasis: {
                style: {
                  stroke: '#F8FAFC',
                  lineWidth: 2,
                },
              },
            };
          },
          data: seriesData,
        },
      ],
    };
  }, [cells, maxScore]);

  // Keep echarts import referenced cleanly for bundle/type integrity
  void echarts;

  return (
    <div
      ref={containerRef}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/75 shadow-xl"
    >
      <div className="border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-white">
            24-Hour Radial Clock Heatmap
          </h3>
          <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono-num text-[11px] text-slate-400">
            Weekday vs. Weekend
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">
          Inner ring: Weekday · Outer ring: Weekend · Weighted by Fatal (3x), Serious (2x), Slight (1x)
        </p>
      </div>

      <div className="relative h-[380px] min-h-[380px] w-full flex-1 p-2">
        <ReactECharts
          ref={chartRef}
          option={option}
          notMerge={true}
          style={{ height: '100%', width: '100%' }}
        />
      </div>
    </div>
  );
};
