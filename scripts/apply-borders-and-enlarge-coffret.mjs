import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFName, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);

// Classic sober Word academic double-line page border (no loud colors, crisp print-ready)
const BORDER_OUTER_COLOR = rgb(34 / 255, 34 / 255, 34 / 255);
const BORDER_INNER_COLOR = rgb(92 / 255, 92 / 255, 92 / 255);

// Excluded 1-based PDF page numbers in 40-page Soutenance PDF:
//   1  = Cover page (already framed)
//   7  = Première Partie divider (already framed)
//   12 = Deuxième Partie divider (already framed)
//   17 = Figure 1: Plan d'implantation (CAD drawing with its own frame)
//   24 = Troisième Partie divider (already framed)
const EXCLUDED_PAGES = new Set([1, 7, 12, 17, 24]);

const PAGE32_SPEC = {
  footer: 32,
  blocks: [
    { type: 'category', text: 'Enveloppes électriques' },
    {
      type: 'item',
      imgKey: 'coffret',
      // Enlarged metallic cabinet photo (accounts for ~20% built-in white bottom margin in JPEG)
      customMaxH: 108,
      customMaxW: 112,
      effectiveVisH: 88,
      extraDropY: 12,
      title: 'Coffrets métalliques étanches Hager Orion Plus FL124A (IP65 / IK10) — 18 unités',
      body: 'Ces coffrets métalliques en acier (800 × 600 × 300 mm, RAL 7035, porte pleine) offrent une grande solidité mécanique en milieu industriel (IK10, tôle de 1,2 mm) tout en assurant l’étanchéité IP65 sur les 18 postes à remplacer de l’ensemble CP-01 à CP-22. Avant commande, vérifier l’encombrement sur chaque poteau, le montage intérieur (rails DIN / platine) et le caractère abrité de l’emplacement. Fournisseurs : SOGEP-Africa, Voomstore CI et distributeurs Hager (estimé à 245 000 FCFA l’unité).',
    },
    { type: 'category', text: 'Lot 1 — Sécurité mécanique, câblage, goulottes, colliers et repérage' },
    {
      type: 'item',
      imgKey: 'obturateurs',
      title: 'Obturateurs modulaires Hager S35S (bande de 12 modules) — 6 bandes',
      body: 'Ils ferment les emplacements inutilisés des plastrons afin d’éviter tout accès direct aux parties sous tension à l’intérieur des coffrets. Vérifier la compatibilité mécanique avec les plastrons des coffrets retenus. Disponibles chez SOGEP-Africa, Voomstore CI et revendeurs Hager, généralement entre 2 500 et 6 500 FCFA la bande.',
    },
    {
      type: 'item',
      imgKey: 'cable',
      title: 'Câble souple H07V-K vert/jaune (6 mm² / 10 mm²) — 30 mètres',
      body: 'Il assure la liaison équipotentielle et la mise à la terre des portes, rails, châssis et borniers de protection. Préciser la répartition exacte entre le 6 mm² et le 10 mm² selon les sections de raccordement prévues. Proposé par SOGEP-Africa, Voomstore CI et distributeurs locaux, autour de 800 à 2 200 FCFA le mètre.',
    },
    {
      type: 'item',
      imgKey: 'cosses',
      title: 'Boîtes de cosses à sertir et embouts de câblage isolés — 2 boîtes',
      body: 'Ils permettent de sertir proprement les extrémités des conducteurs souples avant insertion dans les bornes, évitant l’épanouissement des brins. S’assurer de la correspondance des sections avec les conducteurs posés. Commercialisés chez Voomstore CI et SOGEP-Africa, entre 8 000 et 22 000 FCFA la boîte.',
    },
    {
      type: 'item',
      imgKey: 'goulotte',
      title: 'Goulotte de câblage PVC ajourée grise 25×40 mm (longueur 2 m) — 3 barres',
      body: 'Elle guide et protège les faisceaux de câbles internes tout en permettant une maintenance claire des départs (quantité ajustée à 3 barres). Vérifier l’encombrement latéral ou vertical dans les coffrets concernés. Disponible chez SOGEP-Africa et Voomstore CI, entre 3 500 et 8 500 FCFA la barre de 2 m.',
    },
  ],
};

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

function drawJustifiedText(page, text, x, y, maxWidth, font, size, lineHeight, color = BLACK) {
  const lines = wrapLines(text, font, size, maxWidth);
  let cy = y;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const words = line.split(' ');
    if (!isLast && words.length > 2) {
      const wordsW = words.reduce((a, w) => a + font.widthOfTextAtSize(w, size), 0);
      const gap = (maxWidth - wordsW) / (words.length - 1);
      if (gap > 1.2 && gap < 11) {
        let wx = x;
        for (const w of words) {
          page.drawText(w, { x: wx, y: cy, size, font, color });
          wx += font.widthOfTextAtSize(w, size) + gap;
        }
        cy -= lineHeight;
        continue;
      }
    }
    page.drawText(line, { x, y: cy, size, font, color });
    cy -= lineHeight;
  }
  return { endY: cy, lineCount: lines.length };
}

function drawRightArrowGlyph(page, x, yMid, color = BLACK) {
  page.drawLine({ start: { x, y: yMid }, end: { x: x + 8.0, y: yMid }, thickness: 1.25, color });
  page.drawLine({ start: { x: x + 5.0, y: yMid + 2.6 }, end: { x: x + 8.4, y: yMid }, thickness: 1.25, color });
  page.drawLine({ start: { x: x + 5.0, y: yMid - 2.6 }, end: { x: x + 8.4, y: yMid }, thickness: 1.25, color });
}

function extractJpgByDimOrName(doc, page, matchFn) {
  const xobjs = page.node.Resources().lookup(PDFName.of('XObject'));
  for (const [key, ref] of xobjs.entries()) {
    const obj = doc.context.lookup(ref);
    const w = Number(obj.dict.get(PDFName.of('Width'))?.toString() || 0);
    const h = Number(obj.dict.get(PDFName.of('Height'))?.toString() || 0);
    const name = key.toString().replace(/^\//, '');
    if (matchFn(name, w, h)) {
      const raw = Buffer.from(obj.getContents());
      const soi = raw.indexOf(Buffer.from([0xff, 0xd8]));
      const clean = soi >= 0 ? raw.subarray(soi) : raw;
      return Uint8Array.from(clean);
    }
  }
  throw new Error('Could not find matching JPEG XObject on Page 32');
}

function redrawPage32WithLargerCoffret(page, imagesMap, fReg, fBold) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 74;
  const RIGHT = width - 74;
  const CONTENT_W = RIGHT - LEFT;

  const IMG_BOX_W = 114;
  const IMG_GAP = 14;
  const BODY_X = LEFT + IMG_BOX_W + IMG_GAP;
  const BODY_W = RIGHT - BODY_X;

  const TITLE_SIZE = 9.0;
  const TITLE_LH = 11.8;
  const BODY_SIZE = 8.4;
  const BODY_LH = 11.5;

  const measured = PAGE32_SPEC.blocks.map((blk) => {
    if (blk.type === 'category') return { ...blk, h: 15 };
    const titleLines = wrapLines(blk.title, fBold, TITLE_SIZE, CONTENT_W - 14);
    const bodyLines = wrapLines(blk.body, fReg, BODY_SIZE, BODY_W);
    const img = imagesMap[blk.imgKey];
    const maxW = blk.customMaxW ?? IMG_BOX_W;
    const maxH = blk.customMaxH ?? 74;
    const scale = Math.min(maxW / img.width, maxH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const titleH = titleLines.length * TITLE_LH;
    const bodyH = bodyLines.length * BODY_LH;
    const visualImgH = blk.effectiveVisH ?? drawH;
    const contentH = Math.max(visualImgH, bodyH);
    const totalH = titleH + 4 + contentH;
    return { ...blk, titleLines, bodyLines, img, drawW, drawH, titleH, bodyH, contentH, h: totalH };
  });

  const TOP_Y = 772;
  const BOT_LIMIT = 80;
  const availH = TOP_Y - BOT_LIMIT;
  const sumH = measured.reduce((a, b) => a + b.h, 0);
  const nGaps = Math.max(1, measured.length - 1);
  const baseGap = Math.max(8, Math.min(17, (availH - sumH) / nGaps));

  let y = TOP_Y;
  for (const blk of measured) {
    if (blk.type === 'category') {
      page.drawRectangle({ x: LEFT, y: y - 9.2, width: 6.4, height: 6.4, color: ORANGE });
      page.drawText(blk.text, { x: LEFT + 11.5, y: y - 9.8, size: 10.2, font: fBold, color: ORANGE });
      y -= blk.h + Math.min(9, baseGap * 0.6);
      continue;
    }

    drawRightArrowGlyph(page, LEFT, y - 5.6, BLACK);
    let ty = y - TITLE_SIZE;
    for (const tl of blk.titleLines) {
      page.drawText(tl, { x: LEFT + 14, y: ty, size: TITLE_SIZE, font: fBold, color: BLACK });
      ty -= TITLE_LH;
    }

    const rowTopY = y - blk.titleH - 4;
    const imgX = LEFT + (IMG_BOX_W - blk.drawW) / 2;
    const imgY =
      blk.effectiveVisH !== undefined
        ? rowTopY - blk.drawH - 2
        : rowTopY - blk.drawH - Math.max(0, (blk.contentH - blk.drawH) / 2);

    page.drawImage(blk.img, { x: imgX, y: imgY, width: blk.drawW, height: blk.drawH });
    drawJustifiedText(page, blk.body, BODY_X, rowTopY - BODY_SIZE, BODY_W, fReg, BODY_SIZE, BODY_LH, BLACK);

    y -= blk.h + baseGap;
  }

  const s = String(PAGE32_SPEC.footer);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

function drawAcademicPageBorder(page) {
  const { width, height } = page.getSize();
  // Outer crisp charcoal border (22 pt margin — clears all tables, diagrams & footers comfortably)
  const mOuter = 22;
  page.drawRectangle({
    x: mOuter,
    y: mOuter,
    width: width - mOuter * 2,
    height: height - mOuter * 2,
    borderColor: BORDER_OUTER_COLOR,
    borderWidth: 1.0,
  });
  // Inner fine architectural hairline (25 pt margin, 3 pt spacing — classic Microsoft Word double border)
  const mInner = 25;
  page.drawRectangle({
    x: mInner,
    y: mInner,
    width: width - mInner * 2,
    height: height - mInner * 2,
    borderColor: BORDER_INNER_COLOR,
    borderWidth: 0.45,
  });
}

async function main() {
  const pdfPath = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf');
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));

  const pageCount = doc.getPageCount();
  if (pageCount !== 40) {
    throw new Error(`Expected 40-page Soutenance PDF, found ${pageCount}`);
  }

  // 1. Enlarge the Hager Orion Plus metallic cabinet photo on Page 32 (PDF p. 33, index 32)
  const p32 = doc.getPage(32);
  const imagesMap = {
    coffret: await doc.embedJpg(extractJpgByDimOrName(doc, p32, (n, w, h) => n === 'R582' || (w === 230 && h === 228))),
    obturateurs: await doc.embedJpg(extractJpgByDimOrName(doc, p32, (n, w, h) => n === 'R583' || (w === 248 && h === 118))),
    cable: await doc.embedJpg(extractJpgByDimOrName(doc, p32, (n, w, h) => n === 'R584' || (w === 248 && h === 145))),
    cosses: await doc.embedJpg(extractJpgByDimOrName(doc, p32, (n, w, h) => n === 'R585' || (w === 248 && h === 128))),
    goulotte: await doc.embedJpg(extractJpgByDimOrName(doc, p32, (_n, w, h) => w === 248 && h === 89)),
  };
  redrawPage32WithLargerCoffret(p32, imagesMap, fReg, fBold);

  // 2. Add sober classic Word double-line page borders to all 35 content pages
  //    (excluding Cover p.1, Part Dividers pp.7/12/24, and Plan d'implantation p.17)
  let framedCount = 0;
  for (let pNum = 1; pNum <= pageCount; pNum++) {
    if (EXCLUDED_PAGES.has(pNum)) continue;
    drawAcademicPageBorder(doc.getPage(pNum - 1));
    framedCount++;
  }

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Enlarged Hager metallic cabinet on Page 32 AND added sober Word double-line borders to ${framedCount}/${pageCount} pages (excluded pp. ${[...EXCLUDED_PAGES].join(', ')})!`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
