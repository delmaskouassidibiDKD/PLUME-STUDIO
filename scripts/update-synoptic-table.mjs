import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';

// Crisp pure Microsoft Word table colors
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const HEADER_NAVY = rgb(31 / 255, 56 / 255, 100 / 255); // Classic Word Navy (#1F3864)
const FM_HEADER_BLUE = rgb(46 / 255, 102 / 255, 184 / 255); // Highlight header for CP-10 & CP-14
const FM_CELL_BLUE = rgb(219 / 255, 233 / 255, 250 / 255); // Subtle light blue for Force Motrice cols
const TOTAL_COL_BG = rgb(230 / 255, 238 / 255, 248 / 255); // Clean light blue-gray for TOTAL col
const USAGE_ROW_BG = rgb(217 / 255, 226 / 255, 243 / 255); // Classic Word sub-summary band
const COUNT_ROW_BG = rgb(238 / 255, 241 / 255, 246 / 255); // Crisp light gray for NB DE PROBLÈMES counts
const CROSS_RED = rgb(186 / 255, 24 / 255, 24 / 255); // Crisp dark Word red for anomaly crosses

const FM_COLS = new Set([10, 14]); // 1-indexed CP numbers (CP-10, CP-14)

// Exact audited anomaly matrix (100% mathematically cross-checked: 102 anomalies total!)
const PROBLEM_ROWS = [
  {
    label: 'Fermeture / Enveloppe abîmée',
    cps: [1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 19, 21, 22],
  },
  {
    label: 'Encrassement (poussière)',
    cps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
  },
  {
    label: 'Câblage désordonné',
    cps: [1, 2, 4, 5, 6, 8, 9, 11, 13, 15, 16, 21, 22],
  },
  {
    label: 'Défaut de raccordement',
    cps: [1, 3, 4, 6, 7, 9, 11, 12, 15, 17, 18, 19, 20, 21, 22],
  },
  {
    label: 'Branchement direct',
    cps: [2, 4, 7, 9, 15, 17, 19, 20, 22],
  },
  {
    label: 'Absence de disjoncteurs monophasés (départs prises 220\u00A0V)',
    cps: [2, 7, 12, 18],
  },
  {
    label: 'Absence de disjoncteurs triphasés (départs prises 380\u00A0V)',
    cps: [2, 7, 17],
  },
  {
    label: 'Absence de disjoncteur général amont (protection principale)',
    cps: [1, 2, 11, 17, 18],
  },
  {
    label: 'Absence d’interrupteur différentiel',
    cps: [22],
  },
  {
    label: 'Détérioration de borniers',
    cps: [1, 9, 12, 17, 19],
  },
  {
    label: 'Détérioration des socles de prises (fermeture triphasée)',
    cps: [5, 19, 20, 22],
  },
  {
    label: 'Détérioration des socles de prises (fermeture monophasée)',
    cps: [15, 16, 18],
  },
];

// Verify integrity at runtime (fail fast if ever inconsistent)
const EXPECTED_COL_SUMS = [6, 7, 3, 5, 3, 4, 6, 3, 6, 1, 5, 5, 3, 2, 6, 4, 7, 5, 6, 4, 4, 7];
const COMPUTED_COL_SUMS = Array(22).fill(0);
let GRAND_TOTAL = 0;
for (const row of PROBLEM_ROWS) {
  GRAND_TOTAL += row.cps.length;
  for (const cp of row.cps) COMPUTED_COL_SUMS[cp - 1]++;
}
if (GRAND_TOTAL !== 102 || COMPUTED_COL_SUMS.some((v, i) => v !== EXPECTED_COL_SUMS[i])) {
  throw new Error(`Synoptic matrix integrity error! Total=${GRAND_TOTAL}, cols=${COMPUTED_COL_SUMS.join(',')}`);
}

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

function drawCenteredText(page, text, x, y, w, h, font, size, color) {
  const tw = font.widthOfTextAtSize(text, size);
  const tx = x + (w - tw) / 2;
  const ty = y + (h - size) / 2 + size * 0.14;
  page.drawText(text, { x: tx, y: ty, size, font, color });
}

function drawRichParagraph(page, runs, x, y, maxWidth, size, lineHeight) {
  const tokens = [];
  for (const r of runs) {
    const parts = r.text.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      if (/^\s+$/.test(p)) tokens.push({ space: true, font: r.font, text: ' ' });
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
  for (const line of lines) {
    let wx = x;
    for (const tok of line) {
      if (!tok.space) {
        page.drawText(tok.text, { x: wx, y: cy, size, font: tok.font, color: tok.color || BLACK });
      }
      wx += tok.w;
    }
    cy -= lineHeight;
  }
  return cy;
}

function redrawSynopticPage(page, fReg, fBold, fItalic, footerNum) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // Table geometry — perfectly centered on A4 (595.32 pt wide)
  const labelW = 122;
  const cpW = 16.4; // 22 * 16.4 = 360.8 pt
  const totalW = 42;
  const colWidths = [labelW, ...Array(22).fill(cpW), totalW];
  const tableW = colWidths.reduce((a, b) => a + b, 0); // 524.8 pt
  const tableX = (width - tableW) / 2;

  const colX = [];
  let cx = tableX;
  for (const w of colWidths) {
    colX.push(cx);
    cx += w;
  }
  const tableRight = cx;

  // Clean Word title directly above table
  const titleText = 'Tableau synoptique des anomalies constatées sur les 22 coffrets électriques (CP-01 à CP-22)';
  const titleSize = 9.8;
  const titleW = fBold.widthOfTextAtSize(titleText, titleSize);
  page.drawText(titleText, {
    x: (width - titleW) / 2,
    y: 782,
    size: titleSize,
    font: fBold,
    color: BLACK,
  });

  const topY = 766;
  const headerH = 30;
  const usageH = 25;
  const countH = 27;

  // Pre-wrap problem labels to compute clean, natural Word row heights
  const labelFontSize = 7.6;
  const labelLineH = 10.2;
  const labelPadX = 5.5;
  const rowSpecs = PROBLEM_ROWS.map((row) => {
    const lines = wrapLines(row.label, fReg, labelFontSize, labelW - labelPadX * 2);
    const h = lines.length === 1 ? 30 : lines.length === 2 ? 37 : lines.length === 3 ? 46 : 54;
    return { ...row, lines, h };
  });

  const rowTops = [topY];
  let curY = topY - headerH;
  rowTops.push(curY);
  for (const spec of rowSpecs) {
    curY -= spec.h;
    rowTops.push(curY);
  }
  curY -= usageH;
  rowTops.push(curY);
  curY -= countH;
  rowTops.push(curY);
  const bottomY = curY;

  // =========================================================================
  // 1. HEADER ROW (NAVY + MEDIUM BLUE ON CP-10 & CP-14)
  // =========================================================================
  const hdrY = topY - headerH;
  page.drawRectangle({ x: tableX, y: hdrY, width: tableW, height: headerH, color: HEADER_NAVY });

  // Highlight CP-10 & CP-14 header cells in Force Motrice blue
  for (const fmCp of FM_COLS) {
    page.drawRectangle({ x: colX[fmCp], y: hdrY, width: cpW, height: headerH, color: FM_HEADER_BLUE });
  }

  drawCenteredText(page, 'Problèmes constatés', colX[0], hdrY, labelW, headerH, fBold, 8.2, WHITE);
  for (let cp = 1; cp <= 22; cp++) {
    const numStr = String(cp).padStart(2, '0');
    const cX = colX[cp];
    // 2 stacked crisp lines: "CP" over "01"
    const wCp = fBold.widthOfTextAtSize('CP', 6.4);
    const wNum = fBold.widthOfTextAtSize(numStr, 6.8);
    page.drawText('CP', { x: cX + (cpW - wCp) / 2, y: hdrY + 17.5, size: 6.4, font: fBold, color: WHITE });
    page.drawText(numStr, { x: cX + (cpW - wNum) / 2, y: hdrY + 7.2, size: 6.8, font: fBold, color: WHITE });
  }
  drawCenteredText(page, 'TOTAL', colX[23], hdrY, totalW, headerH, fBold, 7.6, WHITE);

  // =========================================================================
  // 2. 12 ANOMALY ROWS
  // =========================================================================
  for (let r = 0; r < rowSpecs.length; r++) {
    const spec = rowSpecs[r];
    const rTop = rowTops[r + 1];
    const rBot = rowTops[r + 2];
    const rH = spec.h;

    // Clean pure white body row
    page.drawRectangle({ x: tableX, y: rBot, width: tableW, height: rH, color: WHITE });

    // Light blue highlight on Force Motrice columns (CP-10 & CP-14)
    for (const fmCp of FM_COLS) {
      page.drawRectangle({ x: colX[fmCp], y: rBot, width: cpW, height: rH, color: FM_CELL_BLUE });
    }

    // Subtle light slate-blue fill on TOTAL column
    page.drawRectangle({ x: colX[23], y: rBot, width: totalW, height: rH, color: TOTAL_COL_BG });

    // Problem label — uniformly left-aligned, vertically centered, pure crisp BLACK
    const blockH = spec.lines.length * labelLineH - (labelLineH - labelFontSize);
    let ty = rBot + (rH + blockH) / 2 - labelFontSize + 1.0;
    for (const line of spec.lines) {
      page.drawText(line, { x: colX[0] + labelPadX, y: ty, size: labelFontSize, font: fReg, color: BLACK });
      ty -= labelLineH;
    }

    // Anomaly crosses (×) centered in every matching CP column
    const cpSet = new Set(spec.cps);
    for (let cp = 1; cp <= 22; cp++) {
      if (cpSet.has(cp)) {
        drawCenteredText(page, '×', colX[cp], rBot, cpW, rH, fBold, 10.2, CROSS_RED);
      }
    }

    // Row total ("18/22", etc.) — crisp bold pure BLACK
    drawCenteredText(page, `${spec.cps.length}/22`, colX[23], rBot, totalW, rH, fBold, 7.8, BLACK);
  }

  // =========================================================================
  // 3. USAGE / AFFECTATION ROW
  // =========================================================================
  const usageBot = rowTops[rowSpecs.length + 2];
  page.drawRectangle({ x: tableX, y: usageBot, width: tableW, height: usageH, color: USAGE_ROW_BG });
  for (const fmCp of FM_COLS) {
    page.drawRectangle({ x: colX[fmCp], y: usageBot, width: cpW, height: usageH, color: FM_CELL_BLUE });
  }

  page.drawText('Usage / Affectation', {
    x: colX[0] + labelPadX,
    y: usageBot + (usageH - 7.8) / 2 + 1.1,
    size: 7.8,
    font: fBold,
    color: BLACK,
  });

  for (let cp = 1; cp <= 22; cp++) {
    const isFm = FM_COLS.has(cp);
    drawCenteredText(
      page,
      isFm ? 'F.M.' : 'Dist.',
      colX[cp],
      usageBot,
      cpW,
      usageH,
      isFm ? fBold : fReg,
      6.1,
      BLACK
    );
  }
  drawCenteredText(page, '20D/2FM', colX[23], usageBot, totalW, usageH, fBold, 7.1, BLACK);

  // =========================================================================
  // 4. NB DE PROBLÈMES TOTAL ROW
  // =========================================================================
  const countBot = bottomY;
  page.drawRectangle({ x: tableX, y: countBot, width: tableW, height: countH, color: COUNT_ROW_BG });
  // Dark navy on Col 0 & Col 23 with crisp WHITE bold text (fixes unreadable black-on-navy!)
  page.drawRectangle({ x: colX[0], y: countBot, width: labelW, height: countH, color: HEADER_NAVY });
  page.drawRectangle({ x: colX[23], y: countBot, width: totalW, height: countH, color: HEADER_NAVY });
  for (const fmCp of FM_COLS) {
    page.drawRectangle({ x: colX[fmCp], y: countBot, width: cpW, height: countH, color: FM_CELL_BLUE });
  }

  page.drawText('NB DE PROBLÈMES', {
    x: colX[0] + labelPadX,
    y: countBot + (countH - 8.2) / 2 + 1.2,
    size: 8.2,
    font: fBold,
    color: WHITE,
  });

  for (let cp = 1; cp <= 22; cp++) {
    drawCenteredText(
      page,
      String(COMPUTED_COL_SUMS[cp - 1]),
      colX[cp],
      countBot,
      cpW,
      countH,
      fBold,
      8.0,
      BLACK
    );
  }
  drawCenteredText(page, String(GRAND_TOTAL), colX[23], countBot, totalW, countH, fBold, 9.5, WHITE);

  // =========================================================================
  // 5. CRISP SOLID PURE BLACK WORD GRIDLINES (ZERO FAINT/TRANSPARENT LINES!)
  // =========================================================================
  // Horizontal inner gridlines
  for (let i = 1; i < rowTops.length - 1; i++) {
    const isMajorSep = i === 1 || i === rowTops.length - 3 || i === rowTops.length - 2;
    page.drawLine({
      start: { x: tableX, y: rowTops[i] },
      end: { x: tableRight, y: rowTops[i] },
      thickness: isMajorSep ? 0.95 : 0.7,
      color: BLACK,
    });
  }

  // Vertical inner gridlines
  for (let c = 1; c < colX.length; c++) {
    const isMajorCol = c === 1 || c === 23;
    page.drawLine({
      start: { x: colX[c], y: topY },
      end: { x: colX[c], y: bottomY },
      thickness: isMajorCol ? 0.95 : 0.65,
      color: BLACK,
    });
  }

  // Crisp solid pure black outer border rectangle
  page.drawRectangle({
    x: tableX,
    y: bottomY,
    width: tableW,
    height: topY - bottomY,
    borderColor: BLACK,
    borderWidth: 1.2,
  });

  // =========================================================================
  // 6. CRYSTAL-CLEAR PURE BLACK "NB :" FOOTNOTE BELOW TABLE
  // =========================================================================
  const nbY = bottomY - 22;
  drawRichParagraph(
    page,
    [
      { text: 'NB : ', font: fBold, color: BLACK },
      {
        text: 'Les croix (×) signalent la présence avérée de l’anomalie lors du diagnostic. Les colonnes surlignées en bleu clair (CP-10 et CP-14) correspondent aux tableaux dédiés à la force motrice (Dist. : coffret auxiliaire de distribution ; F.M. : tableau de force motrice).',
        font: fReg,
        color: BLACK,
      },
    ],
    tableX,
    nbY,
    tableW,
    8.9,
    13.8
  );

  // =========================================================================
  // 7. CENTERED WORD FOOTER PAGE NUMBER
  // =========================================================================
  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

async function patchPdf(pdfPath, pdfPageNum, footerNum) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await doc.embedFont(fs.readFileSync(FONT_ITALIC));

  redrawSynopticPage(doc.getPage(pdfPageNum - 1), fReg, fBold, fItalic, footerNum);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated Synoptic Anomalies Table (102 anomalies, pure black Word gridlines) in ${path.basename(pdfPath)} (PDF p.${pdfPageNum}, footer ${footerNum})`
  );
}

async function main() {
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'), 22, 21);
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'), 55, 54);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
