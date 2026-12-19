const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..", "..");
vm.runInThisContext(fs.readFileSync(path.join(base, "js/runners/respaldo.js"), "utf8"));

let fallos = 0;
for (const id of process.argv.slice(2)) {
  const datos = JSON.parse(fs.readFileSync(path.join(base, `curriculum/programacion/python-sistemas/sesiones/${id}.json`), "utf8"));
  const bloque = datos.laboratorio || datos.tarea_sistemas;
  const pruebas = bloque.pruebas_ocultas || [];
  const codigo = (bloque.solucion_razonada || {}).codigo || "";
  if (!codigo || !pruebas.length) {
    console.log(`[-- ] ${id} · sin pruebas python`);
    continue;
  }
  const resultado = Respaldo.evaluar(codigo, pruebas);
  if (!resultado.soportado) {
    console.log(`[NO ] ${id} · ${resultado.mensaje}`);
    continue;
  }
  const ok = resultado.resultados.every((r) => r.ok);
  if (!ok) fallos++;
  console.log(`[${ok ? "OK " : "MAL"}] ${id} · ${resultado.resultados.filter((r) => r.ok).length}/${resultado.resultados.length} pruebas`);
  for (const r of resultado.resultados.filter((r) => !r.ok)) console.log(`      ✗ ${r.error}`);
}
process.exit(fallos ? 1 : 0);
