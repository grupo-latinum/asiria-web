"""Prepara las fotos de un catálogo para que todas se vean iguales.

Hace lo mismo con cada foto:
  1. La recorta en cuadrado, centrada.
  2. Empareja brillo, contraste y color (tono cálido y apetitoso).
  3. La enfoca un poco.
  4. La guarda como "plato": un círculo con fondo transparente (formato WebP),
     así todas comparten el mismo fondo, el de la tarjeta del catálogo.

Uso:
  python preparar_fotos.py carpeta_de_fotos_originales c/mi-negocio/fotos
  python preparar_fotos.py originales c/mi-tienda/fotos --forma cuadrado

Requiere Pillow (pip install pillow).
"""
import argparse
import pathlib
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps, ImageStat

EXT = {'.jpg', '.jpeg', '.png', '.webp'}


def emparejar(img: Image.Image) -> Image.Image:
    img = ImageOps.autocontrast(img, cutoff=0.6)
    # brillo parejo: llevamos la luz media del centro a un mismo nivel
    w, h = img.size
    centro = img.crop((w // 4, h // 4, 3 * w // 4, 3 * h // 4)).convert('L')
    media = ImageStat.Stat(centro).mean[0] or 1
    img = ImageEnhance.Brightness(img).enhance(max(0.85, min(1.3, 138 / media)))
    img = ImageEnhance.Contrast(img).enhance(1.06)
    img = ImageEnhance.Color(img).enhance(1.12)
    # toque cálido muy suave
    r, g, b = img.split()
    r = r.point(lambda v: min(255, int(v * 1.03)))
    b = b.point(lambda v: int(v * 0.96))
    img = Image.merge('RGB', (r, g, b))
    return img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=70, threshold=2))


def preparar(origen: pathlib.Path, destino: pathlib.Path, tam: int, forma: str) -> None:
    img = ImageOps.exif_transpose(Image.open(origen)).convert('RGB')
    lado = min(img.size)
    x, y = (img.width - lado) // 2, (img.height - lado) // 2
    img = img.crop((x, y, x + lado, y + lado)).resize((tam, tam), Image.LANCZOS)
    img = emparejar(img)
    if forma == 'circulo':
        escala = 4  # máscara grande y reducida = borde suave, sin serrucho
        mascara = Image.new('L', (tam * escala, tam * escala), 0)
        ImageDraw.Draw(mascara).ellipse((0, 0, tam * escala - 1, tam * escala - 1), fill=255)
        img.putalpha(mascara.resize((tam, tam), Image.LANCZOS))
    img.save(destino, 'WEBP', quality=78, method=6)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('entrada', type=pathlib.Path)
    p.add_argument('salida', type=pathlib.Path)
    p.add_argument('--tam', type=int, default=520, help='lado en píxeles (por defecto 520)')
    p.add_argument('--forma', choices=['circulo', 'cuadrado'], default='circulo')
    a = p.parse_args()
    a.salida.mkdir(parents=True, exist_ok=True)
    fotos = [f for f in sorted(a.entrada.iterdir()) if f.suffix.lower() in EXT]
    for f in fotos:
        destino = a.salida / (f.stem + '.webp')
        preparar(f, destino, a.tam, a.forma)
        print(f'{f.name} -> {destino.name} ({destino.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
