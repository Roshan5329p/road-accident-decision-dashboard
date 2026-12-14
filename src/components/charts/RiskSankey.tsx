import React, { useMemo, useRef } from 'react';
import ReactECharts from 'echarts-for-react';
import type { CrashPointRecord } from '../../types/dashboard';
import { buildSankeyGraph } from '../../utils/analytics';
import { BASE_ECHARTS_TOOLTIP } from '../../utils/theme';
import { useContainerResize } from '../../hooks/useContainerResize';

interface RiskSankeyProps {
  crashes: CrashPointRecord[];
}

export const RiskSankey: React.FC<RiskSankeyProps> = ({ crashes }) => {
  const chartRef = useRef<ReactECharts | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useContainerResize(chartRef, containerRef);

  const graph = useMemo(() => buildSankeyGraph(crashes), [crashes]);

  const option = useMemo(() => {
    return {
      backgroundColor: 'transparent',
      tooltip: {
        ...BASE_ECHARTS_TOOLTIP,
        trigger: 'item',
        triggerOn: 'mousemove',
        formatter: (params: {
          dataType?: string;
          name?: string;
          value?: number;
          data?: { source?: string; target?: string; value?: number };
        }) => {
          if (params.dataType === 'edge' && params.data) {
            return `<div style="font-size:12px;"><strong>${params.data.source}</strong> → <strong>${params.data.target}</strong><br/>Crashes: <span style="color:#F59E0B;font-weight:700;">${params.data.value}</span></div>`;
          }
          return `<div style="font-size:12px;"><strong>${params.name}</strong><br/>Incident Volume: <span style="color:#F8FAFC;font-weight:700;">${params.value ?? ''}</span></div>`;
        },
      },
      series: [
        {
          type: 'sankey',
          left: 14,
          right: 110,
          top: 16,
          bottom: 16,
          nodeWidth: 14,
          nodeGap: 12,
          draggable: false,
          emphasis: {
            focus: 'adjacency',
          },
          data: graph.nodes,
          links: graph.links,
          lineStyle: {
            color: 'gradient',
            curveness: 0.5,
            opacity: 0.34,
          },
          label: {
            color: '#CBD5E1',
            fontSize: 11,
            fontFamily: 'Inter, sans-serif',
          },
        },
      ],
    };
  }, [graph]);

  return (
    <div
      ref={containerRef}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/75 shadow-xl"
    >
      <div className="border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-white">
            Compound Risk Sankey Flow
          </h3>
          <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono-num text-[11px] text-slate-400">
            5-Stage Path
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">
          Time Bucket → Weather/Lighting → Road Type → Vehicle Type → Severity
        </p>
      </div>

      <div className="relative h-[430px] min-h-[430px] w-full flex-1 p-2">
        {graph.nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            No flow pathways match the active filters.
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
