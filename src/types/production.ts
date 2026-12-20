export type UserRole = 'Administrator' | 'Production Operator' | 'Supervisor' | 'Read-only Reviewer';

export interface UserProfile {
  id: string; // Supabase auth.users UUID
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  employeeCode: string;
  active: boolean;
  preferences?: Partial<UserPreferences>;
}

export interface AppConfiguration {
  companyName: string;
  companyShortName: string;
  companyDivision: string;
  companyAddress: string;
  companyShortAddress: string;
  shifts: string[];
  productionLines: string[];
  requireBothPagesToPrintMaster: boolean;
  printFooterNote: string;
}

export type ThemeMode = 'light' | 'dark';

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
  description: string;
}

export interface UserPreferences {
  themeMode: ThemeMode;
  accentColor: string;
  defaultPageSize: 10 | 25 | 50 | 100;
  autoSaveDrafts: boolean;
  compactMatrixOnDesktop: boolean;
  defaultShift: string;
}

export type FormTypeId =
  | 'extruder-master-combined'
  | 'extruder-master-p1'
  | 'extruder-master-p2'
  | 'belling-machine-report'
  | 'daily-rejection-report';

export type RecordStatus = 'draft' | 'completed';

export type NavigationSection =
  | 'dashboard'
  | 'new-form'
  | 'saved-records'
  | 'search-records'
  | 'admin-panel'
  | 'settings'
  | 'profile';

/**
 * Form 1: Extruder Production Parameters - Master, Page 1 (Ex -1E00)
 */
export interface RawMaterialRow {
  rowId: string;
  materialName: string;
  rpm: string;
  ppDescription: string;
  extruderA: string;
  extruderB: string;
  extruderC: string;
  strips: string;
  notes: string;
}

export interface ExtruderPage1Data {
  pipeDescription: string;
  productionLineNo: string;
  pipeHeadDescription: string;
  lineRef: string;
  rawMaterials: RawMaterialRow[];
  haulOffSpeed: string; // m/min
  productMass: string; // gm/m
  lineCapacity: string; // Kg/hr
  remarks: string;
}

/**
 * Form 2: Extruder Production Parameters - Master, Page 2 (Ex -1E00)
 */
export interface ExtruderChannelPair {
  req: string;
  actual: string;
}

export interface Page2ParameterRowValues {
  extruderA: ExtruderChannelPair;
  extruderB: ExtruderChannelPair;
  extruderC: ExtruderChannelPair;
  greenExtruder: ExtruderChannelPair;
}

export interface ExtruderPage2Data {
  productionLineNo: string;
  pipeDescription: string;
  parameters: Record<string, Page2ParameterRowValues>;
  signature: string;
  signatureDate: string;
}

/**
 * Form 3: Daily Belling Machine Parameters Report (Ex 1-05)
 */
export interface BellingOvenRowValues {
  oven1: ExtruderChannelPair;
  oven2: ExtruderChannelPair;
  oven3: ExtruderChannelPair;
  oven4: ExtruderChannelPair;
}

export type MandrelSelection = '' | 'Single' | 'Double' | 'Triple';

export interface BellingMachineData {
  productDetails: string;
  heating: {
    top: BellingOvenRowValues;
    middle: BellingOvenRowValues;
    down: BellingOvenRowValues;
  };
  heatingTimeSec: string;
  delayBlowingL1Sec: string;
  delayBlowingL2Sec: string;
  delayBlowingL3Sec: string;
  blowingPressureBar: string;
  preBlowingPressureBar: string;
  mandrelSelection: MandrelSelection;
  mandrelDetails: string;
  blowingTimeSec: string;
  autoAdjustEntryBeltMm: string;
  autoAdjustCheckingPlateMm: string;
  autoAdjustMobilePlaneMm: string;
  signature: string;
  operatorName: string;
}

/**
 * Form 4: Daily Rejection Report (Ex 1-04)
 */
export interface RejectionRowEntry {
  srNo: number;
  rowId: string;
  rejectionDetails: string;
  weightKg: string;
  remark: string;
}

export interface DailyRejectionData {
  line: string;
  productDetails: string;
  totalProductionKg: string;
  rows: RejectionRowEntry[];
  totalRemark: string;
  operatorSignature: string;
  productionManagerSignature: string;
}

/**
 * Unified Front & Back Extruder Production Parameters - Master (Page 1 + Page 2)
 */
export interface ExtruderMasterCombinedData {
  page1: ExtruderPage1Data;
  page2: ExtruderPage2Data;
}

export type ProductionFormData =
  | ExtruderMasterCombinedData
  | ExtruderPage1Data
  | ExtruderPage2Data
  | BellingMachineData
  | DailyRejectionData;

/**
 * Metadata row linking a production record to an immutable PDF archived in
 * the private `production-pdfs` Supabase Storage bucket.
 */
export interface ArchivedPdfDocument {
  id: string;
  recordId: string;
  applicationCode: string;
  storageBucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  versionNo: number;
  clientRequestId: string;
  generatedByUserId: string;
  generatedByName: string;
  generatedAt: string;
}

export interface ApplicationRecord<T extends ProductionFormData = ProductionFormData> {
  dbId?: string; // Postgres UUID PK (present once persisted to Supabase)
  id: string; // Unique application code e.g. HUL-EXM-2026-0001
  formType: FormTypeId;
  formName: string;
  documentCode: string; // e.g. Ex -1E00
  applicationName: string;
  productionDate: string; // YYYY-MM-DD
  shift: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  createdByUserId: string;
  createdByName: string;
  createdByRole: UserRole;
  updatedByUserId?: string | null;
  status: RecordStatus;
  signature?: string;
  data: T;
  searchIndex: string;
  archivedDocuments?: ArchivedPdfDocument[];
}

export interface DraftRecoveryEntry {
  dbId?: string;
  key: string; // e.g. `${formType}:${recordDbId || 'new'}`
  formType: FormTypeId;
  recordDbId?: string;
  applicationName: string;
  productionDate: string;
  shift: string;
  savedAt: string;
  data: ProductionFormData;
}

export interface FormDefinitionMeta {
  id: FormTypeId;
  code: string;
  pageLabel: string;
  shortName: string;
  title: string;
  subject: string;
  version: string;
  lastUpdated: string;
  writtenBy: string;
  department: string;
  description: string;
  sectionCount: number;
  printOrientation: 'portrait' | 'landscape';
}

export interface TableFilterState {
  search: string;
  formType: FormTypeId | 'all';
  status: RecordStatus | 'all';
  dateFrom: string;
  dateTo: string;
  shift: string;
}

export type SortField =
  | 'id'
  | 'applicationName'
  | 'formName'
  | 'productionDate'
  | 'shift'
  | 'createdAt'
  | 'updatedAt'
  | 'createdByName'
  | 'status';

export type SortDirection = 'asc' | 'desc';
