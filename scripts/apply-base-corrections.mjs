import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const INPUT_PDF = path.resolve('public/assets/aistudio/Document1_1__1___1__b3ad8249.pdf');
const OUTPUT_PDF = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf');

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';
const FONT_SERIF_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf';

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const BLUE_HEADING = rgb(45 / 255, 84 / 255, 160 / 255);
const BLUE_PLAN = rgb(31 / 255, 78 / 255, 120 / 255);
const ORANGE_HEADING = rgb(235 / 255, 132 / 255, 52 / 255);
const GRAY_P1 = rgb(192 / 255, 192 / 255, 192 / 255);
const GRAY_P5 = rgb(217 / 255, 217 / 255, 217 / 255);
const CREAM_P1_ROW = rgb(255 / 255, 251 / 255, 235 / 255);
const TOTAL1_BG = rgb(243 / 255, 244 / 255, 246 / 255);
const TOTAL3_BG = rgb(229 / 255, 231 / 255, 235 / 255);

async function main() {
  const bytes = fs.readFileSync(INPUT_PDF);
  const pdfDoc = await PDFDocument.load(bytes);
  pdfDoc.registerFontkit(fontkit);

  const fReg = await pdfDoc.embedFont(fs.readFileSync(FONT_REGULAR));
  const fBold = await pdfDoc.embedFont(fs.readFileSync(FONT_BOLD));
  const fItalic = await pdfDoc.embedFont(fs.readFileSync(FONT_ITALIC));
  const fSerifBold = await pdfDoc.embedFont(fs.readFileSync(FONT_SERIF_BOLD));

  const pages = pdfDoc.getPages();

  /**
   * Covers a rectangle (PDF bottom-left coordinates) and optionally draws clean replacement text.
   */
  function patch(pageNum, opts) {
    const page = pages[pageNum - 1];
    const {
      x,
      y, // baseline y of text
      w,
      h = 14,
      yOffset = -3.2,
      bg = WHITE,
      text = '',
      font = fReg,
      size = 11,
      color = BLACK,
      align = 'left',
      textX,
      underline = false,
      underlineColor,
    } = opts;

    page.drawRectangle({
      x,
      y: y + yOffset,
      width: w,
      height: h,
      color: bg,
    });

    if (text) {
      let drawX = textX ?? x;
      const textWidth = font.widthOfTextAtSize(text, size);
      if (align === 'center') {
        drawX = x + (w - textWidth) / 2;
      } else if (align === 'right') {
        drawX = x + w - textWidth;
      }

      page.drawText(text, {
        x: drawX,
        y,
        size,
        font,
        color,
      });

      if (underline) {
        page.drawLine({
          start: { x: drawX, y: y - 1.8 },
          end: { x: drawX + textWidth, y: y - 1.8 },
          thickness: 0.9,
          color: underlineColor ?? color,
        });
      }
    }
  }

  /**
   * Draws a dotted TOC leader line cleanly between left title and right page number.
   */
  function patchTocLine(pageNum, { y, xStart = 90, xEnd = 504, leftText, pageStr, font = fBold, size = 11, color = BLACK, h = 15, yOffset = -3.5 }) {
    const page = pages[pageNum - 1];
    page.drawRectangle({
      x: xStart - 1,
      y: y + yOffset,
      width: xEnd - xStart + 4,
      height: h,
      color: WHITE,
    });
    page.drawText(leftText, { x: xStart, y, size, font, color });
    const leftW = font.widthOfTextAtSize(leftText, size);
    const numW = font.widthOfTextAtSize(pageStr, size);
    const numX = xEnd - numW;
    page.drawText(pageStr, { x: numX, y, size, font, color });

    const dotStart = xStart + leftW + 3;
    const dotEnd = numX - 3;
    if (dotEnd > dotStart + 6) {
      const dotW = font.widthOfTextAtSize('.', size);
      const count = Math.floor((dotEnd - dotStart) / dotW);
      if (count > 0) {
        page.drawText('.'.repeat(count), {
          x: dotStart,
          y,
          size,
          font,
          color,
        });
      }
    }
  }

  // =========================================================================
  // PAGE 1 — COUVERTURE (Période 2026-2027 conservée intacte !)
  // =========================================================================
  patch(1, {
    x: 200,
    y: 758.4,
    w: 185,
    h: 15,
    text: 'RÉPUBLIQUE DE LA CÔTE D’IVOIRE',
    font: fReg,
    size: 10.2,
    align: 'center',
  });
  patch(1, {
    x: 230,
    y: 477.2,
    w: 120,
    h: 16,
    yOffset: -4,
    text: 'SUPÉRIEUR (BTS)',
    font: fBold,
    size: 11.2,
    align: 'center',
    underline: true,
  });
  patch(1, {
    x: 112,
    y: 257.1,
    w: 84,
    h: 13.5,
    yOffset: -2.8,
    bg: GRAY_P1,
    text: 'MAÎTRE DE STAGE :',
    font: fBold,
    size: 8.4,
    align: 'center',
  });
  patch(1, {
    x: 89,
    y: 241.1,
    w: 130,
    h: 15,
    text: 'M. ARTHUR ZEHOUA',
    font: fBold,
    size: 11,
  });
  patch(1, {
    x: 342,
    y: 209.9,
    w: 170,
    h: 15,
    text: 'ÉTUDIANT EN 2ᵉ ANNÉE OPTION',
    font: fBold,
    size: 10.5,
  });

  // =========================================================================
  // PAGE 2 — SOMMAIRE (Réalignement complet à droite, pointillés réguliers et titres harmonisés)
  // =========================================================================
  {
    const p2 = pages[1];
    // Clear body area above footer (keep footer '1' intact at y=53.6)
    p2.drawRectangle({ x: 75, y: 85, width: 455, height: 700, color: WHITE });

    // Centered orange underlined title
    const titleStr = 'SOMMAIRE';
    const titleSize = 15;
    const titleW = fBold.widthOfTextAtSize(titleStr, titleSize);
    const titleX = (595.3 - titleW) / 2;
    p2.drawText(titleStr, { x: titleX, y: 745, size: titleSize, font: fBold, color: ORANGE_HEADING });
    p2.drawLine({
      start: { x: titleX, y: 742.5 },
      end: { x: titleX + titleW, y: 742.5 },
      thickness: 1.1,
      color: ORANGE_HEADING,
    });

    const drawCleanToc = (pageObj, y, { text, pageStr, xStart = 90, xEnd = 504, font = fBold, size = 10.6, color = BLACK, squareBullet = false }) => {
      let textX = xStart;
      if (squareBullet) {
        pageObj.drawRectangle({ x: xStart, y: y + 1.5, width: 7, height: 7, color });
        textX = xStart + 14;
      }
      pageObj.drawText(text, { x: textX, y, size, font, color });
      if (pageStr) {
        const leftW = font.widthOfTextAtSize(text, size);
        const numW = font.widthOfTextAtSize(pageStr, size);
        const numX = xEnd - numW;
        pageObj.drawText(pageStr, { x: numX, y, size, font, color });

        const dotStart = textX + leftW + 4;
        const dotEnd = numX - 4;
        const dotUnit = '.';
        const dotW = font.widthOfTextAtSize(dotUnit, size);
        const step = dotW + 1.1;
        if (dotEnd > dotStart + step) {
          for (let dx = dotStart; dx < dotEnd - dotW; dx += step) {
            pageObj.drawText(dotUnit, { x: dx, y, size, font, color });
          }
        }
      }
    };

    let y = 700;
    const stepSm = 19;
    drawCleanToc(p2, y, { text: 'DÉDICACES', pageStr: '2' }); y -= stepSm;
    drawCleanToc(p2, y, { text: 'REMERCIEMENTS', pageStr: '3' }); y -= stepSm;
    drawCleanToc(p2, y, { text: 'AVANT-PROPOS', pageStr: '4' }); y -= stepSm;
    drawCleanToc(p2, y, { text: 'INTRODUCTION', pageStr: '5' }); y -= 34;

    // PARTIE 1
    drawCleanToc(p2, y, {
      text: 'PREMIÈRE PARTIE : PRÉSENTATION DE LA STRUCTURE D’ACCUEIL',
      pageStr: '6',
      size: 10.8,
      color: BLUE_HEADING,
      squareBullet: true,
    });
    y -= 28;
    drawCleanToc(p2, y, { text: 'I. PRÉSENTATION DE L’ENTREPRISE UNIVERSELLE INDUSTRIES (UNICI)', pageStr: '7', size: 10.2 }); y -= 24;
    drawCleanToc(p2, y, { text: 'II. LE SERVICE MAINTENANCE', pageStr: '12', size: 10.2 }); y -= 34;

    // PARTIE 2 (2 lines cleanly aligned)
    drawCleanToc(p2, y, {
      text: 'DEUXIÈME PARTIE : ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX',
      pageStr: '',
      size: 10.8,
      color: BLUE_HEADING,
      squareBullet: true,
    });
    y -= 18;
    drawCleanToc(p2, y, {
      text: 'DES INSTALLATIONS',
      pageStr: '13',
      xStart: 104,
      size: 10.8,
      color: BLUE_HEADING,
    });
    y -= 28;
    drawCleanToc(p2, y, { text: 'I. PRÉSENTATION DU THÈME', pageStr: '14', size: 10.2 }); y -= 24;
    drawCleanToc(p2, y, { text: 'II. GÉNÉRALITÉS SUR LA MAINTENANCE', pageStr: '15', size: 10.2 }); y -= 24;
    drawCleanToc(p2, y, { text: 'III. AUDIT ET ÉTAT DES LIEUX DES COFFRETS ÉLECTRIQUES SUR POTEAUX', pageStr: '17', size: 10.2 }); y -= 34;

    // PARTIE 3 (2 lines cleanly aligned)
    drawCleanToc(p2, y, {
      text: 'TROISIÈME PARTIE : TRAVAUX DE REMISE EN ÉTAT ET PLAN',
      pageStr: '',
      size: 10.8,
      color: BLUE_HEADING,
      squareBullet: true,
    });
    y -= 18;
    drawCleanToc(p2, y, {
      text: 'DE MAINTENANCE',
      pageStr: '56',
      xStart: 104,
      size: 10.8,
      color: BLUE_HEADING,
    });
    y -= 28;
    drawCleanToc(p2, y, { text: 'I. PLAN D’ACTION CORRECTIF PAR PROBLÈME', pageStr: '57', size: 10.2 }); y -= 24;
    drawCleanToc(p2, y, { text: 'II. ESTIMATION FINANCIÈRE ET SUIVI DE MAINTENANCE', pageStr: '64', size: 10.2 }); y -= 34;

    drawCleanToc(p2, y, { text: 'CONCLUSION', pageStr: '76', size: 10.6 }); y -= 26;
    drawCleanToc(p2, y, { text: 'RÉFÉRENCES BIBLIOGRAPHIQUES, WEBOGRAPHIE ET LOGITHÈQUE', pageStr: '77', size: 10.2 }); y -= 28;
    drawCleanToc(p2, y, { text: 'TABLE DES MATIÈRES', pageStr: '78', size: 11.2 });
  }

  // =========================================================================
  // PAGE 4 — REMERCIEMENTS (Mr -> M. & puce uniforme)
  // =========================================================================
  patch(4, {
    x: 105,
    y: 530.3,
    w: 402,
    h: 18,
    text: 'M. AYE AIME (Sous-directeur du Centre des Métiers de',
    font: fBold,
    size: 12.6,
  });
  patch(4, {
    x: 105,
    y: 467.9,
    w: 402,
    h: 18,
    text: 'M. ARTHUR ZEHOUA (Ingénieur Service Maintenance',
    font: fBold,
    size: 12.6,
  });
  // Unify bullet ⨀ -> solid black square matching the two items above
  const p4 = pages[3];
  p4.drawRectangle({ x: 90, y: 387, width: 17, height: 15, color: WHITE });
  p4.drawRectangle({ x: 95, y: 391.5, width: 6.5, height: 6.5, color: BLACK });

  // =========================================================================
  // PAGE 5 — AVANT-PROPOS (Trait d'union, "du 05", "ce stage")
  // =========================================================================
  patch(5, {
    x: 235,
    y: 749.4,
    w: 97,
    h: 18,
    yOffset: -4.2,
    bg: GRAY_P5,
    text: 'AVANT-PROPOS',
    font: fBold,
    size: 11.4,
    color: BLUE_HEADING,
    align: 'center',
    underline: true,
    underlineColor: BLUE_HEADING,
  });
  patch(5, {
    x: 89,
    y: 586.4,
    w: 418,
    h: 14.5,
    text: 'C’est dans ce cadre que nous avons effectué notre stage du 05 OCTOBRE 2026 au 05',
    font: fReg,
    size: 10.6,
  });
  patch(5, {
    x: 89,
    y: 492.8,
    w: 418,
    h: 14.5,
    text: 'réalisés ainsi que de tout ce que nous avons pu lire, entendre ou voir durant ce stage.',
    font: fReg,
    size: 10.6,
  });

  // =========================================================================
  // PAGE 8 — PRÉSENTATION DE UNICI (Accords, UNIVERSELLE INDUSTRIES)
  // =========================================================================
  patch(8, {
    x: 89,
    y: 664.4,
    w: 418,
    h: 14.5,
    text: 'forte culture d’entreprise dont les métiers s’organisent autour de quatre pôles : le',
    font: fReg,
    size: 10.6,
  });
  patch(8, {
    x: 89,
    y: 617.6,
    w: 418,
    h: 14.5,
    text: 'YESHI GROUP compte en son sein plusieurs entreprises à travers huit pays d’Afrique :',
    font: fReg,
    size: 10.6,
  });
  patch(8, {
    x: 89,
    y: 446.0,
    w: 418,
    h: 14.5,
    text: 'En 1998, YESHI GROUP procède au rachat de l’usine UNIVERSELLE INDUSTRIES dans le',
    font: fReg,
    size: 10.5,
  });
  patch(8, {
    x: 89,
    y: 290.0,
    w: 418,
    h: 14.5,
    text: 'Universelle Industries s’est donné pour mission de renforcer son leadership et sa',
    font: fReg,
    size: 10.6,
  });
  patch(8, {
    x: 89,
    y: 258.8,
    w: 418,
    h: 14.5,
    text: 'en CÔTE D’IVOIRE et de se projeter vers le marché de la sous-région en tant que',
    font: fReg,
    size: 10.6,
  });
  patch(8, {
    x: 89,
    y: 243.2,
    w: 418,
    h: 14.5,
    text: 'société exportatrice. Cela passe par l’apport d’une réelle valeur ajoutée à ses produits',
    font: fReg,
    size: 10.6,
  });
  patch(8, {
    x: 89,
    y: 149.6,
    w: 418,
    h: 14.5,
    text: 'Dans le but de satisfaire sa mission, UNIVERSELLE INDUSTRIES s’est fixé pour',
    font: fReg,
    size: 10.6,
  });
  patch(8, {
    x: 89,
    y: 118.4,
    w: 418,
    h: 14.5,
    text: '- DIVERSIFIER ET ÉLARGIR SA GAMME EN PROPOSANT DES PRODUITS INNOVANTS ET À HAUTE',
    font: fBold,
    size: 8.8,
  });

  // =========================================================================
  // PAGE 9 — OBJECTIFS & FONCTIONNEMENT
  // =========================================================================
  patch(9, {
    x: 89,
    y: 758.0,
    w: 418,
    h: 14.5,
    text: '- ÉTENDRE SON RÉSEAU CLIENT À L’ENSEMBLE DE LA SOUS-RÉGION',
    font: fBold,
    size: 8.8,
  });
  patch(9, {
    x: 89,
    y: 742.4,
    w: 418,
    h: 14.5,
    text: '- RENFORCER SON RÉSEAU DE DISTRIBUTION',
    font: fBold,
    size: 8.8,
  });
  patch(9, {
    x: 118,
    y: 680.3,
    w: 392,
    h: 14.5,
    text: '4. ORGANISATION STRUCTURELLE ET FONCTIONNEMENT D’UNIVERSELLE INDUSTRIES',
    font: fBold,
    size: 9.2,
    color: BLUE_HEADING,
  });
  patch(9, {
    x: 89,
    y: 648.8,
    w: 418,
    h: 14.5,
    text: 'L’organe suprême de gestion de la société UNIVERSELLE INDUSTRIES est le Conseil',
    font: fReg,
    size: 10.5,
  });
  patch(9, {
    x: 89,
    y: 633.2,
    w: 300,
    h: 14.5,
    text: 'd’Administration qui travaille avec la Direction générale.',
    font: fReg,
    size: 10.6,
  });
  patch(9, {
    x: 110,
    y: 524.3,
    w: 150,
    h: 14.5,
    text: '5. FONCTIONNEMENT',
    font: fBold,
    size: 10,
    color: BLUE_HEADING,
  });
  patch(9, {
    x: 89,
    y: 492.8,
    w: 418,
    h: 14.5,
    text: 'La structure organisationnelle d’UNIVERSELLE INDUSTRIES est la suivante :',
    font: fReg,
    size: 10.6,
  });
  patch(9, {
    x: 89,
    y: 414.8,
    w: 220,
    h: 14.5,
    text: 'personnes physiques ou morales.',
    font: fReg,
    size: 10.6,
  });
  patch(9, {
    x: 89,
    y: 180.8,
    w: 400,
    h: 14.5,
    text: 'des comptes et l’établissement des comptes d’exploitation provisoires.',
    font: fReg,
    size: 10.6,
  });

  // =========================================================================
  // PAGE 10 — DIRECTION COMMERCIALE & MARKETING
  // =========================================================================
  patch(10, {
    x: 89,
    y: 539.6,
    w: 418,
    h: 14.5,
    text: 'À cet effet, elle conçoit les différents prospectus publicitaires. Elle assure également',
    font: fReg,
    size: 10.6,
  });
  patch(10, {
    x: 89,
    y: 477.2,
    w: 340,
    h: 14.5,
    text: 'commercialisent les produits d’UNIVERSELLE INDUSTRIES.',
    font: fReg,
    size: 10.6,
  });
  patch(10, {
    x: 230,
    y: 446.0,
    w: 35,
    h: 14.5,
    text: 'veille',
    font: fReg,
    size: 10.8,
  });
  patch(10, {
    x: 89,
    y: 274.4,
    w: 418,
    h: 14.5,
    text: 'Il est chargé de l’élaboration de la politique marketing et communication de la société. Il',
    font: fReg,
    size: 10.4,
  });
  patch(10, {
    x: 89,
    y: 243.2,
    w: 418,
    h: 14.5,
    text: 'présentoirs, les catalogues, le branding..., tout en vendant l’image de l’entreprise lors',
    font: fReg,
    size: 10.5,
  });

  // =========================================================================
  // PAGE 11 — DIRECTION TECHNIQUE
  // =========================================================================
  patch(11, {
    x: 89,
    y: 430.4,
    w: 418,
    h: 14.5,
    text: 'travail et de fournir les outils nécessaires aux études de coûts standards. Il est chargé',
    font: fReg,
    size: 10.6,
  });
  patch(11, {
    x: 89,
    y: 258.8,
    w: 418,
    h: 14.5,
    text: 'Ce service s’occupe de la fabrication de pièces de rechange mécaniques des',
    font: fReg,
    size: 10.6,
  });
  patch(11, {
    x: 102,
    y: 196.7,
    w: 360,
    h: 14.5,
    text: 'LE SERVICE DE GESTION DES PIÈCES DE RECHANGE ET FOURNITURES',
    font: fBold,
    size: 9.8,
  });
  patch(11, {
    x: 89,
    y: 134.0,
    w: 418,
    h: 14.5,
    text: 'ce service détient trois mille pièces de rechange. Il a pour vocation de veiller à ce',
    font: fReg,
    size: 10.6,
  });
  patch(11, {
    x: 89,
    y: 102.8,
    w: 110,
    h: 14.5,
    text: 'disponibles.',
    font: fReg,
    size: 10.6,
  });

  // =========================================================================
  // PAGE 13 — SERVICE MAINTENANCE (Norme NF X 60-010 / NF EN 13306 + CHEF ÉLECTRICIEN)
  // =========================================================================
  patch(13, {
    x: 140,
    y: 702.7,
    w: 65,
    h: 16,
    text: '1. RÔLE',
    font: fBold,
    size: 12.6,
  });
  patch(13, {
    x: 96,
    y: 680.0,
    w: 411,
    h: 14.5,
    text: 'La maintenance est définie par la norme NF EN 13306 (ex-NF X 60-010) : « Ensemble',
    font: fReg,
    size: 10.3,
  });
  // Fix "CHEFFE" inside organigramme box -> "CHEF"
  patch(13, {
    x: 414,
    y: 126.4,
    w: 77,
    h: 11.2,
    yOffset: -1.6,
    bg: WHITE,
    text: 'CHEF',
    font: fSerifBold,
    size: 10.4,
    color: rgb(35 / 255, 35 / 255, 35 / 255),
    align: 'center',
  });

  // =========================================================================
  // PAGE 14 — INTERCALAIRE DEUXIÈME PARTIE ("ÉTUDE TECHNIQUE" au lieu de "ÉTUDE THÉORIQUE")
  // =========================================================================
  {
    const p14 = pages[13];
    // Seamless bilinear diagonal gradient covering the entire interior of the orange banner (zero seam)
    const gx = 90.8;
    const gy = 342.8;
    const gw = 407.4;
    const gh = 219.4;
    const cols = 64;
    const rows = 36;
    const cw = gw / cols;
    const ch = gh / rows;
    // Exact sampled 4 inner corners of the original banner: TL, TR, BL, BR
    const tl = [244, 179, 129];
    const tr = [241, 157, 92];
    const bl = [243, 171, 117];
    const br = [238, 130, 47];

    for (let r = 0; r < rows; r++) {
      const ty = (r + 0.5) / rows; // 0 = bottom, 1 = top
      for (let c = 0; c < cols; c++) {
        const tx = (c + 0.5) / cols; // 0 = left, 1 = right
        const interp = (chIdx) => {
          const bot = bl[chIdx] * (1 - tx) + br[chIdx] * tx;
          const top = tl[chIdx] * (1 - tx) + tr[chIdx] * tx;
          return (bot * (1 - ty) + top * ty) / 255;
        };
        p14.drawRectangle({
          x: gx + c * cw,
          y: gy + r * ch,
          width: cw + 0.5,
          height: ch + 0.5,
          color: rgb(interp(0), interp(1), interp(2)),
        });
      }
    }

    const line1 = 'DEUXIÈME PARTIE : ÉTUDE TECHNIQUE';
    const line2 = 'ET ÉTAT DES LIEUX DES INSTALLATIONS';
    const fontSize = 19.6;
    const bannerCenterX = 294.5;
    const w1 = fBold.widthOfTextAtSize(line1, fontSize);
    const w2 = fBold.widthOfTextAtSize(line2, fontSize);

    p14.drawText(line1, {
      x: bannerCenterX - w1 / 2,
      y: 472.5,
      size: fontSize,
      font: fBold,
      color: BLACK,
    });
    p14.drawText(line2, {
      x: bannerCenterX - w2 / 2,
      y: 441.3,
      size: fontSize,
      font: fBold,
      color: BLACK,
    });
  }

  // =========================================================================
  // PAGE 15 — PRÉSENTATION DU THÈME
  // =========================================================================
  patch(15, {
    x: 89,
    y: 655.6,
    w: 160,
    h: 16,
    text: '1. ÉNONCÉ DU THÈME',
    font: fBold,
    size: 11.4,
  });
  patch(15, {
    x: 89,
    y: 530.8,
    w: 160,
    h: 16,
    text: '2. OBJECTIFS DU THÈME',
    font: fBold,
    size: 11.4,
  });
  patch(15, {
    x: 89,
    y: 430.4,
    w: 418,
    h: 14.5,
    text: '* Établir un chiffrage financier détaillé pour l’acquisition du matériel nécessaire à la',
    font: fReg,
    size: 10.6,
  });
  patch(15, {
    x: 89,
    y: 368.0,
    w: 160,
    h: 14.5,
    text: '3. PROBLÉMATIQUE',
    font: fBold,
    size: 10.6,
  });

  // =========================================================================
  // PAGE 16 — GÉNÉRALITÉS SUR LA MAINTENANCE (Titre + l'ensemble + puce 4)
  // =========================================================================
  patch(16, {
    x: 88,
    y: 733.5,
    w: 422,
    h: 19,
    yOffset: -4,
    text: 'II. GÉNÉRALITÉS SUR LA MAINTENANCE',
    font: fBold,
    size: 13.5,
    color: ORANGE_HEADING,
  });
  patch(16, {
    x: 89,
    y: 681.5,
    w: 418,
    h: 15,
    text: 'La maintenance se définit comme l’ensemble de toutes les actions techniques,',
    font: fItalic,
    size: 10.8,
  });
  patch(16, {
    x: 89,
    y: 634.7,
    w: 60,
    h: 15,
    text: 'requise.',
    font: fItalic,
    size: 10.8,
  });
  // Add matching solid circle bullet aligned with the 3 bullets above
  patch(16, {
    x: 89,
    y: 308.9,
    w: 420,
    h: 14.5,
    text: 'La dégradation de l’image de l’entreprise due au non-respect des délais de livraison.',
    font: fReg,
    size: 9.7,
    textX: 108,
  });
  pages[15].drawCircle({
    x: 93.4,
    y: 312.2,
    size: 2.7,
    color: BLACK,
  });

  // =========================================================================
  // PAGE 17 — SCHÉMA MAINTENANCE ("système en panne.." -> "système en panne.")
  // =========================================================================
  patch(17, {
    x: 540,
    y: 183.3,
    w: 11,
    h: 13,
    text: '.',
    font: fReg,
    size: 11,
    textX: 541.5,
  });

  // =========================================================================
  // PAGES 22–53 — FICHES COFFRETS CP-01 À CP-22
  // =========================================================================
  // p.22: 380v -> 380 V).
  patch(22, {
    x: 253,
    y: 212.0,
    w: 50,
    h: 14.5,
    text: '380 V).',
    font: fReg,
    size: 10.8,
  });
  // p.26: se piquant -> se piquent
  patch(26, {
    x: 89,
    y: 524.0,
    w: 418,
    h: 14.5,
    text: 'l’inadéquation des sorties, les utilisateurs se piquent directement à l’intérieur du',
    font: fReg,
    size: 10.6,
  });
  // p.27: marques Schneider -> marque Schneider ; sures -> sûres
  patch(27, {
    x: 89,
    y: 290.0,
    w: 230,
    h: 14.5,
    text: 'simple) de calibre C16 (marque Schneider).',
    font: fReg,
    size: 10.6,
  });
  patch(27, {
    x: 89,
    y: 102.8,
    w: 280,
    h: 14.5,
    text: 'remplacement pour garantir des connexions sûres.',
    font: fReg,
    size: 10.6,
  });
  // p.29 (CP-05): gâtée/défectueuse -> endommagée et défectueuse
  patch(29, {
    x: 89,
    y: 602.0,
    w: 418,
    h: 14.5,
    text: '- Défaut d’enveloppe : La fermeture du coffret est endommagée (il ne ferme plus',
    font: fReg,
    size: 10.6,
  });
  // p.38 (CP-11): bornier gâté (endommagé) -> bornier endommagé
  patch(38, {
    x: 89,
    y: 648.8,
    w: 418,
    h: 14.5,
    text: '- Anomalie matérielle : Présence d’un bornier endommagé qui nécessite un',
    font: fReg,
    size: 10.6,
  });
  // p.39 (CP-13): 380 -> 380 V
  patch(39, { x: 90, y: 118.4, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.40 (CP-13): endommagé (« gâté ») -> endommagé (hors service)
  patch(40, {
    x: 89,
    y: 102.8,
    w: 415,
    h: 14.5,
    text: 'endommagé (hors service) et le coffret est desserré sur son support d’accroche.',
    font: fReg,
    size: 10.6,
  });
  // p.43 (CP-15): 380 -> 380 V
  patch(43, { x: 90, y: 695.6, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.44 (CP-15): "sur the terrain" -> "sur le terrain" & CP-16 "380" -> "380 V"
  patch(44, {
    x: 102,
    y: 687.2,
    w: 270,
    h: 14.5,
    text: 'Diagnostic et problèmes remarqués sur le terrain :',
    font: fReg,
    size: 10.8,
  });
  patch(44, { x: 90, y: 492.8, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.45 (CP-17): 380 -> 380 V
  patch(45, { x: 90, y: 336.8, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.46 (CP-18): 380 -> 380 V
  patch(46, { x: 90, y: 134.0, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.48 (CP-19): 380 -> 380 V
  patch(48, { x: 90, y: 633.2, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.49 (CP-19): endommagé ("gâté"). -> endommagé (hors service). & CP-20 380 -> 380 V
  patch(49, {
    x: 89,
    y: 524.0,
    w: 220,
    h: 14.5,
    text: 'endommagé (hors service).',
    font: fReg,
    size: 10.8,
  });
  patch(49, { x: 90, y: 305.6, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.51 (CP-21): 380 -> 380 V
  patch(51, { x: 90, y: 695.6, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // p.52 (CP-21): ("gâté") -> (hors service), -_Encrassement -> - Encrassement, remove duplicate line, CP-22 380 -> 380 V
  patch(52, {
    x: 89,
    y: 539.6,
    w: 418,
    h: 14.5,
    text: '- Défaut d’enveloppe : Système de fermeture du coffret endommagé (hors service)',
    font: fReg,
    size: 10.5,
  });
  patch(52, {
    x: 89,
    y: 461.6,
    w: 310,
    h: 14.5,
    text: '- Encrassement : Accumulation de poussière industrielle.',
    font: fReg,
    size: 10.6,
  });
  // Remove duplicate cabling line on p.52
  patch(52, { x: 88, y: 430.4, w: 420, h: 16, text: '' });
  patch(52, { x: 90, y: 321.2, w: 45, h: 14.5, text: '380 V', font: fReg, size: 10.8, textX: 92.6 });
  // Remove duplicate cabling line on p.53
  patch(53, { x: 88, y: 149.6, w: 420, h: 16, text: '' });

  // =========================================================================
  // PAGE 55 — TABLEAU SYNOPTIQUE ("Abîmé" -> "abîmée" & "lignes" -> "colonnes")
  // =========================================================================
  patch(55, {
    x: 62,
    y: 703.3,
    w: 50,
    h: 12,
    yOffset: -2.2,
    text: 'abîmée',
    font: fBold,
    size: 7.8,
  });
  patch(55, {
    x: 89,
    y: 101.3,
    w: 420,
    h: 12.5,
    yOffset: -2.5,
    text: 'NB : Les croix (×) signalent la présence avérée de l’anomalie lors du diagnostic. Les colonnes surlignées en bleu clair',
    font: fItalic,
    size: 8.1,
  });

  // =========================================================================
  // PAGE 58 — PARETO ("DES P RIORITÉS", "Abîmé", "Branchement directs")
  // =========================================================================
  patch(58, {
    x: 89,
    y: 678.5,
    w: 416,
    h: 18,
    text: '1. HIÉRARCHISATION DES PRIORITÉS D’INTERVENTION (MÉTHODE',
    font: fBold,
    size: 12.4,
  });
  patch(58, {
    x: 89,
    y: 563.5,
    w: 418,
    h: 14.5,
    text: 'd’enveloppe/fermeture abîmée, défaut de raccordement et câblage désordonné)',
    font: fReg,
    size: 10.7,
  });
  patch(58, {
    x: 89,
    y: 529.8,
    w: 418,
    h: 14.5,
    text: 'branchements directs). Cibler ces priorités permet donc de traiter l’essentiel des',
    font: fReg,
    size: 10.7,
  });

  // =========================================================================
  // PAGE 59 — TABLEAU PARETO ("Abîmé" -> "abîmée")
  // =========================================================================
  patch(59, {
    x: 112,
    y: 576.3,
    w: 48,
    h: 14,
    yOffset: -2.8,
    bg: CREAM_P1_ROW,
    text: 'abîmée',
    font: fBold,
    size: 10.4,
    align: 'center',
  });

  // =========================================================================
  // PAGE 60 — ACTIONS PRIORITAIRES (Parenthèse fermée proprement)
  // =========================================================================
  patch(60, {
    x: 89,
    y: 749.4,
    w: 420,
    h: 18,
    text: '2. Actions prioritaires (Anomalies critiques et généralisées — Rang 1 à 4)',
    font: fBold,
    size: 12,
  });

  // =========================================================================
  // PAGE 61 — PROBLÈME 5 ("Problème 5 : Branchements directs", "directs")
  // =========================================================================
  patch(61, {
    x: 89,
    y: 300.7,
    w: 418,
    h: 15,
    text: 'Problème 5 : Branchements directs et repiquages non réglementaires [9',
    font: fBold,
    size: 10.8,
    color: BLUE_PLAN,
  });
  patch(61, {
    x: 107,
    y: 230.3,
    w: 400,
    h: 15.5,
    text: 'Constat : Branchements directs effectués directement sous les bornes amont ou',
    font: fReg,
    size: 10.5,
  });

  // =========================================================================
  // PAGE 64 — TABLEAU RÉCAPITULATIF PLAN D'ACTION ("Abîmé" -> "abîmée")
  // =========================================================================
  patch(64, {
    x: 98,
    y: 593.2,
    w: 55,
    h: 14,
    yOffset: -2.8,
    bg: CREAM_P1_ROW,
    text: 'abîmée',
    font: fBold,
    size: 10.4,
    color: rgb(180 / 255, 83 / 255, 9 / 255),
  });

  // =========================================================================
  // PAGE 65 — DEVIS : HARMONISATION HAGER ORION PLUS FL124A (IP65 / IK10)
  // =========================================================================
  patch(65, {
    x: 89,
    y: 579.8,
    w: 418,
    h: 15.5,
    text: 'coffrets métalliques étanches Hager Orion Plus FL124A (indice IP65 et tenue aux',
    font: fReg,
    size: 10.5,
  });
  patch(65, {
    x: 89,
    y: 561.9,
    w: 418,
    h: 15.5,
    text: 'chocs IK10). Cette approche supprime l’achat séparé de portes, serrures et joints',
    font: fReg,
    size: 10.5,
  });
  patch(65, {
    x: 89,
    y: 483.1,
    w: 418,
    h: 15.5,
    text: 'de ses moyens de nettoyage et d’air comprimé. Les rails DIN séparés à découper ont',
    font: fReg,
    size: 10.5,
  });
  patch(65, {
    x: 89,
    y: 465.2,
    w: 418,
    h: 15.5,
    text: 'été intégrés dans l’équipement intérieur adapté aux coffrets métalliques Hager Orion',
    font: fReg,
    size: 10.5,
  });
  patch(65, {
    x: 89,
    y: 447.2,
    w: 418,
    h: 15.5,
    text: 'Plus. Les peignes d’alimentation isolés et le doublon d’étiquetage situé entre le',
    font: fReg,
    size: 10.5,
  });

  // =========================================================================
  // PAGE 66 — ENVELOPPES ("Enveloppes électrique" -> "Enveloppes électriques")
  // =========================================================================
  patch(66, {
    x: 106,
    y: 749.7,
    w: 160,
    h: 15,
    text: 'Enveloppes électriques',
    font: fBold,
    size: 11,
    color: ORANGE_HEADING,
  });

  // =========================================================================
  // PAGE 67 — LOT 1 OBTURATEURS ("Hager Vector" -> "Hager Orion Plus")
  // =========================================================================
  patch(67, {
    x: 89,
    y: 404.0,
    w: 418,
    h: 14.5,
    text: 'plastrons modulaires des coffrets Hager Orion Plus. Disponibles chez SOGEP-Africa, Voomstore CI',
    font: fReg,
    size: 9.4,
  });
  patch(67, {
    x: 89,
    y: 386.0,
    w: 418,
    h: 14.5,
    text: 'et revendeurs de matériel Hager, généralement entre 2 500 et 6 500 FCFA la bande.',
    font: fReg,
    size: 9.6,
  });

  // =========================================================================
  // PAGE 70 — LOT 2 RÉPARTITEUR ("Hager Vector" -> "Hager Orion Plus")
  // =========================================================================
  patch(70, {
    x: 89,
    y: 78.2,
    w: 418,
    h: 14.5,
    text: 'coffrets Hager Orion Plus pour intégrer le bloc sans contrainte. Disponible chez SOGEP-Africa et',
    font: fReg,
    size: 9.5,
  });

  // =========================================================================
  // PAGE 74 — LOT 3 ("→ nterrupteur" -> "→ Interrupteur")
  // =========================================================================
  patch(74, {
    x: 104,
    y: 757.9,
    w: 360,
    h: 15.5,
    text: 'Interrupteur différentiel tétrapolaire 4P (40 A – sensibilité 30 mA) — 1 unité',
    font: fBold,
    size: 10.2,
  });

  // =========================================================================
  // PAGE 75 — TABLEAU DU DEVIS ("metalliqque" + espaces des milliers)
  // =========================================================================
  patch(75, {
    x: 90,
    y: 728.4,
    w: 118,
    h: 12.5,
    yOffset: -2.5,
    text: 'Coffret métallique Hager',
    font: fReg,
    size: 8.6,
    textX: 91.3,
  });
  patch(75, {
    x: 90,
    y: 712.8,
    w: 118,
    h: 12.5,
    yOffset: -2.5,
    text: 'Orion Plus (IP65 / IK10)',
    font: fReg,
    size: 8.6,
    textX: 91.3,
  });
  patch(75, {
    x: 312,
    y: 720.7,
    w: 44,
    h: 13.5,
    yOffset: -3,
    text: '245 000',
    font: fReg,
    size: 8.8,
    align: 'right',
  });
  patch(75, {
    x: 372,
    y: 720.7,
    w: 45,
    h: 13.5,
    yOffset: -3,
    text: '4 410 000',
    font: fBold,
    size: 8.8,
    align: 'right',
  });
  patch(75, {
    x: 432,
    y: 139.9,
    w: 73,
    h: 13.5,
    yOffset: -3,
    bg: TOTAL1_BG,
    text: '5 703 000 FCFA',
    font: fBold,
    size: 8.6,
    align: 'right',
  });
  patch(75, {
    x: 430,
    y: 90.5,
    w: 75,
    h: 14,
    yOffset: -3,
    bg: TOTAL3_BG,
    text: '5 988 150 FCFA',
    font: fBold,
    size: 8.9,
    align: 'right',
  });

  // =========================================================================
  // PAGE 76 — MAINTENANCE PRÉVENTIVE ("hors tension" -> "Hors tension")
  // =========================================================================
  patch(76, {
    x: 440,
    y: 287.6,
    w: 62,
    h: 13,
    yOffset: -2.5,
    text: 'Hors tension',
    font: fReg,
    size: 9.2,
    align: 'center',
  });

  // =========================================================================
  // PAGE 78 — BIBLIOGRAPHIE, WEBOGRAPHIE ET LOGITHÈQUE
  // =========================================================================
  patch(78, {
    x: 90,
    y: 718.3,
    w: 416,
    h: 18,
    yOffset: -4.2,
    text: 'RÉFÉRENCES BIBLIOGRAPHIQUES, WEBOGRAPHIE ET LOGITHÈQUE',
    font: fBold,
    size: 12.2,
    color: ORANGE_HEADING,
    align: 'center',
    underline: true,
    underlineColor: ORANGE_HEADING,
  });
  patch(78, {
    x: 90,
    y: 649.1,
    w: 416,
    h: 14.5,
    text: '- Norme NF EN 13306 (ex-NF X 60-010) – Terminologie de la maintenance',
    font: fBold,
    size: 10.2,
  });
  // Remove "- Outils d'intelligence artificielle"
  patch(78, {
    x: 89,
    y: 196.4,
    w: 220,
    h: 16,
    text: '',
  });

  // =========================================================================
  // PAGES 79–80 — TABLE DES MATIÈRES COMPLÈTE (Réalignée à droite, accents & titres exacts)
  // =========================================================================
  {
    const drawCleanTdm = (pageObj, y, { text, pageStr = '', xStart = 90, xEnd = 504, font = fBold, size = 10, color = BLACK, squareBullet = false }) => {
      let textX = xStart;
      if (squareBullet) {
        pageObj.drawRectangle({ x: xStart, y: y + 1.5, width: 6.5, height: 6.5, color });
        textX = xStart + 13;
      }
      pageObj.drawText(text, { x: textX, y, size, font, color });
      if (pageStr) {
        const leftW = font.widthOfTextAtSize(text, size);
        const numW = font.widthOfTextAtSize(pageStr, size);
        const numX = xEnd - numW;
        pageObj.drawText(pageStr, { x: numX, y, size, font, color });

        const dotStart = textX + leftW + 4;
        const dotEnd = numX - 4;
        const dotW = font.widthOfTextAtSize('.', size);
        const step = dotW + 1.1;
        if (dotEnd > dotStart + step) {
          for (let dx = dotStart; dx < dotEnd - dotW; dx += step) {
            pageObj.drawText('.', { x: dx, y, size, font, color });
          }
        }
      }
    };

    // --- PAGE 79 (doc 78) ---
    const p79 = pages[78];
    p79.drawRectangle({ x: 75, y: 80, width: 455, height: 705, color: WHITE });

    const tdmTitle = 'TABLE DES MATIÈRES';
    const tdmW = fBold.widthOfTextAtSize(tdmTitle, 15);
    const tdmX = (595.3 - tdmW) / 2;
    p79.drawText(tdmTitle, { x: tdmX, y: 745, size: 15, font: fBold, color: ORANGE_HEADING });
    p79.drawLine({ start: { x: tdmX, y: 742.5 }, end: { x: tdmX + tdmW, y: 742.5 }, thickness: 1.1, color: ORANGE_HEADING });

    let y = 708;
    drawCleanTdm(p79, y, { text: 'DÉDICACES', pageStr: '2', size: 10.2 }); y -= 17;
    drawCleanTdm(p79, y, { text: 'REMERCIEMENTS', pageStr: '3', size: 10.2 }); y -= 17;
    drawCleanTdm(p79, y, { text: 'AVANT-PROPOS', pageStr: '4', size: 10.2 }); y -= 17;
    drawCleanTdm(p79, y, { text: 'INTRODUCTION', pageStr: '5', size: 10.2 }); y -= 28;

    drawCleanTdm(p79, y, {
      text: 'PREMIÈRE PARTIE : PRÉSENTATION DE LA STRUCTURE D’ACCUEIL',
      pageStr: '6',
      size: 10.6,
      color: BLUE_HEADING,
      squareBullet: true,
    });
    y -= 24;
    drawCleanTdm(p79, y, { text: 'I. PRÉSENTATION DE L’ENTREPRISE UNIVERSELLE INDUSTRIES (UNICI)', pageStr: '7', size: 10 }); y -= 18;
    drawCleanTdm(p79, y, { text: '1. HISTORIQUE', pageStr: '7', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '2. MISSION', pageStr: '7', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '3. OBJECTIFS', pageStr: '7', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '4. ORGANISATION STRUCTURELLE ET FONCTIONNEMENT D’UNICI', pageStr: '8', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '5. FONCTIONNEMENT', pageStr: '8', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '6. ORGANIGRAMME', pageStr: '11', xStart: 106, font: fReg, size: 9.6 }); y -= 22;

    drawCleanTdm(p79, y, { text: 'II. LE SERVICE MAINTENANCE', pageStr: '12', size: 10 }); y -= 18;
    drawCleanTdm(p79, y, { text: '1. RÔLE', pageStr: '12', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '2. ORGANIGRAMME', pageStr: '12', xStart: 106, font: fReg, size: 9.6 }); y -= 30;

    drawCleanTdm(p79, y, {
      text: 'DEUXIÈME PARTIE : ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX',
      size: 10.6,
      color: BLUE_HEADING,
      squareBullet: true,
    });
    y -= 17;
    drawCleanTdm(p79, y, {
      text: 'DES INSTALLATIONS',
      pageStr: '13',
      xStart: 103,
      size: 10.6,
      color: BLUE_HEADING,
    });
    y -= 24;
    drawCleanTdm(p79, y, { text: 'I. PRÉSENTATION DU THÈME', pageStr: '14', size: 10 }); y -= 18;
    drawCleanTdm(p79, y, { text: '1. ÉNONCÉ DU THÈME', pageStr: '14', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '2. OBJECTIFS DU THÈME', pageStr: '14', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '3. PROBLÉMATIQUE', pageStr: '14', xStart: 106, font: fReg, size: 9.6 }); y -= 22;

    drawCleanTdm(p79, y, { text: 'II. GÉNÉRALITÉS SUR LA MAINTENANCE', pageStr: '15', size: 10 }); y -= 18;
    drawCleanTdm(p79, y, { text: '1. Définition', pageStr: '15', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '2. Rôle de la maintenance', pageStr: '15', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '3. Les types de maintenance', pageStr: '15', xStart: 106, font: fReg, size: 9.6 }); y -= 16;
    drawCleanTdm(p79, y, { text: '4. Schéma récapitulatif des types de maintenance', pageStr: '16', xStart: 106, font: fReg, size: 9.6 });

    // --- PAGE 80 (doc 79) ---
    const p80 = pages[79];
    p80.drawRectangle({ x: 75, y: 80, width: 455, height: 705, color: WHITE });

    y = 740;
    drawCleanTdm(p80, y, { text: 'III. AUDIT ET ÉTAT DES LIEUX DES COFFRETS ÉLECTRIQUES SUR POTEAUX', pageStr: '17', size: 10 }); y -= 20;
    drawCleanTdm(p80, y, { text: '1. RÉPARTITION DES COFFRETS SUR POTEAUX DANS L’USINE 1', pageStr: '17', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '2. RÔLE FONCTIONNEL DES COFFRETS SUR POTEAUX DANS L’USINE 1', pageStr: '19', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '3. MÉTHODOLOGIE DE RECENSEMENT ET DE DIAGNOSTIC', pageStr: '19', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '4. ANALYSE DÉTAILLÉE DES COFFRETS ÉLECTRIQUES (CP-01 À CP-22)', pageStr: '20', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '5. BILAN GLOBAL ET SYNTHÈSE DES DÉFAILLANCES CONSTATÉES', pageStr: '53', xStart: 106, font: fReg, size: 9.5 }); y -= 32;

    drawCleanTdm(p80, y, {
      text: 'TROISIÈME PARTIE : TRAVAUX DE REMISE EN ÉTAT ET PLAN',
      size: 10.6,
      color: BLUE_HEADING,
      squareBullet: true,
    });
    y -= 17;
    drawCleanTdm(p80, y, {
      text: 'DE MAINTENANCE',
      pageStr: '56',
      xStart: 103,
      size: 10.6,
      color: BLUE_HEADING,
    });
    y -= 26;
    drawCleanTdm(p80, y, { text: 'I. PLAN D’ACTION CORRECTIF PAR PROBLÈME', pageStr: '57', size: 10 }); y -= 20;
    drawCleanTdm(p80, y, { text: '1. Hiérarchisation des priorités d’intervention (Méthode de Pareto)', pageStr: '57', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '2. Actions prioritaires (Anomalies critiques et généralisées — Rang 1 à 4)', pageStr: '59', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '3. Actions de mise en conformité de l’appareillage (Rang 5 à 8)', pageStr: '60', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '4. Actions ciblées sur les prises et le différentiel (Rang 9 à 12)', pageStr: '62', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '5. Protocole de sécurité d’intervention (Norme NF C 18-510)', pageStr: '62', xStart: 106, font: fReg, size: 9.5 }); y -= 26;

    drawCleanTdm(p80, y, { text: 'II. ESTIMATION FINANCIÈRE ET SUIVI DE MAINTENANCE', pageStr: '64', size: 10 }); y -= 20;
    drawCleanTdm(p80, y, { text: '1. Devis quantitatif et estimatif du matériel de remise en état', pageStr: '64', xStart: 106, font: fReg, size: 9.5 }); y -= 18;
    drawCleanTdm(p80, y, { text: '2. Plan de maintenance préventive et fiches de suivi des coffrets', pageStr: '75', xStart: 106, font: fReg, size: 9.5 }); y -= 32;

    drawCleanTdm(p80, y, { text: 'CONCLUSION', pageStr: '76', size: 10.2 }); y -= 24;
    drawCleanTdm(p80, y, { text: 'RÉFÉRENCES BIBLIOGRAPHIQUES, WEBOGRAPHIE ET LOGITHÈQUE', pageStr: '77', size: 10 }); y -= 17;
    drawCleanTdm(p80, y, { text: '• Bibliographie · Webographie · Logithèque', xStart: 106, font: fReg, size: 9.2, color: rgb(80 / 255, 80 / 255, 80 / 255) }); y -= 26;
    drawCleanTdm(p80, y, { text: 'TABLE DES MATIÈRES', pageStr: '78', size: 10.6 });
  }

  const saved = await pdfDoc.save();
  fs.writeFileSync(OUTPUT_PDF, saved);
  console.log(`Corrected PDF written to ${OUTPUT_PDF} (${(saved.length / 1024 / 1024).toFixed(2)} MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
