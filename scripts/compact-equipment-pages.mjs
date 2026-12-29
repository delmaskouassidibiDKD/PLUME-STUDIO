import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFName, PDFStream, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

// Exact report colors matching original pages 32-35
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);
const LINK_BLUE = rgb(36 / 255, 86 / 255, 182 / 255);

// Exact 15 equipment items (verbatim original text + original lossless JPEG mapping)
const PAGES_SPEC = [
  // =========================================================================
  // PAGE 32 (5 items: Coffrets, Obturateurs, Câble, Cosses, Goulotte)
  // =========================================================================
  {
    footer: 32,
    blocks: [
      { type: 'category', text: 'Enveloppes électriques' },
      {
        type: 'item',
        imgKey: 'p33_R582',
        title: 'Coffrets métalliques étanches Hager Orion Plus FL124A (IP65 / IK10) — 18 unités',
        body: 'Ces coffrets métalliques en acier (800 × 600 × 300 mm, RAL 7035, porte pleine) offrent une grande solidité mécanique en milieu industriel (IK10, tôle de 1,2 mm) tout en assurant l’étanchéité IP65 sur les 18 postes à remplacer de l’ensemble CP-01 à CP-22. Avant commande, vérifier l’encombrement sur chaque poteau, le montage intérieur (rails DIN / platine) et le caractère abrité de l’emplacement. Fournisseurs : SOGEP-Africa, Voomstore CI et distributeurs Hager (estimé à 245 000 FCFA l’unité).',
      },
      { type: 'category', text: 'Lot 1 — Sécurité mécanique, câblage, goulottes, colliers et repérage' },
      {
        type: 'item',
        imgKey: 'p33_R583',
        title: 'Obturateurs modulaires Hager S35S (bande de 12 modules) — 6 bandes',
        body: 'Ils ferment les emplacements inutilisés des plastrons afin d’éviter tout accès direct aux parties sous tension à l’intérieur des coffrets. Vérifier la compatibilité mécanique avec les plastrons des coffrets retenus. Disponibles chez SOGEP-Africa, Voomstore CI et revendeurs Hager, généralement entre 2 500 et 6 500 FCFA la bande.',
      },
      {
        type: 'item',
        imgKey: 'p33_R584',
        title: 'Câble souple H07V-K vert/jaune (6 mm² / 10 mm²) — 30 mètres',
        body: 'Il assure la liaison équipotentielle et la mise à la terre des portes, rails, châssis et borniers de protection. Préciser la répartition exacte entre le 6 mm² et le 10 mm² selon les sections de raccordement prévues. Proposé par SOGEP-Africa, Voomstore CI et distributeurs locaux, autour de 800 à 2 200 FCFA le mètre.',
      },
      {
        type: 'item',
        imgKey: 'p33_R585',
        title: 'Boîtes de cosses à sertir et embouts de câblage isolés — 2 boîtes',
        body: 'Ils permettent de sertir proprement les extrémités des conducteurs souples avant insertion dans les bornes, évitant l’épanouissement des brins. S’assurer de la correspondance des sections avec les conducteurs posés. Commercialisés chez Voomstore CI et SOGEP-Africa, entre 8 000 et 22 000 FCFA la boîte.',
      },
      {
        type: 'item',
        imgKey: 'p34_R591',
        title: 'Goulotte de câblage PVC ajourée grise 25×40 mm (longueur 2 m) — 3 barres',
        body: 'Elle guide et protège les faisceaux de câbles internes tout en permettant une maintenance claire des départs (quantité ajustée à 3 barres). Vérifier l’encombrement latéral ou vertical dans les coffrets concernés. Disponible chez SOGEP-Africa et Voomstore CI, entre 3 500 et 8 500 FCFA la barre de 2 m.',
      },
    ],
  },

  // =========================================================================
  // PAGE 33 (5 items: Colliers, Rubans, Lot 2: Répartiteur, Disj. Général, Borniers)
  // =========================================================================
  {
    footer: 33,
    blocks: [
      {
        type: 'item',
        imgKey: 'p34_R592',
        title: 'Colliers de serrage plastique type Colson (paquet de 100) — 3 paquets',
        body: 'Ils maintiennent les conducteurs regroupés en torons et limitent les contraintes mécaniques sur les bornes de raccordement. Privilégier une largeur et une résistance adaptées au câblage interne des coffrets industriels. Fournis par SOGEP-Africa, Voomstore CI et quincailleries industrielles, entre 2 000 et 5 000 FCFA le paquet.',
      },
      {
        type: 'item',
        imgKey: 'p34_R593',
        title: 'Rubans et étiquettes industrielles de repérage (façades CP-01 à CP-22 et départs) — 1 lot',
        body: 'Ils identifient chaque coffret sur sa porte extérieure et chaque départ sur le plastron intérieur, facilitant l’exploitation et la consignation électrique (doublon supprimé). Prévoir une tenue adaptée aux conditions d’atelier. Proposés par Voomstore CI et spécialistes signalétique, entre 15 000 et 45 000 FCFA le lot.',
      },
      { type: 'category', text: 'Lot 2 — Appareillage modulaire de protection et de répartition' },
      {
        type: 'item',
        imgKey: 'p34_R594',
        title: 'Répartiteur modulaire tétrapolaire 4P (100 A / 125 A) sur rail DIN — 9 unités',
        body: 'Il répartit proprement l’alimentation tétrapolaire vers les départs et supprime les repiquages directs dans 9 coffrets tout en maintenant une isolation frontale. Contrôler l’espace disponible sur rail DIN dans chacun des 9 coffrets. Disponible chez SOGEP-Africa et Voomstore CI (Legrand, Hager ou Schneider), entre 25 000 et 65 000 FCFA l’unité.',
      },
      {
        type: 'item',
        imgKey: 'p35_R600',
        title: 'Disjoncteur magnétothermique général tétrapolaire 4P (PdC 10 kA) — 5 unités',
        body: 'Il assure la coupure générale et la protection contre les surcharges et courts-circuits en amont de 5 coffrets. Arrêter le calibre exact pour chacun des 5 coffrets (32 A, 40 A ou 63 A) selon la charge et la section des câbles d’alimentation. Proposé par SOGEP-Africa et Voomstore CI, entre 38 000 et 130 000 FCFA l’unité selon le calibre.',
      },
      {
        type: 'item',
        imgKey: 'p35_R601',
        title: 'Jeu de borniers modulaires de répartition (Phases, Neutre bleu et Terre vert/jaune) — 5 jeux',
        body: 'Il regroupe et sécurise les raccordements de phases, neutre et terre dans 5 coffrets dont les borniers sont détériorés. Préciser le calibre et la capacité de raccordement selon les sections de conducteurs utilisées et vérifier l’encombrement sur rail DIN. Commercialisé chez SOGEP-Africa et Voomstore CI, entre 12 000 et 35 000 FCFA le jeu.',
      },
    ],
  },

  // =========================================================================
  // PAGE 34 (5 items: Disj 2P, Disj 4P, Lot 3: Socle Tri, Socle Mono, Interr. Diff + Tableau link)
  // =========================================================================
  {
    footer: 34,
    blocks: [
      {
        type: 'item',
        imgKey: 'p35_R602',
        title: 'Disjoncteur modulaire divisionnaire bipolaire 2P (16 A courbe C) — 4 unités',
        body: 'Il protège les circuits monophasés (départs prises 230 V) dans 4 coffrets contre les surcharges et courts-circuits. Vérifier la place disponible sur la rangée et la cohérence avec les circuits monophasés desservis. Disponible chez SOGEP-Africa, Voomstore CI et Aljawad CI, entre 6 000 et 16 000 FCFA l’unité.',
      },
      {
        type: 'item',
        imgKey: 'p35_R603',
        title: 'Disjoncteur modulaire divisionnaire tétrapolaire 4P (16 A / 20 A courbe C) — 3 unités',
        body: 'Il assure la protection des départs triphasés (prises 400 V) dans 3 coffrets avec une courbe C adaptée aux appels de courant modérés. Fixer le calibre exact (16 A ou 20 A) par coffret en fonction des socles et câbles associés. Fourni par SOGEP-Africa et Voomstore CI, entre 22 000 et 45 000 FCFA l’unité.',
      },
      { type: 'category', text: 'Lot 3 — Socles de prises industrielles IP67 et protection différentielle' },
      {
        type: 'item',
        imgKey: 'p36_R609',
        title: 'Socle de prise industrielle en saillie triphasée 3P+N+T (16 A / 32 A – 400 V, IP67 à clapet) — 4 unités',
        body: 'Il offre un point de raccordement triphasé 400 V étanche (IP67) avec clapet de protection à ressort pour les équipements mobiles ou de maintenance sur 4 coffrets. Préciser le calibre (16 A ou 32 A) pour chaque socle et vérifier l’espace de montage en saillie ainsi que l’entrée de câble. Disponible chez SOGEP-Africa (autour de 17 500 – 18 000 FCFA selon modèle) et Voomstore CI, entre 15 000 et 35 000 FCFA l’unité.',
      },
      {
        type: 'item',
        imgKey: 'p36_R610',
        title: 'Socle de prise industrielle en saillie monophasée 2P+T (16 A – 230 V, IP67 à clapet) — 3 unités',
        body: 'Il permet le branchement sécurisé d’équipements 230 V en environnement industriel poussiéreux ou humide sur 3 coffrets. Vérifier l’emplacement de pose en saillie et la cohérence avec la protection divisionnaire 16 A. Proposé par SOGEP-Africa et Voomstore CI, entre 8 000 et 18 000 FCFA l’unité.',
      },
      {
        type: 'item',
        imgKey: 'p36_R611',
        title: 'Interrupteur différentiel tétrapolaire 4P (40 A – sensibilité 30 mA) — 1 unité',
        body: 'Il protège les personnes contre les contacts indirects et les défauts d’isolement à la terre sur le coffret concerné (CP-22). Choisir entre Type AC et Type A selon la nature des récepteurs (Type A recommandé en présence de composante continue pulsée) et vérifier le calibre 40 A. Disponible chez SOGEP-Africa (autour de 46 500 FCFA sur modèle 4P 40 A 30 mA AC) et Voomstore CI, entre 45 000 et 110 000 FCFA l’unité.',
      },
      {
        type: 'note',
        text: 'Tableau récapitulatif d’estimatif du matériel de remise en état (page suivante) :',
      },
    ],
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

// Draw clean crisp arrow glyph ("→") natively as vector so font glyph never falls back
function drawRightArrowGlyph(page, x, yMid, color = BLACK) {
  page.drawLine({ start: { x, y: yMid }, end: { x: x + 8.0, y: yMid }, thickness: 1.25, color });
  page.drawLine({ start: { x: x + 5.0, y: yMid + 2.6 }, end: { x: x + 8.4, y: yMid }, thickness: 1.25, color });
  page.drawLine({ start: { x: x + 5.0, y: yMid - 2.6 }, end: { x: x + 8.4, y: yMid }, thickness: 1.25, color });
}

function renderCatalogPage(page, spec, imagesMap, fReg, fBold) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 76;
  const RIGHT = width - 76; // 443 pt content width — matches original Word margins
  const CONTENT_W = RIGHT - LEFT;

  const IMG_BOX_W = 112; // Left photo slot width (matching original proportions)
  const IMG_GAP = 14;
  const BODY_X = LEFT + IMG_BOX_W + IMG_GAP;
  const BODY_W = RIGHT - BODY_X;

  const TITLE_SIZE = 9.0;
  const TITLE_LH = 11.8;
  const BODY_SIZE = 8.4;
  const BODY_LH = 11.5;

  // First pass: measure total natural height so we distribute vertical spacing evenly from top to bottom!
  const measured = spec.blocks.map((blk) => {
    if (blk.type === 'category') {
      return { ...blk, h: 15 };
    }
    if (blk.type === 'note') {
      return { ...blk, h: 14 };
    }
    const titleLines = wrapLines(blk.title, fBold, TITLE_SIZE, CONTENT_W - 14);
    const bodyLines = wrapLines(blk.body, fReg, BODY_SIZE, BODY_W);
    const img = imagesMap[blk.imgKey];
    const maxImgH = 74;
    const scale = Math.min(IMG_BOX_W / img.width, maxImgH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const titleH = titleLines.length * TITLE_LH;
    const bodyH = bodyLines.length * BODY_LH;
    const contentH = Math.max(drawH, bodyH);
    const totalH = titleH + 4 + contentH;
    return { ...blk, titleLines, bodyLines, img, drawW, drawH, titleH, bodyH, contentH, h: totalH };
  });

  const TOP_Y = 772;
  const BOT_LIMIT = 82;
  const availH = TOP_Y - BOT_LIMIT; // 690 pt
  const sumH = measured.reduce((a, b) => a + b.h, 0);
  const nGaps = Math.max(1, measured.length - 1);
  // Natural clean gap between items (clamped to keep authentic Word rhythm without giant voids)
  const baseGap = Math.max(8, Math.min(18, (availH - sumH) / nGaps));

  let y = TOP_Y;
  for (let i = 0; i < measured.length; i++) {
    const blk = measured[i];

    if (blk.type === 'category') {
      // Exact orange square + bold orange heading matching original p. 32
      page.drawRectangle({ x: LEFT, y: y - 9.2, width: 6.4, height: 6.4, color: ORANGE });
      page.drawText(blk.text, { x: LEFT + 11.5, y: y - 9.8, size: 10.2, font: fBold, color: ORANGE });
      y -= blk.h + Math.min(10, baseGap * 0.65);
      continue;
    }

    if (blk.type === 'note') {
      page.drawText(blk.text, { x: LEFT, y: y - 10, size: 9.2, font: fBold, color: LINK_BLUE });
      y -= blk.h;
      continue;
    }

    // Item title with crisp vector arrow "→"
    drawRightArrowGlyph(page, LEFT, y - 5.6, BLACK);
    let ty = y - TITLE_SIZE;
    for (const tl of blk.titleLines) {
      page.drawText(tl, { x: LEFT + 14, y: ty, size: TITLE_SIZE, font: fBold, color: BLACK });
      ty -= TITLE_LH;
    }

    const rowTopY = y - blk.titleH - 4;
    // Draw lossless original product photo vertically centered inside the content row
    const imgX = LEFT + (IMG_BOX_W - blk.drawW) / 2;
    const imgY = rowTopY - blk.drawH - Math.max(0, (blk.contentH - blk.drawH) / 2);
    page.drawImage(blk.img, { x: imgX, y: imgY, width: blk.drawW, height: blk.drawH });

    // Draw justified description text neatly aligned at top of photo row
    drawJustifiedText(page, blk.body, BODY_X, rowTopY - BODY_SIZE, BODY_W, fReg, BODY_SIZE, BODY_LH, BLACK);

    y -= blk.h + baseGap;
  }

  // Centered Word footer page number
  const s = String(spec.footer);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

function replaceFooterNumber(page, newNum, fReg) {
  const { width } = page.getSize();
  // Cleanly mask the old centered page number at y=52
  page.drawRectangle({ x: width / 2 - 24, y: 44, width: 48, height: 18, color: WHITE });
  const s = String(newNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

function patchNumberAt(page, x, y, size, newStr, font) {
  page.drawRectangle({ x: x - 2, y: y - 2.5, width: 20, height: size + 4.5, color: WHITE });
  page.drawText(newStr, { x, y, size, font, color: BLACK });
}

function extractCleanJpg(pdfDoc, pageNum1Based, xobjName) {
  const page = pdfDoc.getPage(pageNum1Based - 1);
  const xobjs = page.node.Resources().lookup(PDFName.of('XObject'));
  const ref = xobjs.get(PDFName.of(xobjName));
  const obj = pdfDoc.context.lookup(ref);
  const raw = Buffer.from(obj.getContents());
  const soi = raw.indexOf(Buffer.from([0xff, 0xd8]));
  const clean = soi >= 0 ? raw.subarray(soi) : raw;
  return Uint8Array.from(clean);
}

async function main() {
  const pdfPath = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf');
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));

  const pageCount = doc.getPageCount();
  if (pageCount !== 41) {
    throw new Error(`Expected 41-page Soutenance PDF before compaction, found ${pageCount} pages.`);
  }

  // 1. Extract all 15 original product photos losslessly BEFORE modifying pages 33-36!
  const rawImgMap = {
    p33_R582: extractCleanJpg(doc, 33, 'R582'),
    p33_R583: extractCleanJpg(doc, 33, 'R583'),
    p33_R584: extractCleanJpg(doc, 33, 'R584'),
    p33_R585: extractCleanJpg(doc, 33, 'R585'),
    p34_R591: extractCleanJpg(doc, 34, 'R591'),
    p34_R592: extractCleanJpg(doc, 34, 'R592'),
    p34_R593: extractCleanJpg(doc, 34, 'R593'),
    p34_R594: extractCleanJpg(doc, 34, 'R594'),
    p35_R600: extractCleanJpg(doc, 35, 'R600'),
    p35_R601: extractCleanJpg(doc, 35, 'R601'),
    p35_R602: extractCleanJpg(doc, 35, 'R602'),
    p35_R603: extractCleanJpg(doc, 35, 'R603'),
    p36_R609: extractCleanJpg(doc, 36, 'R609'),
    p36_R610: extractCleanJpg(doc, 36, 'R610'),
    p36_R611: extractCleanJpg(doc, 36, 'R611'),
  };

  const imagesMap = {};
  for (const [k, jpgBytes] of Object.entries(rawImgMap)) {
    imagesMap[k] = await doc.embedJpg(jpgBytes);
  }

  // 2. Render all 15 equipment items tightly & cleanly onto 3 full pages (PDF pp. 33, 34, 35 -> footers 32, 33, 34)
  renderCatalogPage(doc.getPage(32), PAGES_SPEC[0], imagesMap, fReg, fBold); // PDF p.33, footer 32
  renderCatalogPage(doc.getPage(33), PAGES_SPEC[1], imagesMap, fReg, fBold); // PDF p.34, footer 33
  renderCatalogPage(doc.getPage(34), PAGES_SPEC[2], imagesMap, fReg, fBold); // PDF p.35, footer 34

  // 3. Renumber footers on ALL subsequent pages BEFORE removing index 35
  //    (avoids pdf-lib's internal pageCache stale-index quirk after removePage):
  //    orig index 36 (Devis, old 36) -> new footer 35
  //    orig index 37 (Maintenance, old 37) -> new footer 36
  //    orig index 38 (Conclusion, old 38) -> new footer 37
  //    orig index 39 (Bibliographie, old 39) -> new footer 38
  //    orig index 40 (Table des matières, old 40) -> new footer 39
  for (let origIdx = 36; origIdx <= 40; origIdx++) {
    replaceFooterNumber(doc.getPage(origIdx), origIdx - 1, fReg);
  }

  // 4. Update SOMMAIRE (PDF p. 2, index 1): 38->37, 39->38, 40->39
  const sommairePage = doc.getPage(1);
  patchNumberAt(sommairePage, 492.3, 288.0, 10.2, '37', fBold);
  patchNumberAt(sommairePage, 492.3, 266.0, 10.2, '38', fBold);
  patchNumberAt(sommairePage, 492.3, 244.0, 10.2, '39', fBold);

  // 5. Update TABLE DES MATIÈRES (orig PDF p. 41, index 40): 36->35, 37->36, 38->37, 39->38, 40->39
  const tdmPage = doc.getPage(40);
  patchNumberAt(tdmPage, 497.9, 342.5, 8.8, '35', fReg);
  patchNumberAt(tdmPage, 497.9, 330.5, 8.8, '36', fReg);
  patchNumberAt(tdmPage, 497.5, 312.5, 9.2, '37', fBold);
  patchNumberAt(tdmPage, 497.5, 299.0, 9.2, '38', fBold);
  patchNumberAt(tdmPage, 497.5, 285.5, 9.2, '39', fBold);

  // 6. Remove the now-eliminated 4th equipment page (old PDF p. 36, 0-based index 35) as the FINAL step
  doc.removePage(35);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Compacted equipment catalog from 4 pages (32-35) to 3 full pages (32-34) in Rapport_Stage_BTS_Soutenance.pdf -> now ${doc.getPageCount()} PDF pages (Cover + 39 numbered pages), Sommaire & Table des matières updated!`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
