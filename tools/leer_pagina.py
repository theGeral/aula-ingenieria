import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

RUTA = str(Path(__file__).resolve().parent / "bytebytego.txt")
texto = open(RUTA, encoding="utf-8").read()
paginas = re.split(r"\n===== PAGINA (\d+) =====\n", texto)
# paginas = ["", "1", contenido, "2", contenido, ...]
datos = {}
for i in range(1, len(paginas), 2):
    numero = int(paginas[i])
    contenido = paginas[i + 1]
    contenido = re.sub(r"[ \t]+\n", "\n", contenido)
    contenido = re.sub(r"\n{2,}", "\n", contenido)
    lineas = [l.strip() for l in contenido.splitlines() if l.strip()]
    datos[numero] = " ".join(lineas)

if __name__ == "__main__":
    desde, hasta = int(sys.argv[1]), int(sys.argv[2])
    maximo = int(sys.argv[3]) if len(sys.argv) > 3 else 100000
    for numero in range(desde, hasta + 1):
        if numero in datos:
            print(f"\n===== PAGINA {numero} =====")
            print(datos[numero][:maximo])
