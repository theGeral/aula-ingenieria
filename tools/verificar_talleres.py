import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = Path(__file__).resolve().parent.parent / "curriculum" / "programacion" / "python-sistemas" / "talleres"


def verificar(archivo):
    datos = json.loads(archivo.read_text(encoding="utf-8"))
    ok_total = True
    for hito in datos.get("hitos", []):
        pruebas = hito.get("pruebas_ocultas") or []
        codigo = (hito.get("solucion_razonada") or {}).get("codigo")
        if not pruebas or not codigo:
            continue
        programa = codigo + "\n\n" + "\n".join(pruebas) + "\nprint('TODAS OK')\n"
        with tempfile.TemporaryDirectory() as tmp:
            ruta = Path(tmp) / "prueba.py"
            ruta.write_text(programa, encoding="utf-8")
            proceso = subprocess.run([sys.executable, str(ruta)], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
        ok = proceso.returncode == 0 and "TODAS OK" in proceso.stdout
        ok_total = ok_total and ok
        print(f"[{'OK ' if ok else 'MAL'}] {datos['id']} · {hito['id']} · {len(pruebas)} pruebas")
        if not ok:
            print(proceso.stdout[-1200:])
            print(proceso.stderr[-2500:])
    return ok_total


if __name__ == "__main__":
    archivos = [BASE / f"proyecto-{n:02d}.json" for n in range(1, 10)]
    if len(sys.argv) > 1:
        archivos = [BASE / f"{a}.json" for a in sys.argv[1:]]
    resultados = [verificar(a) for a in archivos if a.exists()]
    sys.exit(0 if all(resultados) else 1)
