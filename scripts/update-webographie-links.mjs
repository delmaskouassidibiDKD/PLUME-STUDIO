import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { PDFDocument, PDFArray, PDFName } from 'pdf-lib';

async function fixBlueLinks(pdfPath, pdfPageNum) {
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(pdfPageNum - 1);

  const contents = page.node.Contents();
  const refs =
    contents instanceof PDFArray
      ? Array.from({ length: contents.size() }, (_, i) => contents.get(i))
      : [contents];

  let modified = false;
  for (const ref of refs) {
    const stream = doc.context.lookup(ref);
    if (!stream || typeof stream.getContents !== 'function') continue;

    let raw = Buffer.from(stream.getContents());
    let isFlate = false;
    let txt;
    try {
      txt = zlib.inflateSync(raw).toString('latin1');
      isFlate = true;
    } catch {
      txt = raw.toString('latin1');
    }

    if (!/0 0 1 (?:rg|RG)/.test(txt)) continue;

    let updated = txt;
    // 1. Turn pure blue hyperlink text (0 0 1 rg) into pure black (0 0 0 rg)
    updated = updated.replace(/(^|[\r\n])0 0 1 rg(?=[\r\n])/g, '$10 0 0 rg');
    // 2. Turn pure blue stroke color (0 0 1 RG) into pure black (0 0 0 RG)
    updated = updated.replace(/(^|[\r\n])0 0 1 RG(?=[\r\n])/g, '$10 0 0 RG');
    // 3. Remove the two hyperlink underline strokes under the Legrand URL
    //    Soutenance format (scaled by 10): 1230 4291 m / 4818 4291 l / S  and  1394 4135 m / 3681.5 4135 l / S
    updated = updated.replace(/1230 4291 m\r?\n4818 4291 l\r?\nS\r?\n/g, '');
    updated = updated.replace(/1394 4135 m\r?\n3681\.5 4135 l\r?\nS\r?\n/g, '');
    //    Corrige_80p format: 123 412.8 m / 481.8 412.8 l / S  and  139.4 428.4 m / 368.15 428.4 l / S
    updated = updated.replace(/123 412\.8 m[\r\n]+481\.8 412\.8 l[\r\n]+S[\r\n]+/g, '');
    updated = updated.replace(/139\.4 428\.4 m[\r\n]+368\.15 428\.4 l[\r\n]+S[\r\n]+/g, '');

    if (updated !== txt) {
      const buf = Buffer.from(updated, 'latin1');
      const newBytes = isFlate ? zlib.deflateSync(buf) : buf;
      stream.contents = new Uint8Array(newBytes);
      stream.dict.set(PDFName.of('Length'), doc.context.obj(newBytes.length));
      modified = true;
    }
  }

  // Also strip hyperlink annotations on the Bibliographie/Webographie page so no link highlight box appears
  if (page.node.has(PDFName.of('Annots'))) {
    page.node.delete(PDFName.of('Annots'));
    modified = true;
  }

  if (!modified) {
    throw new Error(`No blue link found to update in ${path.basename(pdfPath)} p.${pdfPageNum}`);
  }

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
  console.log(`Converted blue Legrand link to plain black in ${path.basename(pdfPath)} (PDF p.${pdfPageNum})`);
}

async function main() {
  await fixBlueLinks(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf'),
    39
  );
  await fixBlueLinks(
    path.resolve('public/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf'),
    78
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
