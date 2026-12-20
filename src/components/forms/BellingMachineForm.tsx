import React from 'react';
import { AlertCircle } from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import {
  BELLING_HEATING_ZONES,
  BELLING_OVEN_CHANNELS,
  FORM_DEFINITIONS,
} from '../../forms/formRegistry';
import { ValidationErrors } from '../../forms/validation';
import { BellingMachineData, MandrelSelection } from '../../types/production';
import { NumericInput } from '../common/NumericInput';

interface BellingMachineFormProps {
  data: BellingMachineData;
  productionDate: string;
  shift: string;
  errors: ValidationErrors;
  readOnly?: boolean;
  onChangeData: (next: BellingMachineData) => void;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: string) => void;
}

const SECTIONS = [
  { id: 'belling-sec-info', label: '1. Product & Shift' },
  { id: 'belling-sec-heating', label: '2. Heating (Ovens 1–4)' },
  { id: 'belling-sec-socket', label: '3. Socket Formation' },
  { id: 'belling-sec-position', label: '4. Machine Position' },
  { id: 'belling-sec-signoff', label: '5. Sign-Off' },
];

const MANDREL_OPTIONS: MandrelSelection[] = ['Single', 'Double', 'Triple'];

export const BellingMachineForm: React.FC<BellingMachineFormProps> = ({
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
  const meta = FORM_DEFINITIONS['belling-machine-report'];

  const updateField = <K extends keyof BellingMachineData>(
    key: K,
    value: BellingMachineData[K]
  ) => {
    onChangeData({ ...data, [key]: value });
  };

  const updateOvenCell = (
    zone: 'top' | 'middle' | 'down',
    oven: 'oven1' | 'oven2' | 'oven3' | 'oven4',
    part: 'req' | 'actual',
    value: string
  ) => {
    onChangeData({
      ...data,
      heating: {
        ...data.heating,
        [zone]: {
          ...data.heating[zone],
          [oven]: {
            ...data.heating[zone][oven],
            [part]: value,
          },
        },
      },
    });
  };

  const isOutOfTolerance = (req: string, actual: string): boolean => {
    const r = parseFloat(req);
    const a = parseFloat(actual);
    if (Number.isNaN(r) || Number.isNaN(a)) return false;
    return Math.abs(a - r) > 10;
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleMatrixKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const delta = e.key === 'ArrowUp' ? -1 : 1;
      const target = document.getElementById(
        `belling-cell-${rowIdx + delta}-${colIdx}`
      ) as HTMLInputElement | null;
      if (target) {
        e.preventDefault();
        target.focus();
        target.select();
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Official Document Control Header Block (Ex 1-05) */}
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
        <div className="grid grid-cols-1 md:grid-cols-12 text-sm">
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
      </div>

      {/* Section Jump Bar */}
      <nav aria-label="Form sections" className="flex items-center gap-2 overflow-x-auto pb-1">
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

      {/* Section 1: Product Details, Date, Shift */}
      <section
        id="belling-sec-info"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">1. Product &amp; Shift Identification</h2>
          <p className="text-sm ink-muted mt-0.5">
            Enter product details, production date, and active shift for this belling run.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
          <div className="md:col-span-6">
            <label
              htmlFor="belling-product-details"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Product Details <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="belling-product-details"
              data-error-key="productDetails"
              type="text"
              placeholder="e.g., UltraSilent PP 110mm × 3.4mm Socket Pipe"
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

          <div className="md:col-span-3">
            <label htmlFor="belling-date" className="block text-sm font-medium ink-primary mb-1.5">
              Date <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="belling-date"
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

          <div className="md:col-span-3">
            <label htmlFor="belling-shift" className="block text-sm font-medium ink-primary mb-1.5">
              Shift <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <select
              id="belling-shift"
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
      </section>

      {/* Section 2: Heating Details (Oven 1–4 × Top/Middle/Down + Heating Time) */}
      <section
        id="belling-sec-heating"
        className="surface-card border border-theme rounded-xl overflow-hidden scroll-mt-24"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-theme flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold ink-primary">2. Heating — Heating details</h2>
            <p className="text-sm ink-muted mt-0.5">
              Enter Required and Actual temperatures (°C) across Oven 1 through Oven 4.
            </p>
          </div>
          <span className="text-xs font-semibold ink-secondary font-mono-num">
            Note:- Temperature Tolerance ± 10 C°
          </span>
        </div>

        {/* Desktop Matrix (lg+) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="surface-subtle border-b border-theme">
                <th
                  rowSpan={2}
                  className="text-left font-semibold ink-primary py-3 px-4 border-r border-theme w-44"
                >
                  Heating details
                </th>
                {BELLING_OVEN_CHANNELS.map((oven) => (
                  <th
                    key={oven.key}
                    colSpan={2}
                    className="text-center font-semibold ink-primary py-2.5 px-2 border-r last:border-r-0 border-theme"
                  >
                    {oven.label}
                  </th>
                ))}
              </tr>
              <tr className="surface-subtle border-b border-theme text-xs ink-secondary">
                {BELLING_OVEN_CHANNELS.map((oven) => (
                  <React.Fragment key={oven.key}>
                    <th className="py-2 px-2 font-medium text-center border-r border-theme">
                      Req. Temp. C°
                    </th>
                    <th className="py-2 px-2 font-medium text-center border-r last:border-r-0 border-theme">
                      Actual Temp C°
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y border-theme">
              {BELLING_HEATING_ZONES.map((zone, rowIdx) => (
                <tr key={zone.key} className="hover:bg-[var(--surface-hover)]/40 transition-colors">
                  <td className="py-3 px-4 font-semibold ink-primary border-r border-theme">
                    {zone.label}
                  </td>
                  {BELLING_OVEN_CHANNELS.map((oven, ovenIdx) => {
                    const pair = data.heating[zone.key][oven.key];
                    const reqErr = errors[`belling.${zone.key}.${oven.key}.req`];
                    const actErr = errors[`belling.${zone.key}.${oven.key}.actual`];
                    const outOfTol = isOutOfTolerance(pair.req, pair.actual);

                    return (
                      <React.Fragment key={oven.key}>
                        <td className="p-2 border-r border-theme align-top">
                          <NumericInput
                            id={`belling-cell-${rowIdx}-${ovenIdx * 2}`}
                            data-error-key={`belling.${zone.key}.${oven.key}.req`}
                            allowNegative
                            aria-label={`${zone.label} ${oven.label} Req Temp`}
                            placeholder="Req °C"
                            value={pair.req}
                            disabled={readOnly}
                            onKeyDown={(e) => handleMatrixKeyDown(e, rowIdx, ovenIdx * 2)}
                            onValueChange={(val) =>
                              updateOvenCell(zone.key, oven.key, 'req', val)
                            }
                            className={`matrix-input ${reqErr ? 'matrix-input-error' : ''}`}
                          />
                          {reqErr && (
                            <span className="block text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                              {reqErr}
                            </span>
                          )}
                        </td>
                        <td className="p-2 border-r last:border-r-0 border-theme align-top">
                          <NumericInput
                            id={`belling-cell-${rowIdx}-${ovenIdx * 2 + 1}`}
                            data-error-key={`belling.${zone.key}.${oven.key}.actual`}
                            allowNegative
                            aria-label={`${zone.label} ${oven.label} Actual Temp`}
                            placeholder="Act °C"
                            value={pair.actual}
                            disabled={readOnly}
                            onKeyDown={(e) => handleMatrixKeyDown(e, rowIdx, ovenIdx * 2 + 1)}
                            onValueChange={(val) =>
                              updateOvenCell(zone.key, oven.key, 'actual', val)
                            }
                            className={`matrix-input ${
                              actErr
                                ? 'matrix-input-error'
                                : outOfTol
                                  ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                                  : ''
                            }`}
                          />
                          {actErr ? (
                            <span className="block text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                              {actErr}
                            </span>
                          ) : outOfTol ? (
                            <span className="flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">
                              <AlertCircle className="w-3 h-3 shrink-0" />
                              &gt; ±10°C
                            </span>
                          ) : null}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Cards (< lg) */}
        <div className="lg:hidden divide-y border-theme">
          {BELLING_HEATING_ZONES.map((zone) => (
            <div key={zone.key} className="p-4 sm:p-5 space-y-3">
              <h3 className="text-base font-semibold ink-primary">{zone.label} Zone (°C)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {BELLING_OVEN_CHANNELS.map((oven) => {
                  const pair = data.heating[zone.key][oven.key];
                  const reqErr = errors[`belling.${zone.key}.${oven.key}.req`];
                  const actErr = errors[`belling.${zone.key}.${oven.key}.actual`];
                  const outOfTol = isOutOfTolerance(pair.req, pair.actual);
                  return (
                    <div
                      key={oven.key}
                      className="rounded-lg p-3 surface-subtle border border-theme space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold ink-secondary">{oven.label}</span>
                        {outOfTol && (
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Exceeds ±10 C°
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] ink-muted mb-1">Req. Temp. C°</label>
                          <NumericInput
                            data-error-key={`belling.${zone.key}.${oven.key}.req`}
                            allowNegative
                            placeholder="Req"
                            value={pair.req}
                            disabled={readOnly}
                            onValueChange={(val) =>
                              updateOvenCell(zone.key, oven.key, 'req', val)
                            }
                            className={`huliot-input w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono-num ${
                              reqErr ? 'border-red-500' : ''
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] ink-muted mb-1">Actual Temp C°</label>
                          <NumericInput
                            data-error-key={`belling.${zone.key}.${oven.key}.actual`}
                            allowNegative
                            placeholder="Actual"
                            value={pair.actual}
                            disabled={readOnly}
                            onValueChange={(val) =>
                              updateOvenCell(zone.key, oven.key, 'actual', val)
                            }
                            className={`huliot-input w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono-num ${
                              actErr ? 'border-red-500' : outOfTol ? 'border-amber-500' : ''
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Heating Time (Sec) */}
        <div className="px-5 sm:px-6 py-4 border-t border-theme surface-subtle/50">
          <div className="max-w-sm">
            <label
              htmlFor="belling-heating-time"
              className="block text-sm font-semibold ink-primary mb-1.5"
            >
              Heating Time (Sec)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-heating-time"
                data-error-key="heatingTimeSec"
                placeholder="e.g., 45"
                value={data.heatingTimeSec}
                disabled={readOnly}
                onValueChange={(val) => updateField('heatingTimeSec', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-16 py-2.5 text-base font-mono-num ${
                  errors.heatingTimeSec ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Sec
              </span>
            </div>
            {errors.heatingTimeSec && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.heatingTimeSec}</p>
            )}
          </div>
        </div>
      </section>

      {/* Section 3: Socket Formation Details */}
      <section
        id="belling-sec-socket"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">3. Socket Formation Details</h2>
          <p className="text-sm ink-muted mt-0.5">
            Enter blowing delays, blowing &amp; pre-blowing pressures, mandrel configuration, and
            blowing duration.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Delay Blowing L1 */}
          <div>
            <label htmlFor="belling-l1" className="block text-sm font-medium ink-primary mb-1.5">
              Delay Blowing L1 (Sec)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-l1"
                data-error-key="delayBlowingL1Sec"
                placeholder="0.0"
                value={data.delayBlowingL1Sec}
                disabled={readOnly}
                onValueChange={(val) => updateField('delayBlowingL1Sec', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.delayBlowingL1Sec ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Sec
              </span>
            </div>
            {errors.delayBlowingL1Sec && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.delayBlowingL1Sec}
              </p>
            )}
          </div>

          {/* Delay Blowing L2 */}
          <div>
            <label htmlFor="belling-l2" className="block text-sm font-medium ink-primary mb-1.5">
              Delay Blowing L2 (Sec)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-l2"
                data-error-key="delayBlowingL2Sec"
                placeholder="0.0"
                value={data.delayBlowingL2Sec}
                disabled={readOnly}
                onValueChange={(val) => updateField('delayBlowingL2Sec', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.delayBlowingL2Sec ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Sec
              </span>
            </div>
            {errors.delayBlowingL2Sec && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.delayBlowingL2Sec}
              </p>
            )}
          </div>

          {/* Delay Blowing L3 */}
          <div>
            <label htmlFor="belling-l3" className="block text-sm font-medium ink-primary mb-1.5">
              Delay Blowing L3 (Sec)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-l3"
                data-error-key="delayBlowingL3Sec"
                placeholder="0.0"
                value={data.delayBlowingL3Sec}
                disabled={readOnly}
                onValueChange={(val) => updateField('delayBlowingL3Sec', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.delayBlowingL3Sec ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Sec
              </span>
            </div>
            {errors.delayBlowingL3Sec && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.delayBlowingL3Sec}
              </p>
            )}
          </div>

          {/* Blowing Pressure (Bar) */}
          <div>
            <label
              htmlFor="belling-blow-pressure"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Blowing Pressure (Bar)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-blow-pressure"
                data-error-key="blowingPressureBar"
                placeholder="0.0"
                value={data.blowingPressureBar}
                disabled={readOnly}
                onValueChange={(val) => updateField('blowingPressureBar', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.blowingPressureBar ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Bar
              </span>
            </div>
            {errors.blowingPressureBar && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.blowingPressureBar}
              </p>
            )}
          </div>

          {/* Pre Blowing Pressure (Bar) */}
          <div>
            <label
              htmlFor="belling-pre-blow-pressure"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Pre Blowing Pressure (Bar)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-pre-blow-pressure"
                data-error-key="preBlowingPressureBar"
                placeholder="0.0"
                value={data.preBlowingPressureBar}
                disabled={readOnly}
                onValueChange={(val) => updateField('preBlowingPressureBar', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.preBlowingPressureBar ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                Bar
              </span>
            </div>
            {errors.preBlowingPressureBar && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.preBlowingPressureBar}
              </p>
            )}
          </div>

          {/* Blowing Time(sec) */}
          <div>
            <label
              htmlFor="belling-blow-time"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Blowing Time (sec)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-blow-time"
                data-error-key="blowingTimeSec"
                placeholder="0.0"
                value={data.blowingTimeSec}
                disabled={readOnly}
                onValueChange={(val) => updateField('blowingTimeSec', val)}
                className={`huliot-input w-full min-h-[44px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.blowingTimeSec ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                sec
              </span>
            </div>
            {errors.blowingTimeSec && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.blowingTimeSec}</p>
            )}
          </div>
        </div>

        {/* Running with Mandrel Selection */}
        <div className="pt-3 border-t border-theme grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-6">
            <span className="block text-sm font-medium ink-primary mb-2">
              Running with Mandrel Selection
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {MANDREL_OPTIONS.map((option) => {
                const active = data.mandrelSelection === option;
                return (
                  <button
                    key={option}
                    type="button"
                    disabled={readOnly}
                    aria-pressed={active}
                    onClick={() => updateField('mandrelSelection', active ? '' : option)}
                    className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-accent border-accent'
                        : 'surface-card border-theme ink-primary hover:border-accent'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6">
            <label
              htmlFor="belling-mandrel-details"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Mandrel Value / Note <span className="ink-muted text-xs font-normal">(Optional)</span>
            </label>
            <input
              id="belling-mandrel-details"
              type="text"
              placeholder="e.g., 110mm Mandrel Set #2"
              value={data.mandrelDetails}
              disabled={readOnly}
              onChange={(e) => updateField('mandrelDetails', e.target.value)}
              className="huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base"
            />
          </div>
        </div>
      </section>

      {/* Section 4: Machine Position Regulation */}
      <section
        id="belling-sec-position"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">4. Machine Position Regulation</h2>
          <p className="text-sm ink-muted mt-0.5">
            Record automatic position settings in millimetres (mm).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label
              htmlFor="belling-entry-belt"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Auto Adjust Entry Belt (mm)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-entry-belt"
                data-error-key="autoAdjustEntryBeltMm"
                placeholder="0.0"
                value={data.autoAdjustEntryBeltMm}
                disabled={readOnly}
                onValueChange={(val) => updateField('autoAdjustEntryBeltMm', val)}
                className={`huliot-input w-full min-h-[46px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.autoAdjustEntryBeltMm ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                mm
              </span>
            </div>
            {errors.autoAdjustEntryBeltMm && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.autoAdjustEntryBeltMm}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="belling-checking-plate"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Auto Adjust Checking Plate (mm)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-checking-plate"
                data-error-key="autoAdjustCheckingPlateMm"
                placeholder="0.0"
                value={data.autoAdjustCheckingPlateMm}
                disabled={readOnly}
                onValueChange={(val) => updateField('autoAdjustCheckingPlateMm', val)}
                className={`huliot-input w-full min-h-[46px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.autoAdjustCheckingPlateMm ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                mm
              </span>
            </div>
            {errors.autoAdjustCheckingPlateMm && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.autoAdjustCheckingPlateMm}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="belling-mobile-plane"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Auto Adjust Mobile Plane (mm)
            </label>
            <div className="relative flex items-center">
              <NumericInput
                id="belling-mobile-plane"
                data-error-key="autoAdjustMobilePlaneMm"
                placeholder="0.0"
                value={data.autoAdjustMobilePlaneMm}
                disabled={readOnly}
                onValueChange={(val) => updateField('autoAdjustMobilePlaneMm', val)}
                className={`huliot-input w-full min-h-[46px] pl-3.5 pr-14 py-2.5 text-base font-mono-num ${
                  errors.autoAdjustMobilePlaneMm ? 'border-red-500' : ''
                }`}
              />
              <span className="absolute right-3 text-xs font-medium ink-muted pointer-events-none">
                mm
              </span>
            </div>
            {errors.autoAdjustMobilePlaneMm && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.autoAdjustMobilePlaneMm}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Section 5: Operator Sign-Off & Tolerance Note */}
      <section
        id="belling-sec-signoff"
        className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">5. Signature &amp; Operator Name</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="belling-operator-name"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Operator Name <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="belling-operator-name"
              data-error-key="operatorName"
              type="text"
              placeholder="e.g., Hiren Kachhela"
              value={data.operatorName}
              disabled={readOnly}
              onChange={(e) => updateField('operatorName', e.target.value)}
              className={`huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base ${
                errors.operatorName ? 'border-red-500' : ''
              }`}
            />
            {errors.operatorName && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.operatorName}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="belling-signature"
              className="block text-sm font-medium ink-primary mb-1.5"
            >
              Signature
            </label>
            <input
              id="belling-signature"
              type="text"
              placeholder="Signed initials or full name"
              value={data.signature}
              disabled={readOnly}
              onChange={(e) => updateField('signature', e.target.value)}
              className="huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-theme text-center text-sm sm:text-base font-semibold ink-primary">
          Note:- Temperature Tolerance ± 10 C°
        </div>
      </section>
    </div>
  );
};
