import fs from 'fs';
import path from 'path';
import {
  PDFDocument,
  PDFName,
  rgb,
  moveTo,
  lineTo,
  closePath,
  fill,
  setFillingRgbColor,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';

const ORIG_PDF = path.resolve('public/assets/aistudio/Document1_1__1___1__b3ad8249.pdf');

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const CHARCOAL = rgb(34 / 255, 34 / 255, 34 / 255);
const CORNER_NAVY = [28 / 255, 39 / 255, 56 / 255]; // Deep executive charcoal-navy matching reference corners
const CORNER_ORANGE = [217 / 255, 107 / 255, 39 / 255]; // Harmonized CME / UNICI / Coat of Arms orange-gold
const CORNER_GOLD = [232 / 255, 152 / 255, 58 / 255]; // Subtle warm gold highlight ribbon
const ORANGE = rgb(217 / 255, 107 / 255, 39 / 255);
const LIGHT_RULE = rgb(200 / 255, 200 / 255, 200 / 255);

function drawPolygon(page, points, rgbArr) {
  const [r, g, b] = rgbArr;
  const ops = [setFillingRgbColor(r, g, b), moveTo(points[0][0], points[0][1])];
  for (let i = 1; i < points.length; i++) {
    ops.push(lineTo(points[i][0], points[i][1]));
  }
  ops.push(closePath(), fill());
  page.pushOperators(...ops);
}

function drawCenteredText(page, text, cx, y, font, size, color = BLACK) {
  const tw = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: cx - tw / 2, y, size, font, color });
  return tw;
}

function toCleanJpg(uint8) {
  const buf = Buffer.from(uint8);
  for (let i = 0; i < buf.length - 1; i++) {
    if (buf[i] === 0xff && buf[i + 1] === 0xd8) {
      return buf.subarray(i);
    }
  }
  return buf;
}

async function extractOriginalLogos() {
  const origDoc = await PDFDocument.load(fs.readFileSync(ORIG_PDF));
  const p0 = origDoc.getPage(0);
  const xobjs = p0.node.Resources().lookup(PDFName.of('XObject'));
  return {
    coatOfArms: toCleanJpg(xobjs.lookup(PDFName.of('IM14')).contents),
    universelle: toCleanJpg(xobjs.lookup(PDFName.of('IM20')).contents),
    cme: toCleanJpg(xobjs.lookup(PDFName.of('IM21')).contents),
  };
}

function redrawCoverPage(page, fReg, fBold, fItalic, logos) {
  const { width, height } = page.getSize();
  const cx = width / 2;

  // Start from a crisp pure-white A4 sheet so enlarged logos & clean borders render without artifacts
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // =========================================================================
  // 1. EMBED & PLACE THE 3 ORIGINAL LOGOS (ENLARGED, CRISP & OPTICALLY ALIGNED)
  // =========================================================================
  // Coat of Arms (343x300) — perfectly dead-centered
  const coaW = 114;
  const coaH = (coaW * 300) / 343; // ~99.7 pt
  page.drawImage(logos.coatOfArms, {
    x: cx - coaW / 2,
    y: 652,
    width: coaW,
    height: coaH,
  });

  // UNIVERSELLE INDUSTRIES (400x340, has generous built-in white margin)
  // Draw large enough so the visible logo + "YESHI GROUP" is crisp and balanced with CME
  const uniW = 224;
  const uniH = (uniW * 340) / 400; // ~190.4 pt (visual content sits in center vertical band)
  page.drawImage(logos.universelle, {
    x: 48,
    y: 468,
    width: uniW,
    height: uniH,
  });

  // CME — Centre des Métiers de l'Électricité (390x286)
  // Enlarged clearly so both "cme" and "Centre des Métiers de l'Electricité" are super sharp & readable
  const cmeW = 178;
  const cmeH = (cmeW * 286) / 390; // ~130.5 pt
  page.drawImage(logos.cme, {
    x: width - 58 - cmeW,
    y: 496,
    width: cmeW,
    height: cmeH,
  });

  // Clean mask below logos in case IM20's white padding extended below divider
  page.drawRectangle({ x: 40, y: 40, width: width - 80, height: 462, color: WHITE });

  // =========================================================================
  // 2. CLASSIC MICROSOFT WORD DOUBLE-LINE ACADEMIC PAGE BORDER
  // =========================================================================
  const mOuter = 34;
  page.drawRectangle({
    x: mOuter,
    y: mOuter,
    width: width - mOuter * 2,
    height: height - mOuter * 2,
    borderColor: CHARCOAL,
    borderWidth: 1.8,
  });
  const mInner = 38;
  page.drawRectangle({
    x: mInner,
    y: mInner,
    width: width - mInner * 2,
    height: height - mInner * 2,
    borderColor: ORANGE,
    borderWidth: 0.75,
  });

  // =========================================================================
  // 3. GEOMETRIC CORNER RIBBONS (INSPIRED BY USER'S REFERENCE MODEL)
  //    Flush inside the inner border: Top-Left & Bottom-Right symmetrical
  // =========================================================================
  const leftEdge = mInner;
  const rightEdge = width - mInner;
  const topEdge = height - mInner;
  const botEdge = mInner;

  // --- Top-Left Corner ---
  // Deep navy-charcoal corner triangle
  drawPolygon(
    page,
    [
      [leftEdge, topEdge],
      [leftEdge + 88, topEdge],
      [leftEdge, topEdge - 88],
    ],
    CORNER_NAVY
  );
  // Crisp parallel orange-gold diagonal ribbon (with 3pt clean white breathing gap)
  drawPolygon(
    page,
    [
      [leftEdge + 91, topEdge],
      [leftEdge + 106, topEdge],
      [leftEdge, topEdge - 106],
      [leftEdge, topEdge - 91],
    ],
    CORNER_ORANGE
  );
  // Subtle slender secondary gold accent fillet
  drawPolygon(
    page,
    [
      [leftEdge + 109, topEdge],
      [leftEdge + 113, topEdge],
      [leftEdge, topEdge - 113],
      [leftEdge, topEdge - 109],
    ],
    CORNER_GOLD
  );

  // --- Bottom-Right Corner (exact 180° symmetrical mirror) ---
  drawPolygon(
    page,
    [
      [rightEdge, botEdge],
      [rightEdge - 88, botEdge],
      [rightEdge, botEdge + 88],
    ],
    CORNER_NAVY
  );
  drawPolygon(
    page,
    [
      [rightEdge - 91, botEdge],
      [rightEdge - 106, botEdge],
      [rightEdge, botEdge + 106],
      [rightEdge, botEdge + 91],
    ],
    CORNER_ORANGE
  );
  drawPolygon(
    page,
    [
      [rightEdge - 109, botEdge],
      [rightEdge - 113, botEdge],
      [rightEdge, botEdge + 113],
      [rightEdge, botEdge + 109],
    ],
    CORNER_GOLD
  );

  // =========================================================================
  // 4. TOP OFFICIAL REPUBLIC HEADER
  // =========================================================================
  drawCenteredText(page, 'RÉPUBLIQUE DE CÔTE D’IVOIRE', cx, 766, fBold, 11.5, CHARCOAL);
  drawCenteredText(page, 'Union  –  Discipline  –  Travail', cx, 636, fItalic, 10.2, CHARCOAL);
  page.drawLine({
    start: { x: cx - 72, y: 629 },
    end: { x: cx + 72, y: 629 },
    thickness: 0.75,
    color: ORANGE,
  });

  // Clean subtle horizontal divider separating logos from title block
  page.drawLine({
    start: { x: 64, y: 504 },
    end: { x: width - 64, y: 504 },
    thickness: 0.65,
    color: LIGHT_RULE,
  });

  // =========================================================================
  // 5. RAPPORT DE STAGE TITLE
  // =========================================================================
  drawCenteredText(
    page,
    'RAPPORT DE STAGE POUR LA SOUTENANCE DU BREVET',
    cx,
    472,
    fBold,
    11.8,
    CHARCOAL
  );
  drawCenteredText(
    page,
    'DE TECHNICIEN SUPÉRIEUR (BTS)',
    cx,
    454,
    fBold,
    11.8,
    CHARCOAL
  );
  page.drawLine({
    start: { x: cx - 44, y: 443 },
    end: { x: cx + 44, y: 443 },
    thickness: 1.2,
    color: ORANGE,
  });

  // =========================================================================
  // 6. CLEAN WHITE DOUBLE-FRAMED THEME BOX
  // =========================================================================
  const boxX = 64;
  const boxW = width - boxX * 2;
  const boxY = 318;
  const boxH = 104;

  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: WHITE,
    borderColor: CHARCOAL,
    borderWidth: 1.6,
  });
  page.drawRectangle({
    x: boxX + 3.5,
    y: boxY + 3.5,
    width: boxW - 7,
    height: boxH - 7,
    borderColor: ORANGE,
    borderWidth: 0.75,
  });

  const themeLblW = drawCenteredText(page, 'THÈME', cx, boxY + boxH - 25, fBold, 10.5, ORANGE);
  page.drawLine({
    start: { x: cx - themeLblW / 2 - 4, y: boxY + boxH - 28.5 },
    end: { x: cx + themeLblW / 2 + 4, y: boxY + boxH - 28.5 },
    thickness: 0.9,
    color: ORANGE,
  });

  drawCenteredText(
    page,
    'PROJET DE REMISE EN ÉTAT DES COFFRETS',
    cx,
    boxY + 48,
    fBold,
    13.6,
    BLACK
  );
  drawCenteredText(
    page,
    'ÉLECTRIQUES SUR POTEAUX : CAS DE L’USINE 1',
    cx,
    boxY + 25,
    fBold,
    13.6,
    BLACK
  );

  // =========================================================================
  // 7. PÉRIODE DE STAGE (CENTERED CLEANLY)
  // =========================================================================
  const periodLabel = 'PÉRIODE DE STAGE : ';
  const periodVal = 'DU 05 OCTOBRE 2026 AU 05 JANVIER 2027';
  const pSize = 10.2;
  const lblW = fBold.widthOfTextAtSize(periodLabel, pSize);
  const valW = fBold.widthOfTextAtSize(periodVal, pSize);
  const pTotalW = lblW + valW;
  const pStartX = cx - pTotalW / 2;
  const pY = 278;

  page.drawText(periodLabel, { x: pStartX, y: pY, size: pSize, font: fBold, color: ORANGE });
  page.drawText(periodVal, { x: pStartX + lblW, y: pY, size: pSize, font: fBold, color: CHARCOAL });

  // =========================================================================
  // 8. SYMMETRICAL 2-COLUMN SIGNATURE BLOCK
  // =========================================================================
  const leftCx = 178;
  const rightCx = 417;
  const sigTopY = 220;

  page.drawLine({
    start: { x: cx, y: sigTopY + 8 },
    end: { x: cx, y: 150 },
    thickness: 0.65,
    color: LIGHT_RULE,
  });

  const mTitleW = drawCenteredText(page, 'MAÎTRE DE STAGE', leftCx, sigTopY, fBold, 10.2, CHARCOAL);
  page.drawLine({
    start: { x: leftCx - mTitleW / 2, y: sigTopY - 3 },
    end: { x: leftCx + mTitleW / 2, y: sigTopY - 3 },
    thickness: 0.85,
    color: ORANGE,
  });
  drawCenteredText(page, 'M. ARTHUR ZEHOUA', leftCx, sigTopY - 26, fBold, 10.8, BLACK);
  drawCenteredText(page, 'Responsable Maintenance', leftCx, sigTopY - 46, fReg, 9.8, CHARCOAL);
  drawCenteredText(page, 'UNIVERSELLE INDUSTRIES', leftCx, sigTopY - 63, fReg, 9.2, CHARCOAL);

  const rTitleW = drawCenteredText(page, 'RÉALISÉ PAR', rightCx, sigTopY, fBold, 10.2, CHARCOAL);
  page.drawLine({
    start: { x: rightCx - rTitleW / 2, y: sigTopY - 3 },
    end: { x: rightCx + rTitleW / 2, y: sigTopY - 3 },
    thickness: 0.85,
    color: ORANGE,
  });
  drawCenteredText(page, 'DIBI KOUASSI DELMAS', rightCx, sigTopY - 26, fBold, 10.8, BLACK);
  const p1 = 'Étudiant en 2';
  const pSup = 'e';
  const p2 = ' année';
  const sMain = 9.8;
  const sSup = 6.6;
  const w1 = fReg.widthOfTextAtSize(p1, sMain);
  const wSup = fReg.widthOfTextAtSize(pSup, sSup);
  const w2 = fReg.widthOfTextAtSize(p2, sMain);
  const sx = rightCx - (w1 + wSup + w2) / 2;
  const sy = sigTopY - 46;
  page.drawText(p1, { x: sx, y: sy, size: sMain, font: fReg, color: CHARCOAL });
  page.drawText(pSup, { x: sx + w1 + 0.3, y: sy + 3.6, size: sSup, font: fReg, color: CHARCOAL });
  page.drawText(p2, { x: sx + w1 + wSup + 0.5, y: sy, size: sMain, font: fReg, color: CHARCOAL });
  drawCenteredText(page, 'Option : Électrotechnique', rightCx, sigTopY - 63, fReg, 9.8, CHARCOAL);

  // =========================================================================
  // 9. ACADEMIC YEAR FOOTER INSIDE THE BORDER
  // =========================================================================
  page.drawLine({
    start: { x: cx - 105, y: 88 },
    end: { x: cx + 105, y: 88 },
    thickness: 0.65,
    color: LIGHT_RULE,
  });
  drawCenteredText(page, 'ANNÉE ACADÉMIQUE : 2026 – 2027', cx, 68, fBold, 9.8, CHARCOAL);
}

async function patchPdf(pdfPath, rawLogos) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await doc.embedFont(fs.readFileSync(FONT_ITALIC));

  const logos = {
    coatOfArms: await doc.embedJpg(rawLogos.coatOfArms),
    universelle: await doc.embedJpg(rawLogos.universelle),
    cme: await doc.embedJpg(rawLogos.cme),
  };

  const page = doc.getPage(0);
  redrawCoverPage(page, fReg, fBold, fItalic, logos);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(`Updated Cover Page (corners + enlarged logos) in ${path.basename(pdfPath)} (PDF p.1)`);
}

async function main() {
  const rawLogos = await extractOriginalLogos();
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'), rawLogos);
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'), rawLogos);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
