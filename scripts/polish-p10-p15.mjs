import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFName, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf';

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);
const ROYAL_BLUE = rgb(36 / 255, 78 / 255, 165 / 255);
const BORDER_OUTER_COLOR = rgb(34 / 255, 34 / 255, 34 / 255);
const BORDER_INNER_COLOR = rgb(92 / 255, 92 / 255, 92 / 255);

function drawAcademicPageBorder(page) {
  const { width, height } = page.getSize();
  const mOuter = 22;
  page.drawRectangle({
    x: mOuter,
    y: mOuter,
    width: width - mOuter * 2,
    height: height - mOuter * 2,
    borderColor: BORDER_OUTER_COLOR,
    borderWidth: 1.0,
  });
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

function drawRightArrowGlyph(page, x, yMid, color = BLACK) {
  page.drawLine({ start: { x, y: yMid }, end: { x: x + 8.0, y: yMid }, thickness: 1.25, color });
  page.drawLine({ start: { x: x + 5.0, y: yMid + 2.6 }, end: { x: x + 8.4, y: yMid }, thickness: 1.25, color });
  page.drawLine({ start: { x: x + 5.0, y: yMid - 2.6 }, end: { x: x + 8.4, y: yMid }, thickness: 1.25, color });
}

function drawRichJustified(page, segments, x, y, maxWidth, size, lineHeight) {
  // segments: [{ text, font, color }]
  const tokens = [];
  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    for (const w of words) {
      tokens.push({ word: w, font: seg.font, color: seg.color ?? BLACK });
    }
  }
  const spaceW = segments[0].font.widthOfTextAtSize(' ', size);
  const lines = [];
  let cur = [];
  let curW = 0;

  for (const tok of tokens) {
    const w = tok.font.widthOfTextAtSize(tok.word, size);
    const addW = cur.length > 0 ? spaceW + w : w;
    if (cur.length > 0 && curW + addW > maxWidth) {
      lines.push(cur);
      cur = [tok];
      curW = w;
    } else {
      cur.push(tok);
      curW += addW;
    }
  }
  if (cur.length > 0) lines.push(cur);

  let cy = y;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const wordsW = line.reduce((acc, t) => acc + t.font.widthOfTextAtSize(t.word, size), 0);
    let gap = spaceW;
    if (!isLast && line.length > 2) {
      const calcGap = (maxWidth - wordsW) / (line.length - 1);
      if (calcGap > 1.2 && calcGap < 12) gap = calcGap;
    }
    let wx = x;
    for (const t of line) {
      page.drawText(t.word, { x: wx, y: cy, size, font: t.font, color: t.color });
      wx += t.font.widthOfTextAtSize(t.word, size) + gap;
    }
    cy -= lineHeight;
  }
  return cy;
}

function extractCleanJpg(doc, page, xobjName) {
  const xobjs = page.node.Resources().lookup(PDFName.of('XObject'));
  const ref = xobjs.get(PDFName.of(xobjName));
  const obj = doc.context.lookup(ref);
  const raw = Buffer.from(obj.getContents());
  const soi = raw.indexOf(Buffer.from([0xff, 0xd8]));
  return Uint8Array.from(soi >= 0 ? raw.subarray(soi) : raw);
}

function redrawPage10ServiceMaintenance(page, orgImg, fReg, fBold, fSerif) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 86;
  const RIGHT = width - 86;
  const TEXT_W = RIGHT - LEFT;

  // Section heading matching Word original
  let y = 750;
  page.drawText('II . LE SERVICE MAINTENANCE', { x: LEFT, y, size: 12.2, font: fBold, color: ORANGE });

  y -= 36;
  page.drawText('1. RÔLE', { x: LEFT + 52, y, size: 11.2, font: fBold, color: BLACK });

  y -= 24;
  y = drawRichJustified(
    page,
    [
      { text: 'La maintenance est définie par la norme européenne ', font: fReg, color: BLACK },
      { text: 'NF EN 13306 (X 60-319)', font: fBold, color: BLACK },
      {
        text: ' comme « l’ensemble de toutes les actions techniques, administratives et de management durant le cycle de vie d’un bien, destinées à le maintenir ou à le rétablir dans un état dans lequel il peut accomplir la fonction requise ». Élément stratégique de l’entreprise, elle mobilise des moyens techniques et humains importants afin de préserver la performance de l’outil de production.',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.6,
    14.5
  );

  y -= 6;
  y = drawRichJustified(
    page,
    [
      {
        text: 'D’une manière générale, la maintenance a pour but d’assurer la disponibilité maximale des équipements de production à un coût optimal. Les principaux objectifs que doit se fixer la fonction maintenance sont :',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.6,
    14.5
  );

  y -= 10;
  // Bullet 1
  page.drawRectangle({ x: LEFT + 2, y: y + 1.5, width: 5.5, height: 5.5, color: BLACK });
  y = drawRichJustified(
    page,
    [
      { text: 'AMÉLIORER LA FIABILITÉ DU MATÉRIEL : ', font: fBold, color: BLACK },
      {
        text: 'la mise en œuvre de la maintenance préventive nécessite les analyses techniques du comportement du matériel. Cela permet à la fois de pratiquer une maintenance préventive optimale et de supprimer complètement certaines défaillances.',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT + 14,
    y,
    TEXT_W - 14,
    9.6,
    14.5
  );

  y -= 8;
  // Bullet 2
  page.drawRectangle({ x: LEFT + 2, y: y + 1.5, width: 5.5, height: 5.5, color: BLACK });
  y = drawRichJustified(
    page,
    [
      { text: 'GARANTIR LA QUALITÉ DES PRODUITS : ', font: fBold, color: BLACK },
      {
        text: 'la surveillance quotidienne des machines est pratiquée pour détecter les symptômes de défaillance et veiller à ce que les paramètres de réglages et de fonctionnement soient respectés.',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT + 14,
    y,
    TEXT_W - 14,
    9.6,
    14.5
  );

  // 2. ORGANIGRAMME
  y -= 24;
  page.drawText('2. ORGANIGRAMME', { x: LEFT + 52, y, size: 11.2, font: fBold, color: BLACK });

  // Place original lossless Service Maintenance organigramme centered cleanly above footer
  const maxImgW = 415;
  const maxImgH = Math.min(275, y - 92);
  const scale = Math.min(maxImgW / orgImg.width, maxImgH / orgImg.height);
  const drawW = orgImg.width * scale;
  const drawH = orgImg.height * scale;
  const imgX = (width - drawW) / 2;
  const imgY = 82 + Math.max(0, (y - 24 - 82 - drawH) / 2);
  page.drawImage(orgImg, { x: imgX, y: imgY, width: drawW, height: drawH });

  // Preserve the previous "CHEFFE -> CHEF" correction on MR KOUAME ELVIS card
  page.drawRectangle({
    x: imgX + drawW * 0.735,
    y: imgY + drawH * 0.137,
    width: drawW * 0.236,
    height: drawH * 0.056,
    color: WHITE,
  });
  page.drawText('CHEF', {
    x: imgX + drawW * 0.805,
    y: imgY + drawH * 0.148,
    size: 11.4,
    font: fSerif,
    color: BLACK,
  });

  // Centered footer 10
  const s = '10';
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });

  drawAcademicPageBorder(page);
}

function redrawPage15AuditLegend(page, fReg, fBold) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 78;
  const RIGHT = width - 78;
  const TEXT_W = RIGHT - LEFT;

  let y = 762;
  page.drawText('III . AUDIT ET ÉTAT DES LIEUX DES COFFRETS ÉLECTRIQUES SUR POTEAUX', {
    x: LEFT,
    y,
    size: 11.4,
    font: fBold,
    color: ORANGE,
  });

  // 1. RÉPARTITION
  y -= 26;
  page.drawText('1. RÉPARTITION DES COFFRETS SUR POTEAUX DANS L’USINE 1', {
    x: LEFT,
    y,
    size: 10.0,
    font: fBold,
    color: BLACK,
  });

  y -= 17;
  y = drawRichJustified(
    page,
    [
      {
        text: 'L’audit de la distribution secondaire de l’Usine 1 a nécessité un inventaire rigoureux sur le terrain permettant de recenser, localiser et numéroter individuellement les 22 coffrets électriques installés sur poteaux (notés CP-01 à CP-22). Le plan d’implantation présenté en Figure 1 (page suivante) suit la légende ci-dessous :',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.4,
    13.8
  );

  y -= 4;
  const legendBullets = [
    {
      lead: 'CP-01 à CP-22 : ',
      body: 'Désignation des 22 coffrets électriques sur poteaux recensés et audités dans l’Usine 1.',
    },
    {
      lead: 'A1 à A7 : ',
      body: 'Repères des quais et portes sectionnelles d’accès de l’usine.',
    },
    {
      lead: 'Symboles coffrets / poteaux : ',
      body: 'Carrés rouge et orange barrés en diagonale pour les poteaux équipés d’un coffret électrique (CP-01 à CP-22), et carrés gris foncé pour les poteaux structurels simples sans coffret.',
    },
    {
      lead: 'Schémas de machines (vues de dessus) : ',
      body: 'Emplacements des lignes et machines industrielles (Ligne Tube 1 et 2, Ondulation, Bac Alu, Planeuse, Refendeuse, Presse cavalière, etc.).',
    },
  ];

  for (const b of legendBullets) {
    drawRightArrowGlyph(page, LEFT + 6, y + 3.0, BLACK);
    y = drawRichJustified(
      page,
      [
        { text: b.lead, font: fBold, color: BLACK },
        { text: b.body, font: fReg, color: BLACK },
      ],
      LEFT + 20,
      y,
      TEXT_W - 20,
      9.2,
      13.4
    );
    y -= 3;
  }

  // 2. RÔLE FONCTIONNEL
  y -= 12;
  page.drawText('2. RÔLE FONCTIONNEL DES COFFRETS SUR POTEAUX DANS L’USINE 1', {
    x: LEFT,
    y,
    size: 10.0,
    font: fBold,
    color: BLACK,
  });

  y -= 17;
  y = drawRichJustified(
    page,
    [
      {
        text: 'Contrairement aux armoires principales dédiées à la puissance des grandes lignes de production, les coffrets auxiliaires sur poteaux assurent une desserte de proximité pour l’exploitation et la maintenance : alimentation des petites machines auxiliaires, postes de soudure et outillages portatifs via deux sorties monophasées (220 V) et deux sorties triphasées (380 V), avec protection locale en aval du TGBT (380 V triphasé). Deux tableaux spécifiques (CP-10 et CP-14) assurent quant à eux une alimentation directe de force motrice.',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.4,
    13.8
  );

  // 3. MÉTHODOLOGIE
  y -= 16;
  page.drawText('3. MÉTHODOLOGIE DE RECENSEMENT ET DE DIAGNOSTIC', {
    x: LEFT,
    y,
    size: 10.0,
    font: fBold,
    color: BLACK,
  });

  y -= 17;
  y = drawRichJustified(
    page,
    [
      {
        text: 'Chaque coffret a fait l’objet d’un diagnostic individuel sur le terrain articulé autour de quatre étapes clés :',
        font: fReg,
        color: BLACK,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.4,
    13.8
  );

  y -= 6;
  const steps = [
    {
      lead: 'L’inspection visuelle et structurelle des enveloppes : ',
      body: 'Vérification de l’intégrité physique des coffrets fixés sur poteaux, contrôle de l’étanchéité (fermetures, charnières, joints) et repérage des traces de corrosion ou de chocs mécaniques.',
    },
    {
      lead: 'Le contrôle des appareillages intérieurs : ',
      body: 'Examen de l’état des disjoncteurs généraux et divisionnaires, des interrupteurs différentiels 30 mA et des borniers de raccordement pour identifier les composants vétustes, desserrés ou manquants.',
    },
    {
      lead: 'L’évaluation des départs et des prises de service : ',
      body: 'Vérification de la disponibilité, de l’état mécanique et du raccordement réglementaire des circuits monophasés (220 V) et triphasés (380 V).',
    },
    {
      lead: 'Le relevé des non-conformités et du repérage : ',
      body: 'Identification des piquages directs, défauts de mise à la terre, fils non isolés et manques d’étiquetage afin de hiérarchiser les interventions.',
    },
  ];

  for (const st of steps) {
    y = drawRichJustified(
      page,
      [
        { text: st.lead, font: fReg, color: ROYAL_BLUE },
        { text: st.body, font: fReg, color: BLACK },
      ],
      LEFT,
      y,
      TEXT_W,
      9.3,
      13.6
    );
    y -= 6;
  }

  // Centered footer 15
  const s = '15';
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });

  drawAcademicPageBorder(page);
}

async function main() {
  const pdfPath = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf');
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fReg = await doc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await doc.embedFont(fs.readFileSync(FONT_BOLD));
  const fSerif = await doc.embedFont(fs.readFileSync(FONT_SERIF));

  const p11 = doc.getPage(10); // PDF p. 11 -> footer 10
  const orgImgBytes = extractCleanJpg(doc, p11, 'R182');
  const orgImg = await doc.embedJpg(orgImgBytes);
  // Reset page Contents so no broken/stacked legacy streams remain
  p11.node.delete(PDFName.of('Contents'));
  redrawPage10ServiceMaintenance(p11, orgImg, fReg, fBold, fSerif);

  const p16 = doc.getPage(15); // PDF p. 16 -> footer 15
  p16.node.delete(PDFName.of('Contents'));
  redrawPage15AuditLegend(p16, fReg, fBold);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log('Polished Page 10 (NF EN 13306 harmonization) & Page 15 (Figure 1 CAD legend + Refendeuse typo) in Rapport_Stage_BTS_Soutenance.pdf!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
