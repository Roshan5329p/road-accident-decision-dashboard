export type Severity = 'Fatal' | 'Serious' | 'Slight';

export interface MacroStatRecord {
  year: number;
  state: string;
  totalAccidents: number;
  fatal: number;
  serious: number;
  slight: number;
  highwaySharePct: number;
}

export interface CrashPointRecord {
  id: string;
  lat: number;
  lon: number;
  severity: Severity;
  hour: number; // 0-23
  isWeekend: boolean;
  weather: string;
  lighting: string;
  roadType: string;
  vehicleType: string;
  riskFactor: string;
}

export interface ScienceDirectPaper {
  id: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  riskFactorTag: string;
  keyIntervention: string;
  url: string;
}

export interface DashboardFilters {
  severity: 'All' | Severity;
  roadType: string;
  weatherLighting: string;
  vehicleType: string;
}

export interface PolicySliders {
  helmetSeatbeltPct: number; // 0 to 50
  speedReductionPct: number; // 0 to 40
  lightingUpgradePct: number; // 0 to 50
}

export interface HeroKpis {
  totalAccidents: number;
  totalFatal: number;
  fatalityRatePct: number;
  highwaySharePct: number;
  nightMonsoonFatalSharePct: number;
  twoWheelerFatalSharePct: number;
  peakRiskWindow: string;
  peakRiskSharePct: number;
  latestYear: number;
}

export interface PolicySimulationResult {
  projectedLivesSaved: number;
  seriousInjuriesPrevented: number;
  economicCostSavedCrores: number;
  helmetLivesSaved: number;
  speedLivesSaved: number;
  lightingLivesSaved: number;
  baselineAnnualFatalities: number;
}
