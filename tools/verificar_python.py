import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = Path(__file__).resolve().parent.parent / "curriculum" / "programacion" / "python-sistemas" / "sesiones"


def verificar(sesion_id):
    datos = json.loads((BASE / f"{sesion_id}.json").read_text(encoding="utf-8"))
    bloque = datos.get("laboratorio") or datos.get("tarea_sistemas")
    if not bloque:
        print(f"[SIN LAB] {sesion_id}")
        return True
    pruebas = bloque.get("pruebas_ocultas") or []
    if not pruebas:
        print(f"[TRAZA] {sesion_id}: se corrige por pasos, no por pytest")
        return True
    codigo = (bloque.get("solucion_razonada") or {}).get("codigo")
    if not codigo:
        print(f"[MAL] {sesion_id}: no hay solución de referencia")
        return False
    programa = codigo + "\n\n" + "\n".join(pruebas) + "\nprint('TODAS OK')\n"
    with tempfile.TemporaryDirectory() as tmp:
        ruta = Path(tmp) / "prueba.py"
        ruta.write_text(programa, encoding="utf-8")
        proceso = subprocess.run([sys.executable, str(ruta)], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    ok = proceso.returncode == 0 and "TODAS OK" in proceso.stdout
    print(f"[{'OK ' if ok else 'MAL'}] {sesion_id} · {len(pruebas)} pruebas")
    if not ok:
        print(proceso.stdout[-1500:])
        print(proceso.stderr[-2500:])
    return ok


if __name__ == "__main__":
    ids = sys.argv[1:]
    resultados = [verificar(i) for i in ids]
    sys.exit(0 if all(resultados) else 1)
