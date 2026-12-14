import type { Severity } from '../types/dashboard';

export const BG_OBSIDIAN = '#0B0F19';
export const SURFACE_CARD = '#111827';

export const SEVERITY_COLORS: Record<Severity, string> = {
  Fatal: '#EF4444',
  Serious: '#F59E0B',
  Slight: '#64748B',
};

export const SEVERITY_RGB: Record<Severity, [number, number, number]> = {
  Fatal: [239, 68, 68],
  Serious: [245, 158, 11],
  Slight: [100, 116, 139],
};

export const BASE_ECHARTS_TOOLTIP = {
  backgroundColor: 'rgba(11, 15, 25, 0.94)',
  borderColor: 'rgba(148, 163, 184, 0.25)',
  borderWidth: 1,
  textStyle: {
    color: '#F1F5F9',
    fontSize: 12,
    fontFamily: 'Inter, sans-serif',
  },
  extraCssText: 'backdrop-filter: blur(10px); border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,0.45);',
};
