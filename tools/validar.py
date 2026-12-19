"""Valida la coherencia del currículo de aula-ingenieria."""

import json
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CURRICULUM = RAIZ / "curriculum"

errores = []


def cargar(ruta: pathlib.Path):
    try:
        return json.loads(ruta.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        errores.append(f"{ruta.name}: JSON inválido -> {error}")
        return None


manifiesto = cargar(CURRICULUM / "manifest.json")
if manifiesto:
    ids_catedra = [c["id"] for c in manifiesto["catedras"]]
    if len(ids_catedra) != len(set(ids_catedra)):
        errores.append("manifest: ids de cátedra duplicados")

asignaturas = []
if manifiesto:
    for catedra in manifiesto["catedras"]:
        for asignatura in catedra["asignaturas"]:
            asignaturas.append((catedra["id"], asignatura))

total_sesiones = 0
for catedra_id, asignatura in asignaturas:
    ruta_curso = RAIZ / asignatura["curso"]
    curso = cargar(ruta_curso)
    if not curso:
        continue
    base = ruta_curso.parent
    ids = [f["id"] for f in curso["fases"]]
    if len(ids) != len(set(ids)):
        errores.append(f"{asignatura['id']}: ids de fase duplicados")
    numeros = [f["numero"] for f in curso["fases"]]
    if numeros != sorted(numeros):
        errores.append(f"{asignatura['id']}: fases fuera de orden")

    mundos = {m["numero"] for m in curso["mundos"]}
    for mundo in curso["mundos"]:
        for fase_id in mundo["fases"] + [mundo["jefe"]] + ([mundo["examen"]] if mundo.get("examen") else []):
            if fase_id not in ids:
                errores.append(f"{asignatura['id']}: mundo {mundo['numero']} referencia {fase_id} inexistente")

    for fase in curso["fases"]:
        if fase["mundo"] not in mundos:
            errores.append(f"{fase['id']}: mundo {fase['mundo']} inexistente")
        if not fase["disponible"]:
            continue
        total_sesiones += 1
        ruta_sesion = base / fase["archivo"]
        if not ruta_sesion.is_file():
            errores.append(f"{fase['id']}: no existe {ruta_sesion}")
            continue
        sesion = cargar(ruta_sesion)
        if not sesion:
            continue
        if sesion.get("id") != fase["id"]:
            errores.append(f"{fase['id']}: el JSON declara id {sesion.get('id')!r}")
        for clave in ("etapa", "mundo_fase", "titulo", "fuentes_consenso"):
            if clave not in sesion:
                errores.append(f"{fase['id']}: falta {clave}")
        if fase["tipo"] != "examen":
            for clave in ("pizarra", "clase_guiada"):
                if clave not in sesion:
                    errores.append(f"{fase['id']}: falta {clave}")
        pizarra = sesion.get("pizarra", {})
        if pizarra:
            for clave in ("dialogo", "invariantes", "diagrama_svg", "casos_borde", "modelo_mental"):
                if clave not in pizarra:
                    errores.append(f"{fase['id']}: pizarra sin {clave}")
            if not pizarra.get("dialogo"):
                errores.append(f"{fase['id']}: pizarra sin diálogos")
            if pizarra.get("diagrama_svg") and "<svg" not in pizarra["diagrama_svg"]:
                errores.append(f"{fase['id']}: diagrama_svg no parece SVG")

        pasos = sesion.get("clase_guiada", {}).get("pasos", [])
        if fase["tipo"] != "examen" and not pasos:
            errores.append(f"{fase['id']}: clase guiada vacía")

        if fase["tipo"] == "jefe":
            tarea = sesion.get("tarea_sistemas")
            if not tarea:
                errores.append(f"{fase['id']}: jefe sin tarea_sistemas")
                continue
            if not tarea.get("requisitos"):
                errores.append(f"{fase['id']}: jefe sin requisitos")
            if not tarea.get("pruebas_ocultas"):
                errores.append(f"{fase['id']}: jefe sin pruebas_ocultas")
            if not tarea.get("plantilla_codigo"):
                errores.append(f"{fase['id']}: jefe sin plantilla")
        elif fase["tipo"] == "examen":
            lab = sesion.get("laboratorio")
            if not lab:
                errores.append(f"{fase['id']}: examen sin laboratorio")
                continue
            if lab.get("motor") not in ("traza", "python"):
                errores.append(f"{fase['id']}: examen con motor desconocido")
            if not lab.get("pruebas_ocultas") and not lab.get("pasos"):
                errores.append(f"{fase['id']}: examen sin pruebas")
            if not lab.get("plantilla_codigo") and lab.get("motor") == "python":
                errores.append(f"{fase['id']}: examen sin plantilla")
            if "tiempo_limite_segundos" in lab:
                limite = lab["tiempo_limite_segundos"]
                if not isinstance(limite, int) or isinstance(limite, bool) or not (60 <= limite <= 7200):
                    errores.append(f"{fase['id']}: tiempo_limite_segundos debe ser un entero entre 60 y 7200")
        else:
            lab = sesion.get("laboratorio")
            if not lab:
                errores.append(f"{fase['id']}: sesión sin laboratorio")
                continue
            if lab.get("motor") not in ("traza", "python"):
                errores.append(f"{fase['id']}: motor desconocido {lab.get('motor')!r}")
            if lab.get("motor") == "python":
                if not lab.get("pruebas_ocultas"):
                    errores.append(f"{fase['id']}: laboratorio python sin pruebas")
                if not lab.get("plantilla_codigo"):
                    errores.append(f"{fase['id']}: laboratorio python sin plantilla")
            else:
                if not lab.get("pasos"):
                    errores.append(f"{fase['id']}: laboratorio traza sin pasos")
                for paso in lab.get("pasos", []):
                    if "respuesta" not in paso or "pregunta" not in paso:
                        errores.append(f"{fase['id']}: paso de traza incompleto")
            if not lab.get("bug_hunt"):
                errores.append(f"{fase['id']}: laboratorio sin cazador de errores")
            if lab.get("bug_hunt"):
                bug = lab["bug_hunt"]
                for clave in ("codigo", "pregunta", "opciones", "correcta", "explicacion"):
                    if clave not in bug:
                        errores.append(f"{fase['id']}: bug_hunt sin {clave}")
                if "opciones" in bug and not (0 <= bug.get("correcta", -1) < len(bug["opciones"])):
                    errores.append(f"{fase['id']}: bug_hunt.correcta fuera de rango")
        aduana = sesion.get("aduana_repaso")
        if aduana:
            if not (0 <= aduana.get("correcta", -1) < len(aduana.get("opciones", []))):
                errores.append(f"{fase['id']}: aduana.correcta fuera de rango")
        bloque = sesion.get("laboratorio") or sesion.get("tarea_sistemas") or {}
        for indice, nivel in enumerate(bloque.get("niveles", []), start=2):
            if not nivel.get("titulo"):
                errores.append(f"{fase['id']}: nivel {indice} sin título")
            if "pruebas_ocultas" in nivel and not nivel["pruebas_ocultas"]:
                errores.append(f"{fase['id']}: nivel {indice} sin pruebas")

total_proyectos = 0
for catedra_id, asignatura in asignaturas:
    base_asignatura = (RAIZ / asignatura["curso"]).parent
    ruta_indice = base_asignatura / "talleres" / "indice.json"
    if not ruta_indice.exists():
        continue
    indice = cargar(ruta_indice)
    if not indice:
        continue
    ids_proyecto = [p["id"] for p in indice.get("proyectos", [])]
    if len(ids_proyecto) != len(set(ids_proyecto)):
        errores.append(f"{asignatura['id']}: ids de proyecto duplicados")
    for entrada in indice.get("proyectos", []):
        proyecto = cargar(base_asignatura / entrada["archivo"])
        if not proyecto:
            continue
        total_proyectos += 1
        if proyecto.get("id") != entrada.get("id"):
            errores.append(f"{entrada['id']}: el id no coincide con el índice")
        if proyecto.get("tipo") != entrada.get("tipo"):
            errores.append(f"{entrada['id']}: el tipo no coincide con el índice")
        if entrada.get("tipo") in ("guiado", "incidente"):
            if entrada.get("tipo") == "incidente":
                for clave in ("enfoque", "incidente"):
                    if not proyecto.get(clave):
                        errores.append(f"{entrada['id']}: incidente sin {clave}")
                if not (proyecto.get("incidente") or {}).get("logs"):
                    errores.append(f"{entrada['id']}: incidente sin logs")
            hitos = proyecto.get("hitos") or []
            if len(hitos) < 2:
                errores.append(f"{entrada['id']}: un proyecto guiado necesita al menos 2 hitos")
            ids_hito = [h.get("id") for h in hitos]
            if len(ids_hito) != len(set(ids_hito)):
                errores.append(f"{entrada['id']}: ids de hito duplicados")
            for hito in hitos:
                if hito.get("tipo") == "artefacto":
                    for clave in ("id", "titulo", "descripcion", "checklist", "plantilla", "minimo_caracteres"):
                        if not hito.get(clave):
                            errores.append(f"{entrada['id']}/{hito.get('id')}: artefacto sin {clave}")
                    continue
                for clave in ("id", "titulo", "descripcion", "motor", "plantilla_codigo", "pruebas_ocultas"):
                    if not hito.get(clave):
                        errores.append(f"{entrada['id']}/{hito.get('id')}: falta {clave}")
                if hito.get("motor") not in ("python", "traza"):
                    errores.append(f"{entrada['id']}/{hito.get('id')}: motor desconocido")
                if not (hito.get("solucion_razonada") or {}).get("codigo"):
                    errores.append(f"{entrada['id']}/{hito.get('id')}: solución razonada sin código")
        else:
            for clave in ("brief", "criterios_aceptacion", "rubrica", "plantilla_codigo"):
                if not proyecto.get(clave):
                    errores.append(f"{entrada['id']}: proyecto libre sin {clave}")

print(f"Asignaturas: {len(asignaturas)}")
print(f"Sesiones con contenido: {total_sesiones}")
print(f"Proyectos con contenido: {total_proyectos}")
if errores:
    print(f"ERRORES ({len(errores)}):")
    for error in errores:
        print(f" - {error}")
    sys.exit(1)
print("Currículo válido: sin errores.")
