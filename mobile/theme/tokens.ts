import { Platform } from 'react-native';

export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  bg: {
    primary: string;
    surface: string;
    elevated: string;
  };
  border: {
    subtle: string;
    control: string;
  };
  text: {
    primary: string;
    secondary: string;
    onAccent: string;
  };
  accent: {
    primary: string;
    primaryBg: string;
    primaryText: string;
    secondary: string;
    secondaryBtn: string;
    highlight: string;
    muted: string;
  };
  status: {
    successBg: string;
    successText: string;
    warningBg: string;
    warningText: string;
    dangerBg: string;
    dangerText: string;
  };
  hero: {
    sky: string;
    hillBack: string;
    hillMid: string;
    navy: string;
    orb: string;
  };
}

export const darkColors: ThemeColors = {
  bg: {
    primary: '#09090B',
    surface: '#121518',
    elevated: '#1A2226',
  },
  border: {
    subtle: '#243438',
    control: '#657E82',
  },
  text: {
    primary: '#F4F7F8',
    secondary: '#94A8AB',
    onAccent: '#09090B',
  },
  accent: {
    primary: '#F43F5E',
    primaryBg: '#3F1121',
    primaryText: '#FDA4AF',
    secondary: '#59BAB8',
    secondaryBtn: '#59BAB8',
    highlight: '#BFFCFA',
    muted: '#46807F',
  },
  status: {
    successBg: '#132E2E',
    successText: '#59BAB8',
    warningBg: '#3B2306',
    warningText: '#FBBF24',
    dangerBg: '#3F1121',
    dangerText: '#FB7185',
  },
  hero: {
    sky: '#141D22',
    hillBack: '#1E3136',
    hillMid: '#2D4D4E',
    navy: '#171D23',
    orb: '#BFFCFA',
  },
};

export const lightColors: ThemeColors = {
  bg: {
    primary: '#FDF8F6',
    surface: '#FFFFFF',
    elevated: '#F3ECE9',
  },
  border: {
    subtle: '#E5DCD8',
    control: '#64748B',
  },
  text: {
    primary: '#18202C',
    secondary: '#475569',
    onAccent: '#FFFFFF',
  },
  accent: {
    primary: '#E11D48',
    primaryBg: '#FCE4E8',
    primaryText: '#9F1239',
    secondary: '#0D9488',
    secondaryBtn: '#0F766E',
    highlight: '#14B8A6',
    muted: '#CCFBF1',
  },
  status: {
    successBg: '#D5F2F0',
    successText: '#0F766E',
    warningBg: '#FEF3C7',
    warningText: '#92400E',
    dangerBg: '#FCE4E8',
    dangerText: '#9F1239',
  },
  hero: {
    sky: '#F9DFDF',
    hillBack: '#9EC5C8',
    hillMid: '#F4978E',
    navy: '#1E293B',
    orb: '#FDE8D0',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 8,
  md: 10,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  displayMetric: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums' as const],
  },
  heading1: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600' as const,
  },
  heading2: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500' as const,
  },
  fontFamily: Platform.select({
    android: 'Roboto',
    ios: 'System',
    default: 'System',
  }),
};

export function formatRupiah(amount: number, signed = false): string {
  const abs = Math.round(Math.abs(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (!signed) return `Rp ${formatted}`;
  return amount < 0 ? `-Rp ${formatted}` : `+Rp ${formatted}`;
}
