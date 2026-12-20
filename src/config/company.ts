import { AccentPreset, UserPreferences } from '../types/production';

const BASE_URL = import.meta.env.BASE_URL || '/';

export const COMPANY_INFO = {
  name: 'Huliot Pipes And Fittings Pvt. Ltd.',
  shortName: 'Huliot India',
  division: 'Extrusion — Huliot Pipes & Fittings — India',
  website: 'https://huliot.in/index.html',
  address:
    '714, Huliot Pipes & Fittings Pvt Ltd, 715, Savli GIDC Rd, Manjusar, Alindra, Gujarat 391776, India',
  shortAddress: 'Savli GIDC, Manjusar, Alindra, Gujarat 391776, India',
  logoPath: `${BASE_URL}assets/huliot/huliot-logo.png`,
  faviconPath: `${BASE_URL}assets/huliot/favicon.png`,
  brandPrimaryHex: '#00a45a',
  brandDeepHex: '#005c32',
  brandLeafHex: '#5fd246',
};

export const SHIFT_OPTIONS = [
  'Shift 1 (Morning — 07:00–15:00)',
  'Shift 2 (Evening — 15:00–23:00)',
  'Shift 3 (Night — 23:00–07:00)',
  'General Shift (08:30–17:30)',
  'Day Shift (12 hr)',
  'Night Shift (12 hr)',
];

export const PRODUCTION_LINE_SUGGESTIONS = [
  'Line 01',
  'Line 02',
  'Line 03',
  'Line 04',
  'Line 05',
  'Line 06',
];

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'huliot-green',
    name: 'Huliot Green',
    hex: '#00a45a',
    description: 'Official Huliot India brand green',
  },
  {
    id: 'industrial-blue',
    name: 'Industrial Blue',
    hex: '#0284c7',
    description: 'Water supply & fluid systems blue',
  },
  {
    id: 'deep-teal',
    name: 'Deep Teal',
    hex: '#0d9488',
    description: 'Cool precision engineering teal',
  },
  {
    id: 'forest-emerald',
    name: 'Forest Emerald',
    hex: '#15803d',
    description: 'High-contrast deep manufacturing green',
  },
  {
    id: 'royal-indigo',
    name: 'Cobalt Indigo',
    hex: '#4f46e5',
    description: 'Technical instrumentation indigo',
  },
  {
    id: 'plum-purple',
    name: 'Engineering Plum',
    hex: '#7c3aed',
    description: 'Distinctive violet accent',
  },
  {
    id: 'safety-orange',
    name: 'Safety Orange',
    hex: '#ea580c',
    description: 'High-visibility plant floor orange',
  },
  {
    id: 'fire-red',
    name: 'Red Fire',
    hex: '#dc2626',
    description: 'Huliot Red Fire system crimson',
  },
];

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  themeMode: 'light',
  accentColor: COMPANY_INFO.brandPrimaryHex,
  defaultPageSize: 10,
  autoSaveDrafts: true,
  compactMatrixOnDesktop: false,
  defaultShift: SHIFT_OPTIONS[0],
};
