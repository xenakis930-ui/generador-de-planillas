import fitz, sys
pdf = sys.argv[1]
doc = fitz.open(pdf)
for i, page in enumerate(doc):
    pix = page.get_pixmap(dpi=150)
    out = pdf.replace(".pdf", f"_pag{i+1}.png")
    pix.save(out)
    print(out, pix.width, pix.height)
