import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb, degrees } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';

// Crisp pure Microsoft Word / Excel palette
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const ORANGE_TITLE = rgb(235 / 255, 132 / 255, 52 / 255); // Report's exact section heading orange
const HEADER_NAVY = rgb(31 / 255, 56 / 255, 100 / 255); // Classic Word Navy (#1F3864)
const BAR_BLUE = rgb(31 / 255, 78 / 255, 121 / 255); // Classic Excel Navy Blue (#1F4E79)
const CURVE_RED = rgb(186 / 255, 24 / 255, 24 / 255); // Classic Excel Dark Red (#BA1818)
const GRID_LIGHT = rgb(210 / 255, 214 / 255, 220 / 255); // Subtle Excel horizontal chart gridlines
const P1_COLOR = rgb(191 / 255, 87 / 255, 0 / 255); // Readable dark orange for Priorité 1
const P2_COLOR = rgb(31 / 255, 78 / 255, 145 / 255); // Readable dark blue for Priorité 2
const P3_COLOR = rgb(45 / 255, 55 / 255, 72 / 255); // Readable dark slate for Priorité 3
const P1_BG = rgb(255 / 255, 249 / 255, 240 / 255); // Very subtle warm tint for P1 rows (matches original gently)

// Exact 12 Pareto-ranked anomalies (Total = 102 occurrences, 100% verified!)
const PARETO_DATA = [
  {
    rang: 1,
    chartLabel: 'Encrassement (poussière)',
    tableLabel: 'Encrassement (poussière)',
    count: 22,
    pct: '21,6 %',
    cumPct: 21.57,
    cumStr: '21,6 %',
    priority: 'Priorité 1 (Critique / Masse)',
    level: 1,
  },
  {
    rang: 2,
    chartLabel: 'Fermeture / Enveloppe',
    tableLabel: 'Fermeture / Enveloppe abîmée',
    count: 18,
    pct: '17,6 %',
    cumPct: 39.22,
    cumStr: '39,2 %',
    priority: 'Priorité 1 (Critique / Masse)',
    level: 1,
  },
  {
    rang: 3,
    chartLabel: 'Défaut de raccordement',
    tableLabel: 'Défaut de raccordement',
    count: 15,
    pct: '14,7 %',
    cumPct: 53.92,
    cumStr: '53,9 %',
    priority: 'Priorité 1 (Critique / Masse)',
    level: 1,
  },
  {
    rang: 4,
    chartLabel: 'Câblage désordonné',
    tableLabel: 'Câblage désordonné',
    count: 13,
    pct: '12,7 %',
    cumPct: 66.67,
    cumStr: '66,7 %',
    priority: 'Priorité 1 (Critique / Masse)',
    level: 1,
  },
  {
    rang: 5,
    chartLabel: 'Branchement direct',
    tableLabel: 'Branchement direct',
    count: 9,
    pct: '8,8 %',
    cumPct: 75.49,
    cumStr: '75,5 %',
    priority: 'Priorité 2 (Conformité / Appareillage)',
    level: 2,
  },
  {
    rang: 6,
    chartLabel: 'Disjoncteur général amont',
    tableLabel: 'Disjoncteur général amont',
    count: 5,
    pct: '4,9 %',
    cumPct: 80.39,
    cumStr: '80,4 %',
    priority: 'Priorité 2 (Conformité / Appareillage)',
    level: 2,
  },
  {
    rang: 7,
    chartLabel: 'Détérioration de borniers',
    tableLabel: 'Détérioration de borniers',
    count: 5,
    pct: '4,9 %',
    cumPct: 85.29,
    cumStr: '85,3 %',
    priority: 'Priorité 2 (Conformité / Appareillage)',
    level: 2,
  },
  {
    rang: 8,
    chartLabel: 'Absence disj. monophasés',
    tableLabel: 'Absence de disjoncteurs monophasés',
    count: 4,
    pct: '3,9 %',
    cumPct: 89.22,
    cumStr: '89,2 %',
    priority: 'Priorité 2 (Conformité / Appareillage)',
    level: 2,
  },
  {
    rang: 9,
    chartLabel: 'Prises triphasées (fermeture)',
    tableLabel: 'Prises triphasées 380\u00A0V (fermeture)',
    count: 4,
    pct: '3,9 %',
    cumPct: 93.14,
    cumStr: '93,1 %',
    priority: 'Priorité 3 (Ciblée / Ponctuelle)',
    level: 3,
  },
  {
    rang: 10,
    chartLabel: 'Absence disj. triphasés',
    tableLabel: 'Absence de disjoncteurs triphasés',
    count: 3,
    pct: '2,9 %',
    cumPct: 96.08,
    cumStr: '96,1 %',
    priority: 'Priorité 3 (Ciblée / Ponctuelle)',
    level: 3,
  },
  {
    rang: 11,
    chartLabel: 'Prises monophasées (ferm.)',
    tableLabel: 'Prises monophasées 220\u00A0V (fermeture)',
    count: 3,
    pct: '2,9 %',
    cumPct: 99.02,
    cumStr: '99,0 %',
    priority: 'Priorité 3 (Ciblée / Ponctuelle)',
    level: 3,
  },
  {
    rang: 12,
    chartLabel: 'Absence interr. différentiel',
    tableLabel: 'Absence d’interrupteur différentiel',
    count: 1,
    pct: '1,0 %',
    cumPct: 100.0,
    cumStr: '100,0 %',
    priority: 'Priorité 3 (Ciblée / Ponctuelle)',
    level: 3,
  },
];

// ============================================================================
// TEXT & DRAWING HELPERS
// ============================================================================
function wrapLines(text, font, size, maxWidth) {
  const words = text.split(/ +/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawRichParagraph(page, runs, x, y, maxWidth, size, lineHeight, { justify = true } = {}) {
  const tokens = [];
  for (const r of runs) {
    const parts = r.text.split(/( +)/);
    for (const p of parts) {
      if (!p) continue;
      if (/^ +$/.test(p)) tokens.push({ space: true, font: r.font, text: ' ' });
      else tokens.push({ space: false, font: r.font, text: p, color: r.color || BLACK });
    }
  }

  const lines = [];
  let cur = [];
  let curW = 0;
  for (const tok of tokens) {
    if (tok.space) {
      if (cur.length === 0) continue;
      const spW = tok.font.widthOfTextAtSize(' ', size);
      cur.push({ ...tok, w: spW });
      curW += spW;
    } else {
      const w = tok.font.widthOfTextAtSize(tok.text, size);
      if (cur.length > 0 && curW + w > maxWidth) {
        while (cur.length > 0 && cur[cur.length - 1].space) curW -= cur.pop().w;
        lines.push(cur);
        cur = [{ ...tok, w }];
        curW = w;
      } else {
        cur.push({ ...tok, w });
        curW += w;
      }
    }
  }
  while (cur.length > 0 && cur[cur.length - 1].space) cur.pop();
  if (cur.length > 0) lines.push(cur);

  let cy = y;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const spaceIndices = [];
    let wordsW = 0;
    for (let j = 0; j < line.length; j++) {
      if (line[j].space) spaceIndices.push(j);
      else wordsW += line[j].w;
    }
    const extraGap =
      justify && !isLast && spaceIndices.length >= 2
        ? (maxWidth - wordsW) / spaceIndices.length
        : null;
    const useJustify = extraGap !== null && extraGap > 1.5 && extraGap < 12;

    let wx = x;
    for (const tok of line) {
      if (tok.space) {
        wx += useJustify ? extraGap : tok.w;
      } else {
        page.drawText(tok.text, { x: wx, y: cy, size, font: tok.font, color: tok.color || BLACK });
        wx += tok.w;
      }
    }
    cy -= lineHeight;
  }
  return cy;
}

function drawDashedLine(page, x1, y1, x2, y2, dashLen, gapLen, thickness, color) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len === 0) return;
  const ux = dx / len;
  const uy = dy / len;
  let dist = 0;
  while (dist < len) {
    const end = Math.min(dist + dashLen, len);
    page.drawLine({
      start: { x: x1 + ux * dist, y: y1 + uy * dist },
      end: { x: x1 + ux * end, y: y1 + uy * end },
      thickness,
      color,
    });
    dist += dashLen + gapLen;
  }
}

function drawCenteredCellText(page, text, x, y, w, h, font, size, color) {
  const tw = font.widthOfTextAtSize(text, size);
  const tx = x + (w - tw) / 2;
  const ty = y + (h - size) / 2 + size * 0.14;
  page.drawText(text, { x: tx, y: ty, size, font, color });
}

// ============================================================================
// PAGE 24 (Soutenance) / PAGE 57 (Complet) — PARETO INTRO + CRISP VECTOR CHART
// ============================================================================
function redrawParetoChartPage(page, fReg, fBold, fItalic, footerNum) {
  const { width, height } = page.getSize();
  const CX = width / 2;
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 88;
  const TEXT_W = width - LEFT * 2; // 419 pt

  // 1. Orange section title (centered, matching original p. 24!)
  const secTitle = 'I. PLAN D’ACTION CORRECTIF PAR PROBLÈME';
  const stW = fBold.widthOfTextAtSize(secTitle, 13.5);
  page.drawText(secTitle, { x: CX - stW / 2, y: 734, size: 13.5, font: fBold, color: ORANGE_TITLE });

  // 2. Subsection heading
  page.drawText('1. HIÉRARCHISATION DES PRIORITÉS D’INTERVENTION (MÉTHODE DE PARETO)', {
    x: LEFT,
    y: 682,
    size: 10.6,
    font: fBold,
    color: BLACK,
  });

  // 3. Exact introductory paragraph (clean justified Word style)
  drawRichParagraph(
    page,
    [
      {
        text: 'L’analyse de Pareto classe les anomalies relevées sur les 22 coffrets (102 occurrences au total) par ordre décroissant afin d’identifier les causes prioritaires qui concentrent environ 80 % des problèmes. Les 4 premières anomalies (encrassement, défaut d’enveloppe/fermeture abîmée, défaut de raccordement et câblage désordonné) représentent ',
        font: fReg,
      },
      { text: '68 occurrences sur 102, soit 66,7 %', font: fBold },
      {
        text: ' (et jusqu’à ',
        font: fReg,
      },
      { text: '75,5 %', font: fBold },
      {
        text: ' en incluant les branchements directs). Cibler ces priorités permet donc de traiter l’essentiel des risques sur site.',
        font: fReg,
      },
    ],
    LEFT,
    644,
    TEXT_W,
    9.9,
    15.0
  );

  // =========================================================================
  // 4. CRISP 100% VECTOR EXCEL/WORD PARETO CHART — PERFECTLY CENTERED ON PAGE!
  // =========================================================================
  const boxW = 508;
  const boxH = 384;
  const boxX = (width - boxW) / 2; // 43.66 pt left & 43.66 pt right — DEAD CENTERED!
  const boxY = 122; // 122..506 (generous breathing room above footer 52 & below intro text ~538)

  // Clean classic Word/Excel outer chart border
  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: WHITE,
    borderColor: BLACK,
    borderWidth: 0.9,
  });

  // Chart Title (centered cleanly inside top of chart frame)
  const chartTitle = 'Diagramme de Pareto des anomalies constatées sur les 22 coffrets (Total = 102 occurrences)';
  const ctSz = 9.4;
  const ctW = fBold.widthOfTextAtSize(chartTitle, ctSz);
  page.drawText(chartTitle, {
    x: CX - ctW / 2,
    y: boxY + boxH - 22,
    size: ctSz,
    font: fBold,
    color: BLACK,
  });

  // Plot area geometry (generous room on left for Y1 axis, right for Y2 axis, bottom for angled X labels)
  const plotL = boxX + 54;
  const plotR = boxX + boxW - 54; // 400 pt wide plot area, perfectly centered!
  const plotW = plotR - plotL;
  const plotB = boxY + 114; // 114 pt below plot for clean crisp 42° angled labels!
  const plotT = boxY + boxH - 42; // 228 pt tall plot area
  const plotH = plotT - plotB;

  const yLeftMax = 25;
  const yRightMax = 100;
  const YL = (val) => plotB + (val / yLeftMax) * plotH;
  const YR = (pct) => plotB + (pct / yRightMax) * plotH;

  // Subtle horizontal major gridlines (0, 5, 10, 15, 20, 25 <=> 0%, 20%, 40%, 60%, 80%, 100%)
  for (let v = 0; v <= 25; v += 5) {
    const gy = YL(v);
    if (v > 0 && v < 25) {
      page.drawLine({ start: { x: plotL, y: gy }, end: { x: plotR, y: gy }, thickness: 0.5, color: GRID_LIGHT });
    }
    // Left Y-axis tick + pure BLACK label
    page.drawLine({ start: { x: plotL - 3.5, y: gy }, end: { x: plotL, y: gy }, thickness: 0.85, color: BLACK });
    const lLbl = String(v);
    const lW = fReg.widthOfTextAtSize(lLbl, 7.6);
    page.drawText(lLbl, { x: plotL - 6.5 - lW, y: gy - 2.6, size: 7.6, font: fReg, color: BLACK });

    // Right Y-axis tick + pure BLACK label (percentage)
    page.drawLine({ start: { x: plotR, y: gy }, end: { x: plotR + 3.5, y: gy }, thickness: 0.85, color: BLACK });
    const rLbl = `${v * 4} %`;
    page.drawText(rLbl, { x: plotR + 6.5, y: gy - 2.6, size: 7.6, font: fReg, color: BLACK });
  }

  // Left & Right Y-axis titles (rotated cleanly, pure crisp BLACK)
  const y1Title = 'Nombre d’occurrences';
  const y1TW = fBold.widthOfTextAtSize(y1Title, 8.2);
  page.drawText(y1Title, {
    x: boxX + 19,
    y: plotB + (plotH - y1TW) / 2,
    size: 8.2,
    font: fBold,
    color: BLACK,
    rotate: degrees(90),
  });

  const y2Title = 'Pourcentage cumulé (%)';
  const y2TW = fBold.widthOfTextAtSize(y2Title, 8.2);
  page.drawText(y2Title, {
    x: boxX + boxW - 12,
    y: plotB + (plotH - y2TW) / 2,
    size: 8.2,
    font: fBold,
    color: CURVE_RED,
    rotate: degrees(90),
  });

  // Bars + X-axis ticks + X-axis angled labels + bar data labels
  const n = PARETO_DATA.length;
  const slotW = plotW / n; // 33.33 pt per bar slot
  const barW = slotW * 0.60; // 20 pt wide crisp Excel bars
  const curvePts = [];

  for (let i = 0; i < n; i++) {
    const d = PARETO_DATA[i];
    const barCx = plotL + (i + 0.5) * slotW;
    const barX = barCx - barW / 2;
    const barTop = YL(d.count);
    const barH = barTop - plotB;

    // Crisp Excel Navy Blue bar with sharp pure BLACK outline
    page.drawRectangle({
      x: barX,
      y: plotB,
      width: barW,
      height: barH,
      color: BAR_BLUE,
      borderColor: BLACK,
      borderWidth: 0.65,
    });

    // Crisp pure BLACK value label centered cleanly above each bar
    const valStr = String(d.count);
    const valW = fBold.widthOfTextAtSize(valStr, 7.6);
    page.drawText(valStr, {
      x: barCx - valW / 2,
      y: barTop + 3.5,
      size: 7.6,
      font: fBold,
      color: BLACK,
    });

    // Bottom X-axis tick mark
    page.drawLine({ start: { x: barCx, y: plotB }, end: { x: barCx, y: plotB - 3.5 }, thickness: 0.85, color: BLACK });

    // Razor-sharp vector 42° angled X-axis label (top-right end anchored right under tick!)
    const lblSize = 7.0;
    const lblW = fReg.widthOfTextAtSize(d.chartLabel, lblSize);
    const angleDeg = 42;
    const angleRad = (angleDeg * Math.PI) / 180;
    // Anchor end of rotated text right beneath (barCx + 2, plotB - 7)
    const endX = barCx + 2.5;
    const endY = plotB - 7.5;
    const startX = endX - lblW * Math.cos(angleRad);
    const startY = endY - lblW * Math.sin(angleRad);
    page.drawText(d.chartLabel, {
      x: startX,
      y: startY,
      size: lblSize,
      font: fReg,
      color: BLACK,
      rotate: degrees(angleDeg),
    });

    curvePts.push({ x: barCx, y: YR(d.cumPct), pct: d.cumStr });
  }

  // Dashed horizontal "Seuil 80 %" reference line (at YR(80) = YL(20), cleanly ABOVE bar #2 "18"!)
  const y80 = YR(80);
  drawDashedLine(page, plotL, y80, plotR, y80, 4.5, 3.0, 1.0, CURVE_RED);
  const s80 = 'Seuil 80 %';
  const s80W = fBold.widthOfTextAtSize(s80, 7.5);
  page.drawRectangle({ x: plotR - s80W - 8, y: y80 - 11.5, width: s80W + 5, height: 9.5, color: WHITE });
  page.drawText(s80, { x: plotR - s80W - 5.5, y: y80 - 9.5, size: 7.5, font: fBold, color: CURVE_RED });

  // Cumulative Pareto curve (crisp dark red polyline + circular markers with white center accent)
  for (let i = 0; i < curvePts.length - 1; i++) {
    page.drawLine({
      start: { x: curvePts[i].x, y: curvePts[i].y },
      end: { x: curvePts[i + 1].x, y: curvePts[i + 1].y },
      thickness: 1.75,
      color: CURVE_RED,
    });
  }
  for (const pt of curvePts) {
    page.drawCircle({ x: pt.x, y: pt.y, size: 2.8, color: CURVE_RED, borderColor: WHITE, borderWidth: 0.6 });
  }

  // Crisp pure BLACK plot area axes border (drawn on top so ticks & bars meet axes razor-cleanly!)
  page.drawRectangle({
    x: plotL,
    y: plotB,
    width: plotW,
    height: plotH,
    borderColor: BLACK,
    borderWidth: 0.95,
  });

  // Clean classic Word/Excel legend box inside open mid-right space (below the 80% line, cleanly clear of bars!)
  const legW = 166;
  const legH = 44;
  const legX = plotR - legW - 10;
  const legY = plotB + 92; // Sits nicely at ~y=40%..60%, totally clear of bars 7..12 (heights 5..1) and curve (85..100%)!
  page.drawRectangle({
    x: legX,
    y: legY,
    width: legW,
    height: legH,
    color: WHITE,
    borderColor: BLACK,
    borderWidth: 0.75,
  });

  // Legend Item 1: Bar
  const ly1 = legY + legH - 13;
  page.drawRectangle({ x: legX + 8, y: ly1 - 0.5, width: 15, height: 6.5, color: BAR_BLUE, borderColor: BLACK, borderWidth: 0.55 });
  page.drawText('Nombre d’occurrences (sur 22 coffrets)', { x: legX + 28, y: ly1 + 0.5, size: 6.8, font: fReg, color: BLACK });

  // Legend Item 2: Cumulative Curve
  const ly2 = ly1 - 13;
  page.drawLine({ start: { x: legX + 8, y: ly2 + 2.8 }, end: { x: legX + 23, y: ly2 + 2.8 }, thickness: 1.6, color: CURVE_RED });
  page.drawCircle({ x: legX + 15.5, y: ly2 + 2.8, size: 2.3, color: CURVE_RED });
  page.drawText('Pourcentage cumulé (%)', { x: legX + 28, y: ly2 + 0.5, size: 6.8, font: fReg, color: BLACK });

  // Legend Item 3: 80% Threshold
  const ly3 = ly2 - 13;
  drawDashedLine(page, legX + 8, ly3 + 2.8, legX + 23, ly3 + 2.8, 3.2, 2.2, 1.0, CURVE_RED);
  page.drawText('Seuil 80 % (Pareto)', { x: legX + 28, y: ly3 + 0.5, size: 6.8, font: fReg, color: BLACK });

  // Centered Word footer page number
  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: CX - fw / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

// ============================================================================
// PAGE 25 (Soutenance) / PAGE 58 (Complet) — CRISP WORD PARETO PRIORITY TABLE
// ============================================================================
function redrawParetoTablePage(page, fReg, fBold, fItalic, footerNum) {
  const { width, height } = page.getSize();
  const CX = width / 2;
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // Clean Word table title right above table
  const tblTitle = 'Tableau de hiérarchisation des anomalies par la méthode de Pareto';
  const ttSz = 10.0;
  const ttW = fBold.widthOfTextAtSize(tblTitle, ttSz);
  page.drawText(tblTitle, { x: CX - ttW / 2, y: 742, size: ttSz, font: fBold, color: BLACK });

  // Columns: Rang | Type d'anomalie / Problème | Occurrences | % du total | % cumulé | Priorité d'action
  const colWidths = [36, 152, 66, 56, 56, 138]; // Total = 504 pt (perfectly centered: 45.66 pt margins!)
  const tableW = colWidths.reduce((a, b) => a + b, 0);
  const tableX = (width - tableW) / 2;
  const colX = [];
  let cx = tableX;
  for (const w of colWidths) {
    colX.push(cx);
    cx += w;
  }
  const tableRight = cx;

  const topY = 724;
  const headerH = 34;

  // Compute natural uniform Word row heights for all 12 rows
  const rowSpecs = PARETO_DATA.map((d) => {
    const labelFont = d.level === 1 ? fBold : fReg;
    const lblLines = wrapLines(d.tableLabel, labelFont, 8.4, colWidths[1] - 12);
    const prioLines = wrapLines(d.priority, d.level === 1 ? fBold : fReg, 8.1, colWidths[5] - 10);
    const maxLines = Math.max(lblLines.length, prioLines.length);
    const h = maxLines >= 2 ? 33 : 27;
    return { ...d, labelFont, lblLines, prioLines, h };
  });

  const totalRowH = 26;
  const rowTops = [topY];
  let curY = topY - headerH;
  rowTops.push(curY);
  for (const spec of rowSpecs) {
    curY -= spec.h;
    rowTops.push(curY);
  }
  curY -= totalRowH;
  rowTops.push(curY);
  const bottomY = curY;

  // 1. HEADER ROW (Classic Word Navy with crisp WHITE bold text)
  const hdrY = topY - headerH;
  page.drawRectangle({ x: tableX, y: hdrY, width: tableW, height: headerH, color: HEADER_NAVY });

  const headers = [
    ['Rang'],
    ['Type d’anomalie /', 'Problème'],
    ['Occurrences'],
    ['% du total'],
    ['% cumulé'],
    ['Priorité d’action'],
  ];
  for (let c = 0; c < headers.length; c++) {
    const lines = headers[c];
    const hSize = 8.4;
    const hLH = 11.0;
    const blockH = lines.length * hLH - (hLH - hSize);
    let ty = hdrY + (headerH + blockH) / 2 - hSize + 1.0;
    for (const line of lines) {
      const tw = fBold.widthOfTextAtSize(line, hSize);
      page.drawText(line, { x: colX[c] + (colWidths[c] - tw) / 2, y: ty, size: hSize, font: fBold, color: WHITE });
      ty -= hLH;
    }
  }

  // 2. 12 RANKED DATA ROWS
  for (let r = 0; r < rowSpecs.length; r++) {
    const spec = rowSpecs[r];
    const rBot = rowTops[r + 2];
    const rH = spec.h;

    // Very subtle warm white for Priority 1 (rows 1..4) and crisp pure white for rows 5..12
    page.drawRectangle({
      x: tableX,
      y: rBot,
      width: tableW,
      height: rH,
      color: spec.level === 1 ? P1_BG : WHITE,
    });

    // Col 0: Rang (centered)
    drawCenteredCellText(
      page,
      String(spec.rang),
      colX[0],
      rBot,
      colWidths[0],
      rH,
      spec.level === 1 ? fBold : fReg,
      8.5,
      BLACK
    );

    // Col 1: Type d'anomalie / Problème (consistently LEFT-aligned, clean Word padding!)
    const lSize = 8.4;
    const lLH = 11.0;
    const lBlockH = spec.lblLines.length * lLH - (lLH - lSize);
    let ly = rBot + (rH + lBlockH) / 2 - lSize + 1.0;
    for (const line of spec.lblLines) {
      page.drawText(line, { x: colX[1] + 6.5, y: ly, size: lSize, font: spec.labelFont, color: BLACK });
      ly -= lLH;
    }

    // Col 2: Occurrences (centered)
    drawCenteredCellText(page, `${spec.count} / 22`, colX[2], rBot, colWidths[2], rH, fReg, 8.4, BLACK);

    // Col 3: % du total (centered)
    drawCenteredCellText(page, spec.pct, colX[3], rBot, colWidths[3], rH, fReg, 8.4, BLACK);

    // Col 4: % cumulé (centered, bold for Priority 1)
    drawCenteredCellText(
      page,
      spec.cumStr,
      colX[4],
      rBot,
      colWidths[4],
      rH,
      spec.level === 1 ? fBold : fReg,
      8.4,
      BLACK
    );

    // Col 5: Priorité d'action (centered, crisp color hierarchy)
    const pFont = spec.level === 1 ? fBold : fReg;
    const pColor = spec.level === 1 ? P1_COLOR : spec.level === 2 ? P2_COLOR : P3_COLOR;
    const pSize = 8.1;
    const pLH = 10.6;
    const pBlockH = spec.prioLines.length * pLH - (pLH - pSize);
    let py = rBot + (rH + pBlockH) / 2 - pSize + 1.0;
    for (const line of spec.prioLines) {
      const tw = pFont.widthOfTextAtSize(line, pSize);
      page.drawText(line, { x: colX[5] + (colWidths[5] - tw) / 2, y: py, size: pSize, font: pFont, color: pColor });
      py -= pLH;
    }
  }

  // 3. CRISP TOTAL SUMMARY ROW AT BOTTOM OF TABLE
  const totBg = rgb(238 / 255, 241 / 255, 246 / 255);
  page.drawRectangle({ x: tableX, y: bottomY, width: tableW, height: totalRowH, color: totBg });
  drawCenteredCellText(page, '—', colX[0], bottomY, colWidths[0], totalRowH, fBold, 8.4, BLACK);
  page.drawText('Total des anomalies relevées', {
    x: colX[1] + 6.5,
    y: bottomY + (totalRowH - 8.5) / 2 + 1.1,
    size: 8.5,
    font: fBold,
    color: BLACK,
  });
  drawCenteredCellText(page, '102', colX[2], bottomY, colWidths[2], totalRowH, fBold, 8.6, BLACK);
  drawCenteredCellText(page, '100,0 %', colX[3], bottomY, colWidths[3], totalRowH, fBold, 8.5, BLACK);
  drawCenteredCellText(page, '100,0 %', colX[4], bottomY, colWidths[4], totalRowH, fBold, 8.5, BLACK);
  drawCenteredCellText(page, '12 catégories d’anomalies', colX[5], bottomY, colWidths[5], totalRowH, fBold, 8.0, BLACK);

  // 4. CRISP PURE SOLID BLACK WORD GRIDLINES EVERYWHERE (ZERO FAINT/BLURRY LINES!)
  for (let i = 1; i < rowTops.length - 1; i++) {
    const isMajor = i === 1 || i === rowTops.length - 2;
    page.drawLine({
      start: { x: tableX, y: rowTops[i] },
      end: { x: tableRight, y: rowTops[i] },
      thickness: isMajor ? 1.0 : 0.72,
      color: BLACK,
    });
  }
  for (let c = 1; c < colX.length; c++) {
    page.drawLine({
      start: { x: colX[c], y: topY },
      end: { x: colX[c], y: bottomY },
      thickness: 0.72,
      color: BLACK,
    });
  }
  page.drawRectangle({
    x: tableX,
    y: bottomY,
    width: tableW,
    height: topY - bottomY,
    borderColor: BLACK,
    borderWidth: 1.2,
  });

  // 5. EXACT CONCLUDING PARAGRAPH BELOW TABLE (pure black Word typography)
  const LEFT = 88;
  const TEXT_W = width - LEFT * 2;
  drawRichParagraph(
    page,
    [
      {
        text: 'Conformément aux résultats de l’analyse de Pareto établie à l’issue du diagnostic des ',
        font: fReg,
      },
      { text: '22 coffrets électriques (102 anomalies relevées)', font: fBold },
      {
        text: ', le présent plan d’action définit, pour chaque problème identifié et par ordre décroissant de priorité, les opérations concrètes à réaliser afin de remettre chaque équipement dans son état fonctionnel et sécuritaire d’origine.',
        font: fReg,
      },
    ],
    LEFT,
    bottomY - 40,
    TEXT_W,
    10.0,
    15.5
  );

  // Centered Word footer page number
  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: CX - fw / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

async function patchPdf(pdfPath, pdfPage1, footer1, pdfPage2, footer2) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await doc.embedFont(fs.readFileSync(FONT_ITALIC));

  redrawParetoChartPage(doc.getPage(pdfPage1 - 1), fReg, fBold, fItalic, footer1);
  redrawParetoTablePage(doc.getPage(pdfPage2 - 1), fReg, fBold, fItalic, footer2);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated Vector Pareto Chart & Crisp Word Priority Table in ${path.basename(pdfPath)} (PDF pp.${pdfPage1}-${pdfPage2}, footers ${footer1}-${footer2})`
  );
}

async function main() {
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'),
    25,
    24,
    26,
    25
  );
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'),
    58,
    57,
    59,
    58
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
