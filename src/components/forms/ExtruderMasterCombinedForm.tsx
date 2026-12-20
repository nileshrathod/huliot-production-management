import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CircleDashed,
  FlipHorizontal2,
  Lock,
  Printer,
} from 'lucide-react';
import {
  getErrorSideForMaster,
  getMasterSidesStatus,
  ValidationErrors,
} from '../../forms/validation';
import {
  ExtruderMasterCombinedData,
  ExtruderPage1Data,
  ExtruderPage2Data,
} from '../../types/production';
import { ExtruderPage1Form } from './ExtruderPage1Form';
import { ExtruderPage2Form } from './ExtruderPage2Form';

interface ExtruderMasterCombinedFormProps {
  data: ExtruderMasterCombinedData;
  productionDate: string;
  shift: string;
  errors: ValidationErrors;
  readOnly?: boolean;
  requireBothToPrint: boolean;
  activeSide?: 'front' | 'back';
  onChangeSide?: (side: 'front' | 'back') => void;
  forceShowAllGroupsToken?: number;
  onJumpToField?: (errorKey: string, side?: 'front' | 'back') => void;
  onChangeData: (next: ExtruderMasterCombinedData) => void;
  onChangeDate: (date: string) => void;
  onChangeShift: (shift: string) => void;
  onRequestPrint?: () => void;
}

export const ExtruderMasterCombinedForm: React.FC<ExtruderMasterCombinedFormProps> = ({
  data,
  productionDate,
  shift,
  errors,
  readOnly = false,
  requireBothToPrint,
  activeSide: controlledSide,
  onChangeSide,
  forceShowAllGroupsToken,
  onJumpToField,
  onChangeData,
  onChangeDate,
  onChangeShift,
  onRequestPrint,
}) => {
  const [internalSide, setInternalSide] = useState<'front' | 'back'>('front');
  const activeSide = controlledSide ?? internalSide;

  const setActiveSide = (side: 'front' | 'back') => {
    if (onChangeSide) onChangeSide(side);
    else setInternalSide(side);
  };

  const sidesStatus = useMemo(
    () => getMasterSidesStatus(productionDate, shift, data),
    [productionDate, shift, data]
  );

  // Count active validation errors per side so operators immediately see which side needs attention
  const { frontErrorCount, backErrorCount } = useMemo(() => {
    let front = 0;
    let back = 0;
    for (const key of Object.keys(errors)) {
      const target = getErrorSideForMaster(key);
      if (target === 'front') front += 1;
      else if (target === 'back') back += 1;
      else {
        front += 1;
        back += 1;
      }
    }
    return { frontErrorCount: front, backErrorCount: back };
  }, [errors]);

  // Keep shared run fields (productionLineNo, pipeDescription) automatically synced across Front & Back
  const handlePage1Change = (nextPage1: ExtruderPage1Data) => {
    const lineChanged = nextPage1.productionLineNo !== data.page1.productionLineNo;
    const pipeChanged = nextPage1.pipeDescription !== data.page1.pipeDescription;
    onChangeData({
      page1: nextPage1,
      page2: {
        ...data.page2,
        productionLineNo: lineChanged ? nextPage1.productionLineNo : data.page2.productionLineNo,
        pipeDescription: pipeChanged ? nextPage1.pipeDescription : data.page2.pipeDescription,
      },
    });
  };

  const handlePage2Change = (nextPage2: ExtruderPage2Data) => {
    const lineChanged = nextPage2.productionLineNo !== data.page2.productionLineNo;
    const pipeChanged = nextPage2.pipeDescription !== data.page2.pipeDescription;
    onChangeData({
      page1: {
        ...data.page1,
        productionLineNo: lineChanged ? nextPage2.productionLineNo : data.page1.productionLineNo,
        pipeDescription: pipeChanged ? nextPage2.pipeDescription : data.page1.pipeDescription,
      },
      page2: nextPage2,
    });
  };

  const switchSide = (side: 'front' | 'back') => {
    setActiveSide(side);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMissingClick = (errorKey: string, side: 'front' | 'back') => {
    if (onJumpToField) {
      onJumpToField(errorKey, side);
    } else {
      switchSide(side);
    }
  };

  const canPrintNow = !requireBothToPrint || sidesStatus.bothComplete;

  return (
    <div className="space-y-6">
      {/* Interactive Front & Back Duplex Sheet Switcher */}
      <div className="surface-card border border-theme rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <FlipHorizontal2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold ink-primary leading-snug">
                Two-Sided Office Master Sheet (Front &amp; Back)
              </h2>
              <p className="text-xs sm:text-sm ink-secondary">
                Date, shift, line number, and pipe description sync automatically between both
                sides. Complete both Front (Page 1) and Back (Page 2) to unlock 2-sided printing.
              </p>
            </div>
          </div>

          {onRequestPrint && (
            <button
              type="button"
              disabled={!canPrintNow}
              onClick={onRequestPrint}
              title={
                canPrintNow
                  ? 'Preview and print Front (Page 1) + Back (Page 2)'
                  : 'Complete both Front (Page 1) and Back (Page 2) to print'
              }
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-all ${
                canPrintNow
                  ? 'bg-accent'
                  : 'surface-subtle border border-theme ink-muted cursor-not-allowed'
              }`}
            >
              {canPrintNow ? <Printer className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {canPrintNow ? 'Print Front & Back' : 'Complete Both Sides to Print'}
            </button>
          )}
        </div>

        {/* Two Visual Side Selector Cards */}
        <div
          role="tablist"
          aria-label="Master sheet front and back pages"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {/* Front Side — Page 1 */}
          <button
            type="button"
            role="tab"
            aria-selected={activeSide === 'front'}
            onClick={() => switchSide('front')}
            className={`text-left rounded-xl p-4 border-2 transition-all space-y-2.5 ${
              activeSide === 'front'
                ? 'border-accent bg-accent-soft'
                : frontErrorCount > 0
                  ? 'surface-subtle border-red-400 dark:border-red-700 hover:border-red-500'
                  : 'surface-subtle border-theme hover:border-accent'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono-num font-bold text-accent">
                SIDE 1 · FRONT (PAGE 1 OF 2)
              </span>
              {frontErrorCount > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {frontErrorCount} {frontErrorCount === 1 ? 'issue' : 'issues'}
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    sidesStatus.page1Complete
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'ink-muted'
                  }`}
                >
                  {sidesStatus.page1Complete ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ready
                    </>
                  ) : (
                    <>
                      <CircleDashed className="w-3.5 h-3.5" />
                      {sidesStatus.page1Percent}%
                    </>
                  )}
                </span>
              )}
            </div>

            <div>
              <div className="font-semibold text-sm sm:text-base ink-primary">
                Raw Materials, Line Parameters &amp; Remarks
              </div>
              <div className="text-xs ink-secondary mt-0.5">
                Pipe identification, 7 raw material rows, haul-off speed, mass &amp; capacity
              </div>
            </div>

            <div className="h-1.5 rounded-full surface-card overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${sidesStatus.page1Percent}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          </button>

          {/* Back Side — Page 2 */}
          <button
            type="button"
            role="tab"
            aria-selected={activeSide === 'back'}
            onClick={() => switchSide('back')}
            className={`text-left rounded-xl p-4 border-2 transition-all space-y-2.5 ${
              activeSide === 'back'
                ? 'border-accent bg-accent-soft'
                : backErrorCount > 0
                  ? 'surface-subtle border-red-400 dark:border-red-700 hover:border-red-500'
                  : 'surface-subtle border-theme hover:border-accent'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono-num font-bold text-accent">
                SIDE 2 · BACK (PAGE 2 OF 2)
              </span>
              {backErrorCount > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {backErrorCount} {backErrorCount === 1 ? 'issue' : 'issues'}
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    sidesStatus.page2Complete
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'ink-muted'
                  }`}
                >
                  {sidesStatus.page2Complete ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ready
                    </>
                  ) : (
                    <>
                      <CircleDashed className="w-3.5 h-3.5" />
                      {sidesStatus.page2Percent}%
                    </>
                  )}
                </span>
              )}
            </div>

            <div>
              <div className="font-semibold text-sm sm:text-base ink-primary">
                Thermal Zones, Baths, Speed &amp; Sign-Off
              </div>
              <div className="text-xs ink-secondary mt-0.5">
                Barrel zones 1–9, Mold head 1–13, Melt/Vacuum/Water baths, Dimensions &amp; Signature
              </div>
            </div>

            <div className="h-1.5 rounded-full surface-card overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${sidesStatus.page2Percent}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          </button>
        </div>

        {/* Clickable Print Readiness Guidance when one side still needs items */}
        {requireBothToPrint && !sidesStatus.bothComplete && (
          <div className="text-xs ink-secondary pt-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold ink-primary">To unlock 2-sided printing:</span>
            {!sidesStatus.page1Complete && sidesStatus.page1MissingItems[0] && (
              <button
                type="button"
                onClick={() => handleMissingClick(sidesStatus.page1MissingItems[0].key, 'front')}
                className="inline-flex items-center gap-1 text-left px-2.5 py-1 rounded-lg surface-subtle border border-theme hover:border-accent ink-primary transition-colors"
              >
                <span className="font-semibold text-accent">Front (Page 1):</span>
                <span>{sidesStatus.page1MissingItems[0].message}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-accent shrink-0" />
              </button>
            )}
            {!sidesStatus.page2Complete && sidesStatus.page2MissingItems[0] && (
              <button
                type="button"
                onClick={() => handleMissingClick(sidesStatus.page2MissingItems[0].key, 'back')}
                className="inline-flex items-center gap-1 text-left px-2.5 py-1 rounded-lg surface-subtle border border-theme hover:border-accent ink-primary transition-colors"
              >
                <span className="font-semibold text-accent">Back (Page 2):</span>
                <span>{sidesStatus.page2MissingItems[0].message}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-accent shrink-0" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active Side Form */}
      {activeSide === 'front' ? (
        <div className="space-y-5">
          <ExtruderPage1Form
            data={data.page1}
            productionDate={productionDate}
            shift={shift}
            errors={errors}
            readOnly={readOnly}
            onChangeData={handlePage1Change}
            onChangeDate={onChangeDate}
            onChangeShift={onChangeShift}
          />

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => switchSide('back')}
              className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-accent font-semibold text-sm whitespace-nowrap shadow-xs"
            >
              Flip to Back Side — Page 2 (Thermal &amp; Speed Parameters)
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <ExtruderPage2Form
            data={data.page2}
            productionDate={productionDate}
            shift={shift}
            errors={errors}
            readOnly={readOnly}
            forceShowAllGroupsToken={forceShowAllGroupsToken}
            onChangeData={handlePage2Change}
            onChangeDate={onChangeDate}
            onChangeShift={onChangeShift}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => switchSide('front')}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl surface-card border border-theme hover:border-accent ink-primary font-medium text-sm whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Flip Back to Front Side — Page 1
            </button>

            {onRequestPrint && canPrintNow && (
              <button
                type="button"
                onClick={onRequestPrint}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-accent font-semibold text-sm whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Preview &amp; Print Complete 2-Sided Sheet
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
