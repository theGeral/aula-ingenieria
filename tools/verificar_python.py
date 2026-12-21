import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

RAIZ = Path(__file__).resolve().parent.parent
MANIFIESTO = RAIZ / "curriculum" / "manifest.json"


def ruta_de_sesion(sesion_id):
    manifiesto = json.loads(MANIFIESTO.read_text(encoding="utf-8"))
    for catedra in manifiesto["catedras"]:
        for asignatura in catedra["asignaturas"]:
            ruta_curso = RAIZ / asignatura["curso"]
            curso = json.loads(ruta_curso.read_text(encoding="utf-8"))
            for fase in curso["fases"]:
                if fase["id"] == sesion_id and fase.get("archivo"):
                    return ruta_curso.parent / fase["archivo"]
    return None


def verificar(sesion_id):
    ruta = ruta_de_sesion(sesion_id)
    if not ruta or not ruta.exists():
        print(f"[MAL] {sesion_id}: no está en el currículo")
        return False
    datos = json.loads(ruta.read_text(encoding="utf-8"))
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
