import sys
from openpyxl import load_workbook

path = sys.argv[1]
sheet = sys.argv[2] if len(sys.argv) > 2 else None
maxrows = int(sys.argv[3]) if len(sys.argv) > 3 else 80

wbf = load_workbook(path, data_only=False)
wbv = load_workbook(path, data_only=True)

if sheet is None:
    sheet = wbf.sheetnames[0]

wsf = wbf[sheet]
wsv = wbv[sheet]

print("HOJA:", sheet, "| dim:", wsf.dimensions)
print()
for row in wsf.iter_rows(min_row=1, max_row=min(maxrows, wsf.max_row), min_col=1, max_col=wsf.max_column):
    for cell in row:
        if cell.value is not None:
            v = cell.value
            vv = wsv[cell.coordinate].value
            fill = cell.fill.fgColor.rgb if cell.fill and cell.fill.fill_type == 'solid' else None
            font = cell.font
            border = cell.border
            borders = "".join(k[0].upper() for k in ["left","right","top","bottom"] if getattr(border, k).style)
            extra = []
            if fill: extra.append(f"fill={fill}")
            if font.bold: extra.append("bold")
            if font.size and font.size != 11: extra.append(f"sz={font.size}")
            if font.name and font.name != "Calibri": extra.append(f"font={font.name}")
            if font.color and font.color.rgb and font.color.rgb not in ("FF000000",): extra.append(f"color={font.color.rgb}")
            if borders: extra.append(f"borde={borders}")
            if cell.number_format and cell.number_format != "General": extra.append(f"fmt={cell.number_format}")
            if cell.alignment and cell.alignment.horizontal: extra.append(f"align={cell.alignment.horizontal}")
            if cell.alignment and cell.alignment.wrap_text: extra.append("wrap")
            if isinstance(v, str) and v.startswith("=") and vv is not None:
                extra.append(f"valor={vv!r}")
            print(f"  {cell.coordinate}: {v!r}" + ("  [" + ", ".join(extra) + "]" if extra else ""))

print("\n--- ANCHOS DE COLUMNA ---")
for col, dim in wsf.column_dimensions.items():
    if dim.width:
        print(f"  {col}: {dim.width}")
print("\n--- ALTOS DE FILA ---")
for r, dim in wsf.row_dimensions.items():
    if dim.height:
        print(f"  fila {r}: {dim.height}")
