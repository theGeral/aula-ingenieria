/* ============================================================
   StorageAdapter · única capa de persistencia del progreso.
   Hoy: localStorage + exportar/importar cartucho JSON.
   Mañana: se reemplaza por un adaptador REST (FastAPI + PostgreSQL)
   sin tocar la interfaz.
   ============================================================ */
const StorageAdapter = (() => {
  const CLAVE = "aula.ingenieria.progreso.v1";
  const VERSION = 1;
  let memoria = null;

  function vacio() {
    return { version: VERSION, sesiones: {}, ultima: null, actualizado: null };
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
      };
    }
    return {
      version: VERSION,
      sesiones,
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
