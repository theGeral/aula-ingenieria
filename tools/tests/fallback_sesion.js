const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..", "..");
vm.runInThisContext(fs.readFileSync(path.join(base, "js/runners/respaldo.js"), "utf8"));
const manifiesto = JSON.parse(fs.readFileSync(path.join(base, "curriculum/manifest.json"), "utf8"));

function rutaDeSesion(id) {
  for (const catedra of manifiesto.catedras) {
    for (const asignatura of catedra.asignaturas) {
      const rutaCurso = path.join(base, asignatura.curso);
      const curso = JSON.parse(fs.readFileSync(rutaCurso, "utf8"));
      const fase = curso.fases.find((f) => f.id === id);
      if (fase && fase.archivo) return path.join(path.dirname(rutaCurso), fase.archivo);
    }
  }
  return null;
}

let fallos = 0;
for (const id of process.argv.slice(2)) {
  const ruta = rutaDeSesion(id);
  if (!ruta) {
    console.log(`[MAL] ${id} · no está en el currículo`);
    fallos++;
    continue;
  }
  const datos = JSON.parse(fs.readFileSync(ruta, "utf8"));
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
