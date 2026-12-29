import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';

// Exact same classic sober Word academic double-line page border as the 40-page Soutenance PDF
const BORDER_OUTER_COLOR = rgb(34 / 255, 34 / 255, 34 / 255);
const BORDER_INNER_COLOR = rgb(92 / 255, 92 / 255, 92 / 255);

// Excluded 1-based PDF page numbers in 80-page Corrige PDF:
//   1  = Cover page (already framed)
//   7  = Première Partie divider (already framed)
//   14 = Deuxième Partie divider (already framed)
//   19 = Figure 1: Plan d'implantation (CAD drawing with its own frame)
//   57 = Troisième Partie divider (already framed)
const EXCLUDED_PAGES = new Set([1, 7, 14, 19, 57]);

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

async function main() {
  const pdfPath = path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf');
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);

  const pageCount = doc.getPageCount();
  if (pageCount !== 80) {
    throw new Error(`Expected 80-page Corrige PDF, found ${pageCount}`);
  }

  let framedCount = 0;
  for (let pNum = 1; pNum <= pageCount; pNum++) {
    if (EXCLUDED_PAGES.has(pNum)) continue;
    drawAcademicPageBorder(doc.getPage(pNum - 1));
    framedCount++;
  }

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(
    `Added sober Word double-line page borders to ${framedCount}/${pageCount} pages of Rapport_Stage_BTS_Corrige_80p.pdf (excluded pp. ${[...EXCLUDED_PAGES].join(', ')})!`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
