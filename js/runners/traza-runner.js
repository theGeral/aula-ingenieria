/* ============================================================
   TrazaRunner · evaluador de trazas de memoria, lógica y Big-O.
   Contrato: evaluar(laboratorio, respuestas) ->
     { aprobado, pasos: [{pregunta, esperada, dada, ok, explicacion}] }
   ============================================================ */
const TrazaRunner = (() => {
  const VERDAD = new Set(["v", "verdadero", "true", "si", "sí", "1"]);
  const FALSO = new Set(["f", "falso", "false", "no", "0"]);

  function equivalente(dada, esperada) {
    const d = String(dada ?? "").trim().toLowerCase();
    const e = String(esperada ?? "").trim().toLowerCase();
    if (d === e) return true;

    const booleanoEsperado = VERDAD.has(e) ? "v" : FALSO.has(e) ? "f" : null;
    const booleanoDado = VERDAD.has(d) ? "v" : FALSO.has(d) ? "f" : null;
    if (booleanoEsperado && booleanoDado) return booleanoEsperado === booleanoDado;

    const numeroD = Number(d.replace(",", "."));
    const numeroE = Number(e.replace(",", "."));
    if (d !== "" && e !== "" && !Number.isNaN(numeroD) && !Number.isNaN(numeroE)) {
      return numeroD === numeroE;
    }
    return false;
  }

  return {
    nombre: "traza",

    evaluar(laboratorio, respuestas) {
      const pasos = Array.isArray(laboratorio.pasos) ? laboratorio.pasos : [];
      const resultados = pasos.map((paso, indice) => {
        const dada = (respuestas && respuestas[indice]) ?? "";
        return {
          pregunta: paso.pregunta,
          esperada: paso.respuesta,
          dada,
          ok: equivalente(dada, paso.respuesta),
          explicacion: paso.explicacion || "",
        };
      });
      return {
        aprobado: resultados.length > 0 && resultados.every((paso) => paso.ok),
        pasos: resultados,
      };
    },
  };
})();

window.TrazaRunner = TrazaRunner;
