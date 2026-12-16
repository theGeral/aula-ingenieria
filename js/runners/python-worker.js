/* ============================================================
   python-worker · ejecuta Python real con Pyodide (WebAssembly)
   dentro de un Web Worker, aislado de la interfaz.
   ============================================================ */

const VERSION_PYODIDE = "v0.26.4";
const URL_PYODIDE = `https://cdn.jsdelivr.net/pyodide/${VERSION_PYODIDE}/full/`;

let pyodide = null;
let cargando = null;

async function cargar() {
  if (pyodide) return pyodide;
  if (!cargando) {
    importScripts(URL_PYODIDE + "pyodide.js");
    cargando = loadPyodide({ indexURL: URL_PYODIDE });
  }
  pyodide = await cargando;
  return pyodide;
}

function ultimaLineaError(error) {
  const texto = String((error && error.message) || error || "");
  const lineas = texto.split("\n").filter((linea) => linea.trim());
  return lineas.length ? lineas[lineas.length - 1] : texto;
}

self.onmessage = async (evento) => {
  const { codigo, pruebas } = evento.data || {};
  try {
    const py = await cargar();

    let salida = "";
    py.setStdout({ batched: (texto) => { salida += texto + "\n"; } });
    py.setStderr({ batched: (texto) => { salida += texto + "\n"; } });

    let error = null;
    try {
      await py.runPythonAsync(String(codigo));
    } catch (excepcion) {
      error = ultimaLineaError(excepcion);
    }

    const resultados = [];
    if (!error) {
      for (const prueba of pruebas || []) {
        try {
          await py.runPythonAsync(String(prueba));
          resultados.push({ prueba, ok: true, error: null });
        } catch (excepcion) {
          resultados.push({ prueba, ok: false, error: ultimaLineaError(excepcion) });
        }
      }
    }

    self.postMessage({ tipo: "resultado", salida, error, resultados });
  } catch (fallo) {
    self.postMessage({ tipo: "error_carga", mensaje: String((fallo && fallo.message) || fallo) });
  }
};
