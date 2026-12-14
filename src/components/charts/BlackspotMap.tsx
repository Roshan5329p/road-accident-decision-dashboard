import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import DeckGL from '@deck.gl/react';
import { HexagonLayer, HeatmapLayer } from '@deck.gl/aggregation-layers';
import { ScatterplotLayer } from '@deck.gl/layers';
import type { PickingInfo } from '@deck.gl/core';
import MapLibreMap from 'react-map-gl/maplibre';
import { Flame, Hexagon, Compass } from 'lucide-react';
import type { CrashPointRecord } from '../../types/dashboard';

interface BlackspotMapProps {
  crashes: CrashPointRecord[];
}

type LayerMode = 'hexagon' | 'heatmap';

interface MapViewState {
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

interface HotspotCluster {
  lon: number;
  lat: number;
  count: number;
  fatalCount: number;
  seriousCount: number;
  slightCount: number;
  roadTypes: string[];
}

const INITIAL_VIEW_STATE: MapViewState = {
  longitude: 77.18,
  latitude: 28.63,
  zoom: 9.1,
  pitch: 38,
  bearing: -12,
};

const CARTO_DARK_MATTER_STYLE =
  'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

function aggregateHotspots(crashes: CrashPointRecord[]): HotspotCluster[] {
  const buckets = new Map<string, CrashPointRecord[]>();
  for (const c of crashes) {
    // ~1.1km spatial clustering grid for clean heatmap tooltips
    const key = `${c.lat.toFixed(2)}_${c.lon.toFixed(2)}`;
    const existing = buckets.get(key);
    if (existing) existing.push(c);
    else buckets.set(key, [c]);
  }

  return Array.from(buckets.values()).map((items) => {
    const count = items.length;
    const lat = items.reduce((s, i) => s + i.lat, 0) / count;
    const lon = items.reduce((s, i) => s + i.lon, 0) / count;
    const fatalCount = items.filter((i) => i.severity === 'Fatal').length;
    const seriousCount = items.filter((i) => i.severity === 'Serious').length;
    const slightCount = items.filter((i) => i.severity === 'Slight').length;
    const roadTypes = Array.from(new Set(items.map((i) => i.roadType)));
    return { lon, lat, count, fatalCount, seriousCount, slightCount, roadTypes };
  });
}

export const BlackspotMap: React.FC<BlackspotMapProps> = ({ crashes }) => {
  const [layerMode, setLayerMode] = useState<LayerMode>('hexagon');
  const [viewState, setViewState] = useState<MapViewState>(INITIAL_VIEW_STATE);

  const hotspotClusters = useMemo(() => aggregateHotspots(crashes), [crashes]);

  const layers = useMemo(() => {
    if (layerMode === 'hexagon') {
      return [
        new HexagonLayer<CrashPointRecord>({
          id: 'blackspot-hexagons',
          data: crashes,
          getPosition: (d) => [d.lon, d.lat],
          getColorWeight: (d) =>
            d.severity === 'Fatal' ? 3 : d.severity === 'Serious' ? 2 : 1,
          getElevationWeight: (d) =>
            d.severity === 'Fatal' ? 3 : d.severity === 'Serious' ? 2 : 1,
          colorAggregation: 'MEAN',
          elevationAggregation: 'SUM',
          radius: 950,
          elevationScale: 22,
          extruded: true,
          coverage: 0.86,
          pickable: true,
          colorRange: [
            [100, 116, 139], // Slight #64748B
            [148, 163, 184],
            [245, 158, 11], // Serious #F59E0B
            [249, 115, 22],
            [239, 68, 68], // Fatal #EF4444
            [185, 28, 28],
          ],
          transitions: {
            elevationScale: 400,
          },
        }),
      ];
    }

    return [
      new HeatmapLayer<CrashPointRecord>({
        id: 'blackspot-heatmap',
        data: crashes,
        getPosition: (d) => [d.lon, d.lat],
        getWeight: (d) =>
          d.severity === 'Fatal' ? 3 : d.severity === 'Serious' ? 2 : 1,
        radiusPixels: 56,
        intensity: 1.6,
        threshold: 0.08,
        colorRange: [
          [15, 23, 42, 0],
          [100, 116, 139, 160],
          [245, 158, 11, 210],
          [239, 68, 68, 240],
          [254, 202, 202, 255],
        ],
      }),
      // Pickable centroid overlay so hover tooltips work seamlessly in Heatmap mode
      new ScatterplotLayer<HotspotCluster>({
        id: 'heatmap-pick-overlay',
        data: hotspotClusters,
        pickable: true,
        stroked: true,
        filled: true,
        radiusMinPixels: 10,
        radiusMaxPixels: 28,
        getPosition: (d) => [d.lon, d.lat],
        getRadius: (d) => 420 + d.count * 120,
        getFillColor: (d) => {
          const fatalShare = d.count > 0 ? d.fatalCount / d.count : 0;
          if (fatalShare >= 0.45) return [239, 68, 68, 55];
          if (fatalShare >= 0.2) return [245, 158, 11, 45];
          return [100, 116, 139, 40];
        },
        getLineColor: [248, 250, 252, 95],
        lineWidthMinPixels: 1,
      }),
    ];
  }, [crashes, hotspotClusters, layerMode]);

  const getTooltip = (info: PickingInfo) => {
    if (!info.object) return null;

    if (layerMode === 'hexagon') {
      const cell = info.object as {
        points?: Array<{ source?: CrashPointRecord } | CrashPointRecord>;
        elevationValue?: number;
      };
      const rawPoints = (cell.points ?? []).map((p) =>
        'source' in p && p.source ? p.source : (p as CrashPointRecord)
      );
      const count = rawPoints.length;
      if (count === 0) return null;
      const fatalCount = rawPoints.filter((p) => p.severity === 'Fatal').length;
      const seriousCount = rawPoints.filter((p) => p.severity === 'Serious').length;
      const fatalShare = ((fatalCount / count) * 100).toFixed(1);

      return {
        html: `
          <div style="font-family:Inter,sans-serif;padding:8px 10px;">
            <div style="font-size:11px;font-weight:700;color:#F8FAFC;margin-bottom:4px;">3D Hexagon Blackspot Cell</div>
            <div style="font-size:12px;color:#CBD5E1;">Crash Count: <strong style="color:#fff;">${count}</strong></div>
            <div style="font-size:12px;color:#EF4444;">Fatality Share: <strong>${fatalShare}%</strong> (${fatalCount} Fatal · ${seriousCount} Serious)</div>
          </div>
        `,
        style: {
          backgroundColor: 'rgba(11, 15, 25, 0.94)',
          border: '1px solid rgba(148, 163, 184, 0.28)',
          borderRadius: '10px',
          color: '#F1F5F9',
          boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
        },
      };
    }

    const cluster = info.object as HotspotCluster;
    if (!cluster.count) return null;
    const fatalShare = ((cluster.fatalCount / cluster.count) * 100).toFixed(1);
    return {
      html: `
        <div style="font-family:Inter,sans-serif;padding:8px 10px;">
          <div style="font-size:11px;font-weight:700;color:#F8FAFC;margin-bottom:4px;">Corridor Cluster (${cluster.roadTypes.join(', ')})</div>
          <div style="font-size:12px;color:#CBD5E1;">Crash Count: <strong style="color:#fff;">${cluster.count}</strong></div>
          <div style="font-size:12px;color:#EF4444;">Fatality Share: <strong>${fatalShare}%</strong> (${cluster.fatalCount} Fatal · ${cluster.seriousCount} Serious)</div>
        </div>
      `,
      style: {
        backgroundColor: 'rgba(11, 15, 25, 0.94)',
        border: '1px solid rgba(148, 163, 184, 0.28)',
        borderRadius: '10px',
        color: '#F1F5F9',
        boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
      },
    };
  };

  const handleModeSwitch = (mode: LayerMode) => {
    setLayerMode(mode);
    setViewState((prev) => ({
      ...prev,
      pitch: mode === 'hexagon' ? 46 : 8,
    }));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/75 shadow-xl">
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <h3 className="text-sm font-semibold tracking-tight text-white">
              Geospatial Blackspot Map
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Deck.gl + CartoDB Dark Matter · Hover clusters for crash count &amp; fatality share
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            <motion.button
              type="button"
              onClick={() => handleModeSwitch('hexagon')}
              whileTap={{ scale: 0.96 }}
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                layerMode === 'hexagon'
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {layerMode === 'hexagon' && (
                <motion.span
                  layoutId="map-mode-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg border border-amber-500/35 bg-slate-800 shadow"
                />
              )}
              <Hexagon className="relative z-10 h-3.5 w-3.5 text-amber-400" />
              <span className="relative z-10">3D Hexagons</span>
            </motion.button>
            <motion.button
              type="button"
              onClick={() => handleModeSwitch('heatmap')}
              whileTap={{ scale: 0.96 }}
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                layerMode === 'heatmap'
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {layerMode === 'heatmap' && (
                <motion.span
                  layoutId="map-mode-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg border border-red-500/35 bg-slate-800 shadow"
                />
              )}
              <Flame className="relative z-10 h-3.5 w-3.5 text-red-400" />
              <span className="relative z-10">Heatmap</span>
            </motion.button>
          </div>

          <motion.button
            type="button"
            onClick={() =>
              setViewState({
                ...INITIAL_VIEW_STATE,
                pitch: layerMode === 'hexagon' ? 38 : 8,
              })
            }
            whileHover={{ scale: 1.06, borderColor: 'rgba(245, 158, 11, 0.5)' }}
            whileTap={{ scale: 0.94 }}
            title="Reset map camera"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 transition hover:text-white"
          >
            <Compass className="h-4 w-4" />
          </motion.button>
        </div>
      </div>

      {/* Map Viewport */}
      <div className="relative h-[430px] min-h-[430px] w-full flex-1 bg-[#0B0F19]">
        <DeckGL
          viewState={viewState}
          onViewStateChange={(evt) => {
            const next = evt.viewState as MapViewState;
            setViewState(next);
          }}
          controller={true}
          layers={layers}
          getTooltip={getTooltip}
        >
          <MapLibreMap
            {...viewState}
            reuseMaps
            mapStyle={CARTO_DARK_MATTER_STYLE}
            attributionControl={{ compact: true }}
          />
        </DeckGL>

        {/* Empty-Filter Overlay */}
        {crashes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B0F19]/75 backdrop-blur-sm">
            <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-center text-xs text-slate-300">
              No geocoded crashes match the active filters.
            </div>
          </div>
        )}

        {/* Semantic Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-3 rounded-xl border border-slate-800/90 bg-[#0B0F19]/85 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#64748B]" /> Slight
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" /> Serious
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" /> Fatal
          </span>
        </div>
      </div>
    </div>
  );
};
