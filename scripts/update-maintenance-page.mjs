import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const GRID_COLOR = rgb(40 / 255, 40 / 255, 40 / 255); // Clearly visible Microsoft Word gridlines
const HEADER_BLUE = rgb(47 / 255, 84 / 255, 150 / 255); // Exact Word blue from original p. 76
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);
const SUBHEADER_BG = rgb(235 / 255, 241 / 255, 250 / 255);
const MARK_BG = rgb(238 / 255, 244 / 255, 252 / 255);

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const PLANNING_ROWS = [
  {
    period: 'Hebdomadaire\n(Chaque sem.)',
    ops: 'Contrôle visuel rapide : fermeture des portes, état des prises industrielles et dégagement de l’accès devant chaque coffret.',
    regime: 'En service\n(BS / B1)',
    months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    mark: '×',
  },
  {
    period: 'Mensuelle\n(Tous les mois)',
    ops: 'Nettoyage extérieur des enveloppes, vérification des obturateurs sur réserves vides et lisibilité du repérage (CP-01 à CP-22 et départs).',
    regime: 'En service\n(BS / B1)',
    months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    mark: '×',
  },
  {
    period: 'Trimestrielle\n(Tous les 3 mois)',
    ops: 'Ouverture hors tension, soufflage à l’air sec des disjoncteurs, borniers et goulottes ; test du bouton poussoir « T » des DDR 30 mA et contrôle des prises IP67.',
    regime: 'Hors tension\n(BC / B2V)',
    months: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    mark: '×',
  },
  {
    period: 'Semestrielle\n(Tous les 6 mois)',
    ops: 'Contrôle d’échauffement (thermographie IR sur arrivées et disjoncteurs), soufflage interne complet et vérification des joints IP65 et presse-étoupes.',
    regime: 'Hors tension\n(BC / B2V)',
    months: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    mark: '×',
  },
  {
    period: 'Annuelle\n(Arrêt prog.)',
    ops: 'Révision générale : dépoussiérage complet, resserrage au couple des bornes, mesure de continuité et de prise de terre, mise à jour du repérage.',
    regime: 'Hors tension\n(BC / B2V)',
    months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
    mark: '×',
  },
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

function drawParagraph(page, text, x, y, maxWidth, font, size, lineHeight) {
  const lines = wrapLines(text, font, size, maxWidth);
  let cy = y;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const words = line.split(' ');
    if (!isLast && words.length > 2) {
      const wordsW = words.reduce((a, w) => a + font.widthOfTextAtSize(w, size), 0);
      const gap = (maxWidth - wordsW) / (words.length - 1);
      if (gap > 0 && gap < 12) {
        let wx = x;
        for (const w of words) {
          page.drawText(w, { x: wx, y: cy, size, font, color: BLACK });
          wx += font.widthOfTextAtSize(w, size) + gap;
        }
        cy -= lineHeight;
        continue;
      }
    }
    page.drawText(line, { x, y: cy, size, font, color: BLACK });
    cy -= lineHeight;
  }
  return cy;
}

function redrawMaintenancePage(page, fReg, fBold, fItalic, footerNum) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 56;
  const TABLE_W = 483; // 56..539 centered on A4 (595.32 pt)

  let y = 762;
  // Section Heading (exact original Word style)
  page.drawText('2 . PLAN DE MAINTENANCE PRÉVENTIVE ET FICHES DE SUIVI DES COFFRETS', {
    x: LEFT,
    y,
    size: 11.2,
    font: fBold,
    color: BLACK,
  });
  y -= 26;

  // Paragraph 1 (faithful to original Word document, natural technical prose)
  y = drawParagraph(
    page,
    'Après la remise en état des 22 coffrets électriques (CP-01 à CP-22), un suivi préventif régulier (norme NF EN 13306) est indispensable pour éviter l’accumulation de poussière, le desserrage des connexions et les arrêts de production. Ce plan s’applique à l’ensemble des coffrets installés sur le site, quel que soit le modèle retenu par l’entreprise.',
    LEFT,
    y,
    TABLE_W,
    fReg,
    10.0,
    15.0
  );
  y -= 10;

  // Paragraph 2
  y = drawParagraph(
    page,
    'Pour la sécurité du personnel (norme NF C 18-510), les vérifications visuelles externes s’effectuent coffrets fermés, tandis que tout nettoyage interne (soufflage à l’air sec, dépoussiérage, contrôle thermographique et resserrage) doit obligatoirement être réalisé hors tension, après consignation par un électricien habilité.',
    LEFT,
    y,
    TABLE_W,
    fReg,
    10.0,
    15.0
  );

  // =========================================================================
  // PLANNING ANNUEL DE MAINTENANCE PRÉVENTIVE — EXERCICE 2027 (PURE WORD)
  // =========================================================================
  y -= 16;
  const sub1 = 'Planning annuel de maintenance préventive (CP-01 à CP-22) — Exercice 2027';
  page.drawText(sub1, { x: LEFT, y, size: 10.5, font: fBold, color: ORANGE });
  const sub1W = fBold.widthOfTextAtSize(sub1, 10.5);
  page.drawLine({
    start: { x: LEFT, y: y - 2.5 },
    end: { x: LEFT + sub1W, y: y - 2.5 },
    thickness: 0.9,
    color: ORANGE,
  });
  y -= 20;

  // Columns: Périodicité (74) | Opérations (207) | Régime/Habilit. (58) | 12 months (12 × 12 = 144) => Total = 483 pt
  const colW = [74, 207, 58, 144];
  const monthW = 12;
  const colX = [LEFT, LEFT + colW[0], LEFT + colW[0] + colW[1], LEFT + colW[0] + colW[1] + colW[2]];
  const t1TopY = y;
  const t1HeaderH = 34;
  const t1SubHeaderH = 17; // top half "Calendrier prévisionnel 2027", bottom half "J F M A M J J A S O N D"

  // Header background (standard Word blue, matching original table header)
  page.drawRectangle({
    x: LEFT,
    y: t1TopY - t1HeaderH,
    width: TABLE_W,
    height: t1HeaderH,
    color: HEADER_BLUE,
  });

  // Left 3 header labels centered vertically
  const hLabels = [
    { text: 'Périodicité', x: colX[0], w: colW[0] },
    { text: 'Opérations de maintenance préventive', x: colX[1], w: colW[1] },
    { text: 'Régime /\nHabilit.', x: colX[2], w: colW[2] },
  ];
  for (const h of hLabels) {
    const lines = h.text.split('\n');
    const size = 8.6;
    const lh = 10.5;
    const bh = lines.length * lh;
    let ty = t1TopY - (t1HeaderH - bh) / 2 - size + 1;
    for (const ln of lines) {
      const tw = fBold.widthOfTextAtSize(ln, size);
      page.drawText(ln, {
        x: h.x + (h.w - tw) / 2,
        y: ty,
        size,
        font: fBold,
        color: WHITE,
      });
      ty -= lh;
    }
  }

  // Right calendar header: top row "Calendrier prévisionnel 2027", bottom row "J F M A M J J A S O N D"
  const calTitle = 'Calendrier prévisionnel 2027';
  const calW = fBold.widthOfTextAtSize(calTitle, 8.2);
  page.drawText(calTitle, {
    x: colX[3] + (colW[3] - calW) / 2,
    y: t1TopY - 12,
    size: 8.2,
    font: fBold,
    color: WHITE,
  });
  page.drawLine({
    start: { x: colX[3], y: t1TopY - t1SubHeaderH },
    end: { x: LEFT + TABLE_W, y: t1TopY - t1SubHeaderH },
    thickness: 0.7,
    color: WHITE,
  });

  for (let m = 0; m < 12; m++) {
    const mx = colX[3] + m * monthW;
    const mw = fBold.widthOfTextAtSize(MONTHS[m], 7.8);
    page.drawText(MONTHS[m], {
      x: mx + (monthW - mw) / 2,
      y: t1TopY - t1HeaderH + 5,
      size: 7.8,
      font: fBold,
      color: WHITE,
    });
    if (m > 0) {
      page.drawLine({
        start: { x: mx, y: t1TopY - t1SubHeaderH },
        end: { x: mx, y: t1TopY - t1HeaderH },
        thickness: 0.5,
        color: WHITE,
      });
    }
  }

  // Body rows — 100% pure white cells (no colored squares), crisp black crosses, comfortable Word row heights
  let curY = t1TopY - t1HeaderH;
  const rowHeights = [58, 62, 72, 66, 66];
  const t1RowBottoms = [];

  for (let r = 0; r < PLANNING_ROWS.length; r++) {
    const item = PLANNING_ROWS[r];
    const rh = rowHeights[r];
    const rowTop = curY;
    const rowBot = curY - rh;
    t1RowBottoms.push(rowBot);

    // Col 0: Périodicité
    const pLines = item.period.split('\n');
    const pBlockH = pLines.length * 11.5;
    let py = rowTop - (rh - pBlockH) / 2 - 8.5 + 1.5;
    pLines.forEach((ln, idx) => {
      const f = idx === 0 ? fBold : fReg;
      const sz = idx === 0 ? 8.5 : 7.8;
      const tw = f.widthOfTextAtSize(ln, sz);
      page.drawText(ln, { x: colX[0] + (colW[0] - tw) / 2, y: py, size: sz, font: f, color: BLACK });
      py -= 11.5;
    });

    // Col 1: Opérations
    const oLines = wrapLines(item.ops, fReg, 8.5, colW[1] - 12);
    const oBlockH = oLines.length * 11.8;
    let oy = rowTop - (rh - oBlockH) / 2 - 8.5 + 2;
    for (const ln of oLines) {
      page.drawText(ln, { x: colX[1] + 6, y: oy, size: 8.5, font: fReg, color: BLACK });
      oy -= 11.8;
    }

    // Col 2: Régime / Habilitation
    const rLines = item.regime.split('\n');
    const rBlockH = rLines.length * 11.5;
    let ry = rowTop - (rh - rBlockH) / 2 - 8.3 + 1.5;
    rLines.forEach((ln, idx) => {
      const f = idx === 0 ? fBold : fReg;
      const sz = idx === 0 ? 8.1 : 7.6;
      const tw = f.widthOfTextAtSize(ln, sz);
      page.drawText(ln, { x: colX[2] + (colW[2] - tw) / 2, y: ry, size: sz, font: f, color: BLACK });
      ry -= 11.5;
    });

    // Col 3: 12 monthly marks — pure BLACK crosses on plain WHITE cells
    for (let m = 0; m < 12; m++) {
      if (item.months[m]) {
        const mx = colX[3] + m * monthW;
        const mw = fBold.widthOfTextAtSize(item.mark, 9.5);
        page.drawText(item.mark, {
          x: mx + (monthW - mw) / 2,
          y: rowBot + (rh - 9.5) / 2 + 1.5,
          size: 9.5,
          font: fBold,
          color: BLACK,
        });
      }
    }

    curY = rowBot;
  }

  const t1BotY = curY;

  // Header bottom border + all row horizontal gridlines
  page.drawLine({
    start: { x: LEFT, y: t1TopY - t1HeaderH },
    end: { x: LEFT + TABLE_W, y: t1TopY - t1HeaderH },
    thickness: 0.9,
    color: GRID_COLOR,
  });
  for (const rowBot of t1RowBottoms) {
    page.drawLine({
      start: { x: LEFT, y: rowBot },
      end: { x: LEFT + TABLE_W, y: rowBot },
      thickness: 0.75,
      color: GRID_COLOR,
    });
  }

  // Main column vertical gridlines (full height of table)
  for (let c = 1; c < colX.length; c++) {
    page.drawLine({
      start: { x: colX[c], y: t1TopY },
      end: { x: colX[c], y: t1BotY },
      thickness: 0.75,
      color: GRID_COLOR,
    });
  }

  // Month sub-column vertical gridlines across all body rows
  for (let m = 1; m < 12; m++) {
    const mx = colX[3] + m * monthW;
    page.drawLine({
      start: { x: mx, y: t1TopY - t1HeaderH },
      end: { x: mx, y: t1BotY },
      thickness: 0.6,
      color: GRID_COLOR,
    });
  }

  // Outer border of table
  page.drawRectangle({
    x: LEFT,
    y: t1BotY,
    width: TABLE_W,
    height: t1TopY - t1BotY,
    borderColor: GRID_COLOR,
    borderWidth: 1.0,
  });

  // Short plain italic legend under the planning table
  page.drawText(
    'Légende :  × = Opération planifiée  ·  Habilitations selon norme NF C 18-510 (BS / B1 : en service ; BC / B2V : hors tension).',
    {
      x: LEFT,
      y: t1BotY - 16,
      size: 8.2,
      font: fItalic,
      color: BLACK,
    }
  );

  // Centered Word footer number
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

  const page = doc.getPage(pdfPageNum - 1);
  redrawMaintenancePage(page, fReg, fBold, fItalic, footerNum);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated Maintenance Planning + Fiche de suivi in ${path.basename(pdfPath)} (PDF p.${pdfPageNum}, footer ${footerNum})`
  );
}

async function main() {
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'),
    38,
    37
  );
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'),
    76,
    75
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
