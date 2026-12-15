"""Crea la carpeta de un catálogo nuevo a partir de la plantilla.

Uso (en la terminal, dentro de la carpeta asiria-web):
    python nuevo_catalogo.py panaderia-rosita

Resultado: c/panaderia-rosita/ con index.html, datos.json y la carpeta fotos/.
Luego solo editas datos.json y pones las fotos del cliente en fotos/.
"""
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).parent
PLANTILLA = RAIZ / 'c' / 'el-rincon-cuencano'


def main():
    if len(sys.argv) != 2:
        print('Uso: python nuevo_catalogo.py nombre-del-negocio')
        sys.exit(1)
    nombre = sys.argv[1].strip().lower()
    if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', nombre):
        print('El nombre solo puede tener letras minúsculas sin tilde, números y guiones. Ej.: panaderia-rosita')
        sys.exit(1)
    destino = RAIZ / 'c' / nombre
    if destino.exists():
        print(f'Ya existe {destino}. Elige otro nombre.')
        sys.exit(1)

    (destino / 'fotos').mkdir(parents=True)
    # La página base es la del demo, sin la línea de créditos de fotos del demo
    base = (PLANTILLA / 'index.html').read_text(encoding='utf-8')
    base = '\n'.join(l for l in base.split('\n') if 'pie--creditos' not in l)
    (destino / 'index.html').write_text(base, encoding='utf-8')
    datos = {
        'negocio': 'Nombre del negocio',
        'descripcion': 'Qué vende, en una línea',
        'whatsapp': '519XXXXXXXX',
        'color': '#1a2558',
        'moneda': 'US$',
        'logo': '',
        'horario': 'Lun a sáb · 9:00 a 18:00',
        'direccion': 'Chiclayo',
        'entrega': 'Delivery y recojo',
        'opcionesEntrega': ['Recojo en local', 'Delivery'],
        'demo': False,
        'firma': True,
        'categorias': [
            {'nombre': 'Categoría 1', 'productos': [
                {'nombre': 'Producto', 'descripcion': 'Descripción corta', 'precio': 10, 'foto': 'fotos/producto.webp', 'destacado': True}
            ]}
        ]
    }
    (destino / 'datos.json').write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Listo: {destino}')
    print('Ahora edita datos.json y prepara las fotos con:')
    print(f'  python preparar_fotos.py carpeta_con_fotos_originales {destino / "fotos"}')


if __name__ == '__main__':
    main()
