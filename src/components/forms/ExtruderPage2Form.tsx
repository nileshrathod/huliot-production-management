import React, { useEffect, useState } from 'react';
import { LayoutGrid, Table as TableIcon } from 'lucide-react';
import { useAppConfig } from '../../context/AppConfigContext';
import {
  EXTRUDER_CHANNELS,
  FORM_DEFINITIONS,
  PAGE2_PARAMETER_GROUPS,
  createEmptyPage2Row,
} from '../../forms/formRegistry';
import { ValidationErrors } from '../../forms/validation';
import { ExtruderPage2Data } from '../../types/production';
import { NumericInput } from '../common/NumericInput';

interface ExtruderPage2FormProps {
  data: ExtruderPage2Data;
  productionDate: string;
  shift: string;
  errors: ValidationErrors;
  readOnly?: boolean;
  forceShowAllGroupsToken?: number;
  onChangeData: (next: ExtruderPage2Data) => void;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: string) => void;
}

export const ExtruderPage2Form: React.FC<ExtruderPage2FormProps> = ({
  data,
  productionDate,
  shift,
  errors,
  readOnly = false,
  forceShowAllGroupsToken = 0,
  onChangeData,
  onChangeDate,
  onChangeShift,
}) => {
  const { config } = useAppConfig();
  const meta = FORM_DEFINITIONS['extruder-master-p2'];
  const [desktopLayout, setDesktopLayout] = useState<'table' | 'cards'>('table');
  const [activeGroupId, setActiveGroupId] = useState<string>('all');

  useEffect(() => {
    if (forceShowAllGroupsToken > 0) {
      setActiveGroupId('all');
    }
  }, [forceShowAllGroupsToken]);

  const updateMetaField = <K extends 'productionLineNo' | 'pipeDescription' | 'signature' | 'signatureDate'>(
    key: K,
    value: string
  ) => {
    onChangeData({ ...data, [key]: value });
  };

  const updateParamCell = (
    rowId: string,
    channel: 'extruderA' | 'extruderB' | 'extruderC' | 'greenExtruder',
    part: 'req' | 'actual',
    value: string
  ) => {
    const existingRow = data.parameters[rowId] ?? createEmptyPage2Row();
    const nextRow = {
      ...existingRow,
      [channel]: {
        ...existingRow[channel],
        [part]: value,
      },
    };
    onChangeData({
      ...data,
      parameters: {
        ...data.parameters,
        [rowId]: nextRow,
      },
    });
  };

  /**
   * Keyboard navigation inside desktop matrix (Enter moves down a row cleanly)
   */
  const handleMatrixKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    groupId: string,
    rowIndex: number,
    colIndex: number
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const delta = e.key === 'ArrowUp' ? -1 : 1;
      const targetId = `p2-cell-${groupId}-${rowIndex + delta}-${colIndex}`;
      const nextEl = document.getElementById(targetId) as HTMLInputElement | null;
      if (nextEl) {
        e.preventDefault();
        nextEl.focus();
        nextEl.select();
      }
    }
  };

  const visibleGroups =
    activeGroupId === 'all'
      ? PAGE2_PARAMETER_GROUPS
      : PAGE2_PARAMETER_GROUPS.filter((g) => g.id === activeGroupId);

  return (
    <div className="space-y-6">
      {/* Official Document Control Header Block (Page 2) */}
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

      {/* Record Identification Context for Page 2 */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-theme pb-3">
          <h2 className="text-lg font-semibold ink-primary">Production Run Details</h2>
          <p className="text-sm ink-muted mt-0.5">
            Identify the date, shift, line number, and pipe run so this Page 2 sheet can be searched
            and matched cleanly in Saved Applications.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="p2-date" className="block text-sm font-medium ink-primary mb-1.5">
              Production Date <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p2-date"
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
            <label htmlFor="p2-shift" className="block text-sm font-medium ink-primary mb-1.5">
              Shift <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <select
              id="p2-shift"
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

          <div>
            <label htmlFor="p2-line-no" className="block text-sm font-medium ink-primary mb-1.5">
              Production Line No. <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p2-line-no"
              data-error-key="productionLineNo"
              type="text"
              list="huliot-line-suggestions-p2"
              placeholder="e.g., Line 02"
              value={data.productionLineNo}
              disabled={readOnly}
              onChange={(e) => updateMetaField('productionLineNo', e.target.value)}
              className={`huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base ${
                errors.productionLineNo ? 'border-red-500' : ''
              }`}
            />
            <datalist id="huliot-line-suggestions-p2">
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

          <div>
            <label htmlFor="p2-pipe-desc" className="block text-sm font-medium ink-primary mb-1.5">
              Pipe Description <span className="ink-muted text-xs font-normal">(Optional)</span>
            </label>
            <input
              id="p2-pipe-desc"
              type="text"
              placeholder="e.g., UltraSilent PP 110mm"
              value={data.pipeDescription}
              disabled={readOnly}
              onChange={(e) => updateMetaField('pipeDescription', e.target.value)}
              className="huliot-input w-full min-h-[44px] px-3.5 py-2.5 text-base"
            />
          </div>
        </div>
      </section>

      {/* Section Filter Tabs & Desktop View Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Parameter section filter"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGroupId === 'all'}
            onClick={() => setActiveGroupId('all')}
            className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeGroupId === 'all'
                ? 'bg-accent'
                : 'surface-card border border-theme ink-secondary hover:ink-primary'
            }`}
          >
            All Sections (37)
          </button>
          {PAGE2_PARAMETER_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={activeGroupId === g.id}
              onClick={() => setActiveGroupId(g.id)}
              className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeGroupId === g.id
                  ? 'bg-accent'
                  : 'surface-card border border-theme ink-secondary hover:ink-primary'
              }`}
            >
              {g.title.replace(/^\d+\.\s*/, '')} ({g.rows.length})
            </button>
          ))}
        </div>

        <div className="hidden xl:flex items-center gap-1 p-1 surface-subtle rounded-lg border border-theme shrink-0">
          <button
            type="button"
            onClick={() => setDesktopLayout('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              desktopLayout === 'table'
                ? 'surface-card ink-primary shadow-xs'
                : 'ink-secondary hover:ink-primary'
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            Sheet Matrix
          </button>
          <button
            type="button"
            onClick={() => setDesktopLayout('cards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              desktopLayout === 'cards'
                ? 'surface-card ink-primary shadow-xs'
                : 'ink-secondary hover:ink-primary'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Parameter Cards
          </button>
        </div>
      </div>

      {/* Parameter Groups */}
      {visibleGroups.map((group) => (
        <section
          key={group.id}
          className="surface-card border border-theme rounded-xl overflow-hidden"
        >
          <div className="px-5 sm:px-6 py-4 border-b border-theme">
            <h3 className="text-base sm:text-lg font-semibold ink-primary">{group.title}</h3>
            <p className="text-sm ink-muted mt-0.5">{group.subtitle}</p>
          </div>

          {/* Desktop Matrix Table (shown on xl+ when desktopLayout === 'table') */}
          <div className={desktopLayout === 'table' ? 'hidden xl:block overflow-x-auto' : 'hidden'}>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="surface-subtle border-b border-theme">
                  <th
                    rowSpan={2}
                    className="text-left font-semibold ink-primary py-3 px-4 border-r border-theme w-[270px] sticky left-0 surface-subtle z-10"
                  >
                    Production Parameter
                  </th>
                  {EXTRUDER_CHANNELS.map((ch) => (
                    <th
                      key={ch.key}
                      colSpan={2}
                      className={`text-center font-semibold py-2.5 px-2 border-r last:border-r-0 border-theme ${
                        ch.key === 'greenExtruder'
                          ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'ink-primary'
                      }`}
                    >
                      {ch.key === 'greenExtruder' ? 'Green Extruder' : `Extruder ${ch.shortLabel}`}
                    </th>
                  ))}
                </tr>
                <tr className="surface-subtle border-b border-theme text-xs ink-secondary">
                  {EXTRUDER_CHANNELS.map((ch) => (
                    <React.Fragment key={ch.key}>
                      <th className="py-2 px-2 font-medium text-center border-r border-theme">
                        {group.reqColumnLabel}
                      </th>
                      <th className="py-2 px-2 font-medium text-center border-r last:border-r-0 border-theme">
                        {group.actualColumnLabel}
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y border-theme">
                {group.rows.map((rowDef, rowIdx) => {
                  const rowVal = data.parameters[rowDef.id] ?? createEmptyPage2Row();
                  return (
                    <tr
                      key={rowDef.id}
                      className="hover:bg-[var(--surface-hover)]/45 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium ink-primary border-r border-theme sticky left-0 surface-card z-10">
                        <div>{rowDef.label}</div>
                        {rowDef.optionalForSmallDim && (
                          <span className="text-[11px] ink-muted">
                            Not required for dim. 32 – 75
                          </span>
                        )}
                      </td>
                      {EXTRUDER_CHANNELS.map((ch, chIdx) => {
                        const pair = rowVal[ch.key];
                        const reqErr = errors[`param.${rowDef.id}.${ch.key}.req`];
                        const actErr = errors[`param.${rowDef.id}.${ch.key}.actual`];
                        const reqCol = chIdx * 2;
                        const actCol = chIdx * 2 + 1;
                        const allowNeg = Boolean(rowDef.allowNegative || rowDef.isTemperature);

                        return (
                          <React.Fragment key={ch.key}>
                            <td className="p-1.5 border-r border-theme align-top">
                              <NumericInput
                                id={`p2-cell-${group.id}-${rowIdx}-${reqCol}`}
                                data-error-key={`param.${rowDef.id}.${ch.key}.req`}
                                allowNegative={allowNeg}
                                aria-label={`${rowDef.label} ${ch.fullLabel} Required`}
                                placeholder="Req"
                                value={pair.req}
                                disabled={readOnly}
                                onKeyDown={(e) => handleMatrixKeyDown(e, group.id, rowIdx, reqCol)}
                                onValueChange={(val) =>
                                  updateParamCell(rowDef.id, ch.key, 'req', val)
                                }
                                className={`matrix-input ${reqErr ? 'matrix-input-error' : ''}`}
                              />
                              {reqErr && (
                                <span className="block text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                                  {reqErr}
                                </span>
                              )}
                            </td>
                            <td className="p-1.5 border-r last:border-r-0 border-theme align-top">
                              <NumericInput
                                id={`p2-cell-${group.id}-${rowIdx}-${actCol}`}
                                data-error-key={`param.${rowDef.id}.${ch.key}.actual`}
                                allowNegative={allowNeg}
                                aria-label={`${rowDef.label} ${ch.fullLabel} Actual`}
                                placeholder="Actual"
                                value={pair.actual}
                                disabled={readOnly}
                                onKeyDown={(e) => handleMatrixKeyDown(e, group.id, rowIdx, actCol)}
                                onValueChange={(val) =>
                                  updateParamCell(rowDef.id, ch.key, 'actual', val)
                                }
                                className={`matrix-input ${actErr ? 'matrix-input-error' : ''}`}
                              />
                              {actErr && (
                                <span className="block text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                                  {actErr}
                                </span>
                              )}
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Responsive Card View (Always on < xl, and on xl when Parameter Cards is selected) */}
          <div className={desktopLayout === 'cards' ? 'block' : 'xl:hidden'}>
            <div className="divide-y border-theme">
              {group.rows.map((rowDef) => {
                const rowVal = data.parameters[rowDef.id] ?? createEmptyPage2Row();
                return (
                  <div key={rowDef.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="font-semibold text-sm sm:text-base ink-primary">
                        {rowDef.label}
                      </h4>
                      <span className="text-xs ink-muted font-mono-num">
                        Unit: {rowDef.unitHint}
                        {rowDef.optionalForSmallDim ? ' · Optional for dim. 32–75' : ''}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {EXTRUDER_CHANNELS.map((ch) => {
                        const pair = rowVal[ch.key];
                        const reqErr = errors[`param.${rowDef.id}.${ch.key}.req`];
                        const actErr = errors[`param.${rowDef.id}.${ch.key}.actual`];
                        return (
                          <div
                            key={ch.key}
                            className={`rounded-lg p-3 border border-theme ${
                              ch.key === 'greenExtruder'
                                ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                                : 'surface-subtle'
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold mb-2 ${
                                ch.key === 'greenExtruder'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'ink-secondary'
                              }`}
                            >
                              {ch.fullLabel}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] ink-muted mb-1">
                                  Req.
                                </label>
                                <NumericInput
                                  data-error-key={`param.${rowDef.id}.${ch.key}.req`}
                                  allowNegative={Boolean(rowDef.allowNegative || rowDef.isTemperature)}
                                  placeholder="Req"
                                  value={pair.req}
                                  disabled={readOnly}
                                  onValueChange={(val) =>
                                    updateParamCell(rowDef.id, ch.key, 'req', val)
                                  }
                                  className={`huliot-input w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono-num ${
                                    reqErr ? 'border-red-500' : ''
                                  }`}
                                />
                                {reqErr && (
                                  <span className="block text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                                    {reqErr}
                                  </span>
                                )}
                              </div>
                              <div>
                                <label className="block text-[11px] ink-muted mb-1">
                                  Actual
                                </label>
                                <NumericInput
                                  data-error-key={`param.${rowDef.id}.${ch.key}.actual`}
                                  allowNegative={Boolean(rowDef.allowNegative || rowDef.isTemperature)}
                                  placeholder="Actual"
                                  value={pair.actual}
                                  disabled={readOnly}
                                  onValueChange={(val) =>
                                    updateParamCell(rowDef.id, ch.key, 'actual', val)
                                  }
                                  className={`huliot-input w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono-num ${
                                    actErr ? 'border-red-500' : ''
                                  }`}
                                />
                                {actErr && (
                                  <span className="block text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                                    {actErr}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ))}

      {/* Sign-off Footer: Signature & Date */}
      <section className="surface-card border border-theme rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-theme pb-3">
          <h3 className="text-base sm:text-lg font-semibold ink-primary">5. Verification &amp; Sign-Off</h3>
          <p className="text-sm ink-muted mt-0.5">
            Enter operator or supervisor signature name and date as required at the bottom of Page 2.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="p2-signature" className="block text-sm font-medium ink-primary mb-1.5">
              Signature <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p2-signature"
              data-error-key="signature"
              type="text"
              placeholder="Operator / Supervisor full name"
              value={data.signature}
              disabled={readOnly}
              onChange={(e) => updateMetaField('signature', e.target.value)}
              className={`huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base ${
                errors.signature ? 'border-red-500' : ''
              }`}
            />
            {errors.signature && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.signature}</p>
            )}
          </div>

          <div>
            <label htmlFor="p2-sig-date" className="block text-sm font-medium ink-primary mb-1.5">
              Date <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id="p2-sig-date"
              data-error-key="signatureDate"
              type="date"
              value={data.signatureDate}
              disabled={readOnly}
              onChange={(e) => updateMetaField('signatureDate', e.target.value)}
              className={`huliot-input w-full min-h-[46px] px-3.5 py-2.5 text-base font-mono-num ${
                errors.signatureDate ? 'border-red-500' : ''
              }`}
            />
            {errors.signatureDate && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.signatureDate}</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
