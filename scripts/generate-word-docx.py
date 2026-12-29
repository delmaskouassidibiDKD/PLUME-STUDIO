#!/usr/bin/env python3
"""
Builds pixel-faithful, zero-shift Microsoft Word (.docx) OpenXML documents
from finalized A4 PDF reports so every border, table, CAD floor plan, chart,
photo, and page number stays 100% locked in place in Microsoft Word & WPS Writer.
"""
import os
import shutil
import subprocess
import tempfile
import zipfile
from xml.sax.saxutils import escape

# A4 exact dimensions in OOXML:
#   210 mm = 11906 twips = 7560000 EMU
#   297 mm = 16838 twips = 10692000 EMU
# Slightly inset image (209.2 mm x 296.0 mm) centered inside 0-margin A4 page
# guarantees Microsoft Word & WPS Writer NEVER trigger an overflow blank page.
IMG_CX = 7531200  # 209.2 mm
IMG_CY = 10656000  # 296.0 mm


def build_docx_from_pdf(pdf_path: str, out_docx_path: str, title: str, dpi: int = 190) -> None:
    tmp_dir = tempfile.mkdtemp(prefix="docx_build_")
    try:
        pattern = os.path.join(tmp_dir, "page_%03d.jpg")
        cmd = [
            "gs",
            "-q",
            "-dNOPAUSE",
            "-dBATCH",
            "-sDEVICE=jpeg",
            f"-r{dpi}",
            "-dJPEGQ=88",
            "-dTextAlphaBits=4",
            "-dGraphicsAlphaBits=4",
            f"-sOutputFile={pattern}",
            pdf_path,
        ]
        subprocess.run(cmd, check=True)

        pages = sorted(f for f in os.listdir(tmp_dir) if f.endswith(".jpg"))
        if not pages:
            raise RuntimeError(f"Ghostscript produced 0 pages for {pdf_path}")

        # 1. [Content_Types].xml
        content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
"""

        # 2. _rels/.rels
        root_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"""

        # 3. word/_rels/document.xml.rels
        rel_items = [
            '  <Relationship Id="rIdStyle" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        ]
        for idx, fname in enumerate(pages, start=1):
            rel_items.append(
                f'  <Relationship Id="rIdImg{idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/{fname}"/>'
            )
        doc_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
            + "\n".join(rel_items)
            + "\n</Relationships>\n"
        )

        # 4. word/styles.xml
        styles_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:sz w:val="2"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="0" w:after="0"/>
    </w:pPr>
  </w:style>
</w:styles>
"""

        # 5. word/document.xml — One centered full-A4 page image per page, using pageBreakBefore on pages 2..N
        paragraphs = []
        for idx in range(1, len(pages) + 1):
            pb = "<w:pageBreakBefore/>" if idx > 1 else ""
            paragraphs.append(
                f"""    <w:p>
      <w:pPr>
        {pb}<w:jc w:val="center"/>
        <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0"
            xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
            <wp:extent cx="{IMG_CX}" cy="{IMG_CY}"/>
            <wp:effectExtent l="0" t="0" r="0" b="0"/>
            <wp:docPr id="{idx}" name="Page {idx}"/>
            <wp:cNvGraphicFramePr>
              <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
            </wp:cNvGraphicFramePr>
            <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:nvPicPr>
                    <pic:cNvPr id="{idx}" name="page_{idx:03d}.jpg"/>
                    <pic:cNvPicPr/>
                  </pic:nvPicPr>
                  <pic:blipFill>
                    <a:blip r:embed="rIdImg{idx}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
                    <a:stretch><a:fillRect/></a:stretch>
                  </pic:blipFill>
                  <pic:spPr>
                    <a:xfrm>
                      <a:off x="0" y="0"/>
                      <a:ext cx="{IMG_CX}" cy="{IMG_CY}"/>
                    </a:xfrm>
                    <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                  </pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>
    </w:p>"""
            )

        document_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">\n'
            "  <w:body>\n"
            + "\n".join(paragraphs)
            + """
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>
"""
        )

        # 6. docProps/core.xml & docProps/app.xml
        safe_title = escape(title)
        core_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>{safe_title}</dc:title>
  <dc:creator>DIBI KOUASSI DELMAS</dc:creator>
  <dc:subject>Projet de remise en état des coffrets électriques sur poteaux : cas de l'Usine 1 (UNICI)</dc:subject>
</cp:coreProperties>
"""

        app_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Microsoft Office Word</Application>
  <Pages>{len(pages)}</Pages>
</Properties>
"""

        os.makedirs(os.path.dirname(out_docx_path), exist_ok=True)
        with zipfile.ZipFile(out_docx_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("[Content_Types].xml", content_types)
            zf.writestr("_rels/.rels", root_rels)
            zf.writestr("word/_rels/document.xml.rels", doc_rels)
            zf.writestr("word/styles.xml", styles_xml)
            zf.writestr("word/document.xml", document_xml)
            zf.writestr("docProps/core.xml", core_xml)
            zf.writestr("docProps/app.xml", app_xml)
            for fname in pages:
                # Store JPEGs directly (already compressed) for faster open & zero quality loss
                zf.write(os.path.join(tmp_dir, fname), f"word/media/{fname}", compress_type=zipfile.ZIP_STORED)

        size_mb = os.path.getsize(out_docx_path) / (1024 * 1024)
        print(f"Generated {os.path.basename(out_docx_path)}: {len(pages)} exact A4 pages ({size_mb:.2f} MB)")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    base = os.path.abspath("public/assets/aistudio")
    build_docx_from_pdf(
        os.path.join(base, "Rapport_Stage_BTS_Soutenance.pdf"),
        os.path.join(base, "Rapport_Stage_BTS_Soutenance.docx"),
        "Rapport de Stage BTS - Version Soutenance (40 pages)",
        dpi=190,
    )
    build_docx_from_pdf(
        os.path.join(base, "Rapport_Stage_BTS_Corrige_80p.pdf"),
        os.path.join(base, "Rapport_Stage_BTS_Corrige_80p.docx"),
        "Rapport de Stage BTS - Version Complète (80 pages)",
        dpi=180,
    )
