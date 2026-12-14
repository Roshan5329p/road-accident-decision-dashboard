import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, Activity, CloudRainWind, ShieldAlert } from 'lucide-react';
import type { HeroKpis } from '../types/dashboard';
import { RollingNumber } from './ui/RollingNumber';

interface ScrollHeroProps {
  kpis: HeroKpis;
  onExploreClick: () => void;
}

const TOTAL_FRAMES = 114;

function getFramePath(index: number): string {
  const num = String(Math.min(TOTAL_FRAMES, Math.max(1, index + 1))).padStart(4, '0');
  return `/frames/frame_${num}.webp`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function cardOpacity(progress: number, center: number, halfSpan: number): number {
  const dist = Math.abs(progress - center);
  if (dist >= halfSpan) return 0;
  const norm = 1 - dist / halfSpan;
  return clamp(norm * 1.45, 0, 1);
}

/**
 * Animated 3D perspective dark highway/grid canvas fallback if WebP frames are absent.
 */
function drawHighwayFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  timeSec: number
) {
  ctx.fillStyle = '#0B0F19';
  ctx.fillRect(0, 0, width, height);

  const horizonY = height * 0.44;
  const centerX = width * 0.5;

  const skyGrad = ctx.createRadialGradient(
    centerX,
    horizonY,
    20,
    centerX,
    horizonY,
    width * 0.68
  );
  const redShift = 0.14 + progress * 0.16;
  skyGrad.addColorStop(0, `rgba(239, 68, 68, ${redShift.toFixed(3)})`);
  skyGrad.addColorStop(0.42, 'rgba(245, 158, 11, 0.08)');
  skyGrad.addColorStop(1, 'rgba(11, 15, 25, 0)');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  for (let y = 24; y < horizonY; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const laneOffsets = [-2.6, -1.7, -0.85, 0, 0.85, 1.7, 2.6];
  for (let i = 0; i < laneOffsets.length; i++) {
    const lane = laneOffsets[i];
    const isShoulder = Math.abs(lane) > 2;
    ctx.strokeStyle = isShoulder
      ? 'rgba(239, 68, 68, 0.35)'
      : lane === 0
      ? 'rgba(245, 158, 11, 0.45)'
      : 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = isShoulder ? 2 : 1.25;
    ctx.beginPath();
    ctx.moveTo(centerX + lane * 26, horizonY);
    ctx.lineTo(centerX + lane * (width * 0.26), height);
    ctx.stroke();
  }

  const travel = progress * 14 + timeSec * 0.45;
  const ribCount = 24;
  for (let i = 0; i < ribCount; i++) {
    const raw = (i / ribCount + (travel % 1) / ribCount) % 1;
    const depth = Math.pow(raw, 2.25);
    const y = horizonY + depth * (height - horizonY);
    const halfW = 68 + depth * (width * 0.68);
    ctx.strokeStyle = `rgba(100, 116, 139, ${(0.08 + depth * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1 + depth * 1.4;
    ctx.beginPath();
    ctx.moveTo(centerX - halfW, y);
    ctx.lineTo(centerX + halfW, y);
    ctx.stroke();
  }

  const pulses = [
    { lane: -0.95, depth: 0.32, color: '245, 158, 11' },
    { lane: 1.05, depth: 0.56, color: '239, 68, 68' },
    { lane: -0.3, depth: 0.78, color: '239, 68, 68' },
  ];
  for (let p = 0; p < pulses.length; p++) {
    const item = pulses[p];
    const pulseWave = (timeSec * 0.8 + p * 0.33 + progress * 2) % 1;
    const px = centerX + item.lane * (26 + item.depth * width * 0.22);
    const py = horizonY + item.depth * (height - horizonY);
    const radius = 8 + pulseWave * 42 * item.depth;

    ctx.strokeStyle = `rgba(${item.color}, ${((1 - pulseWave) * 0.75).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px, py, radius, radius * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = `rgba(${item.color}, 0.9)`;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export const ScrollHero: React.FC<ScrollHeroProps> = ({ kpis, onExploreClick }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const framesRef = useRef<Array<HTMLImageElement | null>>(
    new Array(TOTAL_FRAMES).fill(null)
  );
  const progressRef = useRef(0);
  const lastDrawnKeyRef = useRef<string>('');

  const [scrollProgress, setScrollProgress] = useState(0);
  const [framesAvailable, setFramesAvailable] = useState<boolean>(true);
  const [loadedCount, setLoadedCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let firstChecked = false;

    const loadSingleFrame = (idx: number): Promise<void> =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (!cancelled) {
            framesRef.current[idx] = img;
            setLoadedCount((c) => c + 1);
            if (!firstChecked && idx === 0) {
              firstChecked = true;
              setFramesAvailable(true);
            }
          }
          resolve();
        };
        img.onerror = () => {
          if (!cancelled && idx === 0 && !firstChecked) {
            firstChecked = true;
            setFramesAvailable(false);
          }
          resolve();
        };
        img.src = getFramePath(idx);
      });

    loadSingleFrame(0).then(async () => {
      if (cancelled || !framesRef.current[0]) return;
      const batchSize = 8;
      for (let start = 1; start < TOTAL_FRAMES; start += batchSize) {
        if (cancelled) break;
        const batch: Promise<void>[] = [];
        for (let i = start; i < Math.min(TOTAL_FRAMES, start + batchSize); i++) {
          batch.push(loadSingleFrame(i));
        }
        await Promise.all(batch);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let rafScroll = 0;

    const updateProgress = () => {
      rafScroll = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollableDistance = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = clamp(-rect.top / scrollableDistance, 0, 1);
      progressRef.current = raw;
      setScrollProgress(raw);
    };

    const onScrollOrResize = () => {
      if (!rafScroll) {
        rafScroll = requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      if (rafScroll) cancelAnimationFrame(rafScroll);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;

    const renderLoop = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = canvas.clientWidth || window.innerWidth;
        const cssH = canvas.clientHeight || window.innerHeight;
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          lastDrawnKeyRef.current = '';
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          const progress = progressRef.current;
          const frameIdx = Math.min(
            TOTAL_FRAMES - 1,
            Math.max(0, Math.round(progress * (TOTAL_FRAMES - 1)))
          );

          let img = framesRef.current[frameIdx];
          let resolvedIdx = frameIdx;
          if (!img && framesAvailable) {
            for (let j = frameIdx; j >= 0; j--) {
              if (framesRef.current[j]) {
                img = framesRef.current[j];
                resolvedIdx = j;
                break;
              }
            }
          }

          if (img && img.complete && img.naturalWidth > 0) {
            const drawKey = `img-${resolvedIdx}-${targetW}x${targetH}`;
            if (lastDrawnKeyRef.current !== drawKey) {
              ctx.save();
              ctx.fillStyle = '#0B0F19';
              ctx.fillRect(0, 0, targetW, targetH);

              const scale = Math.max(
                targetW / img.naturalWidth,
                targetH / img.naturalHeight
              );
              const drawW = img.naturalWidth * scale;
              const drawH = img.naturalHeight * scale;
              const offsetX = (targetW - drawW) / 2;
              const offsetY = (targetH - drawH) / 2;

              ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
              ctx.restore();
              lastDrawnKeyRef.current = drawKey;
            }
          } else {
            drawHighwayFallback(ctx, targetW, targetH, progress, nowMs / 1000);
          }
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [framesAvailable]);

  const card1Opacity = cardOpacity(scrollProgress, 0.2, 0.17);
  const card2Opacity = cardOpacity(scrollProgress, 0.55, 0.17);
  const card3Opacity =
    scrollProgress >= 0.85
      ? clamp((1 - scrollProgress) * 1.15 + 0.88, 0.92, 1)
      : cardOpacity(scrollProgress, 0.85, 0.17);

  const currentFrameNumber = Math.min(
    TOTAL_FRAMES,
    Math.max(1, Math.round(scrollProgress * (TOTAL_FRAMES - 1)) + 1)
  );

  return (
    <section
      id="section-overview"
      ref={sectionRef}
      aria-label="3D Road Safety Telemetry Hero"
      className="relative h-[350vh] w-full bg-[#0B0F19]"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0B0F19]">
        {/* scale-105 inside overflow-hidden cleanly crops out bottom-right corner icon */}
        <canvas
          ref={canvasRef}
          className="h-full w-full scale-105 transform object-cover will-change-transform"
        />

        {/* Atmospheric Obsidian Vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0F19]/80 via-[#0B0F19]/25 to-[#0B0F19]/95" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0F19]/80 via-transparent to-[#0B0F19]/50" />

        {/* Bottom-Left Telemetry Status Pill (kept clear of floating top Navbar) */}
        <div className="pointer-events-none absolute bottom-5 left-5 z-20 hidden items-center gap-3 rounded-full border border-slate-700/60 bg-[#0B0F19]/75 px-3.5 py-1.5 text-xs text-slate-300 backdrop-blur-md sm:flex">
          <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_10px_#EF4444]" />
          <span className="font-mono-num">
            {framesAvailable
              ? `FRAME ${String(currentFrameNumber).padStart(3, '0')} / ${TOTAL_FRAMES}`
              : 'LIDAR FALLBACK GRID'}
          </span>
          {framesAvailable && loadedCount < TOTAL_FRAMES && (
            <span className="text-amber-400">
              Buffering {Math.round((loadedCount / TOTAL_FRAMES) * 100)}%
            </span>
          )}
        </div>

        {/* Initial Hero Masthead */}
        <div
          className="pointer-events-none absolute inset-x-0 top-[18%] z-10 mx-auto max-w-5xl px-6 text-center transition-all duration-300"
          style={{
            opacity: clamp(1 - scrollProgress * 5.2, 0, 1),
            transform: `translateY(${(-scrollProgress * 60).toFixed(1)}px)`,
          }}
        >
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-red-400">
            Road Accident Intelligence &amp; Countermeasure Simulator
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            From Highway Blackspots to{' '}
            <span className="bg-gradient-to-r from-red-400 via-amber-300 to-slate-200 bg-clip-text text-transparent">
              Evidence-Backed Policy
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm text-slate-300 sm:text-base">
            Scroll to scrub the corridor telemetry sequence and inspect national baseline
            exposure, night &amp; monsoon severity spikes, and two-wheeler vulnerability.
          </p>
          <div className="pointer-events-auto mt-7 flex justify-center">
            <motion.button
              type="button"
              onClick={onExploreClick}
              whileHover={{ scale: 1.03, boxShadow: '0 0 24px rgba(239, 68, 68, 0.35)' }}
              whileTap={{ scale: 0.97 }}
              className="inline-flex items-center gap-2 rounded-full border border-slate-600/80 bg-slate-900/85 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-100 backdrop-blur-md transition hover:border-red-400/80 hover:bg-slate-800"
            >
              Jump to Live Dashboard
              <ArrowDown className="h-3.5 w-3.5 text-red-400" />
            </motion.button>
          </div>
        </div>

        {/* Callout Card 1 — 20%: National Baseline */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[17%] z-20 mx-auto max-w-xl px-6 transition-transform duration-150"
          style={{
            opacity: card1Opacity,
            transform: `translateY(${((0.2 - scrollProgress) * 90).toFixed(1)}px)`,
            visibility: card1Opacity > 0.02 ? 'visible' : 'hidden',
          }}
        >
          <div className="rounded-2xl border border-slate-700/70 bg-[#0B0F19]/85 p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
                <Activity className="h-4 w-4" />
                01 · National Baseline ({kpis.latestYear})
              </span>
              <span className="font-mono-num text-xs text-slate-400">20% Telemetry</span>
            </div>
            <div className="text-3xl font-bold text-white sm:text-4xl">
              <RollingNumber value={kpis.totalAccidents} /> Total Crashes
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Aggregated from MoRTH state records, with{' '}
              <span className="font-semibold text-amber-400">
                {kpis.highwaySharePct}%
              </span>{' '}
              concentrated on high-speed National &amp; State Highways and{' '}
              <span className="font-mono-num font-semibold text-red-400">
                {kpis.totalFatal.toLocaleString()}
              </span>{' '}
              annual fatalities.
            </p>
          </div>
        </div>

        {/* Callout Card 2 — 55%: Night & Monsoon Severity Spike */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[17%] z-20 mx-auto max-w-xl px-6 transition-transform duration-150"
          style={{
            opacity: card2Opacity,
            transform: `translateY(${((0.55 - scrollProgress) * 90).toFixed(1)}px)`,
            visibility: card2Opacity > 0.02 ? 'visible' : 'hidden',
          }}
        >
          <div className="rounded-2xl border border-red-500/40 bg-[#0B0F19]/88 p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-400">
                <CloudRainWind className="h-4 w-4" />
                02 · Night &amp; Monsoon Severity Spike
              </span>
              <span className="font-mono-num text-xs text-slate-400">55% Telemetry</span>
            </div>
            <div className="text-3xl font-bold text-red-400 sm:text-4xl">
              <RollingNumber value={kpis.nightMonsoonFatalSharePct} decimals={1} suffix="%" />{' '}
              Night/Weather Fatality Share
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Against a{' '}
              <span className="font-mono-num font-semibold text-amber-400">
                {kpis.fatalityRatePct}%
              </span>{' '}
              macro fatality rate, unlit corridors, monsoon skidding, and dense fog spike
              lethality sharply inside the{' '}
              <span className="font-mono-num font-semibold text-white">
                {kpis.peakRiskWindow}
              </span>{' '}
              risk window ({kpis.peakRiskSharePct}% of crashes).
            </p>
          </div>
        </div>

        {/* Callout Card 3 — 85%: Two-Wheeler Vulnerability + CTA */}
        <div
          className="pointer-events-auto absolute inset-x-0 bottom-[15%] z-20 mx-auto max-w-xl px-6 transition-transform duration-150"
          style={{
            opacity: card3Opacity,
            transform: `translateY(${((0.85 - scrollProgress) * 70).toFixed(1)}px)`,
            visibility: card3Opacity > 0.02 ? 'visible' : 'hidden',
          }}
        >
          <div className="rounded-2xl border border-slate-600/80 bg-[#0B0F19]/90 p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-400">
                <ShieldAlert className="h-4 w-4" />
                03 · Two-Wheeler Vulnerability
              </span>
              <span className="font-mono-num text-xs text-slate-400">85% Telemetry</span>
            </div>
            <div className="text-3xl font-bold text-white sm:text-4xl">
              <RollingNumber
                value={kpis.twoWheelerFatalSharePct}
                decimals={1}
                suffix="%"
                className="text-red-400"
              />{' '}
              of Fatalities
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Motorcyclists and vulnerable road users absorb the steepest fatal toll along
              mixed-traffic arterials—driven by helmet non-compliance and unprotected merges.
            </p>
            <div className="mt-5 flex items-center justify-between gap-4">
              <motion.button
                type="button"
                onClick={onExploreClick}
                whileHover={{
                  scale: 1.03,
                  boxShadow: '0 0 28px rgba(239, 68, 68, 0.55)',
                }}
                whileTap={{ scale: 0.97 }}
                className="inline-flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(239,68,68,0.4)] transition hover:bg-red-400"
              >
                Explore Live Dashboard ↓
              </motion.button>
              <span className="text-xs text-slate-400">Cross-filtered analytics below</span>
            </div>
          </div>
        </div>

        {/* Right-Side Scroll Progress Rail */}
        <div className="pointer-events-none absolute right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-center gap-2 sm:flex">
          <div className="h-36 w-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className="w-full rounded-full bg-gradient-to-b from-amber-400 to-red-500 transition-[height] duration-75"
              style={{ height: `${Math.round(scrollProgress * 100)}%` }}
            />
          </div>
          <span className="font-mono-num text-[10px] text-slate-400">
            {Math.round(scrollProgress * 100)}%
          </span>
        </div>
      </div>
    </section>
  );
};
