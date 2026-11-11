import sys, os
from openpyxl import load_workbook

path = sys.argv[1]
outdir = sys.argv[2]
os.makedirs(outdir, exist_ok=True)
wb = load_workbook(path)
seen = 0
for sheet in wb.sheetnames:
    ws = wb[sheet]
    for i, img in enumerate(ws._images):
        try:
            data = img._data()
            ext = "png"
            if data[:2] == b"\xff\xd8": ext = "jpg"
            elif data[:4] == b"GIF8": ext = "gif"
            fn = os.path.join(outdir, f"{sheet.replace(' ','_').replace('(','').replace(')','')}_img{i+1}.{ext}")
            with open(fn, "wb") as f:
                f.write(data)
            print(fn, len(data))
            seen += 1
        except Exception as e:
            print("ERROR", sheet, i, e)
print("TOTAL", seen)
