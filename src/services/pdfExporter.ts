import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  HULIOT_LOGO_DATA_URL,
  HULIOT_LOGO_HEIGHT,
  HULIOT_LOGO_WIDTH,
} from '../config/huliotLogoDataUrl';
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

const BRAND_DEEP_RGB: [number, number, number] = [0, 92, 50];
const HEADER_FILL_RGB: [number, number, number] = [238, 244, 240];
const BORDER_RGB: [number, number, number] = [55, 65, 81];
const INK_DARK_RGB: [number, number, number] = [15, 31, 22];
const INK_MUTED_RGB: [number, number, number] = [75, 85, 99];

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallbackY;
}

function drawPageHeader(params: {
  doc: jsPDF;
  record: ApplicationRecord;
  config: AppConfiguration;
  sideBadge?: string;
}): number {
  const { doc, record, config, sideBadge } = params;
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 10;

  // Render official Huliot logo at exact aspect ratio
  const logoH = 6.2;
  const logoW = logoH * (HULIOT_LOGO_WIDTH / HULIOT_LOGO_HEIGHT);
  doc.addImage(HULIOT_LOGO_DATA_URL, 'PNG', marginX, 8, logoW, logoH);

  // Company Name & Division right next to logo
  const textX = marginX + logoW + 3.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK_DARK_RGB);
  doc.text(config.companyName, textX, 11.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...INK_MUTED_RGB);
  doc.text(config.companyDivision, textX, 14.5);

  // Right-side metadata
  const rightX = pageWidth - marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK_DARK_RGB);
  doc.text(`Application ID: ${record.id}`, rightX, 9.8, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  const statusLine = `Status: ${record.status === 'completed' ? 'Completed' : 'Draft'}${
    sideBadge ? `  |  ${sideBadge}` : ''
  }`;
  doc.text(statusLine, rightX, 13.0, { align: 'right' });
  doc.text(`Recorded By: ${record.createdByName}`, rightX, 16.0, { align: 'right' });

  // Green brand divider rule
  doc.setDrawColor(...BRAND_DEEP_RGB);
  doc.setLineWidth(0.55);
  doc.line(marginX, 17.8, pageWidth - marginX, 17.8);

  return 20.5;
}

function drawPageFooter(params: {
  doc: jsPDF;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
  pageNote: string;
}): void {
  const { doc, config, printedBy, printedAt, pageNote } = params;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const footerTop = pageHeight - 15.5;

  doc.setDrawColor(...BRAND_DEEP_RGB);
  doc.setLineWidth(0.45);
  doc.line(marginX, footerTop, pageWidth - marginX, footerTop);

  // Address line
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...INK_DARK_RGB);
  const addressLine = `${config.companyName} — ${config.companyAddress}`;
  const wrappedAddress = doc.splitTextToSize(addressLine, pageWidth - marginX * 2);
  doc.text(wrappedAddress[0] || addressLine, marginX, footerTop + 3.8);

  // Printed by + date + page number
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(...INK_MUTED_RGB);
  const userLine = `Printed By: ${printedBy.displayName} (@${printedBy.username} · ${printedBy.role})`;
  doc.text(userLine, marginX, footerTop + 7.5);
  doc.text(`Printed Date: ${printedAt}`, pageWidth / 2 + 12, footerTop + 7.5, {
    align: 'center',
  });
  doc.text(pageNote, pageWidth - marginX, footerTop + 7.5, { align: 'right' });

  // Custom Admin footer note
  if (config.printFooterNote) {
    doc.setFontSize(6.6);
    doc.text(config.printFooterNote, marginX, footerTop + 11.0);
  }
}

function renderPage1Pdf(params: {
  doc: jsPDF;
  record: ApplicationRecord;
  d: ExtruderPage1Data;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
  sideBadge: string;
  pageNote: string;
}): void {
  const { doc, record, d, config, printedBy, printedAt, sideBadge, pageNote } = params;
  const meta = FORM_DEFINITIONS['extruder-master-p1'];
  const startY = drawPageHeader({ doc, record, config, sideBadge });

  // Document Control Box
  autoTable(doc, {
    startY,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.0,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `Version: ${meta.version}`,
        { content: config.companyDivision, styles: { fontStyle: 'bold' } },
        { content: meta.code, styles: { fontStyle: 'bold' } },
      ],
      [
        `Last Updated: ${meta.lastUpdated}`,
        { content: `Subject: ${meta.subject}`, colSpan: 2, styles: { fontStyle: 'bold' } },
      ],
      ['1 of 2 Page (Front Side)', { content: `Written By: ${meta.writtenBy}`, colSpan: 2 }],
    ],
    columnStyles: {
      0: { cellWidth: 48 },
      1: { cellWidth: 102 },
      2: { cellWidth: 40 },
    },
  });

  // Pipe / Line / Shift Identification
  autoTable(doc, {
    startY: getLastTableY(doc, startY) + 3,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.0,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `Pipe Description: ${d.pipeDescription || '—'}`,
        `Production Line No.: ${d.productionLineNo || '—'}`,
        `Pipe Head: ${d.pipeHeadDescription || '—'}`,
      ],
      [
        `Date: ${record.productionDate || '—'}`,
        `Shift: ${record.shift || '—'}`,
        `Line:- ${d.lineRef || '—'}`,
      ],
    ],
  });

  // Engineering Note + Raw Materials Heading
  let cursorY = getLastTableY(doc, startY) + 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK_DARK_RGB);
  doc.text('1. Note = * for the dimension 32 - 75 is not required.', 10, cursorY);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Raw materials', 10, cursorY + 4.5);

  // Raw Materials Table
  autoTable(doc, {
    startY: cursorY + 6.5,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    headStyles: {
      fillColor: HEADER_FILL_RGB,
      textColor: INK_DARK_RGB,
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'center',
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    styles: {
      fontSize: 7.8,
      cellPadding: 2.0,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    head: [
      [
        'Material Name',
        'Rpm',
        'PP Description',
        'Extruder A',
        'Extruder B',
        'Extruder C',
        'Strips',
        'Notes',
      ],
    ],
    body: d.rawMaterials.map((row) => [
      { content: row.materialName, styles: { fontStyle: 'bold' } },
      { content: row.rpm || '', styles: { halign: 'center' } },
      row.ppDescription || '',
      { content: row.extruderA || '', styles: { halign: 'center' } },
      { content: row.extruderB || '', styles: { halign: 'center' } },
      { content: row.extruderC || '', styles: { halign: 'center' } },
      { content: row.strips || '', styles: { halign: 'center' } },
      row.notes || '',
    ]),
    columnStyles: {
      0: { cellWidth: 30 },
      1: { cellWidth: 16 },
      2: { cellWidth: 42 },
      3: { cellWidth: 19 },
      4: { cellWidth: 19 },
      5: { cellWidth: 19 },
      6: { cellWidth: 17 },
      7: { cellWidth: 28 },
    },
  });

  // Line Parameters
  cursorY = getLastTableY(doc, cursorY) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Line Parameters:-', 10, cursorY);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.4,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `1. Haul-off speed (m/min): ${d.haulOffSpeed || '—'}`,
        `2. Product mass (gm/m): ${d.productMass || '—'}`,
        `3. Line Capacity (Kg/hr): ${d.lineCapacity || '—'}`,
      ],
    ],
  });

  // Remarks
  cursorY = getLastTableY(doc, cursorY) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Remarks:-', 10, cursorY);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 3,
      minCellHeight: 22,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [[d.remarks || '—']],
  });

  drawPageFooter({ doc, config, printedBy, printedAt, pageNote });
}

function renderPage2Pdf(params: {
  doc: jsPDF;
  record: ApplicationRecord;
  d: ExtruderPage2Data;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
  sideBadge: string;
  pageNote: string;
}): void {
  const { doc, record, d, config, printedBy, printedAt, sideBadge, pageNote } = params;
  const meta = FORM_DEFINITIONS['extruder-master-p2'];
  const startY = drawPageHeader({ doc, record, config, sideBadge });

  // Compact Document Control + Run Row so all 37 parameter rows fit on 1 clean A4 sheet
  autoTable(doc, {
    startY,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 1.4,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.22,
    },
    body: [
      [
        `Version: ${meta.version}  |  Updated: ${meta.lastUpdated}`,
        { content: `${config.companyDivision} — ${meta.subject}`, styles: { fontStyle: 'bold' } },
        { content: `${meta.code} · 2 of 2 Page`, styles: { fontStyle: 'bold', halign: 'right' } },
      ],
      [
        `Date: ${record.productionDate || '—'}  |  Shift: ${record.shift || '—'}`,
        `Line No.: ${d.productionLineNo || '—'}  |  Pipe: ${d.pipeDescription || '—'}`,
        `Written By: ${meta.writtenBy}`,
      ],
    ],
  });

  const matrixBody: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] =
    ALL_PAGE2_PARAMETER_ROWS.map((rowDef) => {
      const rowVal = d.parameters[rowDef.id] ?? createEmptyPage2Row();
      const cells: (string | { content: string; styles?: Record<string, unknown> })[] = [
        { content: rowDef.label, styles: { fontStyle: 'normal', halign: 'left' } },
      ];
      for (const ch of EXTRUDER_CHANNELS) {
        cells.push({ content: rowVal[ch.key].req || '', styles: { halign: 'center' } });
        cells.push({ content: rowVal[ch.key].actual || '', styles: { halign: 'center' } });
      }
      return cells;
    });

  // Add Signature & Date sign-off row at bottom of matrix
  matrixBody.push([
    {
      content: `Signature: ${d.signature || '________________'}`,
      colSpan: 5,
      styles: { fontStyle: 'bold', halign: 'left', cellPadding: 2.0 },
    },
    {
      content: `Date: ${d.signatureDate || '____-__-__'}`,
      colSpan: 4,
      styles: { fontStyle: 'bold', halign: 'left', cellPadding: 2.0 },
    },
  ]);

  autoTable(doc, {
    startY: getLastTableY(doc, startY) + 2,
    margin: { left: 10, right: 10, bottom: 18 },
    theme: 'grid',
    headStyles: {
      fillColor: HEADER_FILL_RGB,
      textColor: INK_DARK_RGB,
      fontStyle: 'bold',
      fontSize: 6.7,
      halign: 'center',
      cellPadding: 1.2,
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
    },
    styles: {
      fontSize: 6.5,
      cellPadding: 1.05,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    head: [
      [
        { content: 'Parameter', rowSpan: 2, styles: { halign: 'left', valign: 'middle' } },
        { content: 'A', colSpan: 2 },
        { content: 'B', colSpan: 2 },
        { content: 'C', colSpan: 2 },
        { content: 'Green Extruder', colSpan: 2 },
      ],
      ['Req.', 'Act.', 'Req.', 'Act.', 'Req.', 'Act.', 'Req.', 'Act.'],
    ],
    body: matrixBody,
    columnStyles: {
      0: { cellWidth: 54 },
    },
  });

  const endY = getLastTableY(doc, startY) + 3.5;
  if (endY < doc.internal.pageSize.getHeight() - 17) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK_MUTED_RGB);
    doc.text('Note: * for the dimension 32 - 75 is not required.', 10, endY);
  }

  drawPageFooter({ doc, config, printedBy, printedAt, pageNote });
}

function renderBellingPdf(params: {
  doc: jsPDF;
  record: ApplicationRecord;
  d: BellingMachineData;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
}): void {
  const { doc, record, d, config, printedBy, printedAt } = params;
  const meta = FORM_DEFINITIONS['belling-machine-report'];
  const startY = drawPageHeader({ doc, record, config });

  autoTable(doc, {
    startY,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.0,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `Version: ${meta.version}`,
        { content: meta.department, styles: { fontStyle: 'bold' } },
        { content: meta.code, styles: { fontStyle: 'bold' } },
      ],
      [
        `Last Updated: ${meta.lastUpdated}`,
        { content: `Subject: ${meta.subject}`, styles: { fontStyle: 'bold' } },
        `Written By: ${meta.writtenBy}`,
      ],
    ],
  });

  autoTable(doc, {
    startY: getLastTableY(doc, startY) + 3,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.0,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        { content: 'Product Details', styles: { fontStyle: 'bold' } },
        { content: d.productDetails || '—', colSpan: 3 },
      ],
      [
        { content: 'Date', styles: { fontStyle: 'bold' } },
        record.productionDate || '—',
        { content: 'Shift', styles: { fontStyle: 'bold' } },
        record.shift || '—',
      ],
    ],
  });

  let cursorY = getLastTableY(doc, startY) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...INK_DARK_RGB);
  doc.text('Heating', doc.internal.pageSize.getWidth() / 2, cursorY, { align: 'center' });

  const heatingBody: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] =
    BELLING_HEATING_ZONES.map((z) => {
      const row: (string | { content: string; styles?: Record<string, unknown> })[] = [
        { content: z.label, styles: { fontStyle: 'bold' } },
      ];
      for (const o of BELLING_OVEN_CHANNELS) {
        row.push({ content: d.heating[z.key][o.key].req || '', styles: { halign: 'center' } });
        row.push({ content: d.heating[z.key][o.key].actual || '', styles: { halign: 'center' } });
      }
      return row;
    });
  heatingBody.push([
    { content: 'Heating Time (Sec)', styles: { fontStyle: 'bold' } },
    { content: d.heatingTimeSec || '—', colSpan: 8 },
  ]);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    headStyles: {
      fillColor: HEADER_FILL_RGB,
      textColor: INK_DARK_RGB,
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    styles: {
      fontSize: 7.8,
      cellPadding: 2.0,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    head: [
      [
        { content: 'Heating details', rowSpan: 2, styles: { valign: 'middle' } },
        { content: 'Oven 1', colSpan: 2 },
        { content: 'Oven 2', colSpan: 2 },
        { content: 'Oven 3', colSpan: 2 },
        { content: 'Oven 4', colSpan: 2 },
      ],
      ['Req. °C', 'Act. °C', 'Req. °C', 'Act. °C', 'Req. °C', 'Act. °C', 'Req. °C', 'Act. °C'],
    ],
    body: heatingBody,
  });

  cursorY = getLastTableY(doc, cursorY) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Socket Formation Details', doc.internal.pageSize.getWidth() / 2, cursorY, {
    align: 'center',
  });

  const mandrelLine = `Single [${d.mandrelSelection === 'Single' ? 'X' : ' '}]   Double [${
    d.mandrelSelection === 'Double' ? 'X' : ' '
  }]   Triple [${d.mandrelSelection === 'Triple' ? 'X' : ' '}]${
    d.mandrelDetails ? ` — ${d.mandrelDetails}` : ''
  }`;

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        { content: 'Delay Blowing L1 (Sec)', styles: { fontStyle: 'bold' } },
        d.delayBlowingL1Sec || '—',
        { content: 'Delay Blowing L2 (Sec)', styles: { fontStyle: 'bold' } },
        d.delayBlowingL2Sec || '—',
      ],
      [
        { content: 'Delay Blowing L3 (Sec)', styles: { fontStyle: 'bold' } },
        { content: d.delayBlowingL3Sec || '—', colSpan: 3 },
      ],
      [
        { content: 'Blowing Pressure (Bar)', styles: { fontStyle: 'bold' } },
        d.blowingPressureBar || '—',
        { content: 'Pre Blowing Pressure (Bar)', styles: { fontStyle: 'bold' } },
        d.preBlowingPressureBar || '—',
      ],
      [
        { content: 'Running with Mandrel Selection', styles: { fontStyle: 'bold' } },
        { content: mandrelLine, colSpan: 3 },
      ],
      [
        { content: 'Blowing Time (sec)', styles: { fontStyle: 'bold' } },
        { content: d.blowingTimeSec || '—', colSpan: 3 },
      ],
    ],
  });

  cursorY = getLastTableY(doc, cursorY) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Machine Position Regulation', doc.internal.pageSize.getWidth() / 2, cursorY, {
    align: 'center',
  });

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    headStyles: {
      fillColor: HEADER_FILL_RGB,
      textColor: INK_DARK_RGB,
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      halign: 'center',
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    head: [
      [
        'Auto Adjust Entry Belt (mm)',
        'Auto Adjust Checking Plate (mm)',
        'Auto Adjust Mobile Plane (mm)',
      ],
    ],
    body: [
      [
        d.autoAdjustEntryBeltMm || '—',
        d.autoAdjustCheckingPlateMm || '—',
        d.autoAdjustMobilePlaneMm || '—',
      ],
    ],
  });

  autoTable(doc, {
    startY: getLastTableY(doc, cursorY) + 4,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `Signature: ${d.signature || '________________'}`,
        `Operator Name: ${d.operatorName || '________________'}`,
      ],
    ],
  });

  const noteY = getLastTableY(doc, cursorY) + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Note:- Temperature Tolerance +/- 10 C', doc.internal.pageSize.getWidth() / 2, noteY, {
    align: 'center',
  });

  drawPageFooter({
    doc,
    config,
    printedBy,
    printedAt,
    pageNote: 'Single Page Report',
  });
}

function renderRejectionPdf(params: {
  doc: jsPDF;
  record: ApplicationRecord;
  d: DailyRejectionData;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
}): void {
  const { doc, record, d, config, printedBy, printedAt } = params;
  const meta = FORM_DEFINITIONS['daily-rejection-report'];
  const startY = drawPageHeader({ doc, record, config });

  const totalKg = d.rows.reduce((sum, r) => {
    const n = parseFloat(r.weightKg);
    return sum + (Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0);
  const totalProdKg = parseFloat(d.totalProductionKg);
  const hasProd = Number.isFinite(totalProdKg) && totalProdKg > 0;

  autoTable(doc, {
    startY,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.0,
      cellPadding: 1.8,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `Version: ${meta.version}`,
        { content: meta.department, styles: { fontStyle: 'bold' } },
        { content: meta.code, styles: { fontStyle: 'bold' } },
      ],
      [
        `Last Updated: ${meta.lastUpdated}`,
        { content: `Subject: ${meta.subject}`, styles: { fontStyle: 'bold' } },
        `Written By: ${meta.writtenBy}`,
      ],
    ],
  });

  const metaRows: (string | { content: string; styles?: Record<string, unknown> })[][] = [
    [
      { content: 'Line', styles: { fontStyle: 'bold' } },
      d.line || '—',
      { content: 'Product details', styles: { fontStyle: 'bold' } },
      d.productDetails || '—',
    ],
    [
      { content: 'Date', styles: { fontStyle: 'bold' } },
      record.productionDate || '—',
      { content: 'Shift', styles: { fontStyle: 'bold' } },
      record.shift || '—',
    ],
  ];
  if (hasProd) {
    metaRows.push([
      { content: 'Production (Kg)', styles: { fontStyle: 'bold' } },
      `${totalProdKg.toFixed(2)} Kg`,
      { content: 'Rejection %', styles: { fontStyle: 'bold' } },
      { content: `${((totalKg / totalProdKg) * 100).toFixed(2)}%`, styles: { fontStyle: 'bold' } },
    ]);
  }

  autoTable(doc, {
    startY: getLastTableY(doc, startY) + 2.5,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.0,
      cellPadding: 1.8,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: metaRows,
  });

  const bodyRows: (string | number | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] =
    d.rows.map((row) => {
      const w = parseFloat(row.weightKg);
      const validW = Number.isFinite(w) && w >= 0 ? w : 0;
      const pct = totalKg > 0 ? (validW / totalKg) * 100 : 0;
      return [
        { content: String(row.srNo), styles: { halign: 'center' } },
        row.rejectionDetails,
        { content: row.weightKg ? validW.toFixed(2) : '', styles: { halign: 'right' } },
        row.remark || '',
        { content: validW > 0 ? `${pct.toFixed(1)}%` : '', styles: { halign: 'right' } },
      ];
    });

  bodyRows.push([
    { content: 'Total', colSpan: 2, styles: { fontStyle: 'bold', halign: 'center', fillColor: HEADER_FILL_RGB } },
    {
      content: `${totalKg.toFixed(2)} Kg`,
      styles: { fontStyle: 'bold', halign: 'right', fillColor: HEADER_FILL_RGB },
    },
    { content: d.totalRemark || '', styles: { fillColor: HEADER_FILL_RGB } },
    {
      content: totalKg > 0 ? '100.0%' : '0.0%',
      styles: { fontStyle: 'bold', halign: 'right', fillColor: HEADER_FILL_RGB },
    },
  ]);

  autoTable(doc, {
    startY: getLastTableY(doc, startY) + 2.5,
    margin: { left: 10, right: 10, bottom: 18 },
    theme: 'grid',
    headStyles: {
      fillColor: HEADER_FILL_RGB,
      textColor: INK_DARK_RGB,
      fontStyle: 'bold',
      fontSize: 7.8,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    styles: {
      fontSize: 7.6,
      cellPadding: 1.55,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    head: [['Sr. no', 'Rejection details', 'Weight (Kg.)', 'Remark', 'Share (%)']],
    body: bodyRows,
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' },
      1: { cellWidth: 68 },
      2: { cellWidth: 28, halign: 'right' },
      3: { cellWidth: 56 },
      4: { cellWidth: 24, halign: 'right' },
    },
  });

  autoTable(doc, {
    startY: getLastTableY(doc, startY) + 3.5,
    margin: { left: 10, right: 10 },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 3,
      textColor: INK_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.25,
    },
    body: [
      [
        `Signature — Operator:\n\n${d.operatorSignature || '____________________'}`,
        `Signature — Production manager:\n\n${d.productionManagerSignature || '____________________'}`,
      ],
    ],
  });

  drawPageFooter({
    doc,
    config,
    printedBy,
    printedAt,
    pageNote: 'Single Page Report',
  });
}

function buildRecordPdfDocument(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
}): { doc: jsPDF; fileName: string } {
  const { record, config, printedBy, printedAt } = params;
  const isLandscapeOnly = record.formType === 'extruder-master-p2';

  const doc = new jsPDF({
    orientation: isLandscapeOnly ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  if (record.formType === 'extruder-master-combined') {
    const combined = record.data as ExtruderMasterCombinedData;
    renderPage1Pdf({
      doc,
      record,
      d: combined.page1,
      config,
      printedBy,
      printedAt,
      sideBadge: 'Front Side — Page 1 of 2',
      pageNote: 'Page 1 of 2 (Front)',
    });
    doc.addPage('a4', 'portrait');
    renderPage2Pdf({
      doc,
      record,
      d: combined.page2,
      config,
      printedBy,
      printedAt,
      sideBadge: 'Back Side — Page 2 of 2',
      pageNote: 'Page 2 of 2 (Back)',
    });
  } else if (record.formType === 'extruder-master-p1') {
    renderPage1Pdf({
      doc,
      record,
      d: record.data as ExtruderPage1Data,
      config,
      printedBy,
      printedAt,
      sideBadge: 'Page 1 of 2',
      pageNote: 'Page 1 of 2',
    });
  } else if (record.formType === 'extruder-master-p2') {
    renderPage2Pdf({
      doc,
      record,
      d: record.data as ExtruderPage2Data,
      config,
      printedBy,
      printedAt,
      sideBadge: 'Page 2 of 2',
      pageNote: 'Page 2 of 2',
    });
  } else if (record.formType === 'belling-machine-report') {
    renderBellingPdf({
      doc,
      record,
      d: record.data as BellingMachineData,
      config,
      printedBy,
      printedAt,
    });
  } else {
    renderRejectionPdf({
      doc,
      record,
      d: record.data as DailyRejectionData,
      config,
      printedBy,
      printedAt,
    });
  }

  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    doc,
    fileName: `${safeId}_${record.formType}.pdf`,
  };
}

/**
 * Generates the exact native A4 PDF as a Blob for private Supabase Storage archiving.
 * Uses the identical jsPDF layout, Huliot PNG logo, form fields, calculations, and footer.
 */
export function buildRecordPdfBlob(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
}): { blob: Blob; fileName: string } {
  const { doc, fileName } = buildRecordPdfDocument(params);
  const blob = doc.output('blob');
  return { blob, fileName };
}

/**
 * Generates and downloads a true native A4 vector PDF directly in the browser,
 * complete with official Huliot PNG logo, company header, tables, and branded footer.
 */
export function downloadRecordAsPdf(params: {
  record: ApplicationRecord;
  config: AppConfiguration;
  printedBy: UserProfile;
  printedAt: string;
}): void {
  const { doc, fileName } = buildRecordPdfDocument(params);
  doc.save(fileName);
}
