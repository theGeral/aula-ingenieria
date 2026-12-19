const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..", "..");
vm.runInThisContext(fs.readFileSync(path.join(base, "js/runners/respaldo.js"), "utf8"));

const sesion = (id) => JSON.parse(fs.readFileSync(path.join(base, `curriculum/programacion/python-sistemas/sesiones/${id}.json`), "utf8"));

const retos = {
  "sesion-04": `def sumar_digitos(n):
    suma = 0
    while n > 0:
        suma = suma + n % 10
        n = n // 10
    return suma
`,
  "sesion-05": `def mediana(numeros):
    if not numeros:
        return None
    ordenados = sorted(numeros)
    mitad = len(ordenados) // 2
    if len(ordenados) % 2 == 1:
        return ordenados[mitad]
    return (ordenados[mitad - 1] + ordenados[mitad]) / 2
`,
  "sesion-06": `def agrupar_por_longitud(palabras):
    grupos = {}
    for palabra in palabras:
        grupos.setdefault(len(palabra), []).append(palabra)
    return grupos
`,
  "sesion-07": `def rutas_unicas_por_ip(lineas):
    por_ip = {}
    for linea in lineas:
        if not linea.strip():
            continue
        ip, ruta = linea.split()
        if ip not in por_ip:
            por_ip[ip] = set()
        por_ip[ip].add(ruta)
    resultado = {}
    for ip, rutas in por_ip.items():
        resultado[ip] = len(rutas)
    return resultado
`,
};

let fallos = 0;
for (const [id, codigo] of Object.entries(retos)) {
  const nivel = sesion(id).laboratorio.niveles[1];
  const resultado = Respaldo.evaluar(codigo, nivel.pruebas_ocultas);
  const ok = resultado.soportado && resultado.resultados.every((r) => r.ok);
  if (!ok) fallos++;
  console.log(`[${ok ? "OK " : "MAL"}] ${id} nivel 3 · ${resultado.soportado ? `${resultado.resultados.filter((r) => r.ok).length}/${resultado.resultados.length}` : resultado.mensaje}`);
  if (resultado.soportado) for (const r of resultado.resultados.filter((r) => !r.ok)) console.log("      ✗", r.error);
}
process.exit(fallos ? 1 : 0);
