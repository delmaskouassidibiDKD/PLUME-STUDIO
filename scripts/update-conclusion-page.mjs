import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const ORANGE = rgb(235 / 255, 132 / 255, 52 / 255);

const PARAGRAPHS = [
  'Au terme de notre étude, nous avons pu répondre à la problématique posée en montrant que le projet de remise en état des coffrets électriques sur poteaux a nécessité avant tout un diagnostic rigoureux, qui a permis d’identifier les différentes anomalies et de définir les interventions prioritaires. Ainsi, l’inspection des 22 coffrets électriques de l’Usine 1 d’UNICI a permis de relever 102 anomalies. À partir de ces constats, nous avons proposé des solutions techniques adaptées, hiérarchisées suivant la méthode de Pareto, ainsi qu’un devis estimatif et un programme de maintenance préventive. Ces propositions ont été élaborées afin d’améliorer la sécurité des installations, de renforcer leur fiabilité et d’assurer la continuité de service.',
  'Durant notre stage au sein de l’entreprise UNIVERSELLE INDUSTRIES, nous avons particulièrement apprécié l’accueil et l’accompagnement du personnel du service maintenance. Cette expérience nous a permis de découvrir davantage les réalités du milieu industriel, de développer notre esprit d’observation et de mettre en pratique les connaissances théoriques acquises au cours de notre formation en électrotechnique. Nous avons également pris conscience de l’importance de la rigueur, du respect des consignes de sécurité et du travail en équipe dans l’exercice de notre futur métier.',
  'En guise d’ouverture, l’ensemble de cette étude technique, assortie de ses solutions correctives, de son devis estimatif et de son programme de maintenance préventive, est soumis à l’entreprise UNIVERSELLE INDUSTRIES en vue de sa validation et de sa mise en œuvre progressive. Lors du déploiement de ces actions, des mesures électriques détaillées, des essais de fonctionnement et un suivi périodique des équipements permettront d’en vérifier l’efficacité et d’améliorer durablement la sécurité ainsi que la disponibilité des installations électriques de l’Usine 1.',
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

function drawJustifiedParagraph(page, text, x, y, maxWidth, font, size, lineHeight) {
  const lines = wrapLines(text, font, size, maxWidth);
  let cy = y;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const words = line.split(' ');
    if (!isLast && words.length > 2) {
      const wordsW = words.reduce((a, w) => a + font.widthOfTextAtSize(w, size), 0);
      const gap = (maxWidth - wordsW) / (words.length - 1);
      if (gap > 0 && gap < 14) {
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

function redrawConclusionPage(page, fReg, fBold, footerNum) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width, height, color: WHITE });

  // Title: centered bold orange "CONCLUSION" matching original Word document
  const title = 'CONCLUSION';
  const titleSize = 15.5;
  const titleW = fBold.widthOfTextAtSize(title, titleSize);
  page.drawText(title, {
    x: (width - titleW) / 2,
    y: 734,
    size: titleSize,
    font: fBold,
    color: ORANGE,
  });

  // Body paragraphs — matching original Word margins (~90 pt left/right, 415 pt text width)
  const LEFT = 90;
  const TEXT_W = width - LEFT * 2;
  let y = 682;

  for (let i = 0; i < PARAGRAPHS.length; i++) {
    y = drawJustifiedParagraph(page, PARAGRAPHS[i], LEFT, y, TEXT_W, fReg, 10.2, 16.2);
    y -= 14;
  }

  // Centered Word footer page number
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

  const page = doc.getPage(pdfPageNum - 1);
  redrawConclusionPage(page, fReg, fBold, footerNum);

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Updated Conclusion in ${path.basename(pdfPath)} (PDF p.${pdfPageNum}, footer ${footerNum})`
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
    77,
    76
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
