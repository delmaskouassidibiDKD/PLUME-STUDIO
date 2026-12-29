import fs from 'fs';
import path from 'path';
import {
  PDFDocument,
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

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const CHARCOAL = rgb(34 / 255, 34 / 255, 34 / 255);
const SUB_GRAY = rgb(82 / 255, 88 / 255, 98 / 255);
const NAVY = rgb(28 / 255, 39 / 255, 56 / 255);
const ORANGE = rgb(217 / 255, 107 / 255, 39 / 255);

const CORNER_NAVY = [28 / 255, 39 / 255, 56 / 255];
const CORNER_ORANGE = [217 / 255, 107 / 255, 39 / 255];
const CORNER_GOLD = [232 / 255, 152 / 255, 58 / 255];

const PARTS = [
  {
    header: 'PREMIÈRE PARTIE',
    lines: ['PRÉSENTATION DE LA', 'STRUCTURE D’ACCUEIL'],
    chapters: 'I. Présentation d’UNIVERSELLE INDUSTRIES  ·  II. Le Service Maintenance',
  },
  {
    header: 'DEUXIÈME PARTIE',
    lines: ['ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX', 'DES INSTALLATIONS'],
    chapters: 'I. Présentation du thème  ·  II. Généralités sur la maintenance  ·  III. Diagnostic des 22 coffrets',
  },
  {
    header: 'TROISIÈME PARTIE',
    lines: ['TRAVAUX DE REMISE EN ÉTAT', 'ET PLAN DE MAINTENANCE'],
    chapters: 'I. Plan d’action et solutions correctives  ·  II. Estimation financière et maintenance préventive',
  },
];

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

function drawTrackedCentered(page, text, cx, y, font, size, tracking, color) {
  const chars = [...text];
  let totalW = 0;
  const widths = chars.map((ch) => {
    const w = font.widthOfTextAtSize(ch, size);
    totalW += w;
    return w;
  });
  totalW += tracking * Math.max(0, chars.length - 1);
  let x = cx - totalW / 2;
  for (let i = 0; i < chars.length; i++) {
    page.drawText(chars[i], { x, y, size, font, color });
    x += widths[i] + tracking;
  }
}

function redrawPartDivider(page, fReg, fBold, fItalic, part, footerNum) {
  const { width, height } = page.getSize();
  const cx = width / 2;

  // Clean pure-white background
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // =========================================================================
  // 1. MATCHING DOUBLE-LINE ACADEMIC PAGE BORDER (UNIFIED WITH COVER PAGE)
  // =========================================================================
  const mOuter = 34;
  page.drawRectangle({
    x: mOuter,
    y: mOuter,
    width: width - mOuter * 2,
    height: height - mOuter * 2,
    borderColor: CHARCOAL,
    borderWidth: 1.6,
  });
  const mInner = 38;
  page.drawRectangle({
    x: mInner,
    y: mInner,
    width: width - mInner * 2,
    height: height - mInner * 2,
    borderColor: ORANGE,
    borderWidth: 0.7,
  });

  // =========================================================================
  // 2. SLEEK SYMMETRICAL DIAGONAL CORNER RIBBONS (TOP-LEFT & BOTTOM-RIGHT)
  // =========================================================================
  const leftEdge = mInner;
  const rightEdge = width - mInner;
  const topEdge = height - mInner;
  const botEdge = mInner;

  // Top-Left Corner (slightly more refined 70pt vs cover's 88pt)
  drawPolygon(
    page,
    [
      [leftEdge, topEdge],
      [leftEdge + 70, topEdge],
      [leftEdge, topEdge - 70],
    ],
    CORNER_NAVY
  );
  drawPolygon(
    page,
    [
      [leftEdge + 73, topEdge],
      [leftEdge + 85, topEdge],
      [leftEdge, topEdge - 85],
      [leftEdge, topEdge - 73],
    ],
    CORNER_ORANGE
  );
  drawPolygon(
    page,
    [
      [leftEdge + 88, topEdge],
      [leftEdge + 91.5, topEdge],
      [leftEdge, topEdge - 91.5],
      [leftEdge, topEdge - 88],
    ],
    CORNER_GOLD
  );

  // Bottom-Right Corner (exact 180° symmetrical mirror)
  drawPolygon(
    page,
    [
      [rightEdge, botEdge],
      [rightEdge - 70, botEdge],
      [rightEdge, botEdge + 70],
    ],
    CORNER_NAVY
  );
  drawPolygon(
    page,
    [
      [rightEdge - 73, botEdge],
      [rightEdge - 85, botEdge],
      [rightEdge, botEdge + 85],
      [rightEdge, botEdge + 73],
    ],
    CORNER_ORANGE
  );
  drawPolygon(
    page,
    [
      [rightEdge - 88, botEdge],
      [rightEdge - 91.5, botEdge],
      [rightEdge, botEdge + 91.5],
      [rightEdge, botEdge + 88],
    ],
    CORNER_GOLD
  );

  // =========================================================================
  // 3. DEAD-CENTERED EXECUTIVE PART FRAME (NAVY HEADER + ORANGE RULE + WHITE BODY)
  // =========================================================================
  const boxW = 444;
  const boxH = 204;
  const boxX = cx - boxW / 2;
  const boxY = height / 2 - boxH / 2 + 12; // Optically centered slightly above geometric middle

  // Outer charcoal frame + white interior
  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: WHITE,
    borderColor: CHARCOAL,
    borderWidth: 1.6,
  });

  // Inner thin orange frame inside the white body
  page.drawRectangle({
    x: boxX + 3.5,
    y: boxY + 3.5,
    width: boxW - 7,
    height: boxH - 7,
    borderColor: ORANGE,
    borderWidth: 0.75,
  });

  // Top Navy Header Band cleanly inset inside the double frame
  const bandH = 42;
  const bandX = boxX + 3.5;
  const bandW = boxW - 7;
  const bandY = boxY + boxH - 3.5 - bandH;
  page.drawRectangle({
    x: bandX,
    y: bandY,
    width: bandW,
    height: bandH,
    color: NAVY,
  });

  // Crisp 3pt solid orange stripe directly below the navy header band
  page.drawRectangle({
    x: bandX,
    y: bandY - 3,
    width: bandW,
    height: 3,
    color: ORANGE,
  });

  // Tracked bold white part label centered inside navy band
  drawTrackedCentered(page, part.header, cx, bandY + 15.5, fBold, 12.2, 1.8, WHITE);

  // Main Part Title — dead-centered in the white body area
  const titleSize = 15.0;
  const line1Y = bandY - 46;
  const line2Y = line1Y - 25;
  drawCenteredText(page, part.lines[0], cx, line1Y, fBold, titleSize, BLACK);
  drawCenteredText(page, part.lines[1], cx, line2Y, fBold, titleSize, BLACK);

  // Short crisp orange accent rule under title
  page.drawLine({
    start: { x: cx - 34, y: line2Y - 17 },
    end: { x: cx + 34, y: line2Y - 17 },
    thickness: 1.3,
    color: ORANGE,
  });

  // Clean italic chapter overview centered cleanly inside the bottom of the frame
  drawCenteredText(page, part.chapters, cx, boxY + 23, fItalic, 8.3, SUB_GRAY);

  // =========================================================================
  // 4. CENTERED WORD FOOTER PAGE NUMBER
  // =========================================================================
  const s = String(footerNum);
  drawCenteredText(page, s, cx, 56, fReg, 9.5, CHARCOAL);
}

async function patchPdf(pdfPath, targets) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await doc.embedFont(fs.readFileSync(FONT_ITALIC));

  for (const t of targets) {
    const page = doc.getPage(t.pdfPage - 1);
    redrawPartDivider(page, fReg, fBold, fItalic, PARTS[t.partIndex], t.footerNum);
  }

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated all 3 Part Divider pages in ${path.basename(pdfPath)}: ${targets
      .map((t) => `P${t.partIndex + 1} (PDF p.${t.pdfPage}, footer ${t.footerNum})`)
      .join(', ')}`
  );
}

async function main() {
  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'), [
    { partIndex: 0, pdfPage: 7, footerNum: 6 },
    { partIndex: 1, pdfPage: 12, footerNum: 11 },
    { partIndex: 2, pdfPage: 24, footerNum: 23 },
  ]);

  await patchPdf(path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'), [
    { partIndex: 0, pdfPage: 7, footerNum: 6 },
    { partIndex: 1, pdfPage: 14, footerNum: 13 },
    { partIndex: 2, pdfPage: 57, footerNum: 56 },
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
