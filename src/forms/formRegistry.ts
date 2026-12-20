import {
  BellingMachineData,
  BellingOvenRowValues,
  DailyRejectionData,
  ExtruderMasterCombinedData,
  ExtruderPage1Data,
  ExtruderPage2Data,
  FormDefinitionMeta,
  FormTypeId,
  Page2ParameterRowValues,
  ProductionFormData,
} from '../types/production';

/**
 * Extensible Form Registry
 * Additional production forms (Forms 3 & 4) can be added by appending entries here
 * and creating their corresponding renderer & print section.
 */
export const FORM_DEFINITIONS: Record<FormTypeId, FormDefinitionMeta> = {
  'extruder-master-combined': {
    id: 'extruder-master-combined',
    code: 'Ex -1E00',
    pageLabel: 'Front & Back (Pages 1 & 2)',
    shortName: 'Extruder Parameters — Master (Page 1 & 2)',
    title: 'Extruder Production Parameters - Master (Front & Back)',
    subject: 'Extruder Production Parameters - Master',
    version: '01',
    lastUpdated: '01.04.2026',
    writtenBy: 'Huliot Extrusion Dep. manager',
    department: 'Extrusion - Huliot Pipes & Fittings - India',
    description:
      'Unified front-and-back master sheet combining Page 1 (Raw Materials, Line Parameters & Remarks) and Page 2 (Heating Zones 1–9, Mold Head 1–13, Baths, Speed, Pipe Dimensions & Sign-Off). Both sides must be completed to print.',
    sectionCount: 2,
    printOrientation: 'portrait',
  },
  'extruder-master-p1': {
    id: 'extruder-master-p1',
    code: 'Ex -1E00',
    pageLabel: '1 of 2 Page',
    shortName: 'Extruder Parameters — Page 1 (Legacy)',
    title: 'Extruder Production Parameters - Master (Page 1)',
    subject: 'Extruder Production Parameters - Master',
    version: '01',
    lastUpdated: '01.04.2026',
    writtenBy: 'Huliot Extrusion Dep. manager',
    department: 'Extrusion - Huliot Pipes & Fittings - India',
    description:
      'Production run details, raw material formulation across Extruders A, B, C & Strips, line parameters, and remarks.',
    sectionCount: 4,
    printOrientation: 'portrait',
  },
  'extruder-master-p2': {
    id: 'extruder-master-p2',
    code: 'Ex -1E00',
    pageLabel: '2 of 2 Page',
    shortName: 'Extruder Parameters — Page 2 (Legacy)',
    title: 'Extruder Production Parameters - Master (Page 2)',
    subject: 'Extruder Production Parameters - Master',
    version: '01',
    lastUpdated: '01.04.2022',
    writtenBy: 'Huliot Extrusion Dep. manager',
    department: 'Extrusion - Huliot Pipes & Fittings - India',
    description:
      'Required & actual readings across Extruder A, B, C & Green Extruder: Heating Zones 1–9, Mold Head 1–13, Melt, Vacuum & Water Baths, Speed, Pipe Dimensions, Motor Load, and Sign-off.',
    sectionCount: 5,
    printOrientation: 'landscape',
  },
  'belling-machine-report': {
    id: 'belling-machine-report',
    code: 'Ex 1-05',
    pageLabel: 'Single Page',
    shortName: 'Daily Belling Machine Report',
    title: 'Daily Belling Machine Parameters Report',
    subject: 'Daily Belling Machine Parameters Report',
    version: '01',
    lastUpdated: '21.05.2024',
    writtenBy: 'Huliot – Production Manager',
    department: 'Production - Extrusion - Huliot Pipes & Fittings',
    description:
      'Independent report covering Oven 1–4 heating temperatures (Top, Middle, Down), heating time, socket formation blowing delays & pressures, mandrel selection, machine position regulation, and operator sign-off.',
    sectionCount: 4,
    printOrientation: 'portrait',
  },
  'daily-rejection-report': {
    id: 'daily-rejection-report',
    code: 'Ex 1-04',
    pageLabel: 'Single Page',
    shortName: 'Daily Rejection Report',
    title: 'Daily Rejection Report',
    subject: 'Daily Rejection report',
    version: '00',
    lastUpdated: '01.04.2022',
    writtenBy: 'Huliot – Production Manager',
    department: 'Production - Extrusion',
    description:
      'Independent report tracking all 19 rejection categories with live last-column Weight (Kg.) calculator & share %, automatic total weight, remarks, and dual sign-off.',
    sectionCount: 3,
    printOrientation: 'portrait',
  },
};

/**
 * Primary active forms shown in Dashboard & New Production Form selector:
 * 1. Combined Front & Back Extruder Production Parameters - Master (Page 1 + Page 2)
 * 2. Daily Belling Machine Parameters Report (Independent)
 * 3. Daily Rejection Report (Independent)
 */
export const FORM_LIST: FormDefinitionMeta[] = [
  FORM_DEFINITIONS['extruder-master-combined'],
  FORM_DEFINITIONS['belling-machine-report'],
  FORM_DEFINITIONS['daily-rejection-report'],
];

export const ALL_FORM_DEFINITIONS_LIST: FormDefinitionMeta[] = Object.values(FORM_DEFINITIONS);

/**
 * Exact 7 Raw Material Rows from Form 1 (Page 1)
 */
export const PAGE1_RAW_MATERIAL_LABELS = [
  { rowId: 'material-1', label: 'Material no 1' },
  { rowId: 'material-2', label: 'Material no 2' },
  { rowId: 'material-3', label: 'Material no 3' },
  { rowId: 'compound', label: 'Compound' },
  { rowId: 'color', label: 'Color' },
  { rowId: 'blowing-agent', label: 'Blowing Agent' },
  { rowId: 'absorbs-moisture', label: 'Absorbs moisture' },
] as const;

export interface Page2ParameterDef {
  id: string;
  label: string;
  unitHint: string;
  allowNegative?: boolean;
  optionalForSmallDim?: boolean;
  isTemperature?: boolean;
}

export interface Page2ParameterGroup {
  id: string;
  title: string;
  subtitle: string;
  reqColumnLabel: string;
  actualColumnLabel: string;
  rows: Page2ParameterDef[];
}

/**
 * Exact 37 Parameter Rows from Form 2 (Page 2), organized into 4 logical sections
 * while preserving original exact labels, units, and order.
 */
export const PAGE2_PARAMETER_GROUPS: Page2ParameterGroup[] = [
  {
    id: 'barrel-zones',
    title: '1. Barrel Heating Zones (Ext) 1 – 9',
    subtitle: 'Enter Required and Actual temperatures (°C) for each extruder barrel zone.',
    reqColumnLabel: 'Req. Temp. C°',
    actualColumnLabel: 'Actual Temp C°',
    rows: Array.from({ length: 9 }, (_, i) => ({
      id: `ext-zone-${i + 1}`,
      label: `Heating Zone (Ext) ${i + 1}`,
      unitHint: '°C',
      isTemperature: true,
    })),
  },
  {
    id: 'mold-head-zones',
    title: '2. Mold Head Heating Zones 1 – 13',
    subtitle: 'Enter Required and Actual temperatures (°C) for Mold Head zones 1 through 13.',
    reqColumnLabel: 'Req. Temp. C°',
    actualColumnLabel: 'Actual Temp C°',
    rows: Array.from({ length: 13 }, (_, i) => ({
      id: `mold-head-${i + 1}`,
      label: `Heating Zone - mold head ${i + 1}`,
      unitHint: '°C',
      isTemperature: true,
    })),
  },
  {
    id: 'melt-and-baths',
    title: '3. Melt, Vacuum & Cooling Baths',
    subtitle:
      'Record melt pressure/temperature, vacuum bath, and water/pressure bath readings. Rows marked * are not required for dimensions 32 – 75 mm.',
    reqColumnLabel: 'Req. / Set',
    actualColumnLabel: 'Actual',
    rows: [
      {
        id: 'melt-pressure',
        label: 'Melt Pressure (bar)',
        unitHint: 'bar',
      },
      {
        id: 'melt-temperature',
        label: 'Melt Temperature (°C)',
        unitHint: '°C',
        isTemperature: true,
      },
      {
        id: 'vacuum-bath',
        label: 'Vacuum Bath (mm Hg) or (Bar) or (Mpa)',
        unitHint: 'mm Hg / Bar / Mpa',
        allowNegative: true,
      },
      {
        id: 'water-temp-bath-1',
        label: '*Water temperature bath-1 ( 20± 5 °C)',
        unitHint: '°C',
        optionalForSmallDim: true,
        isTemperature: true,
      },
      {
        id: 'pressure-temp-bath-1',
        label: '*Pressure Temperature bath - 1 ( 2.5 ± 0.5 bar)',
        unitHint: 'bar',
        optionalForSmallDim: true,
      },
      {
        id: 'water-temp-bath-2',
        label: 'Water temperature bath-2 ( 20± 5 °C)',
        unitHint: '°C',
        isTemperature: true,
      },
      {
        id: 'pressure-temp-bath-2',
        label: 'Pressure Temperature bath - 2 ( 2.5 ± 0.5 bar)',
        unitHint: 'bar',
      },
    ],
  },
  {
    id: 'speed-dimensions-motor',
    title: '4. Speed, Pipe Dimensions & Motor Output',
    subtitle:
      'Record extruder motor RPM, haul-off speed, weight per metre, output kg/hr, pipe outside diameter, wall thickness limits, and motor load (%).',
    reqColumnLabel: 'Req. / Target',
    actualColumnLabel: 'Actual',
    rows: [
      {
        id: 'extruder-motor-speed',
        label: 'Extruder Motor speed (RPM)',
        unitHint: 'RPM',
      },
      {
        id: 'haul-off-speed',
        label: 'Haul off speed (%) Or (m/min)',
        unitHint: '% or m/min',
      },
      {
        id: 'weight-of-pipe',
        label: 'Weight of pipe kg for 1 m',
        unitHint: 'kg/m',
      },
      {
        id: 'output-kg-hr',
        label: 'Output kg/hr',
        unitHint: 'kg/hr',
      },
      {
        id: 'outside-diameter-pipe',
        label: 'Outside Diameter Pipe (mm)',
        unitHint: 'mm',
      },
      {
        id: 'wall-thickness-min',
        label: 'Wall Thickness min.(mm)',
        unitHint: 'mm',
      },
      {
        id: 'wall-thickness-max',
        label: 'Wall Thickness max.(mm)',
        unitHint: 'mm',
      },
      {
        id: 'motor-load',
        label: 'Motor load (%)',
        unitHint: '%',
      },
    ],
  },
];

export const ALL_PAGE2_PARAMETER_ROWS: Page2ParameterDef[] = PAGE2_PARAMETER_GROUPS.flatMap(
  (g) => g.rows
);

export const EXTRUDER_CHANNELS = [
  { key: 'extruderA' as const, shortLabel: 'A', fullLabel: 'Extruder A' },
  { key: 'extruderB' as const, shortLabel: 'B', fullLabel: 'Extruder B' },
  { key: 'extruderC' as const, shortLabel: 'C', fullLabel: 'Extruder C' },
  { key: 'greenExtruder' as const, shortLabel: 'Green Extruder', fullLabel: 'Green Extruder' },
];

export function createEmptyPage1Data(): ExtruderPage1Data {
  return {
    pipeDescription: '',
    productionLineNo: '',
    pipeHeadDescription: '',
    lineRef: '',
    rawMaterials: PAGE1_RAW_MATERIAL_LABELS.map((item) => ({
      rowId: item.rowId,
      materialName: item.label,
      rpm: '',
      ppDescription: '',
      extruderA: '',
      extruderB: '',
      extruderC: '',
      strips: '',
      notes: '',
    })),
    haulOffSpeed: '',
    productMass: '',
    lineCapacity: '',
    remarks: '',
  };
}

export function createEmptyPage2Row(): Page2ParameterRowValues {
  return {
    extruderA: { req: '', actual: '' },
    extruderB: { req: '', actual: '' },
    extruderC: { req: '', actual: '' },
    greenExtruder: { req: '', actual: '' },
  };
}

export function createEmptyPage2Data(today?: string): ExtruderPage2Data {
  const parameters: Record<string, Page2ParameterRowValues> = {};
  for (const row of ALL_PAGE2_PARAMETER_ROWS) {
    parameters[row.id] = createEmptyPage2Row();
  }
  return {
    productionLineNo: '',
    pipeDescription: '',
    parameters,
    signature: '',
    signatureDate: today ?? new Date().toISOString().slice(0, 10),
  };
}

export function createEmptyMasterCombinedData(today?: string): ExtruderMasterCombinedData {
  return {
    page1: createEmptyPage1Data(),
    page2: createEmptyPage2Data(today),
  };
}

export function createBlankFormData(formType: FormTypeId): ProductionFormData {
  if (formType === 'extruder-master-combined') return createEmptyMasterCombinedData();
  if (formType === 'extruder-master-p1') return createEmptyPage1Data();
  if (formType === 'extruder-master-p2') return createEmptyPage2Data();
  if (formType === 'belling-machine-report') return createEmptyBellingData();
  return createEmptyRejectionData();
}

export const BELLING_OVEN_CHANNELS = [
  { key: 'oven1' as const, label: 'Oven 1' },
  { key: 'oven2' as const, label: 'Oven 2' },
  { key: 'oven3' as const, label: 'Oven 3' },
  { key: 'oven4' as const, label: 'Oven 4' },
];

export const BELLING_HEATING_ZONES = [
  { key: 'top' as const, label: 'Top' },
  { key: 'middle' as const, label: 'Middle' },
  { key: 'down' as const, label: 'Down' },
];

export function createEmptyBellingOvenRow(): BellingOvenRowValues {
  return {
    oven1: { req: '', actual: '' },
    oven2: { req: '', actual: '' },
    oven3: { req: '', actual: '' },
    oven4: { req: '', actual: '' },
  };
}

export function createEmptyBellingData(): BellingMachineData {
  return {
    productDetails: '',
    heating: {
      top: createEmptyBellingOvenRow(),
      middle: createEmptyBellingOvenRow(),
      down: createEmptyBellingOvenRow(),
    },
    heatingTimeSec: '',
    delayBlowingL1Sec: '',
    delayBlowingL2Sec: '',
    delayBlowingL3Sec: '',
    blowingPressureBar: '',
    preBlowingPressureBar: '',
    mandrelSelection: '',
    mandrelDetails: '',
    blowingTimeSec: '',
    autoAdjustEntryBeltMm: '',
    autoAdjustCheckingPlateMm: '',
    autoAdjustMobilePlaneMm: '',
    signature: '',
    operatorName: '',
  };
}

/**
 * Exact 19 Rejection Details rows from Form 4 (Ex 1-04)
 */
export const REJECTION_CATEGORY_ROWS = [
  { srNo: 1, rowId: 'lumps-start-stop', label: 'Lumps/Machine Start Up/ Machine Stop' },
  { srNo: 2, rowId: 'without-vaccum', label: 'Without Vaccum' },
  { srNo: 3, rowId: 'black-to-gray', label: 'Black to Gray' },
  { srNo: 4, rowId: 'gray-to-black', label: 'Gray to Black' },
  { srNo: 5, rowId: 'green-line-thin-thick', label: 'Green line thin/thick' },
  { srNo: 6, rowId: 'contamination', label: 'Contamination' },
  { srNo: 7, rowId: 'material-flow-variation', label: 'Material flow variation' },
  { srNo: 8, rowId: 'water-mark-dot-mark', label: 'Water mark/Dot Mark' },
  { srNo: 9, rowId: 'wrinkle', label: 'Wrinkle' },
  { srNo: 10, rowId: 'dimension-problem', label: 'Dimension problem' },
  { srNo: 11, rowId: 'power-failure-trip', label: 'Power Failure/ Power Trip/ Power Fluctuation' },
  { srNo: 12, rowId: 'cutting-dust', label: 'Cutting Dust' },
  { srNo: 13, rowId: 'conversion', label: 'Conversion' },
  { srNo: 14, rowId: 'belling-problem', label: 'Belling problem' },
  { srNo: 15, rowId: 'printing-problem', label: 'Printing problem' },
  { srNo: 16, rowId: 'maintenances', label: 'Maintenances' },
  { srNo: 17, rowId: 'roughness-scratch-line', label: 'Roughness / Scratch line' },
  { srNo: 18, rowId: 'fg-conversion', label: 'FG Conversion' },
  { srNo: 19, rowId: 'others', label: 'Others' },
] as const;

export function createEmptyRejectionData(): DailyRejectionData {
  return {
    line: '',
    productDetails: '',
    totalProductionKg: '',
    rows: REJECTION_CATEGORY_ROWS.map((item) => ({
      srNo: item.srNo,
      rowId: item.rowId,
      rejectionDetails: item.label,
      weightKg: '',
      remark: '',
    })),
    totalRemark: '',
    operatorSignature: '',
    productionManagerSignature: '',
  };
}

export function buildAutoApplicationName(
  formType: FormTypeId,
  data: ProductionFormData,
  productionDate: string
): string {
  const meta = FORM_DEFINITIONS[formType];
  if (formType === 'extruder-master-combined') {
    const d = data as ExtruderMasterCombinedData;
    const pipe = d.page1.pipeDescription.trim() || d.page2.pipeDescription.trim();
    const line = d.page1.productionLineNo.trim() || d.page2.productionLineNo.trim();
    const parts = [pipe, line].filter(Boolean);
    if (parts.length > 0) return `${parts.join(' — ')} (Master P1+P2)`;
  } else if (formType === 'extruder-master-p1') {
    const d = data as ExtruderPage1Data;
    const parts = [d.pipeDescription.trim(), d.productionLineNo.trim()].filter(Boolean);
    if (parts.length > 0) return `${parts.join(' — ')} (Page 1)`;
  } else if (formType === 'extruder-master-p2') {
    const d = data as ExtruderPage2Data;
    const parts = [d.pipeDescription.trim(), d.productionLineNo.trim()].filter(Boolean);
    if (parts.length > 0) return `${parts.join(' — ')} (Page 2)`;
  } else if (formType === 'belling-machine-report') {
    const d = data as BellingMachineData;
    if (d.productDetails.trim()) return `${d.productDetails.trim()} — Belling Report`;
  } else if (formType === 'daily-rejection-report') {
    const d = data as DailyRejectionData;
    const parts = [d.productDetails.trim(), d.line.trim()].filter(Boolean);
    if (parts.length > 0) return `${parts.join(' — ')} (Rejection Report)`;
  }
  return `${meta.shortName} — ${productionDate || 'Draft'}`;
}
