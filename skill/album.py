#!/usr/bin/env python3
"""Собрать листы проекта в один PDF с закладками и архив DXF.
python album.py папка_out "Имя альбома"      порядок листов берётся из out/list.txt
Нужен pymupdf или pypdf (pip install pymupdf)."""
import os, sys, zipfile

out, name = sys.argv[1], sys.argv[2]
sheets = [s for s in open(os.path.join(out, 'list.txt'), encoding='utf8').read().split('\n') if s]
pdf = name + ' Альбом чертежей.pdf'
files = [os.path.join(out, s + '.pdf') for s in sheets]
try:
    import pymupdf
    doc = pymupdf.open()
    for f in files:
        doc.insert_pdf(pymupdf.open(f))
    n = len(doc)
    doc.set_toc([[1, s, i + 1] for i, s in enumerate(sheets)])
    doc.save(pdf, garbage=4, deflate=True)
except ImportError:
    from pypdf import PdfReader, PdfWriter
    w = PdfWriter()
    for s, f in zip(sheets, files):
        for p in PdfReader(f).pages:
            w.add_page(p)
        w.add_outline_item(s, len(w.pages) - 1)
    n = len(w.pages)
    w.write(pdf)
if n != len(sheets):
    sys.exit(f'Листов {len(sheets)}, а страниц {n}')
with zipfile.ZipFile(name + ' DXF.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for i, s in enumerate(sheets, 1):
        z.write(os.path.join(out, s + '.dxf'), f'{i:02d} {s}.dxf')
print(f'{pdf}: {n} листов')
