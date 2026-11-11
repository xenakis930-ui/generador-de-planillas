from PIL import Image, ImageDraw
import os

src = r"assets\logo.png"
img = Image.open(src).convert("RGBA")
# canvas with white rounded background
size = 256
canvas = Image.new("RGBA", (size, size), (255, 255, 255, 0))
draw = ImageDraw.Draw(canvas)
draw.rounded_rectangle([4, 4, size-5, size-5], radius=44, fill=(255, 255, 255, 255))
# fit logo inside with margin
max_w, max_h = 200, 220
ratio = min(max_w / img.width, max_h / img.height)
new = img.resize((int(img.width * ratio), int(img.height * ratio)), Image.LANCZOS)
x = (size - new.width) // 2
y = (size - new.height) // 2
canvas.alpha_composite(new, (x, y))
canvas.save(r"assets\icon.ico", sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
canvas.resize((256,256), Image.LANCZOS).save(r"assets\icon.png")
print("icono creado")
