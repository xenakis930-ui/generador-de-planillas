import sys
from openpyxl import load_workbook

path = sys.argv[1]
wb = load_workbook(path, data_only=False)

print("ARCHIVO:", path)
print("HOJAS:", len(wb.sheetnames))
for i, name in enumerate(wb.sheetnames):
    ws = wb[name]
    print(f"\n=== HOJA {i+1}: {name!r} ===")
    print("  dimension:", ws.dimensions, "| max_row:", ws.max_row, "| max_col:", ws.max_column)
    print("  estado:", ws.sheet_state)
    print("  merged:", len(ws.merged_cells.ranges))
    if ws.merged_cells.ranges:
        print("  rangos:", ", ".join(str(r) for r in list(ws.merged_cells.ranges)[:40]))
    print("  imagenes:", len(ws._images))
    for img in ws._images:
        try:
            print("    img ancla:", img.anchor._from.col, img.anchor._from.row, "size:", img.width, img.height)
        except Exception as e:
            print("    img:", e)
    print("  print_area:", ws.print_area, "| orientation:", ws.page_setup.orientation,
          "| paper:", ws.page_setup.paperSize, "| fitToWidth:", ws.page_setup.fitToWidth,
          "| scale:", ws.page_setup.scale)
    print("  freeze:", ws.freeze_panes)
