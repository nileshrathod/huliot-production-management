import {
  ApplicationRecord,
  BellingMachineData,
  DailyRejectionData,
  ExtruderMasterCombinedData,
  ExtruderPage1Data,
  ExtruderPage2Data,
  FormTypeId,
  ProductionFormData,
  RecordStatus,
} from '../types/production';
import {
  ALL_PAGE2_PARAMETER_ROWS,
  BELLING_HEATING_ZONES,
  BELLING_OVEN_CHANNELS,
  EXTRUDER_CHANNELS,
} from './formRegistry';

export type ValidationErrors = Record<string, string>;

const NUMERIC_PATTERN = /^-?\d+(\.\d+)?$/;
const NON_NEGATIVE_NUMERIC_PATTERN = /^\d+(\.\d+)?$/;

function isValidNumber(value: string, allowNegative = false): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true; // optional unless explicitly required
  return allowNegative
    ? NUMERIC_PATTERN.test(trimmed)
    : NON_NEGATIVE_NUMERIC_PATTERN.test(trimmed);
}

export type MasterSideTarget = 'front' | 'back' | 'either';

/**
 * Determines which side of the Two-Sided Extruder Master sheet owns a given validation error key.
 */
export function getErrorSideForMaster(errorKey: string): MasterSideTarget {
  if (
    errorKey.startsWith('param.') ||
    errorKey === 'signature' ||
    errorKey === 'signatureDate'
  ) {
    return 'back';
  }
  if (
    errorKey.startsWith('rawMaterials.') ||
    errorKey === 'pipeDescription' ||
    errorKey === 'haulOffSpeed' ||
    errorKey === 'productMass' ||
    errorKey === 'lineCapacity'
  ) {
    return 'front';
  }
  return 'either';
}

export function validateProductionForm(params: {
  formType: FormTypeId;
  productionDate: string;
  shift: string;
  status: RecordStatus;
  data: ProductionFormData;
}): ValidationErrors {
  const { formType, productionDate, shift, status, data } = params;
  const errors: ValidationErrors = {};

  if (!productionDate.trim()) {
    errors.productionDate = 'Production Date: Please select the production date.';
  }

  if (!shift.trim()) {
    errors.shift = 'Production Shift: Please select a shift.';
  }

  if (formType === 'extruder-master-combined') {
    const combined = data as ExtruderMasterCombinedData;
    const p1Errs = validateProductionForm({
      formType: 'extruder-master-p1',
      productionDate,
      shift,
      status,
      data: combined.page1,
    });
    const p2Errs = validateProductionForm({
      formType: 'extruder-master-p2',
      productionDate,
      shift,
      status,
      data: combined.page2,
    });
    return { ...errors, ...p1Errs, ...p2Errs };
  }

  if (formType === 'extruder-master-p1') {
    const d = data as ExtruderPage1Data;

    if (status === 'completed') {
      if (!d.pipeDescription.trim()) {
        errors.pipeDescription = 'Pipe Description: Required to finalize the form.';
      }
      if (!d.productionLineNo.trim()) {
        errors.productionLineNo = 'Production Line No.: Required to finalize the form.';
      }
    }

    // Validate numeric fields without blocking legitimate decimals
    if (!isValidNumber(d.haulOffSpeed, false)) {
      errors.haulOffSpeed = 'Haul-off speed (m/min): Enter numbers only (e.g., 2.45).';
    }
    if (!isValidNumber(d.productMass, false)) {
      errors.productMass = 'Product mass (gm/m): Enter numbers only (e.g., 1420).';
    }
    if (!isValidNumber(d.lineCapacity, false)) {
      errors.lineCapacity = 'Line Capacity (Kg/hr): Enter numbers only (e.g., 208.7).';
    }

    d.rawMaterials.forEach((row) => {
      if (row.rpm.trim() && !isValidNumber(row.rpm, false)) {
        errors[`rawMaterials.${row.rowId}.rpm`] =
          `${row.materialName} — Rpm: Enter numbers only (e.g., 42 or 12.5).`;
      }
    });
  } else if (formType === 'extruder-master-p2') {
    const d = data as ExtruderPage2Data;

    if (status === 'completed') {
      if (!d.productionLineNo.trim()) {
        errors.productionLineNo = 'Production Line No.: Required for completed records.';
      }
      if (!d.signature.trim()) {
        errors.signature = 'Signature: Operator or supervisor name is required to complete Page 2.';
      }
      if (!d.signatureDate.trim()) {
        errors.signatureDate = 'Sign-off Date: Please select the sign-off date.';
      }
    }

    for (const rowDef of ALL_PAGE2_PARAMETER_ROWS) {
      const rowVal = d.parameters[rowDef.id];
      if (!rowVal) continue;

      for (const ch of EXTRUDER_CHANNELS) {
        const pair = rowVal[ch.key];
        const allowNeg = Boolean(rowDef.allowNegative || rowDef.isTemperature);

        if (pair.req.trim() && !isValidNumber(pair.req, allowNeg)) {
          errors[`param.${rowDef.id}.${ch.key}.req`] =
            `${rowDef.label} (${ch.fullLabel} — Required): Enter numbers only.`;
        }
        if (pair.actual.trim() && !isValidNumber(pair.actual, allowNeg)) {
          errors[`param.${rowDef.id}.${ch.key}.actual`] =
            `${rowDef.label} (${ch.fullLabel} — Actual): Enter numbers only.`;
        }
      }
    }

    // Cross-check wall thickness min <= max when both entered on the same channel
    const minRow = d.parameters['wall-thickness-min'];
    const maxRow = d.parameters['wall-thickness-max'];
    if (minRow && maxRow) {
      for (const ch of EXTRUDER_CHANNELS) {
        const minA = parseFloat(minRow[ch.key].actual);
        const maxA = parseFloat(maxRow[ch.key].actual);
        if (!Number.isNaN(minA) && !Number.isNaN(maxA) && minA > maxA) {
          errors[`param.wall-thickness-max.${ch.key}.actual`] =
            `Wall Thickness max (${ch.fullLabel} — Actual): Must be ≥ min wall thickness.`;
        }
      }
    }
  } else if (formType === 'belling-machine-report') {
    const d = data as BellingMachineData;

    if (status === 'completed') {
      if (!d.productDetails.trim()) {
        errors.productDetails = 'Product Details: Required to finalize the report.';
      }
      if (!d.operatorName.trim() && !d.signature.trim()) {
        errors.operatorName = 'Operator Name / Signature: Required to complete the report.';
      }
    }

    for (const zone of BELLING_HEATING_ZONES) {
      const zoneVal = d.heating[zone.key];
      for (const oven of BELLING_OVEN_CHANNELS) {
        const pair = zoneVal[oven.key];
        if (pair.req.trim() && !isValidNumber(pair.req, true)) {
          errors[`belling.${zone.key}.${oven.key}.req`] =
            `${zone.label} · ${oven.label} (Req. Temp °C): Enter numbers only.`;
        }
        if (pair.actual.trim() && !isValidNumber(pair.actual, true)) {
          errors[`belling.${zone.key}.${oven.key}.actual`] =
            `${zone.label} · ${oven.label} (Actual Temp °C): Enter numbers only.`;
        }
      }
    }

    const numericFields: { key: keyof BellingMachineData; label: string }[] = [
      { key: 'heatingTimeSec', label: 'Heating Time (Sec)' },
      { key: 'delayBlowingL1Sec', label: 'Delay Blowing L1 (Sec)' },
      { key: 'delayBlowingL2Sec', label: 'Delay Blowing L2 (Sec)' },
      { key: 'delayBlowingL3Sec', label: 'Delay Blowing L3 (Sec)' },
      { key: 'blowingPressureBar', label: 'Blowing Pressure (Bar)' },
      { key: 'preBlowingPressureBar', label: 'Pre Blowing Pressure (Bar)' },
      { key: 'blowingTimeSec', label: 'Blowing Time (sec)' },
      { key: 'autoAdjustEntryBeltMm', label: 'Auto Adjust Entry Belt (mm)' },
      { key: 'autoAdjustCheckingPlateMm', label: 'Auto Adjust Checking Plate (mm)' },
      { key: 'autoAdjustMobilePlaneMm', label: 'Auto Adjust Mobile Plane (mm)' },
    ];

    for (const f of numericFields) {
      const val = String(d[f.key] ?? '');
      if (val.trim() && !isValidNumber(val, false)) {
        errors[f.key] = `${f.label}: Enter numbers only.`;
      }
    }
  } else if (formType === 'daily-rejection-report') {
    const d = data as DailyRejectionData;

    if (status === 'completed') {
      if (!d.line.trim()) {
        errors.line = 'Production Line: Required to finalize the rejection report.';
      }
      if (!d.productDetails.trim()) {
        errors.productDetails = 'Product Details: Required to finalize the rejection report.';
      }
      if (!d.operatorSignature.trim()) {
        errors.operatorSignature = 'Operator Signature: Required to finalize the report.';
      }
    }

    if (d.totalProductionKg.trim() && !isValidNumber(d.totalProductionKg, false)) {
      errors.totalProductionKg = 'Total Production Weight (Kg): Enter numbers only.';
    }

    for (const row of d.rows) {
      if (row.weightKg.trim() && !isValidNumber(row.weightKg, false)) {
        errors[`rejection.${row.rowId}.weightKg`] =
          `Row ${row.srNo} (${row.rejectionDetails}) — Weight (Kg.): Enter numbers only.`;
      }
    }
  }

  return errors;
}

export function calculateFormCompletion(
  formType: FormTypeId,
  productionDate: string,
  shift: string,
  data: ProductionFormData
): { filled: number; total: number; percent: number } {
  if (formType === 'extruder-master-combined') {
    const combined = data as ExtruderMasterCombinedData;
    const p1 = calculateFormCompletion('extruder-master-p1', productionDate, shift, combined.page1);
    const p2 = calculateFormCompletion('extruder-master-p2', productionDate, shift, combined.page2);
    const filled = p1.filled + p2.filled;
    const total = p1.total + p2.total;
    return {
      filled,
      total,
      percent: total > 0 ? Math.round((filled / total) * 100) : 0,
    };
  }

  if (formType === 'extruder-master-p1') {
    const d = data as ExtruderPage1Data;
    const checks = [
      Boolean(productionDate.trim()),
      Boolean(shift.trim()),
      Boolean(d.pipeDescription.trim()),
      Boolean(d.productionLineNo.trim()),
      Boolean(d.pipeHeadDescription.trim()),
      d.rawMaterials.some(
        (r) =>
          r.rpm.trim() ||
          r.ppDescription.trim() ||
          r.extruderA.trim() ||
          r.extruderB.trim() ||
          r.extruderC.trim()
      ),
      Boolean(d.haulOffSpeed.trim()),
      Boolean(d.productMass.trim()),
      Boolean(d.lineCapacity.trim()),
      Boolean(d.remarks.trim()),
    ];
    const filled = checks.filter(Boolean).length;
    return {
      filled,
      total: checks.length,
      percent: Math.round((filled / checks.length) * 100),
    };
  }

  if (formType === 'extruder-master-p2') {
    const d = data as ExtruderPage2Data;
    let filledRows = 0;
    for (const rowDef of ALL_PAGE2_PARAMETER_ROWS) {
      const rowVal = d.parameters[rowDef.id];
      if (!rowVal) continue;
      const hasAny = EXTRUDER_CHANNELS.some(
        (ch) => rowVal[ch.key].req.trim() !== '' || rowVal[ch.key].actual.trim() !== ''
      );
      if (hasAny) filledRows += 1;
    }
    const extraChecks = [
      Boolean(productionDate.trim()),
      Boolean(shift.trim()),
      Boolean(d.productionLineNo.trim()),
      Boolean(d.signature.trim()),
    ].filter(Boolean).length;

    const total = ALL_PAGE2_PARAMETER_ROWS.length + 4;
    const filled = filledRows + extraChecks;
    return {
      filled,
      total,
      percent: Math.round((filled / total) * 100),
    };
  }

  if (formType === 'belling-machine-report') {
    const d = data as BellingMachineData;
    const hasHeating = BELLING_HEATING_ZONES.some((z) =>
      BELLING_OVEN_CHANNELS.some(
        (o) => d.heating[z.key][o.key].req.trim() !== '' || d.heating[z.key][o.key].actual.trim() !== ''
      )
    );
    const checks = [
      Boolean(productionDate.trim()),
      Boolean(shift.trim()),
      Boolean(d.productDetails.trim()),
      hasHeating,
      Boolean(d.heatingTimeSec.trim()),
      Boolean(d.delayBlowingL1Sec.trim() || d.delayBlowingL2Sec.trim() || d.delayBlowingL3Sec.trim()),
      Boolean(d.blowingPressureBar.trim() || d.preBlowingPressureBar.trim()),
      Boolean(d.mandrelSelection),
      Boolean(d.blowingTimeSec.trim()),
      Boolean(
        d.autoAdjustEntryBeltMm.trim() ||
          d.autoAdjustCheckingPlateMm.trim() ||
          d.autoAdjustMobilePlaneMm.trim()
      ),
      Boolean(d.operatorName.trim() || d.signature.trim()),
    ];
    const filled = checks.filter(Boolean).length;
    return { filled, total: checks.length, percent: Math.round((filled / checks.length) * 100) };
  }

  const d = data as DailyRejectionData;
  const hasAnyWeight = d.rows.some((r) => r.weightKg.trim() !== '');
  const checks = [
    Boolean(productionDate.trim()),
    Boolean(shift.trim()),
    Boolean(d.line.trim()),
    Boolean(d.productDetails.trim()),
    hasAnyWeight,
    Boolean(d.operatorSignature.trim()),
    Boolean(d.productionManagerSignature.trim()),
  ];
  const filled = checks.filter(Boolean).length;
  return { filled, total: checks.length, percent: Math.round((filled / checks.length) * 100) };
}

export interface MasterMissingItem {
  key: string;
  message: string;
}

/**
 * Checks whether Front Side (Page 1) and Back Side (Page 2) of the unified
 * Extruder Production Parameters - Master form are individually complete.
 */
export function getMasterSidesStatus(
  productionDate: string,
  shift: string,
  data: ExtruderMasterCombinedData
): {
  page1Complete: boolean;
  page2Complete: boolean;
  bothComplete: boolean;
  page1Percent: number;
  page2Percent: number;
  page1Missing: string[];
  page2Missing: string[];
  page1MissingItems: MasterMissingItem[];
  page2MissingItems: MasterMissingItem[];
} {
  const p1Errors = validateProductionForm({
    formType: 'extruder-master-p1',
    productionDate,
    shift,
    status: 'completed',
    data: data.page1,
  });
  const p2Errors = validateProductionForm({
    formType: 'extruder-master-p2',
    productionDate,
    shift,
    status: 'completed',
    data: data.page2,
  });

  const p1HasReadings =
    data.page1.rawMaterials.some(
      (r) =>
        r.rpm.trim() !== '' ||
        r.ppDescription.trim() !== '' ||
        r.extruderA.trim() !== '' ||
        r.extruderB.trim() !== '' ||
        r.extruderC.trim() !== ''
    ) ||
    data.page1.haulOffSpeed.trim() !== '' ||
    data.page1.productMass.trim() !== '' ||
    data.page1.lineCapacity.trim() !== '';

  const p2HasReadings = ALL_PAGE2_PARAMETER_ROWS.some((rowDef) => {
    const rowVal = data.page2.parameters[rowDef.id];
    if (!rowVal) return false;
    return EXTRUDER_CHANNELS.some(
      (ch) => rowVal[ch.key].req.trim() !== '' || rowVal[ch.key].actual.trim() !== ''
    );
  });

  const page1MissingItems: MasterMissingItem[] = Object.entries(p1Errors).map(
    ([key, message]) => ({ key, message })
  );
  if (!p1HasReadings) {
    const firstRowId = data.page1.rawMaterials[0]?.rowId;
    page1MissingItems.push({
      key: firstRowId ? `rawMaterials.${firstRowId}.rpm` : 'haulOffSpeed',
      message: 'Enter at least one raw material or line parameter reading on Page 1.',
    });
  }

  const page2MissingItems: MasterMissingItem[] = Object.entries(p2Errors).map(
    ([key, message]) => ({ key, message })
  );
  if (!p2HasReadings) {
    const firstParam = ALL_PAGE2_PARAMETER_ROWS[0];
    const firstChannel = EXTRUDER_CHANNELS[0];
    page2MissingItems.push({
      key:
        firstParam && firstChannel
          ? `param.${firstParam.id}.${firstChannel.key}.req`
          : 'signature',
      message: 'Enter at least one temperature or production parameter reading on Page 2.',
    });
  }

  const page1Missing = page1MissingItems.map((i) => i.message);
  const page2Missing = page2MissingItems.map((i) => i.message);

  const page1Complete = page1MissingItems.length === 0;
  const page2Complete = page2MissingItems.length === 0;

  const p1Prog = calculateFormCompletion('extruder-master-p1', productionDate, shift, data.page1);
  const p2Prog = calculateFormCompletion('extruder-master-p2', productionDate, shift, data.page2);

  return {
    page1Complete,
    page2Complete,
    bothComplete: page1Complete && page2Complete,
    page1Percent: p1Prog.percent,
    page2Percent: p2Prog.percent,
    page1Missing,
    page2Missing,
    page1MissingItems,
    page2MissingItems,
  };
}

/**
 * Determines whether a saved or in-progress record is eligible to print.
 * - Combined Extruder Master: requires BOTH Front (Page 1) and Back (Page 2) complete
 *   when `requireBothPages` is enabled.
 * - Belling Machine Report & Daily Rejection Report: independent, always printable.
 */
export function evaluateRecordPrintEligibility(
  record: Pick<ApplicationRecord, 'formType' | 'productionDate' | 'shift' | 'data'>,
  requireBothPages: boolean
): { allowed: boolean; reason?: string } {
  if (record.formType !== 'extruder-master-combined' || !requireBothPages) {
    return { allowed: true };
  }
  const status = getMasterSidesStatus(
    record.productionDate,
    record.shift,
    record.data as ExtruderMasterCombinedData
  );
  if (status.bothComplete) {
    return { allowed: true };
  }
  if (!status.page1Complete && !status.page2Complete) {
    return {
      allowed: false,
      reason:
        'Complete both Front Side (Page 1) and Back Side (Page 2) before printing the 2-sided Master sheet.',
    };
  }
  if (!status.page1Complete) {
    return {
      allowed: false,
      reason: `Front Side (Page 1) is incomplete: ${status.page1Missing[0]}`,
    };
  }
  return {
    allowed: false,
    reason: `Back Side (Page 2) is incomplete: ${status.page2Missing[0]}`,
  };
}
