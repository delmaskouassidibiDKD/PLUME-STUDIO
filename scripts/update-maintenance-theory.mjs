import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf';
const FONT_BOLD_ITALIC = '/usr/share/fonts/truetype/noto/NotoSans-BoldItalic.ttf';

// Exact Word report palette
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const INK = rgb(24 / 255, 28 / 255, 36 / 255);
const MUTED = rgb(88 / 255, 96 / 255, 110 / 255);
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);

// Clean Word SmartArt / corporate diagram palette
const NAVY = rgb(28 / 255, 54 / 255, 100 / 255);
const PREV_BLUE = rgb(31 / 255, 90 / 255, 173 / 255);
const PREV_SUB = rgb(44 / 255, 111 / 255, 198 / 255);
const PREV_BG = rgb(244 / 255, 248 / 255, 255 / 255);
const PREV_SUB_BG = rgb(248 / 255, 251 / 255, 255 / 255);

const CORR_TEAL = rgb(17 / 255, 115 / 255, 104 / 255);
const CORR_SUB = rgb(26 / 255, 136 / 255, 123 / 255);
const CORR_BG = rgb(242 / 255, 250 / 255, 248 / 255);
const CORR_SUB_BG = rgb(247 / 255, 252 / 255, 251 / 255);

const LINE_GRAY = rgb(95 / 255, 112 / 255, 136 / 255);
const BOX_DIV = rgb(214 / 255, 222 / 255, 232 / 255);

// ============================================================================
// TEXT LAYOUT HELPERS (supports mixed regular / bold / italic runs!)
// ============================================================================
function tokenizeRuns(runs) {
  const tokens = [];
  for (const r of runs) {
    const parts = r.text.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      if (/^\s+$/.test(p)) {
        tokens.push({ space: true, font: r.font, text: ' ' });
      } else {
        tokens.push({ space: false, font: r.font, text: p, color: r.color || BLACK });
      }
    }
  }
  return tokens;
}

function wrapRuns(runs, size, maxWidth) {
  const tokens = tokenizeRuns(runs);
  const lines = [];
  let cur = [];
  let curW = 0;

  for (const tok of tokens) {
    if (tok.space) {
      if (cur.length === 0) continue;
      const spW = tok.font.widthOfTextAtSize(' ', size);
      cur.push({ ...tok, w: spW });
      curW += spW;
    } else {
      const w = tok.font.widthOfTextAtSize(tok.text, size);
      if (cur.length > 0 && curW + w > maxWidth) {
        while (cur.length > 0 && cur[cur.length - 1].space) {
          curW -= cur.pop().w;
        }
        lines.push(cur);
        cur = [{ ...tok, w }];
        curW = w;
      } else {
        cur.push({ ...tok, w });
        curW += w;
      }
    }
  }
  while (cur.length > 0 && cur[cur.length - 1].space) cur.pop();
  if (cur.length > 0) lines.push(cur);
  return lines;
}

function drawRichParagraph(page, runs, x, y, maxWidth, size, lineHeight, { justify = true } = {}) {
  const lines = wrapRuns(runs, size, maxWidth);
  let cy = y;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const spaceIndices = [];
    let wordsW = 0;
    for (let j = 0; j < line.length; j++) {
      if (line[j].space) spaceIndices.push(j);
      else wordsW += line[j].w;
    }
    const extraGap =
      justify && !isLast && spaceIndices.length >= 2
        ? (maxWidth - wordsW) / spaceIndices.length
        : null;
    const useJustify = extraGap !== null && extraGap > 1.5 && extraGap < 12;

    let wx = x;
    for (const tok of line) {
      if (tok.space) {
        wx += useJustify ? extraGap : tok.w;
      } else {
        page.drawText(tok.text, { x: wx, y: cy, size, font: tok.font, color: tok.color || BLACK });
        wx += tok.w;
      }
    }
    cy -= lineHeight;
  }
  return cy;
}

function drawBulletItem(page, runs, x, y, maxWidth, size, lineHeight) {
  // Crisp small Word bullet circle
  page.drawCircle({ x: x + 4.5, y: y + size * 0.33, size: 2.1, color: BLACK });
  return drawRichParagraph(page, runs, x + 14, y, maxWidth - 14, size, lineHeight, { justify: true });
}

function drawWrappedCenteredText(page, text, cx, topY, maxWidth, font, size, lineHeight, color = INK) {
  const lines = wrapRuns([{ text, font, color }], size, maxWidth);
  let cy = topY;
  for (const line of lines) {
    const lw = line.reduce((acc, t) => acc + t.w, 0);
    let wx = cx - lw / 2;
    for (const tok of line) {
      if (!tok.space) {
        page.drawText(tok.text, { x: wx, y: cy, size, font: tok.font, color: tok.color || color });
      }
      wx += tok.w;
    }
    cy -= lineHeight;
  }
  return { endY: cy, lineCount: lines.length };
}

// ============================================================================
// VECTOR CONNECTOR & ARROW HELPERS (CRISP WORD SMARTART STYLE)
// ============================================================================
function drawDownArrow(page, x, yTop, yBot, color = LINE_GRAY, thickness = 1.0) {
  page.drawLine({ start: { x, y: yTop }, end: { x, y: yBot + 3.5 }, thickness, color });
  // Crisp filled triangle arrowhead
  const hw = 3.2;
  const ah = 5.0;
  page.drawLine({ start: { x: x - hw, y: yBot + ah }, end: { x, y: yBot }, thickness: 1.1, color });
  page.drawLine({ start: { x: x + hw, y: yBot + ah }, end: { x, y: yBot }, thickness: 1.1, color });
  page.drawLine({ start: { x: x - hw, y: yBot + ah }, end: { x: x + hw, y: yBot + ah }, thickness: 0.9, color });
  // Fill arrowhead cleanly
  for (let t = 0.25; t < 1; t += 0.25) {
    page.drawLine({
      start: { x: x - hw * t, y: yBot + ah * t },
      end: { x: x + hw * t, y: yBot + ah * t },
      thickness: 1.1,
      color,
    });
  }
}

function drawSplitConnector(page, xTop, yTop, yMid, targets, color = LINE_GRAY, thickness = 1.0) {
  // Vertical stem down from parent
  page.drawLine({ start: { x: xTop, y: yTop }, end: { x: xTop, y: yMid }, thickness, color });
  // Horizontal crossbar spanning all children
  const minX = Math.min(...targets.map((t) => t.x));
  const maxX = Math.max(...targets.map((t) => t.x));
  page.drawLine({ start: { x: minX, y: yMid }, end: { x: maxX, y: yMid }, thickness, color });
  // Downward arrow into each child box
  for (const t of targets) {
    drawDownArrow(page, t.x, yMid, t.y, color, thickness);
  }
}

function drawCard(page, { x, y, w, h, hdrH, hdrColor, bodyBg, borderColor, titleLines, subtitle, bodyText, fBold, fReg, fItalic, titleSize = 7.8, bodySize = 7.3, bodyLH = 10.2 }) {
  // Body box
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    color: bodyBg,
    borderColor,
    borderWidth: 1.0,
  });
  // Header strip
  const hdrY = y + h - hdrH;
  page.drawRectangle({
    x,
    y: hdrY,
    width: w,
    height: hdrH,
    color: hdrColor,
    borderColor,
    borderWidth: 1.0,
  });

  // Centered header title (1 or 2 lines)
  const cx = x + w / 2;
  const lineStep = titleSize + 2.2;
  const totalTitleH = titleLines.length * titleSize + (titleLines.length - 1) * 2.2;
  let ty = hdrY + (hdrH + totalTitleH) / 2 - titleSize + 1.2;
  if (subtitle) ty += 4.2;

  for (const tl of titleLines) {
    const tw = fBold.widthOfTextAtSize(tl, titleSize);
    page.drawText(tl, { x: cx - tw / 2, y: ty, size: titleSize, font: fBold, color: WHITE });
    ty -= lineStep;
  }
  if (subtitle) {
    const subSz = 6.4;
    const sw = fItalic.widthOfTextAtSize(subtitle, subSz);
    page.drawText(subtitle, { x: cx - sw / 2, y: ty + 1.6, size: subSz, font: fItalic, color: WHITE });
  }

  // Body text vertically centered inside body region
  const bodyH = h - hdrH;
  const padX = 7.5;
  const lines = wrapRuns([{ text: bodyText, font: fReg, color: BLACK }], bodySize, w - padX * 2);
  const blockH = lines.length * bodyLH - (bodyLH - bodySize);
  let by = y + (bodyH + blockH) / 2 - bodySize + 1.0;

  for (const line of lines) {
    const lw = line.reduce((acc, t) => acc + t.w, 0);
    let wx = cx - lw / 2;
    for (const tok of line) {
      if (!tok.space) {
        page.drawText(tok.text, { x: wx, y: by, size: bodySize, font: tok.font, color: BLACK });
      }
      wx += tok.w;
    }
    by -= bodyLH;
  }
}

// ============================================================================
// PAGE 13 (Soutenance) / PAGE 15 (Complet) — DÉFINITION, RÔLE & TYPES (NF EN 13306)
// ============================================================================
function redrawMaintenanceTheoryPage1(page, fonts, footerNum) {
  const { fReg, fBold, fItalic, fBoldItalic } = fonts;
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 88;
  const TEXT_W = width - LEFT * 2; // 419 pt

  // Section Title (matching report's exact Orange Bold style)
  page.drawText('II. GÉNÉRALITÉS SUR LA MAINTENANCE', {
    x: LEFT,
    y: 746,
    size: 13.5,
    font: fBold,
    color: ORANGE,
  });

  let y = 718;

  // 1. Définition
  page.drawText('1. Définition (Norme NF EN 13306)', { x: LEFT, y, size: 10.5, font: fBold, color: BLACK });
  y -= 15.5;

  y = drawRichParagraph(
    page,
    [
      { text: 'Selon la norme européenne ', font: fReg },
      { text: 'NF EN 13306 (X 60-319)', font: fBold },
      { text: ' relative à la terminologie de la maintenance, celle-ci se définit comme ', font: fReg },
      {
        text: '« l’ensemble de toutes les actions techniques, administratives et de management durant le cycle de vie d’un bien, destinées à le maintenir ou à le rétablir dans un état dans lequel il peut accomplir la fonction requise ».',
        font: fItalic,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.6,
    13.6
  );

  y -= 8;

  // 2. Rôle de la maintenance
  page.drawText('2. Rôle de la maintenance', { x: LEFT, y, size: 10.5, font: fBold, color: BLACK });
  y -= 15.5;

  y = drawRichParagraph(
    page,
    [
      {
        text: 'La maintenance a pour rôle principal de prévenir les dysfonctionnements (mécaniques, électriques, électrotechniques…) susceptibles d’affecter la continuité de service et la cadence de production de l’entreprise. Indispensable à la productivité, elle permet de préserver les capacités opérationnelles des équipements, de prolonger la durée de vie des moyens de production, de renforcer la sécurité des intervenants et de maîtriser les coûts d’exploitation.',
        font: fReg,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.6,
    13.6
  );

  y -= 4;
  y = drawRichParagraph(
    page,
    [
      {
        text: 'Les interventions peuvent être simples ou complexes et varient selon la nature de l’équipement, allant d’un contrôle ou d’un entretien courant jusqu’au remplacement complet d’un sous-ensemble. À l’inverse, une mauvaise politique de maintenance entraîne des conséquences néfastes pour le système de production et pour l’entreprise :',
        font: fReg,
      },
    ],
    LEFT,
    y,
    TEXT_W,
    9.6,
    13.6
  );

  y -= 3;
  const bullets = [
    'L’immobilisation de la chaîne de production (arrêts imprévus et temps de dépannage pénalisants) ;',
    'La baisse de performance et de fiabilité des installations ;',
    'Le coût excessif des opérations de dépannage et de remplacement en urgence ;',
    'La dégradation de l’image de l’entreprise due au non-respect des délais de livraison.',
  ];
  for (const b of bullets) {
    y = drawBulletItem(page, [{ text: b, font: fReg }], LEFT + 6, y, TEXT_W - 6, 9.4, 13.0);
    y -= 1.5;
  }

  y -= 8;

  // 3. LES TYPES DE MAINTENANCE
  page.drawText('3. Les types de maintenance (selon la norme NF EN 13306)', { x: LEFT, y, size: 10.5, font: fBold, color: BLACK });
  y -= 15;

  y = drawRichParagraph(
    page,
    [
      { text: 'La norme ', font: fReg },
      { text: 'NF EN 13306', font: fBold },
      { text: ' distingue deux (02) grands types de maintenance :', font: fReg },
    ],
    LEFT,
    y,
    TEXT_W,
    9.6,
    13.5
  );

  y -= 4;
  page.drawText('– La maintenance préventive', { x: LEFT, y, size: 9.8, font: fBold, color: BLACK });
  y -= 14;

  y = drawRichParagraph(
    page,
    [
      { text: 'Selon la norme ', font: fReg },
      { text: 'NF EN 13306', font: fBold },
      { text: ', il s’agit d’une ', font: fReg },
      {
        text: '« maintenance exécutée à des intervalles prédéterminés ou selon des critères prescrits et destinée à réduire la probabilité de défaillance ou la dégradation du fonctionnement d’un bien ».',
        font: fItalic,
      },
      { text: ' Elle se décline en trois formes normalisées :', font: fReg },
    ],
    LEFT,
    y,
    TEXT_W,
    9.5,
    13.3
  );

  y -= 3;
  y = drawBulletItem(
    page,
    [
      { text: 'La maintenance systématique : ', font: fBold },
      {
        text: 'maintenance préventive exécutée à des intervalles de temps préétablis ou selon un nombre défini d’unités d’usage, mais sans contrôle préalable de l’état du bien.',
        font: fReg,
      },
    ],
    LEFT + 6,
    y,
    TEXT_W - 6,
    9.3,
    12.9
  );
  y -= 1.5;
  y = drawBulletItem(
    page,
    [
      { text: 'La maintenance conditionnelle : ', font: fBold },
      {
        text: 'maintenance préventive basée sur une surveillance du fonctionnement du bien et/ou des paramètres significatifs de ce fonctionnement, intégrant les actions qui en découlent.',
        font: fReg,
      },
    ],
    LEFT + 6,
    y,
    TEXT_W - 6,
    9.3,
    12.9
  );
  y -= 1.5;
  y = drawBulletItem(
    page,
    [
      { text: 'La maintenance prévisionnelle : ', font: fBold },
      {
        text: 'maintenance conditionnelle exécutée en suivant les prévisions extrapolées de l’analyse et de l’évaluation de paramètres significatifs de la dégradation du bien.',
        font: fReg,
      },
    ],
    LEFT + 6,
    y,
    TEXT_W - 6,
    9.3,
    12.9
  );

  y -= 6;
  page.drawText('– La maintenance corrective', { x: LEFT, y, size: 9.8, font: fBold, color: BLACK });
  y -= 14;

  y = drawRichParagraph(
    page,
    [
      { text: 'Selon la norme ', font: fReg },
      { text: 'NF EN 13306', font: fBold },
      { text: ', c’est une ', font: fReg },
      {
        text: '« maintenance exécutée après détection d’une panne et destinée à remettre un bien dans un état dans lequel il peut accomplir une fonction requise ».',
        font: fItalic,
      },
      { text: ' Elle peut être ', font: fReg },
      { text: 'immédiate (d’urgence)', font: fBold },
      { text: ' — exécutée sans délai afin d’éviter des conséquences inacceptables — ou ', font: fReg },
      { text: 'différée', font: fBold },
      { text: ' — retardée conformément à des règles de maintenance données.', font: fReg },
    ],
    LEFT,
    y,
    TEXT_W,
    9.5,
    13.3
  );

  // Centered Word footer page number
  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

// ============================================================================
// PAGE 14 (Soutenance) / PAGE 16 (Complet) — ACTIONS CORRECTIVES + ORGANIGRAMME WORD NF EN 13306
// ============================================================================
function redrawMaintenanceTheoryPage2(page, fonts, footerNum) {
  const { fReg, fBold, fItalic } = fonts;
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  const LEFT = 88;
  const TEXT_W = width - LEFT * 2; // 419 pt
  const CX = width / 2;

  let y = 748;

  // Brief standardized continuation of corrective physical actions (NF EN 13306 + FD X 60-000)
  y = drawRichParagraph(
    page,
    [
      {
        text: 'Dans sa mise en œuvre, la norme ',
        font: fReg,
      },
      { text: 'NF EN 13306', font: fBold },
      {
        text: ' distingue deux actions physiques de maintenance corrective (respectivement qualifiées de maintenance ',
        font: fReg,
      },
      { text: 'palliative', font: fItalic },
      { text: ' et ', font: fReg },
      { text: 'curative', font: fItalic },
      { text: ' dans le fascicule AFNOR ', font: fReg },
      { text: 'FD X 60-000', font: fBold },
      { text: ') :', font: fReg },
    ],
    LEFT,
    y,
    TEXT_W,
    9.7,
    14.2
  );

  y -= 4;
  y = drawBulletItem(
    page,
    [
      { text: 'Le dépannage (caractère palliatif) : ', font: fBold },
      {
        text: 'action physique exécutée pour permettre à un bien en panne d’accomplir sa fonction requise pendant une durée limitée jusqu’à ce que la réparation soit exécutée.',
        font: fReg,
      },
    ],
    LEFT + 6,
    y,
    TEXT_W - 6,
    9.5,
    13.6
  );

  y -= 2;
  y = drawBulletItem(
    page,
    [
      { text: 'La réparation (caractère curatif) : ', font: fBold },
      {
        text: 'action physique exécutée pour rétablir la fonction requise d’un bien en panne de manière définitive (incluant, si besoin, la localisation de la panne et les essais de fonctionnement).',
        font: fReg,
      },
    ],
    LEFT + 6,
    y,
    TEXT_W - 6,
    9.5,
    13.6
  );

  y -= 18;

  // Heading 4. Schéma récapitulatif des types de maintenance
  page.drawText('4. Schéma récapitulatif des types de maintenance (Norme NF EN 13306)', {
    x: LEFT,
    y,
    size: 10.6,
    font: fBold,
    color: BLACK,
  });

  // =========================================================================
  // CRISP VECTOR MICROSOFT WORD ORGANIGRAMME (100% NF EN 13306 / FD X 60-000)
  // =========================================================================
  const diagL = 42;
  const diagR = width - 42; // 553 pt
  const diagW = diagR - diagL; // 511 pt
  const gapMid = 15;
  const colHalfW = (diagW - gapMid) / 2; // 248 pt each half

  const leftHalfX = diagL;
  const rightHalfX = diagL + colHalfW + gapMid;
  const leftHalfCx = leftHalfX + colHalfW / 2;
  const rightHalfCx = rightHalfX + colHalfW / 2;

  // --- LEVEL 1: ROOT NODE "MAINTENANCE" ---
  const rootW = 240;
  const rootH = 38;
  const rootY = y - 54;
  page.drawRectangle({
    x: CX - rootW / 2,
    y: rootY,
    width: rootW,
    height: rootH,
    color: NAVY,
    borderColor: BLACK,
    borderWidth: 0.9,
  });

  const rTitle = 'MAINTENANCE';
  const rTW = fBold.widthOfTextAtSize(rTitle, 10.5);
  page.drawText(rTitle, { x: CX - rTW / 2, y: rootY + 21, size: 10.5, font: fBold, color: WHITE });
  const rSub = 'Norme européenne NF EN 13306 (X 60-319)';
  const rSW = fItalic.widthOfTextAtSize(rSub, 7.2);
  page.drawText(rSub, { x: CX - rSW / 2, y: rootY + 8.0, size: 7.2, font: fItalic, color: WHITE });

  // --- LEVEL 2: PREVENTIVE vs CORRECTIVE ---
  const l2H = 98;
  const l2Y = rootY - 26 - l2H;
  const l2Top = l2Y + l2H;

  // Connector Level 1 -> Level 2 (pure crisp BLACK)
  drawSplitConnector(page, CX, rootY, rootY - 13, [
    { x: leftHalfCx, y: l2Top },
    { x: rightHalfCx, y: l2Top },
  ], BLACK, 1.1);

  drawCard(page, {
    x: leftHalfX,
    y: l2Y,
    w: colHalfW,
    h: l2H,
    hdrH: 26,
    hdrColor: PREV_BLUE,
    bodyBg: PREV_BG,
    borderColor: PREV_BLUE,
    titleLines: ['MAINTENANCE PRÉVENTIVE'],
    subtitle: 'Exécutée avant défaillance',
    bodyText:
      '« Maintenance exécutée à des intervalles prédéterminés ou selon des critères prescrits et destinée à réduire la probabilité de défaillance ou la dégradation du fonctionnement d’un bien. »',
    fBold,
    fReg,
    fItalic,
    titleSize: 8.3,
    bodySize: 7.5,
    bodyLH: 10.6,
  });

  drawCard(page, {
    x: rightHalfX,
    y: l2Y,
    w: colHalfW,
    h: l2H,
    hdrH: 26,
    hdrColor: CORR_TEAL,
    bodyBg: CORR_BG,
    borderColor: CORR_TEAL,
    titleLines: ['MAINTENANCE CORRECTIVE'],
    subtitle: 'Exécutée après détection d’une panne',
    bodyText:
      '« Maintenance exécutée après détection d’une panne et destinée à remettre un bien dans un état dans lequel il peut accomplir une fonction requise. »',
    fBold,
    fReg,
    fItalic,
    titleSize: 8.3,
    bodySize: 7.5,
    bodyLH: 10.6,
  });

  // --- LEVEL 3 & 4 ---
  const subGap = 8;
  const subW = (colHalfW - subGap) / 2; // 120 pt each sub-box

  const lSub1X = leftHalfX;
  const lSub2X = leftHalfX + subW + subGap;
  const lSub1Cx = lSub1X + subW / 2;
  const lSub2Cx = lSub2X + subW / 2;

  const l3Top = l2Y - 24;
  drawSplitConnector(page, leftHalfCx, l2Y, l2Y - 12, [
    { x: lSub1Cx, y: l3Top },
    { x: lSub2Cx, y: l3Top },
  ], BLACK, 1.1);

  const condH = 112;
  const condY = l3Top - condH;
  const arrowGap = 22;
  const prevH = 112;
  const prevY = condY - arrowGap - prevH;

  // Draw Left Row 3: SYSTÉMATIQUE & CONDITIONNELLE
  drawCard(page, {
    x: lSub1X,
    y: condY,
    w: subW,
    h: condH,
    hdrH: 25,
    hdrColor: PREV_SUB,
    bodyBg: PREV_SUB_BG,
    borderColor: PREV_SUB,
    titleLines: ['MAINTENANCE', 'SYSTÉMATIQUE'],
    bodyText:
      'Exécutée à des intervalles de temps préétablis ou selon un nombre défini d’unités d’usage, mais sans contrôle préalable de l’état du bien.',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.2,
    bodySize: 7.2,
    bodyLH: 10.2,
  });

  drawCard(page, {
    x: lSub2X,
    y: condY,
    w: subW,
    h: condH,
    hdrH: 25,
    hdrColor: PREV_SUB,
    bodyBg: PREV_SUB_BG,
    borderColor: PREV_SUB,
    titleLines: ['MAINTENANCE', 'CONDITIONNELLE'],
    bodyText:
      'Basée sur une surveillance du fonctionnement du bien et/ou des paramètres significatifs de ce fonctionnement, intégrant les actions qui en découlent.',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.2,
    bodySize: 7.1,
    bodyLH: 10.0,
  });

  // Pure BLACK downward arrow: CONDITIONNELLE -> PRÉVISIONNELLE
  drawDownArrow(page, lSub2Cx, condY, prevY + prevH, BLACK, 1.1);

  drawCard(page, {
    x: lSub2X,
    y: prevY,
    w: subW,
    h: prevH,
    hdrH: 25,
    hdrColor: NAVY,
    bodyBg: PREV_SUB_BG,
    borderColor: NAVY,
    titleLines: ['MAINTENANCE', 'PRÉVISIONNELLE'],
    bodyText:
      'Maintenance conditionnelle exécutée en suivant les prévisions extrapolées de l’analyse et de l’évaluation de paramètres significatifs de la dégradation du bien.',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.2,
    bodySize: 7.0,
    bodyLH: 9.8,
  });

  // --- RIGHT HALF: CORRECTIVE SUB-LEVELS ---
  const rSub1X = rightHalfX;
  const rSub2X = rightHalfX + subW + subGap;
  const rSub1Cx = rSub1X + subW / 2;
  const rSub2Cx = rSub2X + subW / 2;

  drawSplitConnector(page, rightHalfCx, l2Y, l2Y - 12, [
    { x: rSub1Cx, y: l3Top },
    { x: rSub2Cx, y: l3Top },
  ], BLACK, 1.1);

  // Row 3 Right: Timing classification per NF EN 13306 (Immédiate vs Différée)
  drawCard(page, {
    x: rSub1X,
    y: condY,
    w: subW,
    h: condH,
    hdrH: 25,
    hdrColor: CORR_SUB,
    bodyBg: CORR_SUB_BG,
    borderColor: CORR_SUB,
    titleLines: ['CORRECTIVE IMMÉDIATE', '(D’URGENCE)'],
    bodyText:
      'Maintenance corrective exécutée sans délai après détection d’une panne afin d’éviter des conséquences inacceptables.',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.0,
    bodySize: 7.2,
    bodyLH: 10.2,
  });

  drawCard(page, {
    x: rSub2X,
    y: condY,
    w: subW,
    h: condH,
    hdrH: 25,
    hdrColor: CORR_SUB,
    bodyBg: CORR_SUB_BG,
    borderColor: CORR_SUB,
    titleLines: ['CORRECTIVE', 'DIFFÉRÉE'],
    bodyText:
      'Maintenance corrective qui n’est pas exécutée immédiatement après détection d’une panne, mais est retardée en accord avec des règles de maintenance données.',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.1,
    bodySize: 7.1,
    bodyLH: 10.0,
  });

  // Pure BLACK orthogonal connectors down to Row 4 Right (Dépannage & Réparation) — clean classic Word style!
  const bridgeY = condY - arrowGap / 2;
  page.drawLine({ start: { x: rSub1Cx, y: condY }, end: { x: rSub1Cx, y: bridgeY }, thickness: 1.1, color: BLACK });
  page.drawLine({ start: { x: rSub2Cx, y: condY }, end: { x: rSub2Cx, y: bridgeY }, thickness: 1.1, color: BLACK });
  page.drawLine({ start: { x: rSub1Cx, y: bridgeY }, end: { x: rSub2Cx, y: bridgeY }, thickness: 1.1, color: BLACK });
  drawDownArrow(page, rSub1Cx, bridgeY, prevY + prevH, BLACK, 1.1);
  drawDownArrow(page, rSub2Cx, bridgeY, prevY + prevH, BLACK, 1.1);

  drawCard(page, {
    x: rSub1X,
    y: prevY,
    w: subW,
    h: prevH,
    hdrH: 25,
    hdrColor: CORR_TEAL,
    bodyBg: CORR_SUB_BG,
    borderColor: CORR_TEAL,
    titleLines: ['DÉPANNAGE', '(Caractère palliatif)'],
    bodyText:
      'Action physique exécutée pour permettre à un bien en panne d’accomplir sa fonction requise pendant une durée limitée jusqu’à ce que la réparation soit exécutée.',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.1,
    bodySize: 7.0,
    bodyLH: 9.8,
  });

  drawCard(page, {
    x: rSub2X,
    y: prevY,
    w: subW,
    h: prevH,
    hdrH: 25,
    hdrColor: CORR_TEAL,
    bodyBg: CORR_SUB_BG,
    borderColor: CORR_TEAL,
    titleLines: ['RÉPARATION', '(Caractère curatif)'],
    bodyText:
      'Action physique exécutée pour rétablir la fonction requise d’un bien en panne de façon définitive (incluant la localisation de panne et les essais).',
    fBold,
    fReg,
    fItalic,
    titleSize: 7.1,
    bodySize: 7.0,
    bodyLH: 9.8,
  });

  // Pure crisp BLACK academic source line directly beneath the diagram (authentic Word style)
  const srcText = 'Source : Norme européenne NF EN 13306 (X 60-319) et fascicule AFNOR FD X 60-000.';
  const srcW = fItalic.widthOfTextAtSize(srcText, 8.2);
  page.drawText(srcText, { x: CX - srcW / 2, y: prevY - 18, size: 8.2, font: fItalic, color: BLACK });

  // Centered Word footer page number
  const s = String(footerNum);
  const fw = fReg.widthOfTextAtSize(s, 9.5);
  page.drawText(s, { x: (width - fw) / 2, y: 52, size: 9.5, font: fReg, color: BLACK });
}

async function patchPdf(pdfPath, pdfPage1, footer1, pdfPage2, footer2) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  doc.registerFontkit(fontkit);
  const fonts = {
    fReg: await doc.embedFont(fs.readFileSync(FONT_REGULAR)),
    fBold: await doc.embedFont(fs.readFileSync(FONT_BOLD)),
    fItalic: await doc.embedFont(fs.readFileSync(FONT_ITALIC)),
    fBoldItalic: await doc.embedFont(fs.readFileSync(FONT_BOLD_ITALIC)),
  };

  redrawMaintenanceTheoryPage1(doc.getPage(pdfPage1 - 1), fonts, footer1);
  redrawMaintenanceTheoryPage2(doc.getPage(pdfPage2 - 1), fonts, footer2);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated Maintenance Theory & NF EN 13306 Organigramme in ${path.basename(pdfPath)} (PDF pp.${pdfPage1}-${pdfPage2}, footers ${footer1}-${footer2})`
  );
}

async function main() {
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'),
    14,
    13,
    15,
    14
  );
  await patchPdf(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'),
    16,
    15,
    17,
    16
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
