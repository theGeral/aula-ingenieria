const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..", "..");
vm.runInThisContext(fs.readFileSync(path.join(base, "js/runners/respaldo.js"), "utf8"));
const carpeta = path.join(base, "curriculum/programacion/python-sistemas/talleres");
const ids = process.argv.slice(2);
const archivos = ids.length
  ? ids.map((id) => path.join(carpeta, `${id}.json`))
  : fs.readdirSync(carpeta).filter((n) => n.endsWith(".json") && n !== "indice.json").map((n) => path.join(carpeta, n));

let fallos = 0;
for (const archivo of archivos) {
  const datos = JSON.parse(fs.readFileSync(archivo, "utf8"));
  for (const hito of datos.hitos || []) {
    const pruebas = hito.pruebas_ocultas || [];
    const codigo = hito.solucion_razonada?.codigo || "";
    if (!pruebas.length || !codigo) continue;
    const resultado = Respaldo.evaluar(codigo, pruebas);
    if (!resultado.soportado) {
      console.log(`[NO ] ${datos.id} · ${hito.id} · ${resultado.mensaje}`);
      continue;
    }
    const ok = resultado.resultados.every((r) => r.ok);
    if (!ok) fallos++;
    console.log(`[${ok ? "OK " : "MAL"}] ${datos.id} · ${hito.id} · ${resultado.resultados.filter((r) => r.ok).length}/${resultado.resultados.length} pruebas`);
    for (const r of resultado.resultados.filter((x) => !x.ok)) console.log(`      ✗ ${r.error}`);
  }
}
process.exit(fallos ? 1 : 0);
