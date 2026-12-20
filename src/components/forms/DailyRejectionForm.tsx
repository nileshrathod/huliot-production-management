import React, { useMemo, useState } from 'react';
import { Calculator, Check, Plus, X } from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import { FORM_DEFINITIONS } from '../../forms/formRegistry';
import { ValidationErrors } from '../../forms/validation';
import { DailyRejectionData } from '../../types/production';
import { NumericInput } from '../common/NumericInput';

interface DailyRejectionFormProps {
  data: DailyRejectionData;
  productionDate: string;
  shift: string;
  errors: ValidationErrors;
  readOnly?: boolean;
  onChangeData: (next: DailyRejectionData) => void;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: string) => void;
}

interface RowCalcState {
  mode: 'add' | 'multiply';
  addValue: string;
  pieces: string;
  unitKg: string;
}

function parseNum(val: string): number {
  const n = parseFloat(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function formatKg(val: number): string {
  return Number.isInteger(val) ? val.toFixed(2) : val.toFixed(2);
}

export const DailyRejectionForm: React.FC<DailyRejectionFormProps> = ({
  data,
  productionDate,
  shift,
  errors,
  readOnly = false,
  onChangeData,
  onChangeDate,
  onChangeShift,
}) => {
  const { config } = useAppConfig();
  const meta = FORM_DEFINITIONS['daily-rejection-report'];
  const [openCalcRowId, setOpenCalcRowId] = useState<string | null>(null);
  const [calcState, setCalcState] = useState<RowCalcState>({
    mode: 'add',
    addValue: '',
    pieces: '',
    unitKg: '',
  });

  const updateField = <K extends keyof DailyRejectionData>(
    key: K,
    value: DailyRejectionData[K]
  ) => {
    onChangeData({ ...data, [key]: value });
  };

  const updateRow = (rowId: string, field: 'weightKg' | 'remark', value: string) => {
    const nextRows = data.rows.map((row) =>
      row.rowId === rowId ? { ...row, [field]: value } : row
    );
    onChangeData({ ...data, rows: nextRows });
  };

  // Live calculations across all 19 rows
  const totals = useMemo(() => {
    let totalWeightKg = 0;
    let activeCategories = 0;
    let topCategoryLabel = '—';
    let topCategoryKg = 0;

    for (const row of data.rows) {
      const w = parseNum(row.weightKg);
      if (w > 0) {
        totalWeightKg += w;
        activeCategories += 1;
        if (w > topCategoryKg) {
          topCategoryKg = w;
          topCategoryLabel = row.rejectionDetails;
        }
      }
    }

    const totalProd = parseNum(data.totalProductionKg);
    const overallRejectionPct =
      totalProd > 0 ? (totalWeightKg / totalProd) * 100 : null;

    return {
      totalWeightKg,
      activeCategories,
      topCategoryLabel,
      topCategoryKg,
      totalProd,
      overallRejectionPct,
    };
  }, [data.rows, data.totalProductionKg]);

  const openCalculatorForRow = (rowId: string) => {
    if (openCalcRowId === rowId) {
      setOpenCalcRowId(null);
      return;
    }
    setOpenCalcRowId(rowId);
    setCalcState({ mode: 'add', addValue: '', pieces: '', unitKg: '' });
  };

  const applyRowCalculator = (rowId: string, currentWeightStr: string) => {
    const current = parseNum(currentWeightStr);
    let computed: number | null = null;

    if (calcState.mode === 'add') {
      // Support either a single number or plus-separated weighings like "4.5 + 3.2 + 1.8"
      const parts = calcState.addValue
        .split('+')
        .map((s) => parseFloat(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0);
      if (parts.length > 0) {
        const added = parts.reduce((a, b) => a + b, 0);
        computed = current + added;
      }
    } else {
      const pcs = parseFloat(calcState.pieces);
      const uKg = parseFloat(calcState.unitKg);
      if (Number.isFinite(pcs) && Number.isFinite(uKg) && pcs >= 0 && uKg >= 0) {
        computed = current + pcs * uKg;
      }
    }

    if (computed !== null) {
      updateRow(rowId, 'weightKg', computed.toFixed(2));
      setCalcState({ mode: calcState.mode, addValue: '', pieces: '', unitKg: '' });
      setOpenCalcRowId(null);
    }
  };

  const renderCalculatorPopover = (rowId: string, currentWeightStr: string) => {
    if (openCalcRowId !== rowId || readOnly) return null;

    const current = parseNum(currentWeightStr);
    const previewAdd = calcState.addValue
      .split('+')
      .map((s) => parseFloat(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0)
      .reduce((a, b) => a + b, 0);
    const previewMul =
      Number.isFinite(parseFloat(calcState.pieces)) &&
      Number.isFinite(parseFloat(calcState.unitKg))
        ? Math.max(0, parseFloat(calcState.pieces)) * Math.max(0, parseFloat(calcState.unitKg))
        : 0;
    const delta = calcState.mode === 'add' ? previewAdd : previewMul;
    const newTotal = current + delta;

    return (
      <div className="mt-2 p-3 rounded-lg surface-subtle border border-accent space-y-2.5 text-left">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-md surface-card border border-theme">
            <button
              type="button"
              onClick={() => setCalcState((s) => ({ ...s, mode: 'add' }))}
              className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors ${
                calcState.mode === 'add' ? 'bg-accent' : 'ink-secondary'
              }`}
            >
              + Add Kg
            </button>
            <button
              type="button"
              onClick={() => setCalcState((s) => ({ ...s, mode: 'multiply' }))}
              className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors ${
                calcState.mode === 'multiply' ? 'bg-accent' : 'ink-secondary'
              }`}
            >
              Pcs × Kg
            </button>
          </div>
          <button
            type="button"
            aria-label="Close calculator"
            onClick={() => setOpenCalcRowId(null)}
            className="p-1 rounded ink-muted hover:ink-primary"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {calcState.mode === 'add' ? (
          <div>
            <label className="block text-[11px] ink-muted mb-1">
              Add weighing(s) in Kg (e.g., 4.5 or 4.5 + 3.2)
            </label>
            <input
              type="text"
              placeholder="e.g., 4.5 + 2.8"
              value={calcState.addValue}
              onChange={(e) => setCalcState((s) => ({ ...s, addValue: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyRowCalculator(rowId, currentWeightStr);
                }
              }}
              className="huliot-input w-full min-h-[34px] px-2.5 py-1 text-xs font-mono-num"
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] ink-muted mb-1">Pieces / Qty</label>
              <NumericInput
                placeholder="e.g., 5"
                value={calcState.pieces}
                onValueChange={(val) => setCalcState((s) => ({ ...s, pieces: val }))}
                className="huliot-input w-full min-h-[34px] px-2 py-1 text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] ink-muted mb-1">Kg per Piece</label>
              <NumericInput
                placeholder="e.g., 1.42"
                value={calcState.unitKg}
                onValueChange={(val) => setCalcState((s) => ({ ...s, unitKg: val }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyRowCalculator(rowId, currentWeightStr);
                  }
                }}
                className="huliot-input w-full min-h-[34px] px-2 py-1 text-xs font-mono-num"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
          <span className="font-mono-num ink-secondary">
            {current.toFixed(2)} + {delta.toFixed(2)} ={' '}
            <strong className="ink-primary">{newTotal.toFixed(2)} Kg</strong>
          </span>
          <button
            type="button"
            disabled={delta <= 0}
            onClick={() => applyRowCalculator(rowId, currentWeightStr)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-accent text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            <Check className="w-3 h-3" />
            Apply
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Official Document Control Header Block (Ex 1-04) */}
      <div className="surface-card border border-theme rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-theme text-sm">
          <div className="md:col-span-3 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Version</span>
            <span className="font-semibold font-mono-num">{meta.version}</span>
          </div>
          <div className="md:col-span-6 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Department</span>
            <span className="font-semibold">{meta.department}</span>
          </div>
          <div className="md:col-span-3 px-4 py-3">
            <span className="ink-muted text-xs block">Document Code</span>
            <span className="font-semibold font-mono-num">{meta.code}</span>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-theme text-sm">
          <div className="md:col-span-3 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Last Updated</span>
            <span className="font-medium font-mono-num">{meta.lastUpdated}</span>
          </div>
          <div className="md:col-span-5 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Subject</span>
            <span className="font-bold text-base">{meta.subject}</span>
          </div>
          <div className="md:col-span-4 px-4 py-3">
            <span className="ink-muted text-xs block">Written By</span>
            <span className="font-medium">{meta.writtenBy}</span>
          </div>
        </div>
        <div className="px-4 py-2.5 text-center text-sm font-semibold ink-primary surface-subtle">
          {config.companyName}
        </div>
      </div>

      {/* Section 1: Run Details & Optional Production Weight for % Calculation */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">1. Line &amp; Shift Details</h2>
          <p className="text-sm ink-muted mt-0.5">
            Identify the extrusion line, product details, date, and shift. Optionally enter Total
            Production Output (Kg) to calculate overall rejection rate (%).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label htmlFor="rej-line" className="block text-sm font-medium ink-primary mb-1.5">
              Line <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="rej-line"
              data-error-key="line"
              type="text"
              list="huliot-line-suggestions-rej"
              placeholder="e.g., Line 02"
              value={data.line}
              disabled={readOnly}
              onChange={(e) => updateField('line', e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base ${
                errors.line ? 'border-red-500' : ''
              }`}
            />
            <datalist id="huliot-line-suggestions-rej">
              {config.productionLines.map((line) => (
                <option key={line} value={line} />
              ))}
            </datalist>
            {errors.line && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.line}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="rej-product" className="block text-sm font-medium ink-primary mb-1.5">
              Product details <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="rej-product"
              data-error-key="productDetails"
              type="text"
              placeholder="e.g., UltraSilent PP 110mm × 3.4mm"
              value={data.productDetails}
              disabled={readOnly}
              onChange={(e) => updateField('productDetails', e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base ${
                errors.productDetails ? 'border-red-500' : ''
              }`}
            />
            {errors.productDetails && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.productDetails}</p>
            )}
          </div>

          <div>
            <label htmlFor="rej-date" className="block text-sm font-medium ink-primary mb-1.5">
              Date <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="rej-date"
              data-error-key="productionDate"
              type="date"
              value={productionDate}
              disabled={readOnly}
              onChange={(e) => onChangeDate(e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base font-mono-num ${
                errors.productionDate ? 'border-red-500' : ''
              }`}
            />
            {errors.productionDate && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.productionDate}</p>
            )}
          </div>

          <div>
            <label htmlFor="rej-shift" className="block text-sm font-medium ink-primary mb-1.5">
              Shift <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <select
              id="rej-shift"
              data-error-key="shift"
              value={shift}
              disabled={readOnly}
              onChange={(e) => onChangeShift(e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base ${
                errors.shift ? 'border-red-500' : ''
              }`}
            >
              <option value="">Select shift...</option>
              {config.shifts.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {errors.shift && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.shift}</p>
            )}
          </div>
        </div>

        {/* Optional Total Production Weight for % of Production Calculation */}
        <div className="pt-3 border-t border-theme flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs sm:text-sm ink-secondary">
            <strong className="ink-primary">Weight Calculator Summary:</strong> Enter each defect&apos;s
            weight in Kg below. The last column automatically calculates each item&apos;s share (%) and
            provides a built-in Kg adder / piece-weight calculator.
          </div>
          <div className="sm:w-64 shrink-0">
            <label
              htmlFor="rej-total-prod"
              className="block text-xs font-medium ink-muted mb-1"
            >
              Total Production Output (Kg) — Optional
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="rej-total-prod"
                data-error-key="totalProductionKg"
                placeholder="e.g., 1650"
                value={data.totalProductionKg}
                disabled={readOnly}
                onValueChange={(val) => updateField('totalProductionKg', val)}
                className={`huliot-input w-full min-h-[40px] pl-3 pr-12 py-1.5 text-sm font-mono-num ${
                  errors.totalProductionKg ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs ink-muted pointer-events-none">Kg</span>
            </div>
            {errors.totalProductionKg && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.totalProductionKg}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Live Weight Calculator KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card border border-theme rounded-xl p-4">
          <div className="text-xs font-medium ink-muted">Total Rejection Weight</div>
          <div className="text-2xl font-bold font-mono-num text-accent mt-1">
            {formatKg(totals.totalWeightKg)} Kg
          </div>
          <div className="text-xs ink-secondary mt-0.5 tabular-nums">
            Auto-summed from {totals.activeCategories} of 19 categories
          </div>
        </div>

        <div className="surface-card border border-theme rounded-xl p-4">
          <div className="text-xs font-medium ink-muted">Highest Rejection Cause</div>
          <div className="text-sm font-semibold ink-primary mt-1.5 truncate">
            {totals.topCategoryLabel}
          </div>
          <div className="text-xs font-mono-num ink-secondary mt-1">
            {totals.topCategoryKg > 0
              ? `${formatKg(totals.topCategoryKg)} Kg (${((totals.topCategoryKg / totals.totalWeightKg) * 100).toFixed(1)}%)`
              : 'No weight entered yet'}
          </div>
        </div>

        <div className="surface-card border border-theme rounded-xl p-4">
          <div className="text-xs font-medium ink-muted">Rejection % of Production</div>
          <div className="text-2xl font-bold font-mono-num ink-primary mt-1">
            {totals.overallRejectionPct !== null
              ? `${totals.overallRejectionPct.toFixed(2)}%`
              : '—'}
          </div>
          <div className="text-xs ink-secondary mt-0.5">
            {totals.totalProd > 0
              ? `Based on ${formatKg(totals.totalProd)} Kg output`
              : 'Enter Production Output Kg above'}
          </div>
        </div>

        <div className="surface-card border border-theme rounded-xl p-4">
          <div className="text-xs font-medium ink-muted">Cumulative Share Check</div>
          <div className="text-2xl font-bold font-mono-num ink-primary mt-1">
            {totals.totalWeightKg > 0 ? '100.0%' : '0.0%'}
          </div>
          <div className="text-xs ink-secondary mt-0.5">
            Live breakdown in last column
          </div>
        </div>
      </div>

      {/* Section 2: 19-Row Rejection Details Table with Last-Column Weight Calculator */}
      <section className="surface-card border border-theme rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-theme">
          <h2 className="text-lg font-semibold ink-primary">2. Daily Rejection Details &amp; Weight Calculator</h2>
          <p className="text-sm ink-muted mt-0.5">
            Enter Weight (Kg.) directly or click <strong className="ink-primary">Calc</strong> in the
            last column to add multiple weighings or multiply pieces × kg/piece.
          </p>
        </div>

        {/* Desktop Table (lg+) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="surface-subtle border-b border-theme text-xs ink-secondary">
                <th className="text-center font-semibold py-3 px-3 border-r border-theme w-16">
                  Sr. no
                </th>
                <th className="text-left font-semibold py-3 px-4 border-r border-theme w-[30%]">
                  Rejection details
                </th>
                <th className="text-left font-semibold py-3 px-3 border-r border-theme w-40">
                  Weight (Kg.)
                </th>
                <th className="text-left font-semibold py-3 px-3 border-r border-theme">
                  Remark
                </th>
                <th className="text-right font-semibold py-3 px-4 w-56">
                  Weight Calculator &amp; %
                </th>
              </tr>
            </thead>
            <tbody className="divide-y border-theme">
              {data.rows.map((row) => {
                const w = parseNum(row.weightKg);
                const sharePct =
                  totals.totalWeightKg > 0 ? (w / totals.totalWeightKg) * 100 : 0;
                const prodPct =
                  totals.totalProd > 0 ? (w / totals.totalProd) * 100 : null;
                const rowErr = errors[`rejection.${row.rowId}.weightKg`];

                return (
                  <tr
                    key={row.rowId}
                    className={`transition-colors ${
                      w > 0
                        ? 'bg-accent-soft/40 hover:bg-accent-soft/70'
                        : 'hover:bg-[var(--surface-hover)]/40'
                    }`}
                  >
                    <td className="py-2.5 px-3 text-center font-mono-num font-semibold ink-secondary border-r border-theme align-top pt-3.5">
                      {row.srNo}
                    </td>
                    <td className="py-2.5 px-4 font-medium ink-primary border-r border-theme align-top pt-3.5">
                      {row.rejectionDetails}
                    </td>
                    <td className="py-2 px-2.5 border-r border-theme align-top">
                      <div className="relative flex items-center">
                        <NumericInput
                          data-error-key={`rejection.${row.rowId}.weightKg`}
                          aria-label={`${row.rejectionDetails} Weight in Kg`}
                          placeholder="0.00"
                          value={row.weightKg}
                          disabled={readOnly}
                          onValueChange={(val) => updateRow(row.rowId, 'weightKg', val)}
                          className={`matrix-input pr-9 ${rowErr ? 'matrix-input-error' : ''}`}
                        />
                        <span className="absolute right-2.5 text-[11px] ink-muted pointer-events-none">
                          Kg
                        </span>
                      </div>
                      {rowErr && (
                        <span className="block text-[11px] text-red-600 dark:text-red-400 mt-1">
                          {rowErr}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 border-r border-theme align-top">
                      <input
                        type="text"
                        aria-label={`${row.rejectionDetails} Remark`}
                        placeholder="Optional remark"
                        value={row.remark}
                        disabled={readOnly}
                        onChange={(e) => updateRow(row.rowId, 'remark', e.target.value)}
                        className="huliot-input w-full min-h-[36px] px-2.5 py-1.5 text-sm"
                      />
                    </td>
                    <td className="py-2 px-3 align-top">
                      <div className="flex items-center justify-end gap-2.5 pt-1">
                        <div className="text-right leading-tight">
                          <div className="font-mono-num text-sm font-semibold ink-primary">
                            {w > 0 ? `${sharePct.toFixed(1)}%` : '0.0%'}
                          </div>
                          <div className="font-mono-num text-[11px] ink-muted">
                            {prodPct !== null
                              ? `${prodPct.toFixed(2)}% of output`
                              : w > 0
                                ? `${formatKg(w)} Kg`
                                : 'of total'}
                          </div>
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => openCalculatorForRow(row.rowId)}
                            title="Open weight calculator for this row"
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                              openCalcRowId === row.rowId
                                ? 'bg-accent border-accent'
                                : 'surface-card border-theme ink-primary hover:border-accent'
                            }`}
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            Calc
                          </button>
                        )}
                      </div>
                      {renderCalculatorPopover(row.rowId, row.weightKg)}
                    </td>
                  </tr>
                );
              })}

              {/* Auto-Calculated Total Row */}
              <tr className="surface-subtle border-t-2 border-theme font-semibold">
                <td colSpan={2} className="py-3.5 px-4 text-right text-base ink-primary border-r border-theme">
                  Total
                </td>
                <td className="py-3.5 px-3 border-r border-theme font-mono-num text-base text-accent">
                  {formatKg(totals.totalWeightKg)} Kg
                </td>
                <td className="py-2.5 px-2.5 border-r border-theme">
                  <input
                    type="text"
                    aria-label="Total Rejection Summary Remark"
                    placeholder="Overall shift rejection remark..."
                    value={data.totalRemark}
                    disabled={readOnly}
                    onChange={(e) => updateField('totalRemark', e.target.value)}
                    className="huliot-input w-full min-h-[38px] px-2.5 py-1.5 text-sm font-normal"
                  />
                </td>
                <td className="py-3.5 px-4 text-right font-mono-num">
                  <div className="text-base text-accent">
                    {totals.totalWeightKg > 0 ? '100.0%' : '0.0%'}
                  </div>
                  {totals.overallRejectionPct !== null && (
                    <div className="text-[11px] ink-secondary font-normal">
                      {totals.overallRejectionPct.toFixed(2)}% of output
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Touch-Friendly Cards (< lg) */}
        <div className="lg:hidden divide-y border-theme">
          {data.rows.map((row) => {
            const w = parseNum(row.weightKg);
            const sharePct =
              totals.totalWeightKg > 0 ? (w / totals.totalWeightKg) * 100 : 0;
            const rowErr = errors[`rejection.${row.rowId}.weightKg`];

            return (
              <div
                key={row.rowId}
                className={`p-4 space-y-3 ${w > 0 ? 'bg-accent-soft/35' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm sm:text-base ink-primary">
                    <span className="font-mono-num ink-muted mr-2">{row.srNo}.</span>
                    {row.rejectionDetails}
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <span className="text-sm font-bold text-accent">
                      {w > 0 ? `${sharePct.toFixed(1)}%` : '0.0%'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-medium ink-muted mb-1">Weight (Kg.)</label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 flex items-center">
                        <NumericInput
                          data-error-key={`rejection.${row.rowId}.weightKg`}
                          placeholder="0.00"
                          value={row.weightKg}
                          disabled={readOnly}
                          onValueChange={(val) => updateRow(row.rowId, 'weightKg', val)}
                          className={`huliot-input w-full min-h-[42px] pl-3 pr-10 py-2 text-base font-mono-num ${
                            rowErr ? 'border-red-500' : ''
                          }`}
                        />
                        <span className="absolute right-3 text-xs ink-muted pointer-events-none">
                          Kg
                        </span>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => openCalculatorForRow(row.rowId)}
                          className={`inline-flex items-center gap-1 px-3 min-h-[42px] rounded-lg text-xs font-semibold border whitespace-nowrap ${
                            openCalcRowId === row.rowId
                              ? 'bg-accent border-accent'
                              : 'surface-card border-theme ink-primary'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Calc
                        </button>
                      )}
                    </div>
                    {rowErr && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{rowErr}</p>
                    )}
                  </div>

                  <div className="sm:col-span-7">
                    <label className="block text-xs font-medium ink-muted mb-1">Remark</label>
                    <input
                      type="text"
                      placeholder="Optional remark"
                      value={row.remark}
                      disabled={readOnly}
                      onChange={(e) => updateRow(row.rowId, 'remark', e.target.value)}
                      className="huliot-input w-full min-h-[42px] px-3 py-2 text-base"
                    />
                  </div>
                </div>

                {renderCalculatorPopover(row.rowId, row.weightKg)}
              </div>
            );
          })}

          {/* Mobile Total Footer Card */}
          <div className="p-4 sm:p-5 surface-subtle space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-base font-bold ink-primary">Total Rejection Weight</span>
              <span className="text-xl font-bold font-mono-num text-accent">
                {formatKg(totals.totalWeightKg)} Kg
              </span>
            </div>
            <div>
              <label className="block text-xs font-medium ink-muted mb-1">Total Remark</label>
              <input
                type="text"
                placeholder="Overall shift rejection remark..."
                value={data.totalRemark}
                disabled={readOnly}
                onChange={(e) => updateField('totalRemark', e.target.value)}
                className="huliot-input w-full min-h-[42px] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Dual Sign-Off (Signature Operator & Signature Production manager) */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">3. Verification &amp; Signatures</h2>
          <p className="text-sm ink-muted mt-0.5">
            Sign-off by shift operator and production manager as required at the bottom of the
            Daily Rejection Report.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="rej-op-sig"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Signature — Operator <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="rej-op-sig"
              data-error-key="operatorSignature"
              type="text"
              placeholder="e.g., Hiren Kachhela"
              value={data.operatorSignature}
              disabled={readOnly}
              onChange={(e) => updateField('operatorSignature', e.target.value)}
              className={`huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base ${
                errors.operatorSignature ? 'border-red-500' : ''
              }`}
            />
            {errors.operatorSignature && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.operatorSignature}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="rej-mgr-sig"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Signature — Production manager
            </label>
            <input
              id="rej-mgr-sig"
              type="text"
              placeholder="Production Manager name"
              value={data.productionManagerSignature}
              disabled={readOnly}
              onChange={(e) => updateField('productionManagerSignature', e.target.value)}
              className="huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
