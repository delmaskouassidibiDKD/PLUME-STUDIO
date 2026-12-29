import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

// Crisp pure Microsoft Word table colors (harmonized with Pages 21 & 25)
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const HEADER_NAVY = rgb(31 / 255, 56 / 255, 100 / 255); // Classic Word Navy (#1F3864)
const P1_BG = rgb(255 / 255, 249 / 255, 240 / 255); // Very subtle warm white for P1 rows
const P1_COLOR = rgb(191 / 255, 87 / 255, 0 / 255); // Readable dark orange for P1
const P2_COLOR = rgb(31 / 255, 78 / 255, 145 / 255); // Readable dark blue for P2
const P3_COLOR = rgb(45 / 255, 55 / 255, 72 / 255); // Readable dark slate for P3

const ROWS = [
  {
    prio: 'P1',
    level: 1,
    prob: 'Encrassement (poussière)',
    freq: '22 / 22',
    action: 'Aspiration industrielle, soufflage sec et nettoyage diélectrique complet.',
  },
  {
    prio: 'P1',
    level: 1,
    prob: 'Fermeture / Enveloppe abîmée',
    freq: '18 / 22',
    action: 'Pose des portes manquantes, réparation des serrures/charnières, joints IP55 et obturateurs.',
  },
  {
    prio: 'P1',
    level: 1,
    prob: 'Défaut de raccordement / Terre',
    freq: '15 / 22',
    action: 'Raccordement de toutes les terres sur borniers, resserrage et test de continuité.',
  },
  {
    prio: 'P1',
    level: 1,
    prob: 'Câblage désordonné',
    freq: '13 / 22',
    action: 'Dépose des fils morts, pose de goulottes, toronnage et étiquetage complet.',
  },
  {
    prio: 'P2',
    level: 2,
    prob: 'Branchement direct',
    freq: '9 / 22',
    action: 'Suppression des repiquages sous bornes et pose de répartiteurs/peignes isolés.',
  },
  {
    prio: 'P2',
    level: 2,
    prob: 'Absence de disjoncteur général',
    freq: '5 / 22',
    action: 'Installation d’un disjoncteur magnétothermique général 4P en tête de coffret.',
  },
  {
    prio: 'P2',
    level: 2,
    prob: 'Détérioration de borniers',
    freq: '5 / 22',
    action: 'Remplacement des borniers Phase, Neutre et Terre sur rail DIN.',
  },
  {
    prio: 'P2',
    level: 2,
    prob: 'Absence de disjoncteurs mono/tri (220\u00A0V et 380\u00A0V)',
    freq: '4 & 3 / 22',
    action: 'Pose de disjoncteurs divisionnaires P+N (16\u00A0A) et 4P (16\u00A0A / 20\u00A0A).',
  },
  {
    prio: 'P3',
    level: 3,
    prob: 'Détérioration des socles de prises',
    freq: '4 & 3 / 22',
    action: 'Remplacement des socles de prises triphasées et monophasées avec clapets IP67.',
  },
  {
    prio: 'P3',
    level: 3,
    prob: 'Absence d’interrupteur différentiel',
    freq: '1 / 22',
    action: 'Pose d’un interrupteur différentiel 4P 40\u00A0A – 30\u00A0mA en tête des départs prises.',
  },
];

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

function redrawActionPlanTablePage(page, fReg, fBold, footerNum) {
  const { width, height } = page.getSize();
  const CX = width / 2;
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // Clean centered Word title directly above table
  const title = 'Tableau récapitulatif du plan d’action par problème';
  const titleSz = 10.4;
  const titleW = fBold.widthOfTextAtSize(title, titleSz);
  page.drawText(title, { x: CX - titleW / 2, y: 748, size: titleSz, font: fBold, color: BLACK });

  // Columns: Priorité | Problème identifié | Fréquence | Action corrective principale
  const colWidths = [48, 146, 68, 240]; // Total = 502 pt (centered: 46.66 pt margins)
  const tableW = colWidths.reduce((a, b) => a + b, 0);
  const tableX = (width - tableW) / 2;
  const colX = [];
  let cx = tableX;
  for (const w of colWidths) {
    colX.push(cx);
    cx += w;
  }
  const tableRight = cx;

  const topY = 728;
  const headerH = 34;

  // Compute balanced natural Word row heights
  const bodySize = 8.7;
  const bodyLH = 12.2;
  const padX = 7.5;

  const rowSpecs = ROWS.map((r) => {
    const probFont = r.level === 1 ? fBold : fReg;
    const probLines = wrapLines(r.prob, probFont, bodySize, colWidths[1] - padX * 2);
    const actLines = wrapLines(r.action, fReg, bodySize, colWidths[3] - padX * 2);
    const maxL = Math.max(probLines.length, actLines.length);
    const h = maxL === 1 ? 42 : maxL === 2 ? 50 : 60;
    return { ...r, probFont, probLines, actLines, h };
  });

  const rowTops = [topY];
  let curY = topY - headerH;
  rowTops.push(curY);
  for (const spec of rowSpecs) {
    curY -= spec.h;
    rowTops.push(curY);
  }
  const bottomY = curY;

  // 1. HEADER ROW (Classic Word Navy with crisp WHITE bold text)
  const hdrY = topY - headerH;
  page.drawRectangle({ x: tableX, y: hdrY, width: tableW, height: headerH, color: HEADER_NAVY });

  const headers = [
    { label: 'Priorité', align: 'center' },
    { label: 'Problème identifié', align: 'left' },
    { label: 'Fréquence', align: 'center' },
    { label: 'Action corrective principale', align: 'left' },
  ];
  headers.forEach((h, idx) => {
    if (h.align === 'center') {
      drawCenteredText(page, h.label, colX[idx], hdrY, colWidths[idx], headerH, fBold, 8.9, WHITE);
    } else {
      page.drawText(h.label, {
        x: colX[idx] + padX,
        y: hdrY + (headerH - 8.9) / 2 + 1.2,
        size: 8.9,
        font: fBold,
        color: WHITE,
      });
    }
  });

  // 2. 10 ACTION PLAN ROWS
  for (let i = 0; i < rowSpecs.length; i++) {
    const spec = rowSpecs[i];
    const rBot = rowTops[i + 2];
    const rH = spec.h;

    page.drawRectangle({
      x: tableX,
      y: rBot,
      width: tableW,
      height: rH,
      color: spec.level === 1 ? P1_BG : WHITE,
    });

    // Col 0: Priorité (centered bold color-coded)
    const pColor = spec.level === 1 ? P1_COLOR : spec.level === 2 ? P2_COLOR : P3_COLOR;
    drawCenteredText(page, spec.prio, colX[0], rBot, colWidths[0], rH, fBold, 9.0, pColor);

    // Col 1: Problème identifié (cleanly left-aligned, vertically centered, pure BLACK)
    const pBlockH = spec.probLines.length * bodyLH - (bodyLH - bodySize);
    let py = rBot + (rH + pBlockH) / 2 - bodySize + 1.0;
    for (const line of spec.probLines) {
      page.drawText(line, { x: colX[1] + padX, y: py, size: bodySize, font: spec.probFont, color: BLACK });
      py -= bodyLH;
    }

    // Col 2: Fréquence (centered pure BLACK)
    drawCenteredText(page, spec.freq, colX[2], rBot, colWidths[2], rH, fReg, 8.7, BLACK);

    // Col 3: Action corrective principale (cleanly left-aligned — ZERO stretched rivers!)
    const aBlockH = spec.actLines.length * bodyLH - (bodyLH - bodySize);
    let ay = rBot + (rH + aBlockH) / 2 - bodySize + 1.0;
    for (const line of spec.actLines) {
      page.drawText(line, { x: colX[3] + padX, y: ay, size: bodySize, font: fReg, color: BLACK });
      ay -= bodyLH;
    }
  }

  // 3. CRISP PURE SOLID BLACK WORD GRIDLINES (ALL INNER & OUTER EDGES!)
  for (let i = 1; i < rowTops.length - 1; i++) {
    page.drawLine({
      start: { x: tableX, y: rowTops[i] },
      end: { x: tableRight, y: rowTops[i] },
      thickness: i === 1 ? 1.0 : 0.75,
      color: BLACK,
    });
  }
  for (let c = 1; c < colX.length; c++) {
    page.drawLine({
      start: { x: colX[c], y: topY },
      end: { x: colX[c], y: bottomY },
      thickness: 0.75,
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

  // 4. CENTERED WORD FOOTER PAGE NUMBER
  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: CX - fw / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

async function patchPdf(pdfPath, pdfPageNum, footerNum) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));

  redrawActionPlanTablePage(doc.getPage(pdfPageNum - 1), fReg, fBold, footerNum);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated Action Plan Summary Table (pure black Word gridlines) in ${path.basename(pdfPath)} (PDF p.${pdfPageNum}, footer ${footerNum})`
  );
}

async function main() {
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'), 31, 30);
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'), 64, 63);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
