#!/usr/bin/env python3
"""Builds a table of contents (chapters) for a PDF rulebook for the /books viewer.

Usage:
    pip install pymupdf
    python3 scripts/make-toc.py data/books/srd.pdf

Saves the result next to the PDF as srd.toc.json. The viewer works without it too,
only the chapter dropdown stays empty.
"""
import json
import pathlib
import sys

try:
    import pymupdf as fitz
except ImportError:
    sys.exit("PyMuPDF is missing: pip install pymupdf")

if len(sys.argv) != 2:
    sys.exit(__doc__)

pdf = pathlib.Path(sys.argv[1])
doc = fitz.open(pdf)
toc = [{"l": level, "t": title.strip(), "p": page} for level, title, page in doc.get_toc() if page > 0]
out = pdf.with_suffix(".toc.json")
out.write_text(json.dumps({"pages": doc.page_count, "toc": toc}, ensure_ascii=False), encoding="utf-8")
print(f"{out}: {len(toc)} entries, {doc.page_count} pages")
if not toc:
    print("The PDF has no bookmarks (outline) – the chapter list will be empty, the viewer still works.")
