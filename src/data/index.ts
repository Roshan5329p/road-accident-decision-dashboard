import type {
  CrashPointRecord,
  MacroStatRecord,
  ScienceDirectPaper,
} from '../types/dashboard';

// REPLACE WITH REAL ETL DATA:
// Overwrite ./macroStats.json with your Python ETL output from MoRTH / data.gov.in
import rawMacroStats from './macroStats.json';

// REPLACE WITH REAL ETL DATA:
// Overwrite ./crashPoints.json with your Python ETL output from UK STATS19 / NYC Open Data / Incident Logs
import rawCrashPoints from './crashPoints.json';

// REPLACE WITH REAL ETL DATA:
// Overwrite ./scienceDirectPapers.json with your Python ETL output from the ScienceDirect API
import rawScienceDirectPapers from './scienceDirectPapers.json';

export const macroStatsData: MacroStatRecord[] = rawMacroStats as MacroStatRecord[];
export const crashPointsData: CrashPointRecord[] = rawCrashPoints as CrashPointRecord[];
export const scienceDirectPapersData: ScienceDirectPaper[] =
  rawScienceDirectPapers as ScienceDirectPaper[];
