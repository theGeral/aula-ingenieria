/* ============================================================
   PythonRunner · ejecución de Python en el navegador.
   1) Pyodide (WebAssembly) en un Web Worker con tiempo límite.
   2) Si Pyodide no está disponible: motor de respaldo instantáneo.
   ============================================================ */
const PythonRunner = (() => {
  const URL_WORKER = "js/runners/python-worker.js";
  const TIEMPO_PYODIDE = 45000;
  const TIEMPO_RESPALDO = 8000;

  let worker = null;
  let pendiente = null;
  let temporizador = null;

  function diagnosticar(texto) {
    if (!texto) return "";
    const reglas = [
      [/SyntaxError/, "Error de sintaxis: revisa paréntesis, comillas y los dos puntos (:) al final de if/for/def/while, además de la indentación."],
      [/IndentationError/, "Error de indentación: Python delimita bloques por sangría. Alinea el cuerpo de if/for/def con 4 espacios."],
      [/NameError/, "Nombre no definido: usaste una variable o función que no existe o no está en este ámbito (revisa errores de tipeo)."],
      [/TypeError/, "Tipo incompatible: operas valores de tipos distintos (por ejemplo texto + número) o llamas con argumentos incorrectos."],
      [/IndexError/, "Índice fuera de rango: los índices válidos van de 0 a len - 1 (o negativos dentro de rango)."],
      [/KeyError/, "Clave inexistente en el diccionario: comprueba la clave o usa .get(clave, valor_por_defecto)."],
      [/ZeroDivisionError/, "División entre cero: valida el divisor antes de dividir (caso borde típico: lista vacía)."],
      [/ValueError/, "Valor inválido: el tipo es correcto pero el valor no (o no se pudo convertir)."],
      [/AssertionError/, "Una prueba no se cumplió: compara el resultado esperado con el obtenido."],
      [/RecursionError/, "Recursión demasiado profunda: ¿falta el caso base?"],
      [/AttributeError/, "Atributo inexistente: el objeto no tiene ese método o campo (revisa el nombre y el tipo)."],
    ];
    for (const [patron, explicacion] of reglas) {
      if (patron.test(texto)) return explicacion;
    }
    return "Revisa el mensaje de la excepción: la última línea indica el tipo de error y el mensaje.";
  }

  function limpiar() {
    if (temporizador) {
      clearTimeout(temporizador);
      temporizador = null;
    }
  }

  function obtenerWorker() {
    if (worker) return worker;
    worker = new Worker(URL_WORKER);
    worker.onmessage = (evento) => {
      limpiar();
      const resolver = pendiente;
      pendiente = null;
      if (resolver) resolver(evento.data);
    };
    worker.onerror = (evento) => {
      const resolver = pendiente;
      pendiente = null;
      limpiar();
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (resolver) resolver({ tipo: "error_carga", mensaje: evento.message || "No se pudo cargar el motor Python." });
    };
    return worker;
  }

  function ejecutarPyodide(codigo, pruebas) {
    return new Promise((resolver) => {
      if (pendiente) {
        resolver({ tipo: "ocupado", mensaje: "Ya hay una ejecución en curso." });
        return;
      }
      let w;
      try {
        w = obtenerWorker();
      } catch (error) {
        resolver({ tipo: "error_carga", mensaje: String(error.message || error) });
        return;
      }
      pendiente = resolver;
      temporizador = setTimeout(() => {
        if (worker) {
          worker.terminate();
          worker = null;
        }
        temporizador = null;
        const r = pendiente;
        pendiente = null;
        if (r) r({ tipo: "timeout", mensaje: "La ejecución superó el tiempo límite (posible bucle infinito o el motor no pudo descargarse)." });
      }, TIEMPO_PYODIDE);
      w.postMessage({ codigo, pruebas });
    });
  }

  function ejecutarRespaldoEnWorker(codigo, pruebas) {
    return new Promise((resolver) => {
      let w;
      try {
        const url = new URL("js/runners/respaldo.js", window.location.href).href;
        const fuente = `importScripts(${JSON.stringify(url)});\nself.onmessage = (evento) => { const datos = evento.data; self.postMessage(self.Respaldo.evaluar(datos.codigo, datos.pruebas)); };`;
        w = new Worker(URL.createObjectURL(new Blob([fuente], { type: "text/javascript" })));
      } catch (error) {
        resolver(null);
        return;
      }
      let terminado = false;
      const t = setTimeout(() => {
        if (terminado) return;
        terminado = true;
        w.terminate();
        resolver({ soportado: false, mensaje: "El motor de respaldo superó el tiempo límite (posible bucle infinito).", salida: "", error: null, resultados: [] });
      }, TIEMPO_RESPALDO);
      w.onmessage = (evento) => {
        if (terminado) return;
        terminado = true;
        clearTimeout(t);
        w.terminate();
        resolver(evento.data);
      };
      w.onerror = () => {
        if (terminado) return;
        terminado = true;
        clearTimeout(t);
        w.terminate();
        resolver(null);
      };
      w.postMessage({ codigo, pruebas });
    });
  }

  async function evaluar(laboratorio) {
    const codigo = laboratorio.codigo;
    const pruebas = laboratorio.pruebas_ocultas || [];
    const respuesta = await ejecutarPyodide(codigo, pruebas);

    if (respuesta.tipo === "resultado") {
      const aprobado = !respuesta.error && respuesta.resultados.length > 0 && respuesta.resultados.every((r) => r.ok);
      return {
        motor: "pyodide",
        aprobado,
        salida: respuesta.salida || "",
        error: respuesta.error || null,
        diagnostico: respuesta.error ? diagnosticar(respuesta.error) : "",
        resultados: respuesta.resultados || [],
        aviso: null,
      };
    }

    if (respuesta.tipo === "timeout" || respuesta.tipo === "ocupado") {
      return { motor: "pyodide", aprobado: false, salida: "", error: respuesta.mensaje, diagnostico: "", resultados: [], aviso: null };
    }

    // Pyodide no disponible: evaluador instantáneo de respaldo.
    const aviso = "Pyodide no está disponible (¿sin conexión?). Se usó el motor de respaldo con soporte limitado.";
    let respaldo = await ejecutarRespaldoEnWorker(codigo, pruebas);
    if (respaldo === null) {
      try {
        respaldo = Respaldo.evaluar(codigo, pruebas);
      } catch (error) {
        respaldo = { soportado: false, mensaje: String(error.message || error), salida: "", error: null, resultados: [] };
      }
    }
    if (!respaldo.soportado) {
      return { motor: "respaldo", aprobado: false, salida: respaldo.salida || "", error: null, diagnostico: "", resultados: [], aviso: `${aviso} ${respaldo.mensaje}` };
    }
    const aprobado = !respaldo.error && respaldo.resultados.length > 0 && respaldo.resultados.every((r) => r.ok);
    return {
      motor: "respaldo",
      aprobado,
      salida: respaldo.salida || "",
      error: respaldo.error || null,
      diagnostico: respaldo.error ? diagnosticar(respaldo.error) : "",
      resultados: respaldo.resultados || [],
      aviso,
    };
  }

  return { nombre: "python", evaluar, diagnosticar };
})();

window.PythonRunner = PythonRunner;
RunnerRegistry.registrar("python", PythonRunner);
RunnerRegistry.registrar("traza", TrazaRunner);
