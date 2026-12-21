"""Ejecuta toda la verificación de Aula de Ingeniería con un solo comando.

Uso:
    python tools/verificar.py
    python tools/verificar.py --rapido
    python tools/verificar.py --solo validar,python,talleres

Requisitos:
- Python en PATH.
- Node.js en PATH para las pruebas jsdom/respaldo.
- node_modules instalado (npm ci) para la prueba de humo.
- El detector de Impeccable es opcional: se omite si no está instalado.

Fallo: código de salida 1 si cualquier etapa falla. Nunca imprime "todo en
verde" si una etapa falló o no pudo ejecutarse.
"""

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

RAIZ = Path(__file__).resolve().parent.parent
TESTS = RAIZ / "tools" / "tests"
DETECTOR = Path.home() / ".config" / "opencode" / "skills" / "impeccable" / "scripts" / "impeccable.cmd"

NODOS_DISPONIBLES = None


def sesiones_disponibles():
    import json

    manifiesto = json.loads((RAIZ / "curriculum" / "manifest.json").read_text(encoding="utf-8"))
    ids = []
    for catedra in manifiesto["catedras"]:
        for asignatura in catedra["asignaturas"]:
            curso = json.loads((RAIZ / asignatura["curso"]).read_text(encoding="utf-8"))
            ids.extend(f["id"] for f in curso["fases"] if f.get("disponible"))
    return ids


def ejecutar(nombre, comando, **kwargs):
    print(f"\n{'=' * 64}\n  {nombre}\n{'=' * 64}")
    proceso = subprocess.run(comando, cwd=RAIZ, **kwargs)
    ok = proceso.returncode == 0
    print(f"[{'OK ' if ok else 'MAL'}] {nombre}")
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rapido", action="store_true", help="Omite la prueba de humo jsdom y el detector.")
    parser.add_argument("--solo", default="", help="Etapas separadas por coma: validar,python,talleres,respaldo,niveles,fallback_sesiones,fallback_talleres,smoke,detector.")
    args = parser.parse_args()
    solo = {s.strip() for s in args.solo.split(",") if s.strip()}

    def activa(etapa):
        return not solo or etapa in solo

    if not shutil.which("node"):
        print("AVISO: node no está en PATH; las etapas jsdom/respaldo no se pueden ejecutar.")
    node_ok = shutil.which("node") is not None

    etapas = [
        ("validar", lambda: ejecutar("Esquema del currículo y del taller", [sys.executable, "tools/validar.py"])),
        ("python", lambda: ejecutar("Soluciones de referencia en Python real", [sys.executable, "tools/verificar_python.py"] + sesiones_disponibles())),
        ("talleres", lambda: ejecutar("Soluciones de talleres en Python real", [sys.executable, "tools/verificar_talleres.py"])),
        ("respaldo", lambda: node_ok and ejecutar("Motor de respaldo (regresión)", ["node", str(TESTS / "respaldo.js")])),
        ("niveles", lambda: node_ok and ejecutar("Retos libres (nivel 3)", ["node", str(TESTS / "niveles.js")])),
        ("fallback_sesiones", lambda: node_ok and ejecutar("Sesiones en el motor de respaldo", ["node", str(TESTS / "fallback_sesion.js")] + sesiones_disponibles())),
        ("fallback_talleres", lambda: node_ok and ejecutar("Talleres en el motor de respaldo", ["node", str(TESTS / "fallback_talleres.js")])),
        ("smoke", lambda: node_ok and ejecutar("Prueba de humo jsdom (end-to-end)", ["node", str(TESTS / "smoke.js")], timeout=900)),
        ("detector", lambda: ejecutar("Detector de Impeccable", [str(DETECTOR), "detect", "--json", "css/sistema-visual.css", "js/app.js", "js/renderer.js", "js/storage.js", "js/runners/respaldo.js"])),
    ]

    resultados = []
    omitidas = []
    for nombre, funcion in etapas:
        if not activa(nombre):
            continue
        if args.rapido and nombre in ("smoke", "detector"):
            omitidas.append(nombre)
            continue
        if nombre == "detector" and not DETECTOR.exists():
            omitidas.append(nombre)
            continue
        if nombre not in ("validar", "python", "talleres") and not node_ok:
            resultados.append((nombre, False))
            continue
        resultados.append((nombre, funcion()))

    print("\n" + "=" * 64)
    for nombre, ok in resultados:
        print(f"  {'OK ' if ok else 'MAL'} {nombre}")
    for nombre in omitidas:
        print(f"  OMITIDA {nombre}")
    if any(not ok for _, ok in resultados):
        print("\nFALLO: revisa las etapas marcadas como MAL antes de continuar.")
        return 1
    print("\nVerificación completa: todas las etapas ejecutadas en verde.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
