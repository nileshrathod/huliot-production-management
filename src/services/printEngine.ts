import { HULIOT_LOGO_DATA_URL } from '../config/huliotLogoDataUrl';
import {
  ALL_PAGE2_PARAMETER_ROWS,
  BELLING_HEATING_ZONES,
  BELLING_OVEN_CHANNELS,
  EXTRUDER_CHANNELS,
  FORM_DEFINITIONS,
  createEmptyPage2Row,
} from '../forms/formRegistry';
import {
  AppConfiguration,
  ApplicationRecord,
  BellingMachineData,
  DailyRejectionData,
  ExtruderMasterCombinedData,
  ExtruderPage1Data,
  ExtruderPage2Data,
  UserProfile,
} from '../types/production';

function esc(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBrandHeaderHtml(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  sideBadge?: string;
}): string {
  const { record, config, sideBadge } = params;
  return `
    <div class="brand-header">
      <div class="brand-left">
        <img src="${HULIOT_LOGO_DATA_URL}" alt="${esc(config.companyName)}" class="brand-logo" />
        <div>
          <div class="company-name">${esc(config.companyName)}</div>
          <div class="company-division">${esc(config.companyDivision)}</div>
        </div>
      </div>
      <div class="brand-right">
        <div><strong>Application ID:</strong> <span class="mono">${esc(record.id)}</span></div>
        <div><strong>Status:</strong> ${record.status === 'completed' ? 'Completed' : 'Draft'}${sideBadge ? ` &middot; <strong>${esc(sideBadge)}</strong>` : ''}</div>
        <div><strong>Recorded By:</strong> ${esc(record.createdByName)}</div>
      </div>
    </div>
  `;
}

function renderBrandFooterHtml(params: {
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
  pageNote?: string;
}): string {
  const { config, printedBy, printedAt, pageNote } = params;
  return `
    <footer class="brand-footer">
      <div class="footer-address">
        <strong>${esc(config.companyName)}</strong> — ${esc(config.companyAddress)}
      </div>
      <div class="footer-meta">
        <span><strong>Printed By:</strong> ${esc(printedBy.displayName)} (<span class="mono">@${esc(printedBy.username)}</span> &middot; ${esc(printedBy.role)})</span>
        <span><strong>Printed Date:</strong> <span class="mono">${esc(printedAt)}</span></span>
        ${pageNote ? `<span>${esc(pageNote)}</span>` : ''}
      </div>
      ${
        config.printFooterNote
          ? `<div class="footer-note">${esc(config.printFooterNote)}</div>`
          : ''
      }
    </footer>
  `;
}

function renderPage1ContentHtml(
  record: ApplicationRecord,
  d: ExtruderPage1Data,
  config: AppConfiguration
): string {
  const meta = FORM_DEFINITIONS['extruder-master-p1'];
  const rawRows = d.rawMaterials
    .map(
      (row) => `
      <tr>
        <td style="font-weight:600">${esc(row.materialName)}</td>
        <td class="center mono">${esc(row.rpm)}</td>
        <td>${esc(row.ppDescription)}</td>
        <td class="center mono">${esc(row.extruderA)}</td>
        <td class="center mono">${esc(row.extruderB)}</td>
        <td class="center mono">${esc(row.extruderC)}</td>
        <td class="center">${esc(row.strips)}</td>
        <td>${esc(row.notes)}</td>
      </tr>
    `
    )
    .join('');

  return `
    <table class="doc-box">
      <tr>
        <td style="width:24%">Version: ${esc(meta.version)}</td>
        <td style="width:54%; font-weight:700">${esc(config.companyDivision)}</td>
        <td style="width:22%; font-weight:700">${esc(meta.code)}</td>
      </tr>
      <tr>
        <td>Last Updated : ${esc(meta.lastUpdated)}</td>
        <td colspan="2">Subject: <strong style="font-size:10.5pt">${esc(meta.subject)}</strong></td>
      </tr>
      <tr>
        <td>1 of 2 Page (Front Side)</td>
        <td colspan="2">Written By: ${esc(meta.writtenBy)}</td>
      </tr>
    </table>

    <table class="doc-box" style="margin-top:8px">
      <tr>
        <td style="width:42%"><strong>Pipe Description:</strong> ${esc(d.pipeDescription || '—')}</td>
        <td style="width:26%"><strong>Production Line No.:</strong> ${esc(d.productionLineNo || '—')}</td>
        <td style="width:32%"><strong>Pipe Head Description:</strong> ${esc(d.pipeHeadDescription || '—')}</td>
      </tr>
      <tr>
        <td><strong>Date:</strong> <span class="mono">${esc(record.productionDate || '—')}</span></td>
        <td><strong>Shift:</strong> ${esc(record.shift || '—')}</td>
        <td><strong>Line:-</strong> ${esc(d.lineRef || '—')}</td>
      </tr>
    </table>

    <div class="sub-note">
      <div>1. Note = * for the dimension 32 – 75 is not required.</div>
      <div style="font-weight:700; margin-top:4px">2. Raw materials</div>
    </div>

    <table class="grid-table">
      <thead>
        <tr>
          <th style="width:16%; text-align:left">Material Name</th>
          <th style="width:8%">Rpm</th>
          <th style="width:22%; text-align:left">PP Description</th>
          <th style="width:10%">Extruder A</th>
          <th style="width:10%">Extruder B</th>
          <th style="width:10%">Extruder C</th>
          <th style="width:9%">Strips</th>
          <th style="width:15%; text-align:left">Notes</th>
        </tr>
      </thead>
      <tbody>${rawRows}</tbody>
    </table>

    <div class="section-label">Line Parameters:-</div>
    <table class="doc-box">
      <tr>
        <td style="width:33.3%"><strong>1. Haul-off speed (m/min):</strong> <span class="mono">${esc(d.haulOffSpeed || '—')}</span></td>
        <td style="width:33.3%"><strong>2. Product mass (gm/m):</strong> <span class="mono">${esc(d.productMass || '—')}</span></td>
        <td style="width:33.3%"><strong>3. Line Capacity (Kg/hr):</strong> <span class="mono">${esc(d.lineCapacity || '—')}</span></td>
      </tr>
    </table>

    <div class="section-label">Remarks:-</div>
    <div class="remarks-box">${esc(d.remarks || '—')}</div>
  `;
}

function renderPage2ContentHtml(
  record: ApplicationRecord,
  d: ExtruderPage2Data,
  config: AppConfiguration
): string {
  const meta = FORM_DEFINITIONS['extruder-master-p2'];

  const paramRows = ALL_PAGE2_PARAMETER_ROWS.map((rowDef) => {
    const rowVal = d.parameters[rowDef.id] ?? createEmptyPage2Row();
    const cells = EXTRUDER_CHANNELS.map(
      (ch) => `
      <td class="center mono">${esc(rowVal[ch.key].req)}</td>
      <td class="center mono">${esc(rowVal[ch.key].actual)}</td>
    `
    ).join('');
    return `
      <tr>
        <td style="font-weight:500">${esc(rowDef.label)}</td>
        ${cells}
      </tr>
    `;
  }).join('');

  return `
    <table class="doc-box">
      <tr>
        <td style="width:24%">Version: ${esc(meta.version)}</td>
        <td style="width:54%; font-weight:700">${esc(config.companyDivision)}</td>
        <td style="width:22%; font-weight:700">${esc(meta.code)}</td>
      </tr>
      <tr>
        <td>Last Updated : ${esc(meta.lastUpdated)}</td>
        <td colspan="2">Subject: <strong style="font-size:10.5pt">${esc(meta.subject)}</strong></td>
      </tr>
      <tr>
        <td>2 of 2 Page (Back Side)</td>
        <td colspan="2">Written By: ${esc(meta.writtenBy)}</td>
      </tr>
    </table>

    <table class="doc-box" style="margin-top:6px">
      <tr>
        <td style="width:24%"><strong>Date:</strong> <span class="mono">${esc(record.productionDate || '—')}</span></td>
        <td style="width:28%"><strong>Shift:</strong> ${esc(record.shift || '—')}</td>
        <td style="width:18%"><strong>Line No.:</strong> ${esc(d.productionLineNo || '—')}</td>
        <td style="width:30%"><strong>Pipe:</strong> ${esc(d.pipeDescription || '—')}</td>
      </tr>
    </table>

    <table class="grid-table compact-matrix" style="margin-top:6px">
      <thead>
        <tr>
          <th rowspan="2" style="width:26%; text-align:left">Parameter</th>
          <th colspan="2">A</th>
          <th colspan="2">B</th>
          <th colspan="2">C</th>
          <th colspan="2">Green Extruder</th>
        </tr>
        <tr>
          <th>Req. C°</th><th>Act. C°</th>
          <th>Req. C°</th><th>Act. C°</th>
          <th>Req. C°</th><th>Act. C°</th>
          <th>Req. C°</th><th>Act. C°</th>
        </tr>
      </thead>
      <tbody>
        ${paramRows}
        <tr>
          <td colspan="5" style="padding:6px 8px"><strong>Signature:</strong> ${esc(d.signature || '________________')}</td>
          <td colspan="4" style="padding:6px 8px"><strong>Date:</strong> <span class="mono">${esc(d.signatureDate || '____-__-__')}</span></td>
        </tr>
      </tbody>
    </table>
    <div style="font-size:7.5pt; color:#374151; margin-top:4px">
      Note: * for the dimension 32 – 75 is not required.
    </div>
  `;
}

function renderBellingContentHtml(
  record: ApplicationRecord,
  d: BellingMachineData
): string {
  const meta = FORM_DEFINITIONS['belling-machine-report'];
  const zoneRows = BELLING_HEATING_ZONES.map((z) => {
    const cells = BELLING_OVEN_CHANNELS.map(
      (o) => `
      <td class="center mono">${esc(d.heating[z.key][o.key].req)}</td>
      <td class="center mono">${esc(d.heating[z.key][o.key].actual)}</td>
    `
    ).join('');
    return `<tr><td style="font-weight:600">${esc(z.label)}</td>${cells}</tr>`;
  }).join('');

  return `
    <table class="doc-box">
      <tr>
        <td style="width:24%">Version: ${esc(meta.version)}</td>
        <td style="width:52%; font-weight:700">${esc(meta.department)}</td>
        <td style="width:24%; font-weight:700">${esc(meta.code)}</td>
      </tr>
      <tr>
        <td>Last Updated: ${esc(meta.lastUpdated)}</td>
        <td>Subject: <strong>${esc(meta.subject)}</strong></td>
        <td>Written By: ${esc(meta.writtenBy)}</td>
      </tr>
    </table>

    <table class="doc-box" style="margin-top:8px">
      <tr>
        <td style="width:25%; font-weight:700">Product Details</td>
        <td colspan="3">${esc(d.productDetails || '—')}</td>
      </tr>
      <tr>
        <td style="font-weight:700">Date</td>
        <td style="width:25%" class="mono">${esc(record.productionDate || '—')}</td>
        <td style="width:18%; font-weight:700">Shift</td>
        <td>${esc(record.shift || '—')}</td>
      </tr>
    </table>

    <div class="centered-heading">Heating</div>
    <table class="grid-table">
      <thead>
        <tr>
          <th rowspan="2" style="width:18%">Heating details</th>
          <th colspan="2">Oven 1</th>
          <th colspan="2">Oven 2</th>
          <th colspan="2">Oven 3</th>
          <th colspan="2">Oven 4</th>
        </tr>
        <tr>
          <th>Req. Temp. C°</th><th>Actual Temp C°</th>
          <th>Req. Temp. C°</th><th>Actual Temp C°</th>
          <th>Req. Temp. C°</th><th>Actual Temp C°</th>
          <th>Req. Temp. C°</th><th>Actual Temp C°</th>
        </tr>
      </thead>
      <tbody>
        ${zoneRows}
        <tr>
          <td style="font-weight:600">Heating Time (Sec)</td>
          <td colspan="8" class="mono">${esc(d.heatingTimeSec || '—')}</td>
        </tr>
      </tbody>
    </table>

    <div class="centered-heading">Socket Formation Details</div>
    <table class="doc-box">
      <tr>
        <td style="width:28%; font-weight:600">Delay Blowing L1 (Sec)</td>
        <td style="width:22%" class="mono">${esc(d.delayBlowingL1Sec || '—')}</td>
        <td style="width:28%; font-weight:600">Delay Blowing L2 (Sec)</td>
        <td style="width:22%" class="mono">${esc(d.delayBlowingL2Sec || '—')}</td>
      </tr>
      <tr>
        <td style="font-weight:600">Delay Blowing L3 (Sec)</td>
        <td colspan="3" class="mono">${esc(d.delayBlowingL3Sec || '—')}</td>
      </tr>
      <tr>
        <td style="font-weight:600">Blowing Pressure (Bar)</td>
        <td class="mono">${esc(d.blowingPressureBar || '—')}</td>
        <td style="font-weight:600">Pre Blowing Pressure (Bar)</td>
        <td class="mono">${esc(d.preBlowingPressureBar || '—')}</td>
      </tr>
      <tr>
        <td style="font-weight:600">Running with Mandrel Selection</td>
        <td colspan="3">
          Single [${d.mandrelSelection === 'Single' ? '✓' : ' '}] &nbsp;&nbsp;
          Double [${d.mandrelSelection === 'Double' ? '✓' : ' '}] &nbsp;&nbsp;
          Triple [${d.mandrelSelection === 'Triple' ? '✓' : ' '}]
          ${d.mandrelDetails ? ` — ${esc(d.mandrelDetails)}` : ''}
        </td>
      </tr>
      <tr>
        <td style="font-weight:600">Blowing Time(sec)</td>
        <td colspan="3" class="mono">${esc(d.blowingTimeSec || '—')}</td>
      </tr>
    </table>

    <div class="centered-heading">Machine Position Regulation</div>
    <table class="grid-table">
      <thead>
        <tr>
          <th>Auto Adjust Entry Belt (mm)</th>
          <th>Auto Adjust Checking Plate (mm)</th>
          <th>Auto Adjust Mobile Plane (mm)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="center mono" style="padding:7px">${esc(d.autoAdjustEntryBeltMm || '—')}</td>
          <td class="center mono" style="padding:7px">${esc(d.autoAdjustCheckingPlateMm || '—')}</td>
          <td class="center mono" style="padding:7px">${esc(d.autoAdjustMobilePlaneMm || '—')}</td>
        </tr>
      </tbody>
    </table>

    <table class="doc-box" style="margin-top:10px">
      <tr>
        <td style="width:50%"><strong>Signature:</strong> ${esc(d.signature || '________________')}</td>
        <td style="width:50%"><strong>Operator Name:</strong> ${esc(d.operatorName || '________________')}</td>
      </tr>
    </table>

    <div style="text-align:center; font-weight:700; margin-top:10px; font-size:10pt">
      Note:- Temperature Tolerance ± 10 C°
    </div>
  `;
}

function renderRejectionContentHtml(
  record: ApplicationRecord,
  d: DailyRejectionData
): string {
  const meta = FORM_DEFINITIONS['daily-rejection-report'];
  const totalKg = d.rows.reduce((sum, r) => {
    const n = parseFloat(r.weightKg);
    return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0);
  const totalProdKg = parseFloat(d.totalProductionKg);
  const hasProd = Number.isFinite(totalProdKg) && totalProdKg > 0;

  const bodyRows = d.rows
    .map((row) => {
      const w = parseFloat(row.weightKg);
      const validW = Number.isFinite(w) && w >= 0 ? w : 0;
      const pct = totalKg > 0 ? (validW / totalKg) * 100 : 0;
      return `
        <tr>
          <td class="center mono">${row.srNo}</td>
          <td>${esc(row.rejectionDetails)}</td>
          <td class="right mono">${row.weightKg ? validW.toFixed(2) : ''}</td>
          <td>${esc(row.remark)}</td>
          <td class="right mono">${validW > 0 ? `${pct.toFixed(1)}%` : ''}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <table class="doc-box">
      <tr>
        <td style="width:24%">Version: ${esc(meta.version)}</td>
        <td style="width:52%; font-weight:700">${esc(meta.department)}</td>
        <td style="width:24%; font-weight:700">${esc(meta.code)}</td>
      </tr>
      <tr>
        <td>Last Updated: ${esc(meta.lastUpdated)}</td>
        <td>Subject: <strong>${esc(meta.subject)}</strong></td>
        <td>Written By: ${esc(meta.writtenBy)}</td>
      </tr>
    </table>

    <table class="doc-box" style="margin-top:8px">
      <tr>
        <td style="width:16%; font-weight:700">Line</td>
        <td style="width:28%">${esc(d.line || '—')}</td>
        <td style="width:18%; font-weight:700">Product details</td>
        <td>${esc(d.productDetails || '—')}</td>
      </tr>
      <tr>
        <td style="font-weight:700">Date</td>
        <td class="mono">${esc(record.productionDate || '—')}</td>
        <td style="font-weight:700">Shift</td>
        <td>${esc(record.shift || '—')}</td>
      </tr>
      ${
        hasProd
          ? `
        <tr>
          <td style="font-weight:700">Production (Kg)</td>
          <td class="mono">${totalProdKg.toFixed(2)} Kg</td>
          <td style="font-weight:700">Rejection %</td>
          <td class="mono" style="font-weight:700">${((totalKg / totalProdKg) * 100).toFixed(2)}%</td>
        </tr>
      `
          : ''
      }
    </table>

    <table class="grid-table" style="margin-top:8px">
      <thead>
        <tr>
          <th style="width:8%">Sr. no</th>
          <th style="width:36%; text-align:left">Rejection details</th>
          <th style="width:15%; text-align:right">Weight (Kg.)</th>
          <th style="width:28%; text-align:left">Remark</th>
          <th style="width:13%; text-align:right">Share (%)</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
        <tr style="background:#eef4f0; font-weight:700">
          <td colspan="2" class="center">Total</td>
          <td class="right mono">${totalKg.toFixed(2)} Kg</td>
          <td style="font-weight:400">${esc(d.totalRemark)}</td>
          <td class="right mono">${totalKg > 0 ? '100.0%' : '0.0%'}</td>
        </tr>
      </tbody>
    </table>

    <table class="doc-box" style="margin-top:12px">
      <tr>
        <td style="width:50%; padding:10px 8px">
          <div><strong>Signature — Operator:</strong></div>
          <div style="margin-top:10px">${esc(d.operatorSignature || '____________________')}</div>
        </td>
        <td style="width:50%; padding:10px 8px">
          <div><strong>Signature — Production manager:</strong></div>
          <div style="margin-top:10px">${esc(d.productionManagerSignature || '____________________')}</div>
        </td>
      </tr>
    </table>
  `;
}

export function buildPrintableSheetsHtml(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
}): { sheetsHtml: string; isLandscapeOnly: boolean } {
  const { record, config, printedBy, printedAt } = params;
  const isLandscapeOnly = record.formType === 'extruder-master-p2';
  let sheetsHtml = '';

  if (record.formType === 'extruder-master-combined') {
    const combined = record.data as ExtruderMasterCombinedData;
    sheetsHtml = `
      <div class="sheet page-break">
        <div class="sheet-body">
          ${renderBrandHeaderHtml({ record, config, sideBadge: 'Front Side — Page 1 of 2' })}
          ${renderPage1ContentHtml(record, combined.page1, config)}
        </div>
        ${renderBrandFooterHtml({ config, printedBy, printedAt, pageNote: 'Page 1 of 2 (Front)' })}
      </div>
      <div class="sheet">
        <div class="sheet-body">
          ${renderBrandHeaderHtml({ record, config, sideBadge: 'Back Side — Page 2 of 2' })}
          ${renderPage2ContentHtml(record, combined.page2, config)}
        </div>
        ${renderBrandFooterHtml({ config, printedBy, printedAt, pageNote: 'Page 2 of 2 (Back)' })}
      </div>
    `;
  } else if (record.formType === 'extruder-master-p1') {
    sheetsHtml = `
      <div class="sheet">
        <div class="sheet-body">
          ${renderBrandHeaderHtml({ record, config, sideBadge: 'Page 1 of 2' })}
          ${renderPage1ContentHtml(record, record.data as ExtruderPage1Data, config)}
        </div>
        ${renderBrandFooterHtml({ config, printedBy, printedAt, pageNote: 'Page 1 of 2' })}
      </div>
    `;
  } else if (record.formType === 'extruder-master-p2') {
    sheetsHtml = `
      <div class="sheet">
        <div class="sheet-body">
          ${renderBrandHeaderHtml({ record, config, sideBadge: 'Page 2 of 2' })}
          ${renderPage2ContentHtml(record, record.data as ExtruderPage2Data, config)}
        </div>
        ${renderBrandFooterHtml({ config, printedBy, printedAt, pageNote: 'Page 2 of 2' })}
      </div>
    `;
  } else if (record.formType === 'belling-machine-report') {
    sheetsHtml = `
      <div class="sheet">
        <div class="sheet-body">
          ${renderBrandHeaderHtml({ record, config })}
          ${renderBellingContentHtml(record, record.data as BellingMachineData)}
        </div>
        ${renderBrandFooterHtml({ config, printedBy, printedAt, pageNote: 'Single Page Report' })}
      </div>
    `;
  } else {
    sheetsHtml = `
      <div class="sheet">
        <div class="sheet-body">
          ${renderBrandHeaderHtml({ record, config })}
          ${renderRejectionContentHtml(record, record.data as DailyRejectionData)}
        </div>
        ${renderBrandFooterHtml({ config, printedBy, printedAt, pageNote: 'Single Page Report' })}
      </div>
    `;
  }

  return { sheetsHtml, isLandscapeOnly };
}

/**
 * Builds a complete, standalone, print-ready HTML document for A4 output.
 * Used inside the live Print Preview modal iframe and standalone offline downloads.
 */
export function buildPrintableHtmlDocument(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt?: string;
}): string {
  const { record, config, printedBy } = params;
  const printedAt =
    params.printedAt ??
    new Date().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

  const { sheetsHtml, isLandscapeOnly } = buildPrintableSheetsHtml({
    record,
    config,
    printedBy,
    printedAt,
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(record.id)} — ${esc(record.applicationName)}</title>
  <style>
    @page {
      size: A4 ${isLandscapeOnly ? 'landscape' : 'portrait'};
      margin: 9mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e9eeeb;
      color: #0f172a;
      font-family: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
      font-size: 9pt;
      line-height: 1.3;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: ${isLandscapeOnly ? '277mm' : '192mm'};
      margin: 14px auto;
      padding: 10mm 10mm 8mm;
      background: #ffffff;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: ${isLandscapeOnly ? '186mm' : '270mm'};
    }
    .sheet-body {
      flex: 1;
    }
    .page-break {
      page-break-after: always;
      break-after: page;
    }
    .brand-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      border-bottom: 2px solid #005c32;
      padding-bottom: 7px;
      margin-bottom: 8px;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-logo {
      height: 28px;
      width: auto;
      object-fit: contain;
    }
    .company-name {
      font-size: 11.5pt;
      font-weight: 700;
      color: #0f1f16;
    }
    .company-division {
      font-size: 8pt;
      color: #374151;
    }
    .brand-right {
      text-align: right;
      font-size: 8pt;
      line-height: 1.45;
      color: #1f2937;
    }
    .doc-box {
      width: 100%;
      border-collapse: collapse;
    }
    .doc-box td {
      border: 1px solid #1f2937;
      padding: 4px 7px;
      font-size: 8.5pt;
      vertical-align: top;
    }
    .grid-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    .grid-table th, .grid-table td {
      border: 1px solid #1f2937;
      padding: 3.5px 5px;
      font-size: 8pt;
      word-wrap: break-word;
    }
    .grid-table th {
      background: #eef4f0;
      font-weight: 700;
      text-align: center;
    }
    .compact-matrix th, .compact-matrix td {
      padding: 2px 3.5px;
      font-size: 7.1pt;
      line-height: 1.15;
    }
    .sub-note {
      margin: 8px 0 5px;
      font-size: 8.5pt;
    }
    .section-label {
      font-weight: 700;
      margin: 10px 0 5px;
      font-size: 9pt;
    }
    .centered-heading {
      text-align: center;
      font-weight: 700;
      margin: 9px 0 4px;
      font-size: 9.5pt;
    }
    .remarks-box {
      border: 1px solid #1f2937;
      min-height: 54px;
      padding: 6px 8px;
      white-space: pre-wrap;
      font-size: 8.5pt;
    }
    .mono {
      font-family: 'IBM Plex Mono', Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .brand-footer {
      margin-top: 10px;
      padding-top: 6px;
      border-top: 1.5px solid #005c32;
      font-size: 7.4pt;
      color: #374151;
      line-height: 1.4;
    }
    .footer-address {
      color: #0f1f16;
    }
    .footer-meta {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 3px;
    }
    .footer-note {
      margin-top: 2px;
      font-size: 7pt;
      color: #4b5563;
    }
    @media print {
      html, body {
        background: #ffffff !important;
      }
      .sheet {
        margin: 0 !important;
        padding: 0 !important;
        max-width: none !important;
        box-shadow: none !important;
        min-height: ${isLandscapeOnly ? '182mm' : '268mm'};
      }
    }
  </style>
</head>
<body>
  ${sheetsHtml}
</body>
</html>`;
}
