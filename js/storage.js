/* ============================================================
   StorageAdapter · única capa de persistencia del progreso.
   Hoy: localStorage + exportar/importar cartucho JSON.
   Mañana: se reemplaza por un adaptador REST (FastAPI + PostgreSQL)
   sin tocar la interfaz.
   ============================================================ */
const StorageAdapter = (() => {
  const CLAVE = "aula.ingenieria.progreso.v1";
  const VERSION = 4;
  const DIA_MS = 24 * 60 * 60 * 1000;
  let memoria = null;

  function vacio() {
    return { version: VERSION, sesiones: {}, repaso: {}, repasoDia: { ultimo: null, racha: 0 }, proyectos: {}, ultima: null, actualizado: null };
  }

  function normalizarProyecto(valor) {
    if (!valor || typeof valor !== "object") return null;
    const hitos = {};
    if (valor.hitos && typeof valor.hitos === "object") {
      for (const [hitoId, hito] of Object.entries(valor.hitos)) {
        if (!hito || typeof hito !== "object") continue;
        hitos[hitoId] = {
          aprobado: Boolean(hito.aprobado),
          borrador: typeof hito.borrador === "string" ? hito.borrador : "",
        };
      }
    }
    return {
      hitoActual: typeof valor.hitoActual === "string" ? valor.hitoActual : null,
      hitos,
      rubrica: Array.isArray(valor.rubrica) ? valor.rubrica.map(Boolean) : [],
      reflexion: typeof valor.reflexion === "string" ? valor.reflexion : "",
      completado: Boolean(valor.completado),
      fecha: typeof valor.fecha === "string" ? valor.fecha : null,
    };
  }

  function normalizarRepasoDia(valor) {
    if (!valor || typeof valor !== "object") return { ultimo: null, racha: 0 };
    const ultimo = /^\d{4}-\d{2}-\d{2}$/.test(String(valor.ultimo || "")) ? String(valor.ultimo) : null;
    const racha = Number.isFinite(Number(valor.racha)) ? Math.max(0, Math.floor(Number(valor.racha))) : 0;
    return { ultimo, racha };
  }

  function ayerDe(fecha) {
    const partes = String(fecha).split("-").map(Number);
    const dia = new Date(Date.UTC(partes[0] || 1970, (partes[1] || 1) - 1, partes[2] || 1));
    dia.setUTCDate(dia.getUTCDate() - 1);
    return dia.toISOString().slice(0, 10);
  }

  function normalizarRepaso(repaso) {
    if (!repaso || typeof repaso !== "object") return {};
    const salida = {};
    for (const [clave, valor] of Object.entries(repaso)) {
      if (!valor || typeof valor !== "object") continue;
      const numero = (x) => (Number.isFinite(Number(x)) ? Math.max(0, Math.floor(Number(x))) : 0);
      salida[clave] = {
        fallos: numero(valor.fallos),
        aciertos: numero(valor.aciertos),
        racha: numero(valor.racha),
        proximo: Number.isFinite(Number(valor.proximo)) ? Number(valor.proximo) : 0,
      };
    }
    return salida;
  }

  function normalizarExamen(valor) {
    if (!valor || typeof valor !== "object") return null;
    const intento = (x) =>
      x && typeof x === "object"
        ? {
            aprobadas: Math.max(0, Math.floor(Number(x.aprobadas) || 0)),
            total: Math.max(0, Math.floor(Number(x.total) || 0)),
            agotado: Boolean(x.agotado),
            fecha: typeof x.fecha === "string" ? x.fecha : null,
          }
        : null;
    const mejor = valor.mejor && typeof valor.mejor === "object"
      ? { aprobadas: Math.max(0, Math.floor(Number(valor.mejor.aprobadas) || 0)), total: Math.max(0, Math.floor(Number(valor.mejor.total) || 0)) }
      : null;
    return {
      intentos: Math.max(0, Math.floor(Number(valor.intentos) || 0)),
      ultimo: intento(valor.ultimo),
      mejor,
    };
  }

  function normalizar(datos) {
    if (!datos || typeof datos !== "object" || !datos.sesiones || typeof datos.sesiones !== "object") {
      return vacio();
    }
    const sesiones = {};
    for (const [id, valor] of Object.entries(datos.sesiones)) {
      if (!valor || typeof valor !== "object") continue;
      sesiones[id] = {
        estado: valor.estado === "dominado" ? "dominado" : "en_curso",
        bitacora: typeof valor.bitacora === "string" ? valor.bitacora : "",
        aduana: Boolean(valor.aduana),
        laboratorio:
          valor.laboratorio === "aprobado"
            ? "aprobado"
            : valor.laboratorio === "fallido"
              ? "fallido"
              : null,
        borrador: typeof valor.borrador === "string" ? valor.borrador : "",
        fecha: typeof valor.fecha === "string" ? valor.fecha : null,
        examen: normalizarExamen(valor.examen),
        examenInicio: Number.isFinite(Number(valor.examenInicio)) ? Number(valor.examenInicio) : null,
      };
    }
    return {
      version: VERSION,
      sesiones,
      repaso: normalizarRepaso(datos.repaso),
      repasoDia: normalizarRepasoDia(datos.repasoDia),
      proyectos: Object.fromEntries(
        Object.entries(datos.proyectos && typeof datos.proyectos === "object" ? datos.proyectos : {})
          .map(([id, valor]) => [id, normalizarProyecto(valor)])
          .filter(([, valor]) => valor)
      ),
      ultima: typeof datos.ultima === "string" ? datos.ultima : null,
      actualizado: typeof datos.actualizado === "string" ? datos.actualizado : null,
    };
  }

  function leer() {
    if (memoria) return memoria;
    try {
      const crudo = window.localStorage.getItem(CLAVE);
      memoria = crudo ? normalizar(JSON.parse(crudo)) : vacio();
    } catch (error) {
      memoria = vacio();
    }
    return memoria;
  }

  function escribir(datos) {
    datos.version = VERSION;
    datos.actualizado = new Date().toISOString();
    memoria = datos;
    try {
      window.localStorage.setItem(CLAVE, JSON.stringify(datos));
    } catch (error) {
      /* Sin localStorage (modo privado extremo): se queda en memoria. */
    }
  }

  function registro(id) {
    const datos = leer();
    if (!datos.sesiones[id]) {
      datos.sesiones[id] = {
        estado: "en_curso",
        bitacora: "",
        aduana: false,
        laboratorio: null,
        borrador: "",
        fecha: null,
        examen: null,
        examenInicio: null,
      };
    }
    return { datos, sesion: datos.sesiones[id] };
  }

  return {
    todo() {
      return leer();
    },
    sesion(id) {
      return leer().sesiones[id] || null;
    },
    ultima() {
      const datos = leer();
      return datos.ultima ? { id: datos.ultima, sesion: datos.sesiones[datos.ultima] || null } : null;
    },
    marcarAduana(id) {
      const { datos, sesion } = registro(id);
      sesion.aduana = true;
      escribir(datos);
    },
    /* Repaso espaciado de la aduana: cada pregunta se guarda por clave
       "<sesionId>#<indice>". Un fallo la deja pendiente para la próxima
       aduana; cada acierto la aplaza (1 día tras el primero, 7 tras el
       segundo seguido). Dos aciertos seguidos la retiran del repaso. */
    registrarAduana(clave, correcta) {
      const datos = leer();
      const previo = datos.repaso[clave] || { fallos: 0, aciertos: 0, racha: 0, proximo: 0 };
      const ahora = Date.now();
      if (correcta) {
        previo.aciertos += 1;
        previo.racha += 1;
        const espera = previo.racha >= 2 ? 7 * DIA_MS : DIA_MS;
        previo.proximo = ahora + espera;
      } else {
        previo.fallos += 1;
        previo.racha = 0;
        previo.proximo = ahora;
      }
      datos.repaso[clave] = previo;
      escribir(datos);
      return previo;
    },
    repasoPendientes(ahora = Date.now()) {
      const datos = leer();
      return Object.entries(datos.repaso)
        .filter(([, valor]) => valor && valor.fallos > 0 && valor.racha < 2 && valor.proximo <= ahora)
        .map(([clave, valor]) => {
          const corte = clave.lastIndexOf("#");
          return {
            clave,
            sesionId: clave.slice(0, corte),
            indice: Number(clave.slice(corte + 1)) || 0,
            fallos: valor.fallos,
            racha: valor.racha,
            proximo: valor.proximo,
          };
        })
        .sort((a, b) => a.proximo - b.proximo || b.fallos - a.fallos);
    },
    repasoEstado() {
      return normalizarRepaso(leer().repaso);
    },
    /* Racha diaria del Repaso del día: si el último fue ayer, suma;
       si es el mismo día, no cambia; si hubo un hueco, reinicia en 1. */
    completarRepaso(fecha) {
      const datos = leer();
      const previo = normalizarRepasoDia(datos.repasoDia);
      if (previo.ultimo === fecha) return previo;
      const racha = previo.ultimo === ayerDe(fecha) ? previo.racha + 1 : 1;
      datos.repasoDia = { ultimo: fecha, racha };
      escribir(datos);
      return datos.repasoDia;
    },
    repasoDia() {
      return normalizarRepasoDia(leer().repasoDia);
    },
    proyectos() {
      return leer().proyectos;
    },
    proyecto(id) {
      return leer().proyectos[id] || null;
    },
    guardarHitoProyecto(id, hitoId, cambios = {}) {
      const datos = leer();
      if (!datos.proyectos[id]) {
        datos.proyectos[id] = { hitoActual: null, hitos: {}, rubrica: [], reflexion: "", completado: false, fecha: null };
      }
      const proyecto = datos.proyectos[id];
      if (!proyecto.hitos[hitoId]) proyecto.hitos[hitoId] = { aprobado: false, borrador: "" };
      if (typeof cambios.borrador === "string") proyecto.hitos[hitoId].borrador = cambios.borrador;
      if (cambios.aprobado) proyecto.hitos[hitoId].aprobado = true;
      if (cambios.actual) proyecto.hitoActual = hitoId;
      escribir(datos);
      return proyecto;
    },
    guardarRubricaProyecto(id, rubrica) {
      const datos = leer();
      if (!datos.proyectos[id]) {
        datos.proyectos[id] = { hitoActual: null, hitos: {}, rubrica: [], reflexion: "", completado: false, fecha: null };
      }
      datos.proyectos[id].rubrica = Array.isArray(rubrica) ? rubrica.map(Boolean) : [];
      escribir(datos);
    },
    guardarReflexionProyecto(id, texto) {
      const datos = leer();
      if (!datos.proyectos[id]) {
        datos.proyectos[id] = { hitoActual: null, hitos: {}, rubrica: [], reflexion: "", completado: false, fecha: null };
      }
      datos.proyectos[id].reflexion = String(texto ?? "");
      escribir(datos);
    },
    completarProyecto(id) {
      const datos = leer();
      if (!datos.proyectos[id]) {
        datos.proyectos[id] = { hitoActual: null, hitos: {}, rubrica: [], reflexion: "", completado: false, fecha: null };
      }
      datos.proyectos[id].completado = true;
      datos.proyectos[id].fecha = new Date().toISOString();
      escribir(datos);
    },
    iniciarExamen(id, ts = Date.now()) {
      const { datos, sesion } = registro(id);
      sesion.examenInicio = ts;
      escribir(datos);
    },
    terminarExamen(id) {
      const { datos, sesion } = registro(id);
      sesion.examenInicio = null;
      escribir(datos);
    },
    registrarExamen(id, { aprobadas = 0, total = 0, agotado = false } = {}) {
      const { datos, sesion } = registro(id);
      const previo = sesion.examen || { intentos: 0, ultimo: null, mejor: null };
      const puntaje = total > 0 ? aprobadas / total : 0;
      const mejor = previo.mejor && puntaje <= previo.mejor.aprobadas / Math.max(1, previo.mejor.total)
        ? previo.mejor
        : { aprobadas, total };
      sesion.examen = {
        intentos: previo.intentos + 1,
        ultimo: { aprobadas, total, agotado: Boolean(agotado), fecha: new Date().toISOString() },
        mejor,
      };
      escribir(datos);
      return sesion.examen;
    },
    registrarLaboratorio(id, estado) {
      const { datos, sesion } = registro(id);
      sesion.laboratorio = estado;
      escribir(datos);
    },
    guardarBorrador(id, texto) {
      const { datos, sesion } = registro(id);
      sesion.borrador = String(texto ?? "");
      escribir(datos);
    },
    dominar(id, bitacora) {
      const { datos, sesion } = registro(id);
      sesion.estado = "dominado";
      sesion.bitacora = bitacora;
      sesion.fecha = new Date().toISOString();
      datos.ultima = id;
      escribir(datos);
    },
    exportar() {
      return JSON.stringify(leer(), null, 2);
    },
    importar(texto) {
      let datos;
      try {
        datos = JSON.parse(texto);
      } catch (error) {
        return { ok: false, mensaje: "El archivo no es un JSON válido." };
      }
      if (!datos || typeof datos !== "object" || !datos.sesiones || typeof datos.sesiones !== "object") {
        return { ok: false, mensaje: "El cartucho no tiene el formato esperado: falta la sección 'sesiones'." };
      }
      escribir(normalizar(datos));
      return { ok: true, mensaje: "Cartucho importado correctamente." };
    },
    reiniciar() {
      escribir(vacio());
    },
  };
})();

window.StorageAdapter = StorageAdapter;
