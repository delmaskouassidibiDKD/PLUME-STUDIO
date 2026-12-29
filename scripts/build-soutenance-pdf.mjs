import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const SOURCE_PDF = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf');
const OUTPUT_PDF = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf');
const PHOTOS_DIR = path.resolve('.tmp_crops/out');

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';

// Exact A4 dimensions and classic Word margins matching the original report
const A4_W = 595.32;
const A4_H = 841.92;
const LEFT = 78;
const RIGHT = 517;
const CONTENT_W = RIGHT - LEFT; // 439 pt

// Strictly the 3 authentic Word/WPS colors used in the student's original report
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);
const BLUE_HEAD = rgb(45 / 255, 84 / 255, 160 / 255);
const PHOTO_BORDER = rgb(195 / 255, 195 / 255, 195 / 255);

async function main() {
  const srcBytes = fs.readFileSync(SOURCE_PDF);
  const srcDoc = await PDFDocument.load(srcBytes);

  const outDoc = await PDFDocument.create();
  outDoc.registerFontkit(fontkit);

  const fReg = await outDoc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await outDoc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await outDoc.embedFont(fs.readFileSync(FONT_ITALIC));

  const loadPng = async (name) => {
    const file = path.join(PHOTOS_DIR, `${name}.png`);
    return outDoc.embedPng(fs.readFileSync(file));
  };

  const photos = {
    cp02_a: await loadPng('cp02_a'),
    cp02_b: await loadPng('cp02_b'),
    cp17_a: await loadPng('cp17_a'),
    cp17_b: await loadPng('cp17_b'),
    cp22_a: await loadPng('cp22_a'),
    cp22_b: await loadPng('cp22_b'),
    cp10_a: await loadPng('cp10_a'),
    cp14_a: await loadPng('cp14_a'),
    eq01: await loadPng('eq01_hager_orion'),
    eq02: await loadPng('eq02_obturateurs'),
    eq03: await loadPng('eq03_cable_vj'),
    eq04: await loadPng('eq04_cosses'),
    eq05: await loadPng('eq05_goulotte'),
    eq06: await loadPng('eq06_colson'),
    eq07: await loadPng('eq07_etiquettes'),
    eq08: await loadPng('eq08_repartiteur'),
    eq09: await loadPng('eq09_disj_gen_4p'),
    eq10: await loadPng('eq10_borniers'),
    eq11: await loadPng('eq11_disj_2p'),
    eq12: await loadPng('eq12_disj_4p'),
    eq13: await loadPng('eq13_prise_tri'),
    eq14: await loadPng('eq14_prise_mono'),
    eq15: await loadPng('eq15_inter_diff'),
  };

  async function copySrcPage(srcPageNum) {
    const [copied] = await outDoc.copyPages(srcDoc, [srcPageNum - 1]);
    outDoc.addPage(copied);
    return copied;
  }

  function newPage() {
    return outDoc.addPage([A4_W, A4_H]);
  }

  function wrapLines(text, font, size, maxWidth) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawParagraph(page, text, x, y, maxWidth, {
    font = fReg,
    size = 10.5,
    lineHeight = 14.8,
    color = BLACK,
    justify = true,
  } = {}) {
    const lines = wrapLines(text, font, size, maxWidth);
    let cy = y;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isLast = i === lines.length - 1;
      const words = line.split(' ');
      if (justify && !isLast && words.length > 2) {
        const wordsW = words.reduce((acc, w) => acc + font.widthOfTextAtSize(w, size), 0);
        const gap = (maxWidth - wordsW) / (words.length - 1);
        if (gap > 0 && gap < 14) {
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
    return cy;
  }

  // Draws a bold prefix followed seamlessly by regular wrapped text (authentic Word style)
  function drawLeadParagraph(page, lead, body, x, y, maxWidth, {
    leadFont = fBold,
    leadColor = BLACK,
    bodyFont = fReg,
    bodyColor = BLACK,
    size = 10.2,
    lineHeight = 14.2,
  } = {}) {
    const full = `${lead} ${body}`;
    const leadW = leadFont.widthOfTextAtSize(`${lead} `, size);
    // Split body words starting after lead on line 1
    const words = body.split(/\s+/).filter(Boolean);
    let line1Body = '';
    let idx = 0;
    while (idx < words.length) {
      const test = line1Body ? `${line1Body} ${words[idx]}` : words[idx];
      if (leadW + bodyFont.widthOfTextAtSize(test, size) <= maxWidth) {
        line1Body = test;
        idx++;
      } else {
        break;
      }
    }

    page.drawText(lead, { x, y, size, font: leadFont, color: leadColor });
    if (line1Body) {
      page.drawText(line1Body, { x: x + leadW, y, size, font: bodyFont, color: bodyColor });
    }
    let cy = y - lineHeight;

    if (idx < words.length) {
      const rest = words.slice(idx).join(' ');
      cy = drawParagraph(page, rest, x, cy, maxWidth, {
        font: bodyFont,
        size,
        lineHeight,
        color: bodyColor,
        justify: true,
      });
    }
    return cy;
  }

  function drawSectionTitle(page, text, y, centered = false) {
    const size = 13;
    const w = fBold.widthOfTextAtSize(text, size);
    const x = centered ? (A4_W - w) / 2 : LEFT;
    page.drawText(text, { x, y, size, font: fBold, color: ORANGE });
    return y - 24;
  }

  function drawBlueHeading(page, text, y, size = 10.8) {
    page.drawText(text, { x: LEFT, y, size, font: fBold, color: BLUE_HEAD });
    return y - 18;
  }

  function drawBlackHeading(page, text, y, size = 10.8) {
    page.drawText(text, { x: LEFT, y, size, font: fBold, color: BLACK });
    return y - 17;
  }

  function drawRightArrow(page, x, y, color = BLACK) {
    const midY = y + 3.4;
    page.drawLine({
      start: { x, y: midY },
      end: { x: x + 9, y: midY },
      thickness: 1.15,
      color,
    });
    page.drawLine({
      start: { x: x + 5.8, y: midY + 2.6 },
      end: { x: x + 9.2, y: midY },
      thickness: 1.15,
      color,
    });
    page.drawLine({
      start: { x: x + 5.8, y: midY - 2.6 },
      end: { x: x + 9.2, y: midY },
      thickness: 1.15,
      color,
    });
  }

  function drawImageFit(page, img, boxX, boxY, boxW, boxH, drawBorder = false) {
    const scale = Math.min(boxW / img.width, boxH / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    const dx = boxX + (boxW - w) / 2;
    const dy = boxY + (boxH - h) / 2;
    page.drawImage(img, { x: dx, y: dy, width: w, height: h });
    if (drawBorder) {
      page.drawRectangle({
        x: dx,
        y: dy,
        width: w,
        height: h,
        borderColor: PHOTO_BORDER,
        borderWidth: 0.5,
      });
    }
  }

  function drawTocRow(page, {
    text,
    pageNum,
    y,
    x = 90,
    rightX = 504,
    font = fBold,
    size = 10.2,
    color = BLACK,
    bullet = false,
  }) {
    let textX = x;
    if (bullet) {
      page.drawRectangle({ x, y: y + 2.5, width: 5.5, height: 5.5, color });
      textX = x + 13;
    }
    page.drawText(text, { x: textX, y, size, font, color });
    if (pageNum !== undefined && pageNum !== null) {
      const numStr = String(pageNum);
      const numW = font.widthOfTextAtSize(numStr, size);
      const numX = rightX - numW;
      page.drawText(numStr, { x: numX, y, size, font, color });

      const textEnd = textX + font.widthOfTextAtSize(text, size) + 4;
      const dotEnd = numX - 5;
      const dotUnit = '.';
      const dotStep = fReg.widthOfTextAtSize(dotUnit, size) + 0.7;
      if (dotEnd > textEnd + 4) {
        for (let dx = textEnd; dx < dotEnd; dx += dotStep) {
          page.drawText(dotUnit, { x: dx, y, size, font: fReg, color });
        }
      }
    }
  }

  function stampFooter(page, docPageNum) {
    page.drawRectangle({ x: 265, y: 44, width: 66, height: 22, color: WHITE });
    const s = String(docPageNum);
    const w = fReg.widthOfTextAtSize(s, 9.5);
    page.drawText(s, { x: (A4_W - w) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
  }

  // =========================================================================
  // PAGE 1 (Cover) — Verbatim
  // =========================================================================
  await copySrcPage(1);

  // =========================================================================
  // PAGE 2 (doc 1) — SOMMAIRE (Pure Word style, exact page numbers 2..40)
  // =========================================================================
  {
    const p = newPage();
    const title = 'SOMMAIRE';
    const tw = fBold.widthOfTextAtSize(title, 14);
    const tx = (A4_W - tw) / 2;
    p.drawText(title, { x: tx, y: 742, size: 14, font: fBold, color: ORANGE });
    p.drawLine({
      start: { x: tx, y: 739 },
      end: { x: tx + tw, y: 739 },
      thickness: 1.1,
      color: ORANGE,
    });

    const rows = [
      { text: 'DÉDICACES', pageNum: 2, y: 696 },
      { text: 'REMERCIEMENTS', pageNum: 3, y: 676 },
      { text: 'AVANT-PROPOS', pageNum: 4, y: 656 },
      { text: 'INTRODUCTION', pageNum: 5, y: 636 },

      {
        text: 'PREMIÈRE PARTIE : PRÉSENTATION DE LA STRUCTURE D’ACCUEIL',
        pageNum: 6,
        y: 604,
        color: BLUE_HEAD,
        size: 10.6,
        bullet: true,
      },
      { text: 'I. PRÉSENTATION DE L’ENTREPRISE UNIVERSELLE INDUSTRIES (UNICI)', pageNum: 7, y: 576 },
      { text: 'II. LE SERVICE MAINTENANCE', pageNum: 10, y: 554 },

      {
        text: 'DEUXIÈME PARTIE : ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX DES',
        y: 520,
        color: BLUE_HEAD,
        size: 10.6,
        bullet: true,
      },
      {
        text: 'INSTALLATIONS',
        pageNum: 11,
        x: 245,
        y: 499,
        color: BLUE_HEAD,
        size: 10.6,
      },
      { text: 'I. PRÉSENTATION DU THÈME', pageNum: 12, y: 472 },
      { text: 'II. GÉNÉRALITÉS SUR LA MAINTENANCE ET LA SÉCURITÉ ÉLECTRIQUE', pageNum: 13, y: 450 },
      { text: 'III. AUDIT ET ÉTAT DES LIEUX DES COFFRETS ÉLECTRIQUES SUR POTEAUX', pageNum: 15, y: 428 },

      {
        text: 'TROISIÈME PARTIE : TRAVAUX DE REMISE EN ÉTAT ET PLAN DE',
        y: 394,
        color: BLUE_HEAD,
        size: 10.6,
        bullet: true,
      },
      {
        text: 'MAINTENANCE',
        pageNum: 23,
        x: 245,
        y: 373,
        color: BLUE_HEAD,
        size: 10.6,
      },
      { text: 'I. PLAN D’ACTION CORRECTIF PAR PROBLÈME', pageNum: 24, y: 346 },
      { text: 'II. ESTIMATION FINANCIÈRE ET SUIVI DE MAINTENANCE', pageNum: 31, y: 324 },

      { text: 'CONCLUSION', pageNum: 38, y: 288 },
      { text: 'RÉFÉRENCES BIBLIOGRAPHIQUES, WEBOGRAPHIE ET LOGITHÈQUE', pageNum: 39, y: 266 },
      { text: 'TABLE DES MATIÈRES', pageNum: 40, y: 244 },
    ];

    for (const r of rows) {
      drawTocRow(p, r);
    }
  }

  // =========================================================================
  // PAGES 3–7 (docs 2–6) — Verbatim preliminaries & Part 1 divider
  // =========================================================================
  await copySrcPage(3); // Dédicaces
  await copySrcPage(4); // Remerciements
  await copySrcPage(5); // Avant-propos
  await copySrcPage(6); // Introduction
  await copySrcPage(7); // PREMIÈRE PARTIE divider

  // =========================================================================
  // PAGE 8 (doc 7) — I. PRÉSENTATION DE L'ENTREPRISE (Pure Word style)
  // =========================================================================
  {
    const p = newPage();
    let y = 762;
    y = drawSectionTitle(p, 'I . PRÉSENTATION DE L’ENTREPRISE UNIVERSELLE INDUSTRIES (UNICI)', y, true);
    y -= 6;

    y = drawBlueHeading(p, '1. HISTORIQUE', y);
    y = drawParagraph(
      p,
      'Créé à Abidjan en 1976, YESHI GROUP est un groupe industriel diversifié doté d’une forte culture d’entreprise, dont les métiers s’organisent autour de quatre pôles : le négoce, la distribution, la transformation et la construction. Présent dans huit pays d’Afrique, le groupe regroupe plusieurs filiales majeures telles que BERNABÉ, RIMCO Deux Roues et Pneumatique, RIMCO Électroménagers, TECHNIBAT, MONDIAL CYCLES NOUVELLE, LES GALERIES PÉRISSAC, RIM COMMERCE, SOTRALGA et ALUCONGO.',
      LEFT,
      y,
      CONTENT_W
    );
    y -= 8;
    y = drawParagraph(
      p,
      'En 1998, YESHI GROUP procède au rachat de l’usine UNIVERSELLE INDUSTRIES (UNICI), précédemment détenue par ADDAS GROUP au Ghana, afin de diversifier ses activités industrielles et de conquérir les marchés d’Afrique de l’Ouest. Aujourd’hui implantée à Abidjan, UNICI est un acteur de référence dans la transformation de l’acier (profilés, tréfilés, tubes, tôles ondulées, bacs alu, pannes et grillages).',
      LEFT,
      y,
      CONTENT_W
    );

    y -= 16;
    y = drawBlueHeading(p, '2. MISSION', y);
    y = drawParagraph(
      p,
      'UNIVERSELLE INDUSTRIES s’est donné pour mission de renforcer son leadership et sa notoriété en tant qu’acteur majeur dans le domaine de la transformation de l’acier en Côte d’Ivoire, tout en se projetant vers le marché de la sous-région en tant que société exportatrice. Cette ambition repose sur l’apport d’une réelle valeur ajoutée à ses produits au service des particuliers, des professionnels du bâtiment et des grandes entreprises du BTP.',
      LEFT,
      y,
      CONTENT_W
    );

    y -= 16;
    y = drawBlueHeading(p, '3. OBJECTIFS', y);
    y = drawParagraph(
      p,
      'Dans le but de satisfaire sa mission, UNIVERSELLE INDUSTRIES s’est fixé les objectifs suivants :',
      LEFT,
      y,
      CONTENT_W,
      { justify: false }
    );
    y -= 6;

    const objectifs = [
      'Diversifier et élargir sa gamme en proposant des produits innovants et à haute valeur ajoutée à destination de l’ensemble de la filière Construction & Travaux Publics ;',
      'Développer de nouvelles offres et de nouveaux services techniques adaptés aux besoins du marché ;',
      'Étendre son réseau clients à l’ensemble de la sous-région ouest-africaine ;',
      'Renforcer son réseau de distribution et optimiser la disponibilité de ses produits ;',
      'S’affirmer comme une entreprise de référence dans les domaines de la construction et des travaux publics.',
    ];

    for (const obj of objectifs) {
      p.drawText('-', { x: LEFT + 6, y, size: 10.5, font: fBold, color: BLACK });
      y = drawParagraph(p, obj, LEFT + 18, y, CONTENT_W - 18, {
        font: fBold,
        size: 10,
        lineHeight: 14.5,
      });
      y -= 5;
    }
  }

  // =========================================================================
  // PAGE 9 (doc 8) — 4. ORGANISATION STRUCTURELLE ET FONCTIONNEMENT (Pure Word)
  // =========================================================================
  {
    const p = newPage();
    let y = 762;
    y = drawBlueHeading(p, '4. ORGANISATION STRUCTURELLE ET FONCTIONNEMENT D’UNIVERSELLE INDUSTRIES', y, 11);
    y -= 4;

    y = drawParagraph(
      p,
      'L’organe suprême de gestion de la société UNIVERSELLE INDUSTRIES est le Conseil d’Administration, qui travaille en étroite collaboration avec la Direction Générale. Celle-ci s’appuie sur quatre directions opérationnelles subdivisées en services et sections :',
      LEFT,
      y,
      CONTENT_W
    );
    y -= 12;

    const organs = [
      {
        title: 'LE CONSEIL D’ADMINISTRATION (CA)',
        desc: 'Nommé par les actionnaires et composé de sept (07) membres personnes physiques ou morales, il définit les orientations stratégiques de l’entreprise.',
      },
      {
        title: 'LA DIRECTION GÉNÉRALE (DG)',
        desc: 'Elle met en œuvre la politique de gestion définie par le Conseil d’Administration, supervise l’ensemble des directions et arrête le budget de fonctionnement.',
      },
      {
        title: 'LA DIRECTION ADMINISTRATIVE ET FINANCIÈRE (DAF)',
        desc: 'Elle regroupe trois pôles : le Service Comptabilité (tenue des comptes, inventaires et bilan), le Service Ressources Humaines (gestion du personnel, paie et formation) et le Service Recouvrement (suivi des créances et réduction des impayés).',
      },
      {
        title: 'LA DIRECTION COMMERCIALE ET MARKETING (DC)',
        desc: 'Chargée de la politique commerciale, de la rédaction des contrats et de l’animation du réseau, elle comprend le Service Commercial (suivi des ventes et encadrement des agents) et le Service Marketing et Publicité (catalogues, branding et image de l’entreprise).',
      },
      {
        title: 'LA DIRECTION DES OPÉRATIONS (DO)',
        desc: 'Elle coordonne la chaîne industrielle et logistique à travers le Service Production (Profilés et Tréfilés : transformation des matières premières et inventaire), le Service Livraison et Logistique (gestion de la flotte et livraisons clients) et le Service des Moyens Généraux (entretien des bâtiments, sécurité et bureautique).',
      },
      {
        title: 'LA DIRECTION TECHNIQUE (DT)',
        desc: 'Elle supervise l’ensemble du support technique de l’usine et rassemble quatre services : le Service Méthodes et Développements (interface production / bureau d’études), le Service Maintenance (dépannage, réglage, contrôle et fiabilisation des équipements), le Service Fabrication (usinage de pièces mécaniques) et le Service Gestion des Pièces de Rechange (magasin d’environ 3 000 références).',
      },
    ];

    for (const o of organs) {
      // Classic Word diamond bullet matching original pp. 9–11
      p.drawRectangle({ x: LEFT + 2, y: y + 2, width: 5, height: 5, color: BLACK });
      p.drawText(o.title, { x: LEFT + 14, y, size: 10.2, font: fBold, color: BLACK });
      y -= 15;
      y = drawParagraph(p, o.desc, LEFT + 14, y, CONTENT_W - 14, {
        size: 10.2,
        lineHeight: 14.2,
      });
      y -= 10;
    }
  }

  // =========================================================================
  // PAGE 10 (doc 9) — 5. ORGANIGRAMME (Verbatim p. 12, cleanly renumbered 6->5)
  // =========================================================================
  {
    const p10 = await copySrcPage(12);
    p10.drawRectangle({ x: 96, y: 728, width: 220, height: 32, color: WHITE });
    p10.drawText('5. ORGANIGRAMME', { x: 112, y: 740, size: 11, font: fBold, color: BLUE_HEAD });
  }

  // =========================================================================
  // PAGES 11–15 (docs 10–14) — Verbatim Service Maintenance + Part 2 intro
  // =========================================================================
  await copySrcPage(13); // II. Le Service Maintenance
  await copySrcPage(14); // DEUXIÈME PARTIE : ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX
  await copySrcPage(15); // I. Présentation du thème
  await copySrcPage(16); // II. Généralités sur la maintenance
  await copySrcPage(17); // 4. Schéma récapitulatif des types de maintenance

  // =========================================================================
  // PAGE 16 (doc 15) — III. AUDIT ET ÉTAT DES LIEUX (1. Répartition & Légende,
  // 2. Rôle fonctionnel, 3. Méthodologie — Pure Word style)
  // =========================================================================
  {
    const p = newPage();
    let y = 766;
    y = drawSectionTitle(p, 'III . AUDIT ET ÉTAT DES LIEUX DES COFFRETS ÉLECTRIQUES SUR POTEAUX', y, false);
    y -= 2;

    y = drawBlackHeading(p, '1. RÉPARTITION DES COFFRETS SUR POTEAUX DANS L’USINE 1', y, 10.5);
    y = drawParagraph(
      p,
      'L’audit de la distribution secondaire de l’Usine 1 a nécessité un inventaire rigoureux sur le terrain permettant de recenser, localiser et numéroter individuellement les 22 coffrets électriques installés sur poteaux (notés CP-1 à CP-22). Le plan d’implantation présenté en Figure 1 (page suivante) suit la légende ci-dessous :',
      LEFT,
      y,
      CONTENT_W,
      { size: 10.2, lineHeight: 14 }
    );
    y -= 4;

    const legendItems = [
      ['CP-1 à CP-22 :', 'Désignation des 22 coffrets sur poteaux recensés et audités dans l’Usine 1.'],
      ['A1 à A7 :', 'Repères des entrées et sorties de l’usine.'],
      ['Points rouges / blancs :', 'Poteaux de structure équipés d’un coffret électrique (rouge) ou simples sans coffret (blanc).'],
      ['Modules bleus :', 'Emplacements des lignes et machines industrielles (Ligne Tube, Ondulation, Bac Alu, Planeuse, Refondeuse, etc.).'],
    ];
    for (const [lead, body] of legendItems) {
      drawRightArrow(p, LEFT + 6, y, BLACK);
      y = drawLeadParagraph(p, lead, body, LEFT + 20, y, CONTENT_W - 20, {
        leadFont: fBold,
        size: 9.8,
        lineHeight: 13.4,
      });
      y -= 2;
    }

    y -= 10;
    y = drawBlackHeading(p, '2. RÔLE FONCTIONNEL DES COFFRETS SUR POTEAUX DANS L’USINE 1', y, 10.5);
    y = drawParagraph(
      p,
      'Contrairement aux armoires principales dédiées à la puissance des grandes lignes de production, les coffrets auxiliaires sur poteaux assurent une desserte de proximité pour l’exploitation et la maintenance : alimentation des petites machines auxiliaires, postes de soudure et outillages portatifs via deux sorties monophasées (220 V) et deux sorties triphasées (380 V), avec protection locale en aval du TGBT (380 V triphasé). Deux tableaux spécifiques (CP-10 et CP-14) assurent quant à eux une alimentation directe de force motrice.',
      LEFT,
      y,
      CONTENT_W,
      { size: 10.2, lineHeight: 14 }
    );

    y -= 12;
    y = drawBlackHeading(p, '3. MÉTHODOLOGIE DE RECENSEMENT ET DE DIAGNOSTIC', y, 10.5);
    y = drawParagraph(
      p,
      'Chaque coffret a fait l’objet d’un diagnostic individuel sur le terrain articulé autour de quatre étapes clés :',
      LEFT,
      y,
      CONTENT_W,
      { size: 10.2, lineHeight: 14, justify: false }
    );
    y -= 5;

    const steps = [
      [
        'L’inspection visuelle et structurelle des enveloppes :',
        'Vérification de l’intégrité physique des coffrets fixés sur poteaux, contrôle de l’étanchéité (fermetures, charnières, joints) et repérage des traces de corrosion ou de chocs mécaniques.',
      ],
      [
        'Le contrôle des appareillages intérieurs :',
        'Examen de l’état des disjoncteurs généraux et divisionnaires, des interrupteurs différentiels 30 mA et des borniers de raccordement pour identifier les composants vétustes, desserrés ou manquants.',
      ],
      [
        'L’évaluation des départs et des prises de service :',
        'Vérification de la disponibilité, de l’état mécanique et du raccordement réglementaire des circuits monophasés (220 V) et triphasés (380 V).',
      ],
      [
        'Le relevé des non-conformités et du repérage :',
        'Identification des piquages directs, défauts de mise à la terre, fils non isolés et manques d’étiquetage afin de hiérarchiser les interventions.',
      ],
    ];
    for (const [lead, body] of steps) {
      y = drawLeadParagraph(p, lead, body, LEFT, y, CONTENT_W, {
        leadFont: fReg,
        leadColor: BLUE_HEAD,
        size: 10,
        lineHeight: 13.8,
      });
      y -= 5;
    }
  }

  // =========================================================================
  // PAGE 17 (doc 16) — Figure 1 : Plan d'implantation Usine 1 (Verbatim p. 19)
  // =========================================================================
  await copySrcPage(19);

  // =========================================================================
  // PAGES 18–21 (docs 17–20) — 4. ANALYSE DES COFFRETS REPRÉSENTATIFS
  // Pure Word layout matching original pp. 21–53, explicitly linking every
  // photo case to all other coffrets sharing the exact same problems!
  // =========================================================================
  function drawRepresentativeCasePage({
    isFirst = false,
    profileHeading,
    designation,
    alimentation,
    imgLeft,
    imgRight,
    captionLeft = '',
    captionRight = '',
    composition,
    diagnostic,
    sameProblemLine,
    bottomSection = null,
  }) {
    const p = newPage();
    let y = 766;

    if (isFirst) {
      y = drawBlackHeading(p, '4. ANALYSE DES COFFRETS ÉLECTRIQUES REPRÉSENTATIFS (CP-01 À CP-22)', y, 10.6);
      y = drawParagraph(
        p,
        'Les 22 coffrets de l’Usine 1 ont tous été diagnostiqués individuellement sur site (le bilan exhaustif coffret par coffret figure dans le tableau synoptique unique page 21). Afin d’illustrer concrètement les défaillances rencontrées sans répétition, les fiches ci-dessous regroupent les quatre profils types d’anomalies relevés sur le parc.',
        LEFT,
        y,
        CONTENT_W,
        { size: 10, lineHeight: 13.8 }
      );
      y -= 10;
    }

    // Plain dark-blue Word subheading for the profile (no colored box, no pill!)
    y = drawBlueHeading(p, profileHeading, y, 10.6);

    // Exact original Word coffret header style
    drawRightArrow(p, LEFT, y, BLACK);
    p.drawText(`Désignation : ${designation}`, {
      x: LEFT + 14,
      y,
      size: 10.5,
      font: fBold,
      color: BLACK,
    });
    y -= 16;

    if (alimentation) {
      p.drawRectangle({ x: LEFT, y: y + 2, width: 5, height: 5, color: BLACK });
      p.drawText(`Alimentation Amont : ${alimentation}`, {
        x: LEFT + 11,
        y,
        size: 10,
        font: fReg,
        color: BLACK,
      });
      y -= 14;
    }

    // Two real field photos cleanly side-by-side (classic Word 2-photo row)
    const photoH = isFirst ? 175 : bottomSection ? 168 : 205;
    const photoGap = 10;
    const photoW = (CONTENT_W - photoGap) / 2;
    const photoY = y - photoH;

    drawImageFit(p, imgLeft, LEFT, photoY, photoW, photoH, true);
    drawImageFit(p, imgRight, LEFT + photoW + photoGap, photoY, photoW, photoH, true);
    y = photoY - 12;

    if (captionLeft || captionRight) {
      if (captionLeft) {
        const lw = fItalic.widthOfTextAtSize(captionLeft, 8.8);
        p.drawText(captionLeft, {
          x: LEFT + (photoW - lw) / 2,
          y,
          size: 8.8,
          font: fItalic,
          color: BLACK,
        });
      }
      if (captionRight) {
        const rw = fItalic.widthOfTextAtSize(captionRight, 8.8);
        p.drawText(captionRight, {
          x: LEFT + photoW + photoGap + (photoW - rw) / 2,
          y,
          size: 8.8,
          font: fItalic,
          color: BLACK,
        });
      }
      y -= 14;
    } else {
      y -= 4;
    }

    // Composition
    p.drawRectangle({ x: LEFT, y: y + 2, width: 5, height: 5, color: BLACK });
    p.drawText('Composition et appareillages relevés sur place :', {
      x: LEFT + 11,
      y,
      size: 10.2,
      font: fBold,
      color: BLACK,
    });
    y -= 15;

    for (const [lead, body] of composition) {
      y = drawLeadParagraph(p, `- ${lead}`, body, LEFT + 4, y, CONTENT_W - 4, {
        leadFont: fBold,
        size: 9.8,
        lineHeight: 13.4,
      });
      y -= 3;
    }

    y -= 6;
    // Diagnostic
    p.drawRectangle({ x: LEFT, y: y + 2, width: 5, height: 5, color: BLACK });
    p.drawText('Diagnostic et problèmes remarqués sur le terrain :', {
      x: LEFT + 11,
      y,
      size: 10.2,
      font: fBold,
      color: BLACK,
    });
    y -= 15;

    for (const [lead, body] of diagnostic) {
      y = drawLeadParagraph(p, `- ${lead}`, body, LEFT + 4, y, CONTENT_W - 4, {
        leadFont: fBold,
        size: 9.8,
        lineHeight: 13.4,
      });
      y -= 3;
    }

    y -= 6;
    // Explicit plain Word paragraph linking all other coffrets with the exact same problems
    p.drawRectangle({ x: LEFT, y: y + 2, width: 5, height: 5, color: BLUE_HEAD });
    y = drawLeadParagraph(
      p,
      sameProblemLine.lead,
      sameProblemLine.body,
      LEFT + 11,
      y,
      CONTENT_W - 11,
      {
        leadFont: fBold,
        leadColor: BLUE_HEAD,
        size: 9.8,
        lineHeight: 13.6,
      }
    );

    if (bottomSection) {
      y -= 16;
      y = drawBlackHeading(p, bottomSection.heading, y, 10.6);
      drawParagraph(p, bottomSection.text, LEFT, y, CONTENT_W, {
        size: 10,
        lineHeight: 14,
      });
    }
  }

  // PAGE 18 (doc 17) — Profil 1 : CP-02
  drawRepresentativeCasePage({
    isFirst: true,
    profileHeading: 'Profil 1 — Branchements directs, câblage désordonné et fermeture défectueuse',
    designation: 'Coffret Auxiliaire de Poteau n° 2 (CP-02) — 7 anomalies',
    alimentation: 'Issu du TGBT (Tableau Général Basse Tension) – Triphasé 380 V.',
    imgLeft: photos.cp02_a,
    imgRight: photos.cp02_b,
    composition: [
      ['Protection différentielle :', 'Interrupteur différentiel Schneider (RCCB-ID) 40 A / 30 mA.'],
      ['Disjoncteur de départ :', 'Disjoncteur magnétothermique monophasé Legrand DNX³ calibre C16 (1P+N). Absence de disjoncteur général amont et de départs triphasés dédiés.'],
      ['Borniers :', 'Bornier de distribution et bornier spécifique pour les prises de terre.'],
    ],
    diagnostic: [
      ['Défauts mécaniques de l’enveloppe :', 'Coffret cabossé avec vis de fermeture desserrées ou manquantes altérant l’étanchéité.'],
      ['Non-conformité majeure du câblage des départs :', 'Toutes les sorties (triphasées et monophasées) sont totalement déconnectées des borniers de puissance.'],
      ['Branchement direct non sécurisé (« piquage ») :', 'Les utilisateurs se repiquent directement en aval de l’interrupteur différentiel sur un disjoncteur monophasé, court-circuitant les protections réglementaires.'],
      ['Désordre et encrassement :', 'Câbles pendants non lovés au fond du coffret et forte accumulation de poussière industrielle.'],
    ],
    sameProblemLine: {
      lead: 'Coffrets présentant les mêmes anomalies :',
      body: 'Ce profil est le plus répandu dans l’Usine 1. On retrouve exactement ces mêmes défauts (poussière, porte fermant mal, piquages directs sous disjoncteurs, câblage en vrac et borniers endommagés) sur les coffrets CP-01, CP-03, CP-04, CP-06, CP-09, CP-12, CP-15, CP-16, CP-19 et CP-20.',
    },
  });

  // PAGE 19 (doc 18) — Profil 2 : CP-17
  drawRepresentativeCasePage({
    profileHeading: 'Profil 2 — Dégradation mécanique sévère de l’enveloppe et coffrets hors service',
    designation: 'Coffret Auxiliaire de Poteau n° 17 (CP-17) — 7 anomalies',
    alimentation: 'Issu du TGBT (Tableau Général Basse Tension) – Triphasé 380 V.',
    imgLeft: photos.cp17_a,
    imgRight: photos.cp17_b,
    composition: [
      ['Protection différentielle :', 'Interrupteur différentiel 30 mA en tête de ligne.'],
      ['Disjoncteurs de départs :', 'Disjoncteur magnétothermique monophasé calibre C16 (simple pôle) ; absence de disjoncteur général amont et de disjoncteur triphasé dédié.'],
      ['Borniers :', '7 borniers de jonction ainsi qu’un bornier de prise de terre dédié (borniers détériorés).'],
    ],
    diagnostic: [
      ['État critique de l’enveloppe :', 'Le coffret est totalement détruit, fissuré et non fonctionnel (maintenu par rubalise), présentant des risques majeurs d’exposition aux parties sous tension.'],
      ['Anomalie de l’appareillage et raccordements :', 'Absence de connectivité entre certains composants, présence d’un branchement direct et absence de marquage/repérage clair.'],
      ['Encrassement sévère :', 'Couche importante de poussière métallique et industrielle accumulée sur les borniers et appareillages.'],
    ],
    sameProblemLine: {
      lead: 'Coffrets présentant des dégradations mécaniques ou d’inactivité similaires :',
      body: 'Des défauts d’enveloppe, d’instabilité mécanique sur poteau, de prises absentes/détériorées ou de départs non raccordés rendant le coffret inactif ou dangereux sont également relevés sur CP-05 (fixation desserrée, socles triphasés endommagés), CP-07 et CP-08 (non fonctionnels, rien de branché), CP-11, CP-13 (fermeture cassée et coffret desserré), CP-18 (prises non connectées et absence de disjoncteur mono) et CP-21 (absence de socles de prises).',
    },
  });

  // PAGE 20 (doc 19) — Profil 3 : CP-22
  drawRepresentativeCasePage({
    profileHeading: 'Profil 3 — Manquements critiques à la sécurité des personnes (terre et DDR 30 mA)',
    designation: 'Coffret Auxiliaire de Poteau n° 22 (CP-22) — 7 anomalies',
    alimentation: 'Issu du TGBT (Tableau Général Basse Tension) – Triphasé 380 V.',
    imgLeft: photos.cp22_a,
    imgRight: photos.cp22_b,
    composition: [
      ['Disjoncteurs généraux / amont :', '2 disjoncteurs magnétothermiques tétrapolaires de calibres C32 et C40.'],
      ['Disjoncteurs de départs :', '3 disjoncteurs magnétothermiques monophasés de calibre C16 (2 modèles P+N et 1 modèle pôle simple).'],
      ['Protection différentielle et terre :', 'Absence totale d’interrupteur différentiel haute sensibilité (30 mA) ; 5 borniers de jonction sans liaison de terre raccordée.'],
    ],
    diagnostic: [
      ['Absence de protection des personnes :', 'Le conducteur de terre n’est pas connecté et aucun interrupteur différentiel 30 mA n’équipe le coffret, exposant directement les opérateurs au risque d’électrisation par contact indirect.'],
      ['Dégradation de l’enveloppe et des prises :', 'Système de fermeture détruit et détérioration des fermetures des socles de prises triphasées.'],
      ['Anomalie de raccordement et câblage :', 'Présence d’un tirage direct sur les bornes des disjoncteurs, enchevêtrement de fils non utilisés dénudés (absence de goulotte) et fort encrassement par la poussière.'],
    ],
    sameProblemLine: {
      lead: 'Portée de ce constat sur l’ensemble du parc :',
      body: 'Le coffret CP-22 illustre le niveau de risque électrique maximal sur le site. Les défauts de raccordement et de mise à la terre concernent 15 coffrets sur 22 (68 % du parc), les branchements directs 9 coffrets sur 22, tandis que CP-22 constitue le cas unique d’absence d’interrupteur différentiel 30 mA (1/22).',
    },
  });

  // PAGE 21 (doc 20) — Profil 4 : CP-10 & CP-14 (Force Motrice) + Intro 5. Bilan global
  drawRepresentativeCasePage({
    profileHeading: 'Profil 4 — Tableaux de Force Motrice (alimentation directe des machines lourdes)',
    designation: 'CP-10 (Pont roulant — 1 anomalie) et CP-14 (Ligne grillage — 2 anomalies)',
    alimentation: 'Issus du TGBT – Triphasé 380 V (sans prises de service apparentes).',
    imgLeft: photos.cp10_a,
    imgRight: photos.cp14_a,
    captionLeft: 'CP-10 — TD Pont roulant (enveloppe complète)',
    captionRight: 'CP-14 — Départ Ligne grillage (absence de porte)',
    composition: [
      ['CP-10 (Pont roulant) :', 'Interrupteur-sectionneur général Interpact INS 250 (250 A), disjoncteur boîtier moulé Compact NSX 100B (TMD 70/100 A) et départs modulaires NG125N (C63 et C20).'],
      ['CP-14 (Ligne grillage) :', 'Sept disjoncteurs tétrapolaires Schneider (Easy9 C63, iC60N/H C10, C20, C40) et Legrand DX³ (C63, C40) assurant les départs machines fixes.'],
    ],
    diagnostic: [
      ['CP-10 (état de référence) :', 'Armoire complète avec porte à poignée pivotante et plastrons en place ; seule une légère poussière industrielle nécessite un dépoussiérage préventif.'],
      ['CP-14 (non-conformité d’enveloppe) :', 'Absence totale de porte exposant directement les modules aux chocs et contacts fortuits, associée à une accumulation notable de poussière industrielle.'],
    ],
    sameProblemLine: {
      lead: 'Spécificité des tableaux Force Motrice :',
      body: 'CP-10 et CP-14 sont les deux seuls tableaux dédiés à la force motrice parmi les 22 équipements audités (identifiés en bleu clair dans le tableau synoptique page suivante).',
    },
    bottomSection: {
      heading: '5. BILAN GLOBAL ET SYNTHÈSE DES DÉFAILLANCES CONSTATÉES',
      text: 'L’audit technique mené sur l’ensemble des 22 coffrets électriques (CP-01 à CP-22) de l’Usine 1 d’UNIVERSELLE INDUSTRIES (20 coffrets auxiliaires de distribution et 2 tableaux de force motrice) a permis de recenser exactement 102 anomalies. Le tableau synoptique unique de la page suivante récapitule individuellement l’état de chacun des 22 coffrets.',
    },
  });

  // =========================================================================
  // PAGES 22–32 (docs 21–31) — 11 CONSECUTIVE VERBATIM ORIGINAL PAGES!
  // Synoptic 22-coffret table (1 single page!), Transversal analysis,
  // Part 3 divider, Pareto chart & table, ALL 10 corrective problems (pp. 60-63),
  // Action plan summary table (p. 64), and Financial estimation intro (p. 65)!
  // =========================================================================
  await copySrcPage(55); // Tableau synoptique complet 22 coffrets / 102 anomalies (1 page!)
  await copySrcPage(56); // Analyse transversale des 4 familles
  await copySrcPage(57); // TROISIÈME PARTIE divider
  await copySrcPage(58); // I. Plan d'action — 1. Pareto + Diagramme
  await copySrcPage(59); // Tableau Pareto
  await copySrcPage(60); // 2. Actions prioritaires — Problèmes 1 à 3
  await copySrcPage(61); // Problème 3 suite, Problème 4 + 3. Mise en conformité — Problème 5
  await copySrcPage(62); // Problèmes 6, 7, 8
  await copySrcPage(63); // 4. Actions ciblées — Problèmes 9, 10 + 5. Protocole NF C 18-510
  await copySrcPage(64); // Tableau récapitulatif du plan d'action
  await copySrcPage(65); // II. Estimation financière — 1. Devis quantitatif (présentation)

  // =========================================================================
  // PAGES 33–36 (docs 32–35) — ALL 15 EQUIPMENT PROPOSALS TO PURCHASE
  // Pure Word style matching original pp. 66–74: exact orange lot headers,
  // exact bold "→ Item — Qté", ALL 15 real product photos + complete text,
  // suppliers (SOGEP-Africa, Voomstore CI) and price ranges!
  // ZERO colored boxes, ZERO vertical stripes, ZERO badges!
  // =========================================================================
  function drawLotHeader(page, text, y) {
    page.drawRectangle({ x: LEFT, y: y + 2, width: 6, height: 6, color: ORANGE });
    page.drawText(text, { x: LEFT + 12, y, size: 10.8, font: fBold, color: ORANGE });
    return y - 18;
  }

  function drawEquipmentItem(page, item, y) {
    // Plain bold black title with crisp vector arrow — exact match of original pp. 66–74
    const titleLines = wrapLines(item.title, fBold, 10, CONTENT_W - 15);
    drawRightArrow(page, LEFT, y, BLACK);
    for (let i = 0; i < titleLines.length; i++) {
      page.drawText(titleLines[i], {
        x: LEFT + 15,
        y,
        size: 10,
        font: fBold,
        color: BLACK,
      });
      y -= 13.5;
    }
    y -= 3;

    const imgW = 112;
    const imgH = item.imgH || 92;
    const textX = LEFT + imgW + 14;
    const textW = CONTENT_W - imgW - 14;

    // Image cleanly placed on left (subtle border only if photo needs edge separation, none on crisp white cutouts)
    drawImageFit(page, item.img, LEFT, y - imgH + 6, imgW, imgH, false);

    // Exact text paragraph on right
    const textEndY = drawParagraph(page, item.desc, textX, y - 4, textW, {
      size: 9.4,
      lineHeight: 12.8,
      justify: true,
    });

    const bottomY = Math.min(y - imgH + 4, textEndY);
    return bottomY - 14;
  }

  // PAGE 33 (doc 32) — Enveloppes électriques + Lot 1 (items 1 à 4)
  {
    const p = newPage();
    let y = 768;
    y = drawLotHeader(p, 'Enveloppes électriques', y);
    y = drawEquipmentItem(p, {
      title: 'Coffrets métalliques étanches Hager Orion Plus FL124A (IP65 / IK10) — 18 unités',
      img: photos.eq01,
      imgH: 102,
      desc: 'Ces coffrets métalliques en acier (800 × 600 × 300 mm, RAL 7035, porte pleine) offrent une grande solidité mécanique en milieu industriel (IK10, tôle de 1,2 mm) tout en assurant l’étanchéité IP65 sur les 18 postes à remplacer de l’ensemble CP-01 à CP-22. Avant commande, vérifier l’encombrement sur chaque poteau, le montage intérieur (rails DIN / platine) et le caractère abrité de l’emplacement. Fournisseurs : SOGEP-Africa, Voomstore CI et distributeurs Hager (estimé à 245 000 FCFA l’unité).',
    }, y);

    y -= 2;
    y = drawLotHeader(p, 'Lot 1 — Sécurité mécanique, câblage, goulottes, colliers et repérage', y);
    y = drawEquipmentItem(p, {
      title: 'Obturateurs modulaires Hager S35S (bande de 12 modules) — 6 bandes',
      img: photos.eq02,
      imgH: 76,
      desc: 'Ils ferment les emplacements inutilisés des plastrons afin d’éviter tout accès direct aux parties sous tension à l’intérieur des coffrets. Vérifier la compatibilité mécanique avec les plastrons des coffrets retenus. Disponibles chez SOGEP-Africa, Voomstore CI et revendeurs Hager, généralement entre 2 500 et 6 500 FCFA la bande.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Câble souple H07V-K vert/jaune (6 mm² / 10 mm²) — 30 mètres',
      img: photos.eq03,
      imgH: 82,
      desc: 'Il assure la liaison équipotentielle et la mise à la terre des portes, rails, châssis et borniers de protection. Préciser la répartition exacte entre le 6 mm² et le 10 mm² selon les sections de raccordement prévues. Proposé par SOGEP-Africa, Voomstore CI et distributeurs locaux, autour de 800 à 2 200 FCFA le mètre.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Boîtes de cosses à sertir et embouts de câblage isolés — 2 boîtes',
      img: photos.eq04,
      imgH: 80,
      desc: 'Ils permettent de sertir proprement les extrémités des conducteurs souples avant insertion dans les bornes, évitant l’épanouissement des brins. S’assurer de la correspondance des sections avec les conducteurs posés. Commercialisés chez Voomstore CI et SOGEP-Africa, entre 8 000 et 22 000 FCFA la boîte.',
    }, y);
  }

  // PAGE 34 (doc 33) — Lot 1 (items 5 à 7) + Lot 2 (item 8)
  {
    const p = newPage();
    let y = 768;
    y = drawEquipmentItem(p, {
      title: 'Goulotte de câblage PVC ajourée grise 25×40 mm (longueur 2 m) — 3 barres',
      img: photos.eq05,
      imgH: 78,
      desc: 'Elle guide et protège les faisceaux de câbles internes tout en permettant une maintenance claire des départs (quantité ajustée à 3 barres). Vérifier l’encombrement latéral ou vertical dans les coffrets concernés. Disponible chez SOGEP-Africa et Voomstore CI, entre 3 500 et 8 500 FCFA la barre de 2 m.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Colliers de serrage plastique type Colson (paquet de 100) — 3 paquets',
      img: photos.eq06,
      imgH: 84,
      desc: 'Ils maintiennent les conducteurs regroupés en torons et limitent les contraintes mécaniques sur les bornes de raccordement. Privilégier une largeur et une résistance adaptées au câblage interne des coffrets industriels. Fournis par SOGEP-Africa, Voomstore CI et quincailleries industrielles, entre 2 000 et 5 000 FCFA le paquet.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Rubans et étiquettes industrielles de repérage (façades CP-01 à CP-22 et départs) — 1 lot',
      img: photos.eq07,
      imgH: 84,
      desc: 'Ils identifient chaque coffret sur sa porte extérieure et chaque départ sur le plastron intérieur, facilitant l’exploitation et la consignation électrique (doublon supprimé). Prévoir une tenue adaptée aux conditions d’atelier. Proposés par Voomstore CI et spécialistes signalétique, entre 15 000 et 45 000 FCFA le lot.',
    }, y);

    y -= 4;
    y = drawLotHeader(p, 'Lot 2 — Appareillage modulaire de protection et de répartition', y);
    y = drawEquipmentItem(p, {
      title: 'Répartiteur modulaire tétrapolaire 4P (100 A / 125 A) sur rail DIN — 9 unités',
      img: photos.eq08,
      imgH: 84,
      desc: 'Il répartit proprement l’alimentation tétrapolaire vers les départs et supprime les repiquages directs dans 9 coffrets tout en maintenant une isolation frontale. Contrôler l’espace disponible sur rail DIN dans chacun des 9 coffrets. Disponible chez SOGEP-Africa et Voomstore CI (Legrand, Hager ou Schneider), entre 25 000 et 65 000 FCFA l’unité.',
    }, y);
  }

  // PAGE 35 (doc 34) — Lot 2 suite (items 9 à 12)
  {
    const p = newPage();
    let y = 768;
    y = drawEquipmentItem(p, {
      title: 'Disjoncteur magnétothermique général tétrapolaire 4P (PdC 10 kA) — 5 unités',
      img: photos.eq09,
      imgH: 94,
      desc: 'Il assure la coupure générale et la protection contre les surcharges et courts-circuits en amont de 5 coffrets. Arrêter le calibre exact pour chacun des 5 coffrets (32 A, 40 A ou 63 A) selon la charge et la section des câbles d’alimentation. Proposé par SOGEP-Africa et Voomstore CI, entre 38 000 et 130 000 FCFA l’unité selon le calibre.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Jeu de borniers modulaires de répartition (Phases, Neutre bleu et Terre vert/jaune) — 5 jeux',
      img: photos.eq10,
      imgH: 80,
      desc: 'Il regroupe et sécurise les raccordements de phases, neutre et terre dans 5 coffrets dont les borniers sont détériorés. Préciser le calibre et la capacité de raccordement selon les sections de conducteurs utilisées et vérifier l’encombrement sur rail DIN. Commercialisé chez SOGEP-Africa et Voomstore CI, entre 12 000 et 35 000 FCFA le jeu.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Disjoncteur modulaire divisionnaire bipolaire 2P (16 A courbe C) — 4 unités',
      img: photos.eq11,
      imgH: 96,
      desc: 'Il protège les circuits monophasés (départs prises 230 V) dans 4 coffrets contre les surcharges et courts-circuits. Vérifier la place disponible sur la rangée et la cohérence avec les circuits monophasés desservis. Disponible chez SOGEP-Africa, Voomstore CI et Aljawad CI, entre 6 000 et 16 000 FCFA l’unité.',
    }, y);

    y = drawEquipmentItem(p, {
      title: 'Disjoncteur modulaire divisionnaire tétrapolaire 4P (16 A / 20 A courbe C) — 3 unités',
      img: photos.eq12,
      imgH: 92,
      desc: 'Il assure la protection des départs triphasés (prises 400 V) dans 3 coffrets avec une courbe C adaptée aux appels de courant modérés. Fixer le calibre exact (16 A ou 20 A) par coffret en fonction des socles et câbles associés. Fourni par SOGEP-Africa et Voomstore CI, entre 22 000 et 45 000 FCFA l’unité.',
    }, y);
  }

  // PAGE 36 (doc 35) — Lot 3 complet (items 13 à 15) + lead-in to Devis table
  {
    const p = newPage();
    let y = 768;
    y = drawLotHeader(p, 'Lot 3 — Socles de prises industrielles IP67 et protection différentielle', y);

    y = drawEquipmentItem(p, {
      title: 'Socle de prise industrielle en saillie triphasée 3P+N+T (16 A / 32 A – 400 V, IP67 à clapet) — 4 unités',
      img: photos.eq13,
      imgH: 108,
      desc: 'Il offre un point de raccordement triphasé 400 V étanche (IP67) avec clapet de protection à ressort pour les équipements mobiles ou de maintenance sur 4 coffrets. Préciser le calibre (16 A ou 32 A) pour chaque socle et vérifier l’espace de montage en saillie ainsi que l’entrée de câble. Disponible chez SOGEP-Africa (autour de 17 500 – 18 000 FCFA selon modèle) et Voomstore CI, entre 15 000 et 35 000 FCFA l’unité.',
    }, y);

    y -= 6;
    y = drawEquipmentItem(p, {
      title: 'Socle de prise industrielle en saillie monophasée 2P+T (16 A – 230 V, IP67 à clapet) — 3 unités',
      img: photos.eq14,
      imgH: 104,
      desc: 'Il permet le branchement sécurisé d’équipements 230 V en environnement industriel poussiéreux ou humide sur 3 coffrets. Vérifier l’emplacement de pose en saillie et la cohérence avec la protection divisionnaire 16 A. Proposé par SOGEP-Africa et Voomstore CI, entre 8 000 et 18 000 FCFA l’unité.',
    }, y);

    y -= 6;
    y = drawEquipmentItem(p, {
      title: 'Interrupteur différentiel tétrapolaire 4P (40 A – sensibilité 30 mA) — 1 unité',
      img: photos.eq15,
      imgH: 112,
      desc: 'Il protège les personnes contre les contacts indirects et les défauts d’isolement à la terre sur le coffret concerné (CP-22). Choisir entre Type AC et Type A selon la nature des récepteurs (Type A recommandé en présence de composante continue pulsée) et vérifier le calibre 40 A. Disponible chez SOGEP-Africa (autour de 46 500 FCFA sur modèle 4P 40 A 30 mA AC) et Voomstore CI, entre 45 000 et 110 000 FCFA l’unité.',
    }, y);

    y -= 24;
    p.drawText('Tableau récapitulatif d’estimatif du matériel de remise en état (page suivante) :', {
      x: LEFT,
      y,
      size: 10.5,
      font: fBold,
      color: BLUE_HEAD,
    });
  }

  // =========================================================================
  // PAGES 37–40 (docs 36–39) — Verbatim Devis, Maintenance, Conclusion, Biblio
  // =========================================================================
  await copySrcPage(75); // Tableau devis estimatif 5 988 150 FCFA
  await copySrcPage(76); // 2. Plan de maintenance préventive
  await copySrcPage(77); // Conclusion
  await copySrcPage(78); // Bibliographie, Webographie et Logithèque

  // =========================================================================
  // PAGE 41 (doc 40) — TABLE DES MATIÈRES (1 page, exact Word style & alignment)
  // =========================================================================
  {
    const p = newPage();
    const title = 'TABLE DES MATIÈRES';
    const tw = fBold.widthOfTextAtSize(title, 13.5);
    const tx = (A4_W - tw) / 2;
    p.drawText(title, { x: tx, y: 766, size: 13.5, font: fBold, color: ORANGE });
    p.drawLine({
      start: { x: tx, y: 763 },
      end: { x: tx + tw, y: 763 },
      thickness: 1.1,
      color: ORANGE,
    });

    const tdmRows = [
      { text: 'DÉDICACES', pageNum: 2, size: 9.2, gap: 13.5 },
      { text: 'REMERCIEMENTS', pageNum: 3, size: 9.2, gap: 13.5 },
      { text: 'AVANT-PROPOS', pageNum: 4, size: 9.2, gap: 13.5 },
      { text: 'INTRODUCTION', pageNum: 5, size: 9.2, gap: 18 },

      {
        text: 'PREMIÈRE PARTIE : PRÉSENTATION DE LA STRUCTURE D’ACCUEIL',
        pageNum: 6,
        color: BLUE_HEAD,
        size: 9.6,
        bullet: true,
        gap: 16,
      },
      { text: 'I. PRÉSENTATION DE L’ENTREPRISE UNIVERSELLE INDUSTRIES (UNICI)', pageNum: 7, size: 9.2, gap: 13 },
      { text: '1. Historique — 2. Mission — 3. Objectifs', pageNum: 7, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '4. Organisation structurelle et fonctionnement d’UNICI', pageNum: 8, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '5. Organigramme général', pageNum: 9, x: 108, font: fReg, size: 8.8, gap: 14 },
      { text: 'II. LE SERVICE MAINTENANCE (1. Rôle — 2. Organigramme)', pageNum: 10, size: 9.2, gap: 18 },

      {
        text: 'DEUXIÈME PARTIE : ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX DES INSTALLATIONS',
        pageNum: 11,
        color: BLUE_HEAD,
        size: 9.4,
        bullet: true,
        gap: 16,
      },
      { text: 'I. PRÉSENTATION DU THÈME (1. Énoncé — 2. Objectifs — 3. Problématique)', pageNum: 12, size: 9.2, gap: 14 },
      { text: 'II. GÉNÉRALITÉS SUR LA MAINTENANCE ET LA SÉCURITÉ ÉLECTRIQUE', pageNum: 13, size: 9.2, gap: 12.5 },
      { text: '1. Définition — 2. Rôle — 3. Types de maintenance', pageNum: 13, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '4. Schéma récapitulatif des types de maintenance', pageNum: 14, x: 108, font: fReg, size: 8.8, gap: 14 },
      { text: 'III. AUDIT ET ÉTAT DES LIEUX DES COFFRETS ÉLECTRIQUES SUR POTEAUX', pageNum: 15, size: 9.2, gap: 12.5 },
      { text: '1. Répartition — 2. Rôle fonctionnel — 3. Méthodologie de diagnostic', pageNum: 15, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: 'Figure 1 : Plan d’implantation des 22 coffrets de l’Usine 1 (CP-1 à CP-22)', pageNum: 16, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '4. Analyse des coffrets représentatifs (CP-02, CP-17, CP-22, CP-10 & CP-14)', pageNum: 17, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '5. Bilan global, tableau synoptique (22 coffrets / 102 anomalies) et synthèse', pageNum: 20, x: 108, font: fReg, size: 8.8, gap: 18 },

      {
        text: 'TROISIÈME PARTIE : TRAVAUX DE REMISE EN ÉTAT ET PLAN DE MAINTENANCE',
        pageNum: 23,
        color: BLUE_HEAD,
        size: 9.4,
        bullet: true,
        gap: 16,
      },
      { text: 'I. PLAN D’ACTION CORRECTIF PAR PROBLÈME', pageNum: 24, size: 9.2, gap: 12.5 },
      { text: '1. Hiérarchisation des priorités d’intervention (Méthode de Pareto)', pageNum: 24, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '2. Actions prioritaires (Anomalies critiques et généralisées — Rang 1 à 4)', pageNum: 26, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '3. Actions de mise en conformité de l’appareillage (Rang 5 à 8)', pageNum: 27, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '4. Actions ciblées (Rang 9 à 12) et 5. Consignation NF C 18-510', pageNum: 29, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: 'Tableau récapitulatif du plan d’action par problème', pageNum: 30, x: 108, font: fReg, size: 8.8, gap: 14 },
      { text: 'II. ESTIMATION FINANCIÈRE ET SUIVI DE MAINTENANCE', pageNum: 31, size: 9.2, gap: 12.5 },
      { text: '1. Devis quantitatif et estimatif : matériel retenu (Enveloppes et Lots 1 à 3)', pageNum: 31, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: 'Tableau récapitulatif d’estimatif du matériel (5 988 150 FCFA)', pageNum: 36, x: 108, font: fReg, size: 8.8, gap: 12 },
      { text: '2. Plan de maintenance préventive et fiches de suivi des coffrets', pageNum: 37, x: 108, font: fReg, size: 8.8, gap: 18 },

      { text: 'CONCLUSION', pageNum: 38, size: 9.2, gap: 13.5 },
      { text: 'RÉFÉRENCES BIBLIOGRAPHIQUES, WEBOGRAPHIE ET LOGITHÈQUE', pageNum: 39, size: 9.2, gap: 13.5 },
      { text: 'TABLE DES MATIÈRES', pageNum: 40, size: 9.2, gap: 13.5 },
    ];

    let y = 736;
    for (const r of tdmRows) {
      drawTocRow(p, {
        text: r.text,
        pageNum: r.pageNum,
        y,
        x: r.x ?? 86,
        rightX: 508,
        font: r.font ?? fBold,
        size: r.size ?? 9.2,
        color: r.color ?? BLACK,
        bullet: r.bullet ?? false,
      });
      y -= r.gap;
    }
  }

  // =========================================================================
  // CONTINUOUS FOOTER NUMBERING: Cover unnumbered, PDF p.2..41 => doc 1..40
  // =========================================================================
  const totalPages = outDoc.getPageCount();
  for (let i = 1; i < totalPages; i++) {
    stampFooter(outDoc.getPage(i), i);
  }

  const outBytes = await outDoc.save();
  fs.writeFileSync(OUTPUT_PDF, outBytes);
  console.log(
    `Generated pure-Word Soutenance PDF: ${OUTPUT_PDF} (${totalPages} PDF pages = Cover + ${totalPages - 1} numbered pages, ${(outBytes.length / 1024 / 1024).toFixed(2)} MB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
