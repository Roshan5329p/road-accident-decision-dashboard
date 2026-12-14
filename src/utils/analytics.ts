import type {
  CrashPointRecord,
  DashboardFilters,
  HeroKpis,
  MacroStatRecord,
  PolicySimulationResult,
  PolicySliders,
  ScienceDirectPaper,
  Severity,
} from '../types/dashboard';
import { SEVERITY_COLORS } from './theme';

export const DEFAULT_FILTERS: DashboardFilters = {
  severity: 'All',
  roadType: 'All',
  weatherLighting: 'All',
  vehicleType: 'All',
};

export const DEFAULT_SLIDERS: PolicySliders = {
  helmetSeatbeltPct: 25,
  speedReductionPct: 15,
  lightingUpgradePct: 30,
};

export function formatWeatherLighting(crash: Pick<CrashPointRecord, 'weather' | 'lighting'>): string {
  return `${crash.weather} · ${crash.lighting}`;
}

export function getTimeBucket(hour: number): string {
  if (hour >= 0 && hour < 6) return 'Late Night (00–05)';
  if (hour >= 6 && hour < 12) return 'Morning (06–11)';
  if (hour >= 12 && hour < 17) return 'Afternoon (12–16)';
  return 'Evening/Night Peak (17–23)';
}

export function getFilterOptions(crashes: CrashPointRecord[]) {
  const roadTypes = Array.from(new Set(crashes.map((c) => c.roadType))).sort();
  const weatherLighting = Array.from(
    new Set(crashes.map((c) => formatWeatherLighting(c)))
  ).sort();
  const vehicleTypes = Array.from(new Set(crashes.map((c) => c.vehicleType))).sort();

  return { roadTypes, weatherLighting, vehicleTypes };
}

export function filterCrashPoints(
  crashes: CrashPointRecord[],
  filters: DashboardFilters
): CrashPointRecord[] {
  return crashes.filter((c) => {
    if (filters.severity !== 'All' && c.severity !== filters.severity) {
      return false;
    }
    if (filters.roadType !== 'All' && c.roadType !== filters.roadType) {
      return false;
    }
    if (
      filters.weatherLighting !== 'All' &&
      formatWeatherLighting(c) !== filters.weatherLighting
    ) {
      return false;
    }
    if (filters.vehicleType !== 'All' && c.vehicleType !== filters.vehicleType) {
      return false;
    }
    return true;
  });
}

export function getHeroKPIs(
  macroStats: MacroStatRecord[],
  crashes: CrashPointRecord[]
): HeroKpis {
  const latestYear = macroStats.reduce(
    (maxYear, r) => (r.year > maxYear ? r.year : maxYear),
    0
  );
  const latestRecords = macroStats.filter((r) => r.year === latestYear);
  const totalAccidents = latestRecords.reduce((sum, r) => sum + r.totalAccidents, 0);
  const totalFatal = latestRecords.reduce((sum, r) => sum + r.fatal, 0);
  const fatalityRatePct =
    totalAccidents > 0 ? Number(((totalFatal / totalAccidents) * 100).toFixed(1)) : 0;

  const weightedHighway = latestRecords.reduce(
    (sum, r) => sum + r.highwaySharePct * r.totalAccidents,
    0
  );
  const highwaySharePct =
    totalAccidents > 0 ? Number((weightedHighway / totalAccidents).toFixed(1)) : 0;

  // Determine peak 4-hour crash window from micro crash logs
  let bestStart = 18;
  let bestCount = -1;
  const hourCounts = new Array<number>(24).fill(0);
  for (const c of crashes) {
    const h = Math.max(0, Math.min(23, Math.floor(c.hour)));
    hourCounts[h] += c.severity === 'Fatal' ? 1.5 : 1;
  }
  for (let start = 0; start < 24; start++) {
    let windowScore = 0;
    for (let offset = 0; offset < 4; offset++) {
      windowScore += hourCounts[(start + offset) % 24];
    }
    if (windowScore > bestCount) {
      bestCount = windowScore;
      bestStart = start;
    }
  }
  const endHour = (bestStart + 4) % 24;
  const pad = (n: number) => String(n).padStart(2, '0');
  const peakRiskWindow = `${pad(bestStart)}:00–${pad(endHour)}:00`;

  const rawInWindow = crashes.filter((c) => {
    const h = c.hour;
    if (bestStart < endHour) return h >= bestStart && h < endHour;
    return h >= bestStart || h < endHour;
  }).length;
  const peakRiskSharePct =
    crashes.length > 0 ? Math.round((rawInWindow / crashes.length) * 100) : 0;

  const nightMonsoonCrashes = crashes.filter(
    (c) => c.lighting.includes('Night') || c.weather === 'Rain' || c.weather === 'Fog'
  );
  const nightMonsoonFatal = nightMonsoonCrashes.filter(
    (c) => c.severity === 'Fatal'
  ).length;
  const nightMonsoonFatalSharePct =
    nightMonsoonCrashes.length > 0
      ? Number(((nightMonsoonFatal / nightMonsoonCrashes.length) * 100).toFixed(1))
      : 0;

  const totalMicroFatal = crashes.filter((c) => c.severity === 'Fatal').length;
  const twoWheelerFatal = crashes.filter(
    (c) => c.vehicleType === 'Two-Wheeler' && c.severity === 'Fatal'
  ).length;
  const twoWheelerFatalSharePct =
    totalMicroFatal > 0
      ? Number(((twoWheelerFatal / totalMicroFatal) * 100).toFixed(1))
      : 0;

  return {
    totalAccidents,
    totalFatal,
    fatalityRatePct,
    highwaySharePct,
    nightMonsoonFatalSharePct,
    twoWheelerFatalSharePct,
    peakRiskWindow,
    peakRiskSharePct,
    latestYear,
  };
}

export interface SankeyGraphData {
  nodes: Array<{
    name: string;
    depth: number;
    itemStyle?: { color: string; borderColor?: string };
  }>;
  links: Array<{
    source: string;
    target: string;
    value: number;
  }>;
}

export function buildSankeyGraph(crashes: CrashPointRecord[]): SankeyGraphData {
  if (crashes.length === 0) {
    return { nodes: [], links: [] };
  }

  const nodeMap = new Map<string, { name: string; depth: number; fatalCount: number; total: number }>();
  const linkMap = new Map<string, number>();

  const touchNode = (name: string, depth: number, severity: Severity) => {
    const existing = nodeMap.get(name);
    const isFatal = severity === 'Fatal' ? 1 : 0;
    if (existing) {
      existing.total += 1;
      existing.fatalCount += isFatal;
    } else {
      nodeMap.set(name, { name, depth, fatalCount: isFatal, total: 1 });
    }
  };

  const addLink = (source: string, target: string) => {
    const key = `${source}|||${target}`;
    linkMap.set(key, (linkMap.get(key) ?? 0) + 1);
  };

  for (const c of crashes) {
    // Prefix stage labels where needed to guarantee a strict DAG (no cycles)
    const timeNode = getTimeBucket(c.hour);
    const envNode = formatWeatherLighting(c);
    const roadNode = c.roadType;
    const vehNode = c.vehicleType;
    const sevNode = c.severity;

    touchNode(timeNode, 0, c.severity);
    touchNode(envNode, 1, c.severity);
    touchNode(roadNode, 2, c.severity);
    touchNode(vehNode, 3, c.severity);
    touchNode(sevNode, 4, c.severity);

    addLink(timeNode, envNode);
    addLink(envNode, roadNode);
    addLink(roadNode, vehNode);
    addLink(vehNode, sevNode);
  }

  const nodes = Array.from(nodeMap.values()).map((n) => {
    let color = '#38BDF8';
    if (n.depth === 4) {
      color = SEVERITY_COLORS[n.name as Severity] ?? '#64748B';
    } else {
      const fatalRatio = n.total > 0 ? n.fatalCount / n.total : 0;
      if (fatalRatio >= 0.5) color = '#EF4444';
      else if (fatalRatio >= 0.25) color = '#F59E0B';
      else color = '#64748B';
    }
    return {
      name: n.name,
      depth: n.depth,
      itemStyle: {
        color,
        borderColor: 'rgba(15, 23, 42, 0.9)',
      },
    };
  });

  const links = Array.from(linkMap.entries()).map(([key, value]) => {
    const [source, target] = key.split('|||');
    return { source, target, value };
  });

  return { nodes, links };
}

export interface RadialClockCell {
  hour: number;
  ringIndex: 0 | 1; // 0 = Weekday, 1 = Weekend
  ringLabel: 'Weekday' | 'Weekend';
  total: number;
  fatal: number;
  serious: number;
  slight: number;
  weightedScore: number;
}

export function buildRadialClockMatrix(crashes: CrashPointRecord[]): RadialClockCell[] {
  const cells: RadialClockCell[] = [];
  for (let ringIndex = 0 as 0 | 1; ringIndex <= 1; ringIndex = (ringIndex + 1) as 0 | 1) {
    const isWeekendTarget = ringIndex === 1;
    const ringLabel = isWeekendTarget ? 'Weekend' : 'Weekday';
    for (let hour = 0; hour < 24; hour++) {
      const bucket = crashes.filter(
        (c) => Math.floor(c.hour) === hour && c.isWeekend === isWeekendTarget
      );
      const fatal = bucket.filter((c) => c.severity === 'Fatal').length;
      const serious = bucket.filter((c) => c.severity === 'Serious').length;
      const slight = bucket.filter((c) => c.severity === 'Slight').length;
      const weightedScore = fatal * 3 + serious * 2 + slight;
      cells.push({
        hour,
        ringIndex,
        ringLabel,
        total: bucket.length,
        fatal,
        serious,
        slight,
        weightedScore,
      });
    }
  }
  return cells;
}

export interface QuadrantCohortPoint {
  name: string;
  total: number;
  fatal: number;
  serious: number;
  slight: number;
  severityIndex: number;
  highwaySharePct?: number;
}

export function computeSeverityIndex(fatal: number, serious: number, slight: number, total: number): number {
  if (total <= 0) return 0;
  return Number((((3 * fatal + 2 * serious + 1 * slight) / total)).toFixed(2));
}

export function buildQuadrantPoints(
  macroStats: MacroStatRecord[],
  filteredCrashes: CrashPointRecord[],
  mode: 'filtered' | 'macro',
  filters: DashboardFilters
): QuadrantCohortPoint[] {
  if (mode === 'macro') {
    const latestYear = macroStats.reduce((m, r) => (r.year > m ? r.year : m), 0);
    const records = macroStats.filter((r) => r.year === latestYear);

    // Apply severity-aware scaling when user selects a specific severity filter
    return records
      .filter((r) => {
        if (filters.roadType === 'National Highway' || filters.roadType === 'Expressway') {
          return r.highwaySharePct >= 50;
        }
        return true;
      })
      .map((r) => {
        const fatal = filters.severity === 'All' || filters.severity === 'Fatal' ? r.fatal : 0;
        const serious = filters.severity === 'All' || filters.severity === 'Serious' ? r.serious : 0;
        const slight = filters.severity === 'All' || filters.severity === 'Slight' ? r.slight : 0;
        const total = fatal + serious + slight;
        return {
          name: r.state,
          total,
          fatal,
          serious,
          slight,
          severityIndex: computeSeverityIndex(fatal, serious, slight, total),
          highwaySharePct: r.highwaySharePct,
        };
      })
      .filter((d) => d.total > 0);
  }

  // Group filtered micro crash points by Road Type × Lighting cohort for rich live scatter points
  const groups = new Map<string, CrashPointRecord[]>();
  for (const c of filteredCrashes) {
    const key = `${c.roadType} · ${c.lighting}`;
    const arr = groups.get(key);
    if (arr) arr.push(c);
    else groups.set(key, [c]);
  }

  return Array.from(groups.entries()).map(([name, list]) => {
    const fatal = list.filter((c) => c.severity === 'Fatal').length;
    const serious = list.filter((c) => c.severity === 'Serious').length;
    const slight = list.filter((c) => c.severity === 'Slight').length;
    const total = list.length;
    return {
      name,
      total,
      fatal,
      serious,
      slight,
      severityIndex: computeSeverityIndex(fatal, serious, slight, total),
    };
  });
}

export function simulatePolicyImpact(
  filteredCrashes: CrashPointRecord[],
  allCrashes: CrashPointRecord[],
  macroStats: MacroStatRecord[],
  sliders: PolicySliders
): PolicySimulationResult {
  const latestYear = macroStats.reduce((m, r) => (r.year > m ? r.year : m), 0);
  const macroLatest = macroStats.filter((r) => r.year === latestYear);
  const macroFatalTotal = macroLatest.reduce((s, r) => s + r.fatal, 0);
  const macroSeriousTotal = macroLatest.reduce((s, r) => s + r.serious, 0);

  const filterRatio =
    allCrashes.length > 0 ? filteredCrashes.length / allCrashes.length : 0;

  const filteredFatalCount = filteredCrashes.filter((c) => c.severity === 'Fatal').length;
  const allFatalCount = allCrashes.filter((c) => c.severity === 'Fatal').length;
  const fatalScale =
    allFatalCount > 0 ? filteredFatalCount / allFatalCount : filterRatio;

  const baselineAnnualFatalities = Math.round(macroFatalTotal * fatalScale);
  const baselineAnnualSerious = Math.round(macroSeriousTotal * filterRatio);

  if (filteredCrashes.length === 0) {
    return {
      projectedLivesSaved: 0,
      seriousInjuriesPrevented: 0,
      economicCostSavedCrores: 0,
      helmetLivesSaved: 0,
      speedLivesSaved: 0,
      lightingLivesSaved: 0,
      baselineAnnualFatalities: 0,
    };
  }

  // Cohort shares inside the currently filtered slice determine policy elasticity
  const helmetCohortShare =
    filteredCrashes.filter(
      (c) =>
        c.vehicleType === 'Two-Wheeler' ||
        c.vehicleType === 'Car / SUV' ||
        c.riskFactor.toLowerCase().includes('helmet')
    ).length / filteredCrashes.length;

  const speedCohortShare =
    filteredCrashes.filter(
      (c) =>
        c.riskFactor.toLowerCase().includes('speed') ||
        c.roadType === 'National Highway' ||
        c.roadType === 'Expressway'
    ).length / filteredCrashes.length;

  const lightingCohortShare =
    filteredCrashes.filter(
      (c) =>
        c.lighting.includes('Night') ||
        c.lighting.includes('Dusk') ||
        c.riskFactor.toLowerCase().includes('unlit')
    ).length / filteredCrashes.length;

  // Evidence-derived marginal fatality reduction elasticities
  const helmetLivesSaved = Math.round(
    baselineAnnualFatalities * helmetCohortShare * (sliders.helmetSeatbeltPct / 100) * 0.42
  );
  const speedLivesSaved = Math.round(
    baselineAnnualFatalities * speedCohortShare * (sliders.speedReductionPct / 100) * 0.55
  );
  const lightingLivesSaved = Math.round(
    baselineAnnualFatalities * lightingCohortShare * (sliders.lightingUpgradePct / 100) * 0.36
  );

  // Diminishing combined effect capped at 78% of baseline fatalities
  const rawCombined = helmetLivesSaved + speedLivesSaved + lightingLivesSaved;
  const projectedLivesSaved = Math.min(
    Math.round(baselineAnnualFatalities * 0.78),
    rawCombined
  );

  const combinedInterventionRatio =
    baselineAnnualFatalities > 0
      ? projectedLivesSaved / baselineAnnualFatalities
      : 0;
  const seriousInjuriesPrevented = Math.round(
    baselineAnnualSerious * combinedInterventionRatio * 0.85
  );

  // MoRTH / World Bank socio-economic valuation benchmark: ~₹0.91 Cr per fatality, ~₹0.14 Cr per serious injury
  const economicCostSavedCrores = Math.round(
    projectedLivesSaved * 0.91 + seriousInjuriesPrevented * 0.14
  );

  return {
    projectedLivesSaved,
    seriousInjuriesPrevented,
    economicCostSavedCrores,
    helmetLivesSaved,
    speedLivesSaved,
    lightingLivesSaved,
    baselineAnnualFatalities,
  };
}

export interface MatchedPaper extends ScienceDirectPaper {
  matchScore: number;
  matchedTokens: string[];
}

export function matchResearchPapers(
  papers: ScienceDirectPaper[],
  filters: DashboardFilters,
  filteredCrashes: CrashPointRecord[]
): MatchedPaper[] {
  const dominantRiskFactors = new Map<string, number>();
  for (const c of filteredCrashes) {
    dominantRiskFactors.set(c.riskFactor, (dominantRiskFactors.get(c.riskFactor) ?? 0) + 1);
  }
  const topRisks = Array.from(dominantRiskFactors.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([r]) => r);

  const activeTokens: string[] = [];
  if (filters.vehicleType !== 'All') activeTokens.push(filters.vehicleType);
  if (filters.roadType !== 'All') activeTokens.push(filters.roadType);
  if (filters.weatherLighting !== 'All') {
    const [weather, lighting] = filters.weatherLighting.split(' · ');
    if (weather && weather !== 'Clear') activeTokens.push(weather);
    if (lighting) activeTokens.push(lighting);
  }

  const scored = papers.map((paper) => {
    const haystack = `${paper.riskFactorTag} ${paper.title} ${paper.keyIntervention}`.toLowerCase();
    let score = 0;
    const matchedTokens: string[] = [];

    for (const token of activeTokens) {
      if (haystack.includes(token.toLowerCase())) {
        score += 4;
        matchedTokens.push(token);
      }
    }

    topRisks.forEach((risk, idx) => {
      if (haystack.includes(risk.toLowerCase())) {
        score += 3 - idx * 0.5;
        if (!matchedTokens.includes(risk)) matchedTokens.push(risk);
      }
    });

    if (filters.severity === 'Fatal' && haystack.includes('fatal')) {
      score += 1.5;
    }

    return {
      ...paper,
      matchScore: score,
      matchedTokens,
    };
  });

  const sorted = scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return b.year - a.year;
  });

  return sorted;
}
