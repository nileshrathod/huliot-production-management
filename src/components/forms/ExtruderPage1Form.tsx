import React from 'react';
import { useAppConfig } from '../../context/AppConfigContext';
import { FORM_DEFINITIONS } from '../../forms/formRegistry';
import { ValidationErrors } from '../../forms/validation';
import { ExtruderPage1Data, RawMaterialRow } from '../../types/production';
import { NumericInput } from '../common/NumericInput';

interface ExtruderPage1FormProps {
  data: ExtruderPage1Data;
  productionDate: string;
  shift: string;
  errors: ValidationErrors;
  readOnly?: boolean;
  onChangeData: (next: ExtruderPage1Data) => void;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: string) => void;
}

const SECTIONS = [
  { id: 'p1-section-info', label: '1. Production Details' },
  { id: 'p1-section-materials', label: '2. Raw Materials' },
  { id: 'p1-section-line-params', label: '3. Line Parameters' },
  { id: 'p1-section-remarks', label: '4. Remarks' },
];

export const ExtruderPage1Form: React.FC<ExtruderPage1FormProps> = ({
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
  const meta = FORM_DEFINITIONS['extruder-master-p1'];

  const updateField = <K extends keyof ExtruderPage1Data>(
    key: K,
    value: ExtruderPage1Data[K]
  ) => {
    onChangeData({ ...data, [key]: value });
  };

  const updateMaterialCell = (
    rowId: string,
    field: keyof Omit<RawMaterialRow, 'rowId' | 'materialName'>,
    value: string
  ) => {
    const nextRows = data.rawMaterials.map((row) =>
      row.rowId === rowId ? { ...row, [field]: value } : row
    );
    onChangeData({ ...data, rawMaterials: nextRows });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Official Document Control Header Block */}
      <div className="surface-card border border-theme rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-theme text-sm">
          <div className="md:col-span-3 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Version</span>
            <span className="font-semibold font-mono-num">{meta.version}</span>
          </div>
          <div className="md:col-span-6 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Department</span>
            <span className="font-semibold">{config.companyDivision || meta.department}</span>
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
          <div className="md:col-span-9 px-4 py-3">
            <span className="ink-muted text-xs block">Subject</span>
            <span className="font-bold text-base">{meta.subject}</span>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 text-sm">
          <div className="md:col-span-3 px-4 py-3 border-b md:border-b-0 md:border-r border-theme">
            <span className="ink-muted text-xs block">Page</span>
            <span className="font-medium font-mono-num">{meta.pageLabel}</span>
          </div>
          <div className="md:col-span-9 px-4 py-3">
            <span className="ink-muted text-xs block">Written By</span>
            <span className="font-medium">{meta.writtenBy}</span>
          </div>
        </div>
      </div>

      {/* Quick Section Jump Navigation */}
      <nav
        aria-label="Form sections"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => scrollToSection(s.id)}
            className="px-3.5 py-2 text-sm font-medium rounded-lg surface-card border border-theme hover:border-accent ink-secondary hover:ink-primary transition-colors whitespace-nowrap shrink-0"
          >
            {s.label}
          </button>
        ))}
      </nav>

      {/* Section 1: Production Identification */}
      <section
        id="p1-section-info"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">1. Production &amp; Pipe Identification</h2>
          <p className="text-sm ink-muted mt-0.5">
            Enter the production date, shift, pipe specification, and extrusion line number. Fields
            marked with <span className="text-red-600 dark:text-red-400 font-semibold">*</span> are
            required to finalize the form.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {/* Date */}
          <div>
            <label htmlFor="p1-date" className="block text-sm font-medium ink-primary mb-1.5">
              Date <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p1-date"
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

          {/* Shift */}
          <div>
            <label htmlFor="p1-shift" className="block text-sm font-medium ink-primary mb-1.5">
              Shift <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <select
              id="p1-shift"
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

          {/* Production Line No. */}
          <div>
            <label htmlFor="p1-line-no" className="block text-sm font-medium ink-primary mb-1.5">
              Production Line No. <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p1-line-no"
              data-error-key="productionLineNo"
              type="text"
              list="huliot-line-suggestions"
              placeholder="e.g., Line 02"
              value={data.productionLineNo}
              disabled={readOnly}
              onChange={(e) => updateField('productionLineNo', e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base ${
                errors.productionLineNo ? 'border-red-500' : ''
              }`}
            />
            <datalist id="huliot-line-suggestions">
              {config.productionLines.map((line) => (
                <option key={line} value={line} />
              ))}
            </datalist>
            {errors.productionLineNo && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.productionLineNo}
              </p>
            )}
          </div>

          {/* Pipe Description */}
          <div className="sm:col-span-2">
            <label htmlFor="p1-pipe-desc" className="block text-sm font-medium ink-primary mb-1.5">
              Pipe Description <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p1-pipe-desc"
              data-error-key="pipeDescription"
              type="text"
              placeholder="e.g., UltraSilent PP 110mm × 3.4mm"
              value={data.pipeDescription}
              disabled={readOnly}
              onChange={(e) => updateField('pipeDescription', e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base ${
                errors.pipeDescription ? 'border-red-500' : ''
              }`}
            />
            {errors.pipeDescription && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.pipeDescription}
              </p>
            )}
          </div>

          {/* Pipe Head Description */}
          <div>
            <label htmlFor="p1-head-desc" className="block text-sm font-medium ink-primary mb-1.5">
              Pipe Head Description <span className="ink-muted text-xs font-normal">(Optional)</span>
            </label>
            <input
              id="p1-head-desc"
              type="text"
              placeholder="e.g., Spiral Die Head 110mm"
              value={data.pipeHeadDescription}
              disabled={readOnly}
              onChange={(e) => updateField('pipeHeadDescription', e.target.value)}
              className="huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base"
            />
          </div>
        </div>

        {/* Original Paper Form Note 1 + Line:- */}
        <div className="pt-3 border-t border-theme flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm ink-secondary">
            <span className="font-semibold ink-primary">1. Note = *</span> for the dimension 32 – 75
            is not required.
          </p>
          <div className="flex items-center gap-2.5 sm:w-72">
            <label
              htmlFor="p1-line-ref"
              className="text-sm font-semibold ink-primary whitespace-nowrap shrink-0"
            >
              Line:-
            </label>
            <input
              id="p1-line-ref"
              type="text"
              placeholder="Line reference / code"
              value={data.lineRef}
              disabled={readOnly}
              onChange={(e) => updateField('lineRef', e.target.value)}
              className="huliot-input w-full min-h-[40px] px-3 py-1.5 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Raw Materials */}
      <section
        id="p1-section-materials"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">2. Raw materials</h2>
          <p className="text-sm ink-muted mt-0.5">
            Record dosing RPM, PP description, extruder allocation (A, B, C), strip details, and
            batch notes for each raw material row.
          </p>
        </div>

        {/* Desktop Table View (>= lg) */}
        <div className="hidden lg:block overflow-x-auto -mx-2 px-2">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="surface-subtle border-y border-theme">
                <th className="text-left font-semibold ink-primary py-3 px-3 w-40">Material Name</th>
                <th className="text-left font-semibold ink-primary py-3 px-2 w-24">Rpm</th>
                <th className="text-left font-semibold ink-primary py-3 px-2 min-w-[180px]">
                  PP Description
                </th>
                <th className="text-left font-semibold ink-primary py-3 px-2 w-28">Extruder A</th>
                <th className="text-left font-semibold ink-primary py-3 px-2 w-28">Extruder B</th>
                <th className="text-left font-semibold ink-primary py-3 px-2 w-28">Extruder C</th>
                <th className="text-left font-semibold ink-primary py-3 px-2 w-28">Strips</th>
                <th className="text-left font-semibold ink-primary py-3 px-2 min-w-[160px]">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y border-theme">
              {data.rawMaterials.map((row) => {
                const rpmErr = errors[`rawMaterials.${row.rowId}.rpm`];
                return (
                  <tr key={row.rowId} className="hover:bg-[var(--surface-hover)]/40 transition-colors">
                    <td className="py-2.5 px-3 font-medium ink-primary align-top pt-3.5">
                      {row.materialName}
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <NumericInput
                        data-error-key={`rawMaterials.${row.rowId}.rpm`}
                        aria-label={`${row.materialName} Rpm`}
                        placeholder="0"
                        value={row.rpm}
                        disabled={readOnly}
                        onValueChange={(val) => updateMaterialCell(row.rowId, 'rpm', val)}
                        className={`matrix-input ${rpmErr ? 'matrix-input-error' : ''}`}
                      />
                      {rpmErr && (
                        <span className="block text-[11px] text-red-600 dark:text-red-400 mt-1">
                          {rpmErr}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <input
                        type="text"
                        aria-label={`${row.materialName} PP Description`}
                        placeholder="Grade / material"
                        value={row.ppDescription}
                        disabled={readOnly}
                        onChange={(e) =>
                          updateMaterialCell(row.rowId, 'ppDescription', e.target.value)
                        }
                        className="huliot-input w-full min-h-[36px] px-2.5 py-1.5 text-sm"
                      />
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <input
                        type="text"
                        aria-label={`${row.materialName} Extruder A`}
                        placeholder="-"
                        value={row.extruderA}
                        disabled={readOnly}
                        onChange={(e) => updateMaterialCell(row.rowId, 'extruderA', e.target.value)}
                        className="matrix-input"
                      />
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <input
                        type="text"
                        aria-label={`${row.materialName} Extruder B`}
                        placeholder="-"
                        value={row.extruderB}
                        disabled={readOnly}
                        onChange={(e) => updateMaterialCell(row.rowId, 'extruderB', e.target.value)}
                        className="matrix-input"
                      />
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <input
                        type="text"
                        aria-label={`${row.materialName} Extruder C`}
                        placeholder="-"
                        value={row.extruderC}
                        disabled={readOnly}
                        onChange={(e) => updateMaterialCell(row.rowId, 'extruderC', e.target.value)}
                        className="matrix-input"
                      />
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <input
                        type="text"
                        aria-label={`${row.materialName} Strips`}
                        placeholder="-"
                        value={row.strips}
                        disabled={readOnly}
                        onChange={(e) => updateMaterialCell(row.rowId, 'strips', e.target.value)}
                        className="huliot-input w-full min-h-[36px] px-2.5 py-1.5 text-sm"
                      />
                    </td>
                    <td className="py-2 px-1.5 align-top">
                      <input
                        type="text"
                        aria-label={`${row.materialName} Notes`}
                        placeholder="Optional notes"
                        value={row.notes}
                        disabled={readOnly}
                        onChange={(e) => updateMaterialCell(row.rowId, 'notes', e.target.value)}
                        className="huliot-input w-full min-h-[36px] px-2.5 py-1.5 text-sm"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Touch-Friendly Card Layout (< lg) */}
        <div className="lg:hidden divide-y border-theme -mx-5 sm:-mx-6">
          {data.rawMaterials.map((row) => {
            const rpmErr = errors[`rawMaterials.${row.rowId}.rpm`];
            return (
              <div key={row.rowId} className="px-5 sm:px-6 py-4 space-y-3">
                <div className="font-semibold text-base ink-primary">{row.materialName}</div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium ink-muted mb-1">Rpm</label>
                    <NumericInput
                      data-error-key={`rawMaterials.${row.rowId}.rpm`}
                      placeholder="0"
                      value={row.rpm}
                      disabled={readOnly}
                      onValueChange={(val) => updateMaterialCell(row.rowId, 'rpm', val)}
                      className={`huliot-input w-full min-h-[44px] px-3 py-2 text-base font-mono-num ${
                        rpmErr ? 'border-red-500' : ''
                      }`}
                    />
                    {rpmErr && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{rpmErr}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium ink-muted mb-1">
                      PP Description
                    </label>
                    <input
                      type="text"
                      placeholder="Grade / material description"
                      value={row.ppDescription}
                      disabled={readOnly}
                      onChange={(e) =>
                        updateMaterialCell(row.rowId, 'ppDescription', e.target.value)
                      }
                      className="huliot-input w-full min-h-[44px] px-3 py-2 text-base"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium ink-muted mb-1">Extruder A</label>
                    <input
                      type="text"
                      placeholder="-"
                      value={row.extruderA}
                      disabled={readOnly}
                      onChange={(e) => updateMaterialCell(row.rowId, 'extruderA', e.target.value)}
                      className="huliot-input w-full min-h-[44px] px-3 py-2 text-base font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium ink-muted mb-1">Extruder B</label>
                    <input
                      type="text"
                      placeholder="-"
                      value={row.extruderB}
                      disabled={readOnly}
                      onChange={(e) => updateMaterialCell(row.rowId, 'extruderB', e.target.value)}
                      className="huliot-input w-full min-h-[44px] px-3 py-2 text-base font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium ink-muted mb-1">Extruder C</label>
                    <input
                      type="text"
                      placeholder="-"
                      value={row.extruderC}
                      disabled={readOnly}
                      onChange={(e) => updateMaterialCell(row.rowId, 'extruderC', e.target.value)}
                      className="huliot-input w-full min-h-[44px] px-3 py-2 text-base font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium ink-muted mb-1">Strips</label>
                    <input
                      type="text"
                      placeholder="-"
                      value={row.strips}
                      disabled={readOnly}
                      onChange={(e) => updateMaterialCell(row.rowId, 'strips', e.target.value)}
                      className="huliot-input w-full min-h-[44px] px-3 py-2 text-base"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium ink-muted mb-1">Notes</label>
                  <input
                    type="text"
                    placeholder="Optional notes"
                    value={row.notes}
                    disabled={readOnly}
                    onChange={(e) => updateMaterialCell(row.rowId, 'notes', e.target.value)}
                    className="huliot-input w-full min-h-[44px] px-3 py-2 text-base"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Line Parameters */}
      <section
        id="p1-section-line-params"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">Line Parameters:-</h2>
          <p className="text-sm ink-muted mt-0.5">
            Enter actual numeric line readings. Decimal values are supported.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* 1. Haul-off speed (m/min) */}
          <div>
            <label
              htmlFor="p1-haul-off"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              1. Haul-off speed
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="p1-haul-off"
                data-error-key="haulOffSpeed"
                placeholder="e.g., 2.45"
                value={data.haulOffSpeed}
                disabled={readOnly}
                onValueChange={(val) => updateField('haulOffSpeed', val)}
                className={`huliot-input w-full min-h-[46px] pl-3.5 pr-20 py-2.5 text-base font-mono-num ${
                  errors.haulOffSpeed ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                m/min
              </span>
            </div>
            {errors.haulOffSpeed && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.haulOffSpeed}</p>
            )}
          </div>

          {/* 2. Product mass (gm/m) */}
          <div>
            <label
              htmlFor="p1-product-mass"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              2. Product mass
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="p1-product-mass"
                data-error-key="productMass"
                placeholder="e.g., 1420"
                value={data.productMass}
                disabled={readOnly}
                onValueChange={(val) => updateField('productMass', val)}
                className={`huliot-input w-full min-h-[46px] pl-3.5 pr-20 py-2.5 text-base font-mono-num ${
                  errors.productMass ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                gm/m
              </span>
            </div>
            {errors.productMass && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.productMass}</p>
            )}
          </div>

          {/* 3. Line Capacity (Kg/hr) */}
          <div>
            <label
              htmlFor="p1-line-capacity"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              3. Line Capacity
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="p1-line-capacity"
                data-error-key="lineCapacity"
                placeholder="e.g., 208.7"
                value={data.lineCapacity}
                disabled={readOnly}
                onValueChange={(val) => updateField('lineCapacity', val)}
                className={`huliot-input w-full min-h-[46px] pl-3.5 pr-20 py-2.5 text-base font-mono-num ${
                  errors.lineCapacity ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Kg/hr
              </span>
            </div>
            {errors.lineCapacity && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.lineCapacity}</p>
            )}
          </div>
        </div>
      </section>

      {/* Section 4: Remarks */}
      <section
        id="p1-section-remarks"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-3 scroll-mt-24"
      >
        <label htmlFor="p1-remarks" className="block text-lg font-semibold ink-primary">
          Remarks:-
        </label>
        <p className="text-sm ink-muted">
          Add any shift observations, changeover details, material lot references, or quality notes.
        </p>
        <textarea
          id="p1-remarks"
          rows={4}
          placeholder="Enter production remarks..."
          value={data.remarks}
          disabled={readOnly}
          onChange={(e) => updateField('remarks', e.target.value)}
          className="huliot-input w-full px-3.5 py-3 text-base leading-relaxed resize-y"
        />
      </section>
    </div>
  );
};
