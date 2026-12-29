import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const GRID_COLOR = rgb(40 / 255, 40 / 255, 40 / 255); // Crisp, clearly visible Word gridlines
const HEADER_ORANGE = rgb(237 / 255, 125 / 255, 49 / 255); // Classic Word Accent 2 orange
const TOTAL_BG = rgb(242 / 255, 242 / 255, 242 / 255);
const SUBTOTAL_BG = rgb(249 / 255, 249 / 255, 249 / 255);

const ROWS = [
  ['Coffret métallique Hager Orion Plus (IP65 / IK10)', 'Unité', '18', '245 000', '4 410 000', 'SOGEP-Africa / Voomstore CI'],
  ['Obturateur modulaire Hager S35S (12 mod.)', 'Bande', '6', '4 500', '27 000', 'SOGEP-Africa / Voomstore CI'],
  ['Câble H07V-K vert/jaune (6 mm² / 10 mm²)', 'Mètre', '30', '1 500', '45 000', 'SOGEP-Africa / Voomstore CI'],
  ['Cosses à sertir et embouts isolés', 'Boîte', '2', '14 000', '28 000', 'Voomstore CI / SOGEP-Africa'],
  ['Goulotte PVC grise 25×40 mm (2 m)', 'Barre', '3', '5 500', '16 500', 'SOGEP-Africa / Voomstore CI'],
  ['Colliers de serrage Colson (×100)', 'Paquet', '3', '3 500', '10 500', 'SOGEP-Africa / Voomstore CI'],
  ['Rubans et étiquettes CP-01 à CP-22', 'Lot', '1', '28 000', '28 000', 'Voomstore CI / Signalétique'],
  ['Répartiteur modulaire 4P (100 A / 125 A)', 'Unité', '9', '42 000', '378 000', 'SOGEP-Africa / Voomstore CI'],
  ['Disjoncteur général 4P (PdC 10 kA)', 'Unité', '5', '65 000', '325 000', 'SOGEP-Africa / Voomstore CI'],
  ['Jeu borniers modulaires Ph / Neutre / Terre', 'Jeu', '5', '22 000', '110 000', 'SOGEP-Africa / Voomstore CI'],
  ['Disjoncteur divisionnaire 2P (16 A courbe C)', 'Unité', '4', '10 000', '40 000', 'SOGEP-Africa / Voomstore CI'],
  ['Disjoncteur divisionnaire 4P (16 A / 20 A)', 'Unité', '3', '32 000', '96 000', 'SOGEP-Africa / Voomstore CI'],
  ['Socle prise triphasée 3P+N+T IP67 (16 / 32 A)', 'Unité', '4', '22 000', '88 000', 'SOGEP-Africa / Voomstore CI'],
  ['Socle prise monophasée 2P+T IP67 (16 A)', 'Unité', '3', '12 000', '36 000', 'SOGEP-Africa / Voomstore CI'],
  ['Interrupteur différentiel 4P (40 A – 30 mA)', 'Unité', '1', '65 000', '65 000', 'SOGEP-Africa / Voomstore CI'],
];

const TOTALS = [
  { label: 'Total estimatif matériel', value: '5 703 000 FCFA', bold: true, bg: SUBTOTAL_BG },
  { label: 'Imprévus et divers (5 %)', value: '285 150 FCFA', bold: false, bg: WHITE },
  { label: 'Montant total estimatif', value: '5 988 150 FCFA', bold: true, bg: TOTAL_BG },
];

function wrapLines(text, font, size, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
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

function redrawDevisPage(page, fReg, fBold, footerNum) {
  const { width, height } = page.getSize();

  // Clear entire printable area cleanly while keeping page size identical
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const tableX = 56;
  const colWidths = [166, 42, 28, 66, 68, 113]; // Total = 483 pt (56..539, centered on 595.32)
  const tableW = colWidths.reduce((a, b) => a + b, 0);
  const colX = [];
  let cx = tableX;
  for (const w of colWidths) {
    colX.push(cx);
    cx += w;
  }

  // Table geometry
  const topY = 776;
  const headerH = 28;
  const rowH = 38;
  const totalRowH = 26;

  // 1. Header row background
  page.drawRectangle({
    x: tableX,
    y: topY - headerH,
    width: tableW,
    height: headerH,
    color: HEADER_ORANGE,
  });

  const headers = [
    { text: 'Matériel', align: 'left' },
    { text: 'Unité', align: 'center' },
    { text: 'Qté', align: 'center' },
    { text: 'Prix Unit.\n(FCFA)', align: 'center' },
    { text: 'Total\n(FCFA)', align: 'center' },
    { text: 'Fournisseurs', align: 'left' },
  ];

  headers.forEach((h, idx) => {
    const lines = h.text.split('\n');
    const size = 8.8;
    const lineH = 10.5;
    const totalTextH = lines.length * lineH;
    let ty = topY - (headerH - totalTextH) / 2 - size + 1;
    for (const line of lines) {
      const tw = fBold.widthOfTextAtSize(line, size);
      const tx =
        h.align === 'center'
          ? colX[idx] + (colWidths[idx] - tw) / 2
          : colX[idx] + 5;
      page.drawText(line, { x: tx, y: ty, size, font: fBold, color: WHITE });
      ty -= lineH;
    }
  });

  // 2. Data rows (15 items)
  let curY = topY - headerH;
  const bodySize = 8.4;
  const bodyLineH = 11.2;

  for (let r = 0; r < ROWS.length; r++) {
    const rowTop = curY;
    const rowBot = curY - rowH;
    const row = ROWS[r];

    // Draw each cell text vertically centered
    for (let c = 0; c < row.length; c++) {
      const val = row[c];
      const padX = 5;
      const cellW = colWidths[c];
      const font = c === 4 ? fBold : fReg;

      if (c === 0 || c === 5) {
        const lines = wrapLines(val, font, bodySize, cellW - padX * 2);
        const blockH = lines.length * bodyLineH;
        let ty = rowTop - (rowH - blockH) / 2 - bodySize + 1.5;
        for (const ln of lines) {
          page.drawText(ln, { x: colX[c] + padX, y: ty, size: bodySize, font, color: BLACK });
          ty -= bodyLineH;
        }
      } else {
        const tw = font.widthOfTextAtSize(val, bodySize);
        const ty = rowBot + (rowH - bodySize) / 2 + 1.5;
        let tx;
        if (c === 1 || c === 2) {
          tx = colX[c] + (cellW - tw) / 2;
        } else {
          // Right-align monetary figures cleanly
          tx = colX[c] + cellW - padX - tw;
        }
        page.drawText(val, { x: tx, y: ty, size: bodySize, font, color: BLACK });
      }
    }

    // Horizontal gridline at bottom of row
    page.drawLine({
      start: { x: tableX, y: rowBot },
      end: { x: tableX + tableW, y: rowBot },
      thickness: 0.7,
      color: GRID_COLOR,
    });

    curY = rowBot;
  }

  const dataBottomY = curY;

  // 3. Totals rows (3 rows: merged cols 0..3 for label, merged cols 4..5 for amount)
  const splitX = colX[4]; // Aligns right with the Total (FCFA) column start!

  for (let t = 0; t < TOTALS.length; t++) {
    const item = TOTALS[t];
    const rowTop = curY;
    const rowBot = curY - totalRowH;

    if (item.bg !== WHITE) {
      page.drawRectangle({
        x: tableX,
        y: rowBot,
        width: tableW,
        height: totalRowH,
        color: item.bg,
      });
    }

    const font = item.bold ? fBold : fReg;
    const size = t === 2 ? 9.4 : 8.8;
    const ty = rowBot + (totalRowH - size) / 2 + 1.5;

    // Label right-aligned before the Total column split (classic Word invoice/devis style)
    const lw = font.widthOfTextAtSize(item.label, size);
    page.drawText(item.label, {
      x: splitX - lw - 8,
      y: ty,
      size,
      font,
      color: BLACK,
    });

    // Amount right-aligned inside merged right zone (cols 4..5)
    const vw = font.widthOfTextAtSize(item.value, size);
    page.drawText(item.value, {
      x: tableX + tableW - vw - 8,
      y: ty,
      size,
      font,
      color: BLACK,
    });

    // Horizontal gridline at bottom of total row
    page.drawLine({
      start: { x: tableX, y: rowBot },
      end: { x: tableX + tableW, y: rowBot },
      thickness: t === TOTALS.length - 1 ? 1.0 : 0.7,
      color: GRID_COLOR,
    });

    curY = rowBot;
  }

  const tableBottomY = curY;

  // 4. Crisp horizontal line below header
  page.drawLine({
    start: { x: tableX, y: topY - headerH },
    end: { x: tableX + tableW, y: topY - headerH },
    thickness: 0.9,
    color: GRID_COLOR,
  });

  // 5. Crisp vertical gridlines across ALL columns from header top to dataBottomY
  for (let c = 1; c < colX.length; c++) {
    const endY = c === 4 ? tableBottomY : dataBottomY;
    page.drawLine({
      start: { x: colX[c], y: topY },
      end: { x: colX[c], y: endY },
      thickness: 0.7,
      color: GRID_COLOR,
    });
  }

  // 6. Crisp outer border rectangle around the entire table (authentic Word Grid Table!)
  page.drawRectangle({
    x: tableX,
    y: tableBottomY,
    width: tableW,
    height: topY - tableBottomY,
    borderColor: GRID_COLOR,
    borderWidth: 1.0,
  });

  // 7. Standard centered footer number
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

  const page = doc.getPage(pdfPageNum - 1);
  redrawDevisPage(page, fReg, fBold, footerNum);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(`Updated Devis Word grid table in ${path.basename(pdfPath)} (PDF p.${pdfPageNum}, footer ${footerNum})`);
}

async function main() {
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'),
    37,
    36
  );
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'),
    75,
    74
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
