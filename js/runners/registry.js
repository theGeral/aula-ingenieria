/* ============================================================
   RunnerRegistry · registro polimórfico de motores de práctica.
   Añadir un motor nuevo (js-runner, terminal-runner) es registrarlo aquí.
   ============================================================ */
const RunnerRegistry = (() => {
  const motores = {};

  return {
    registrar(nombre, motor) {
      if (!nombre || !motor || typeof motor.evaluar !== "function") {
        throw new Error("Un motor necesita un nombre y un método evaluar()");
      }
      motores[nombre] = motor;
    },
    obtener(nombre) {
      return motores[nombre] || null;
    },
    disponibles() {
      return Object.keys(motores);
    },
  };
})();

window.RunnerRegistry = RunnerRegistry;
