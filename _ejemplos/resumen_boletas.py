import sys
from openpyxl import load_workbook

path = sys.argv[1]
wb = load_workbook(path, data_only=True)

def val(ws, c):
    v = ws[c].value
    return v if v is not None else ""

print("hoja\tC1_titulo\tF14_dni\tF15_nombre\tF17_pension\tF25_rem\tF26_extra\tF32_desc1\tF33_desc2\tF34_desc3\tF37_essalud\tN40_neto\timgs")
for name in wb.sheetnames:
    ws = wb[name]
    row = [
        name,
        str(val(ws, "C1")).replace("\n", " ")[:40],
        str(val(ws, "F14")),
        str(val(ws, "F15"))[:45],
        str(val(ws, "F17")),
        str(val(ws, "F25")),
        str(val(ws, "F26")),
        str(val(ws, "F32")),
        str(val(ws, "F33")),
        str(val(ws, "F34")),
        str(val(ws, "F37")),
        str(val(ws, "N40")),
        str(len(ws._images)),
    ]
    print("\t".join(row))
