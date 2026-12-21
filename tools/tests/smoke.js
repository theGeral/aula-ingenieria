/* Prueba de humo de la app completa con jsdom. */
const fs = require("fs");
const path = require("path");
const jsdomMod = require("jsdom");
const { JSDOM, VirtualConsole } = jsdomMod;

const consolaVirtual = new VirtualConsole();
consolaVirtual.forwardTo ? consolaVirtual.forwardTo(console) : consolaVirtual.sendTo(console);

const base = path.resolve(__dirname, "..", "..");
const scripts = [
  "js/storage.js",
  "js/runners/registry.js",
  "js/runners/traza-runner.js",
  "js/runners/respaldo.js",
  "js/runners/python-runner.js",
  "js/renderer.js",
  "js/app.js",
];

let html = fs.readFileSync(path.join(base, "index.html"), "utf8");
html = html.replace(/<script src="[^"]+"><\/script>/g, "");
html = html.replace("</body>", scripts.map((s) => `<script>${fs.readFileSync(path.join(base, s), "utf8")}</script>`).join("") + "</body>");

const dom = new JSDOM(html, {
  url: "http://localhost:8000/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  virtualConsole: consolaVirtual,
  beforeParse(window) {
    window.fetch = async (ruta) => {
      const archivo = path.join(base, String(ruta).replace(/^\.?\//, ""));
      if (!fs.existsSync(archivo)) return { ok: false, status: 404 };
      return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(archivo, "utf8")) };
    };
  },
});

const { window } = dom;
const { document } = window;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const ir = async (hash) => {
  window.location.hash = hash;
  window.dispatchEvent(new window.HashChangeEvent("hashchange"));
  await esperar(120);
};

const resultados = [];
const comprobar = (nombre, condicion, extra = "") => {
  resultados.push(condicion);
  console.log(`[${condicion ? "OK " : "MAL"}] ${nombre}${extra ? " · " + extra : ""}`);
};

async function dominarFase(id) {
  await ir(`#/programacion/python-sistemas/${id}`);
  for (let i = 0; i < 12; i++) {
    const requisito = document.querySelector("[data-accion='requisito']:not(:checked)");
    if (!requisito) break;
    requisito.click();
    await esperar(30);
  }
  const texto = document.getElementById("bitacora-texto");
  if (!texto) return;
  texto.value = `Bitácora de ${id}: regla aprendida.`;
  texto.dispatchEvent(new window.Event("input", { bubbles: true }));
  document.querySelector("[data-accion='guardar-bitacora']").click();
  await esperar(80);
  document.querySelector("[data-accion='guardar-forzado']")?.click();
  await esperar(80);
  document.querySelector("[data-accion='cerrar-modal']")?.click();
  await esperar(30);
}

(async () => {
  await esperar(150);
  comprobar("campus renderiza las 4 cátedras", document.querySelectorAll(".tarjeta-catedra").length === 4);
  comprobar("progreso global visible", Boolean(document.querySelector(".panel-progreso-global .barra-progreso")));
  comprobar("plan de hoy con 7 días", document.querySelectorAll(".tira-dias .dia").length === 7);
  comprobar("sin racha al empezar", document.querySelectorAll(".tira-dias .dia--hecho").length === 0 && document.body.textContent.includes("Hoy es el día 1"));

  await ir("#/programacion/python-sistemas");
  comprobar("mapa con 5 mundos", document.querySelectorAll(".mundo").length === 5);
  const nodos = document.querySelectorAll(".nodo").length;
  comprobar("mapa con 34 nodos (24 fases + 5 jefes + 5 exámenes)", nodos === 34, `nodos=${nodos}`);
  comprobar("solo la primera fase está disponible", document.querySelectorAll(".nodo--disponible").length === 1);
  comprobar("los 5 exámenes aparecen en el mapa", document.querySelectorAll(".nodo--examen").length === 5);

  const examen = JSON.parse(fs.readFileSync(path.join(base, "curriculum/programacion/python-sistemas/sesiones/examen-01.json"), "utf8"));
  const uiBaseExamen = { nivel: 0, pestana: "laboratorio", codigo: examen.laboratorio.plantilla_codigo, consola: [], resultados: null, trazaRespuestas: [], trazaResultado: null, bugSeleccion: null, bugComprobado: false, bugDiagnostico: "" };
  const renderExamen = ({ guardada = null, ...extra } = {}) =>
    window.eval(`Renderer.laboratorio(${JSON.stringify({ sesion: examen, ui: { ...uiBaseExamen, ...extra }, examen: true, guardada })})`);
  const htmlExamen = renderExamen();
  comprobar("examen sin pistas ni Cazador", !htmlExamen.includes("Cazador de Errores") && !htmlExamen.includes("Pistas") && !htmlExamen.includes("Laboratorio"));
  comprobar("examen con cronómetro abre con puerta de inicio", htmlExamen.includes("Examen cronometrado") && htmlExamen.includes("Comenzar examen") && htmlExamen.includes("15:00") && !htmlExamen.includes("editor-codigo"));
  const htmlIniciado = renderExamen({ examenIniciado: true, examenFin: Date.now() + 60000 });
  comprobar("examen iniciado muestra reloj y editor", htmlIniciado.includes('id="examen-reloj"') && htmlIniciado.includes('id="editor-codigo"') && !htmlIniciado.includes("Comenzar examen"));
  const htmlAgotado = renderExamen({ examenIniciado: true, examenAgotado: true, examenFin: Date.now() - 1 });
  comprobar("examen agotado bloquea editor y ejecución", htmlAgotado.includes("TIEMPO AGOTADO") && htmlAgotado.includes("readonly") && htmlAgotado.includes('data-accion="ejecutar" disabled'));
  const resultadoFalso = { motor: "respaldo", aprobado: false, resultados: Array.from({ length: 8 }, (_, i) => ({ ok: i < 4, error: null })) };
  const htmlPuntuacion = window.eval(`Renderer.pruebas(${JSON.stringify(resultadoFalso)}, 8)`);
  comprobar("pruebas de examen muestran puntuación X/8 y porcentaje", htmlPuntuacion.includes("Puntuación del examen") && htmlPuntuacion.includes("4/8") && htmlPuntuacion.includes("50 %"));
  const htmlHistorial = renderExamen({ guardada: { examen: { mejor: { aprobadas: 6, total: 8 }, intentos: 2, ultimo: null } } });
  comprobar("examen muestra mejor puntuación e intentos", htmlHistorial.includes("6/8") && htmlHistorial.includes("2 intentos"));

  await ir("#/programacion/python-sistemas/sesion-01");
  comprobar("aula renderiza pizarra", Boolean(document.querySelector("#seccion-pizarra")));
  comprobar("aula renderiza clase guiada", Boolean(document.querySelector("#seccion-clase")));
  comprobar("aula renderiza laboratorio", Boolean(document.querySelector("#seccion-laboratorio")));
  comprobar("aula renderiza bitácora", Boolean(document.querySelector("#seccion-bitacora")));
  comprobar("aduana se abre en modal", Boolean(document.querySelector("#modal-aduana")));

  document.querySelectorAll("#modal-aduana .aduana-opcion")[0].click();
  await esperar(50);
  comprobar("aduana responde con feedback", Boolean(document.querySelector("#modal-aduana .feedback")));
  document.querySelector("[data-accion='cerrar-aduana']").click();
  await esperar(80);
  comprobar("aduana se marca superada", !document.querySelector("#modal-aduana") && document.querySelector("#seccion-aduana").textContent.includes("superada"));

  const antes = document.querySelector("#seccion-pizarra .contador").textContent;
  document.querySelector("[data-accion='pizarra-siguiente']").click();
  await esperar(50);
  comprobar("pizarra avanza de tarjeta", antes !== document.querySelector("#seccion-pizarra .contador").textContent);

  comprobar("lecturas de biblioteca visibles", Boolean(document.querySelector("#seccion-lecturas")));
  comprobar("lecturas con citación y sin ruta local", Boolean(document.querySelector("#seccion-lecturas .lectura-item")) && !document.querySelector("[data-accion='ruta-libro']"));

  const diagnostico = document.getElementById("bug-diagnostico");
  comprobar("cazador pide diagnóstico escrito", Boolean(diagnostico));
  diagnostico.value = "El promedio divide entre cero cuando la lista está vacía.";
  diagnostico.dispatchEvent(new window.Event("input", { bubbles: true }));
  document.querySelector("[data-accion='bug-opcion']").click();
  await esperar(30);
  comprobar("comprobar se habilita con diagnóstico y opción", !document.querySelector("[data-accion='bug-comprobar']").disabled);
  document.querySelector("[data-accion='bug-comprobar']").click();
  await esperar(30);
  comprobar("cazador muestra explicación y tu diagnóstico", document.querySelector("#seccion-laboratorio").textContent.includes("Tu diagnóstico"));

  // Traza: corregir con respuestas correctas
  const entradasTraza = Array.from(document.querySelectorAll("[data-traza]"));
  comprobar("laboratorio de traza con campos", entradasTraza.length === 4, `campos=${entradasTraza.length}`);

  // Desbloquear 01-03 y llegar a la sesión Python 04
  await dominarFase("sesion-01");
  await dominarFase("sesion-02");
  await dominarFase("sesion-03");
  await ir("#/programacion/python-sistemas/sesion-04");
  const editor = document.getElementById("editor-codigo");
  comprobar("editor disponible en sesión python", Boolean(editor));

  editor.value = `def sumar_hasta(limite):
    total = 0
    actual = 1
    while actual <= limite:
        total = total + actual
        actual = actual + 1
    return total
`;
  editor.dispatchEvent(new window.Event("input", { bubbles: true }));
  const borradorGuardado = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1")).sesiones["sesion-04"]?.borrador;
  comprobar("el borrador del editor se persiste", (borradorGuardado || "").includes("sumar_hasta"));
  document.querySelector("[data-accion='ejecutar']").click();
  await esperar(400);
  comprobar("ejecución aprueba las pruebas", Boolean(document.querySelector("#resultados .feedback--ok")), document.querySelector("#resultados")?.textContent.trim().slice(0, 90));
  comprobar("solución razonada tras aprobar", document.getElementById("solucion-razonada").textContent.includes("Solución razonada"));
  comprobar("la consola informa APROBADO", document.getElementById("consola").textContent.includes("APROBADO"));

  // Una solución incorrecta debe fallar
  editor.value = "def sumar_hasta(limite):\n    return 0\n";
  editor.dispatchEvent(new window.Event("input", { bubbles: true }));
  document.querySelector("[data-accion='ejecutar']").click();
  await esperar(400);
  comprobar("ejecución detecta solución incorrecta", Boolean(document.querySelector("#resultados .feedback--mal")));
  comprobar("sin solución razonada cuando falla", !document.getElementById("solucion-razonada").textContent.includes("Solución razonada"));

  // Niveles: 3 niveles, el 2 cambia la plantilla
  const botonesNivel = document.querySelectorAll("[data-accion='nivel']");
  comprobar("selector de 3 niveles", botonesNivel.length === 3, `niveles=${botonesNivel.length}`);
  document.querySelector("[data-accion='nivel'][data-nivel='1']").click();
  await esperar(60);
  comprobar("cambiar de nivel carga su plantilla", document.getElementById("editor-codigo").value.includes("escribe el while"));

  // Guardar sin aprobar: aviso suave antes de dominar
  document.getElementById("bitacora-texto").value = "Un ciclo necesita invariante y progreso.";
  document.getElementById("bitacora-texto").dispatchEvent(new window.Event("input", { bubbles: true }));
  document.querySelector("[data-accion='guardar-bitacora']").click();
  await esperar(80);
  comprobar("aviso si guardas sin aprobar", document.getElementById("modal-raiz").textContent.includes("Laboratorio sin aprobar"));
  document.querySelector("[data-accion='guardar-forzado']").click();
  await esperar(120);
  comprobar("guardar partida muestra confirmación", document.body.textContent.includes("¡Fase dominada!"));
  const datos = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("fase queda dominada en el cartucho", datos.sesiones["sesion-04"]?.estado === "dominado");

  await ir("#/programacion/python-sistemas");
  const botonRepaso = document.querySelector("[data-accion='modo-repaso']");
  comprobar("modo repaso disponible con fases dominadas", Boolean(botonRepaso));
  botonRepaso.click();
  await esperar(200);
  comprobar("repaso abre una fase dominada con aviso", Boolean(document.querySelector(".repaso-banner")));

  // Bitácora vacía no debe guardar; la aduana trae antes la pregunta fallada
  window.eval(`StorageAdapter.registrarAduana("sesion-01#0", false)`);
  const pendientes = window.eval("StorageAdapter.repasoPendientes()");
  comprobar("un fallo de aduana queda pendiente de repaso", pendientes.some((p) => p.clave === "sesion-01#0"));
  await ir("#/programacion/python-sistemas/sesion-05");
  const modalAduana = document.getElementById("modal-aduana");
  comprobar("la aduana incluye la pregunta fallada", Boolean(modalAduana) && modalAduana.textContent.includes("REPASO ESPACIADO") && modalAduana.textContent.includes("Pregunta 1 de 2"));
  document.querySelector("#modal-aduana .aduana-opcion[data-indice='0']").click();
  await esperar(40);
  comprobar("acertar el repaso aplaza la pregunta", !window.eval("StorageAdapter.repasoPendientes()").some((p) => p.clave === "sesion-01#0"));
  document.querySelector("[data-accion='aduana-siguiente']").click();
  await esperar(40);
  comprobar("la aduana avanza a la pregunta de la sesión", document.getElementById("modal-aduana").textContent.includes("Pregunta 2 de 2"));
  const s05 = JSON.parse(fs.readFileSync(path.join(base, "curriculum/programacion/python-sistemas/sesiones/sesion-05.json"), "utf8"));
  document.querySelector(`#modal-aduana .aduana-opcion[data-indice='${s05.aduana_repaso.correcta}']`).click();
  await esperar(40);
  document.querySelector("[data-accion='cerrar-aduana']").click();
  await esperar(80);

  document.querySelector("[data-accion='guardar-bitacora']").click();
  await esperar(80);
  const cartucho = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("bitácora vacía se rechaza", document.getElementById("modal-raiz").textContent.includes("Bitácora vacía") && cartucho.sesiones["sesion-05"]?.estado !== "dominado");

  // Repaso del día: cola intercalada que empieza por lo vencido
  window.eval(`StorageAdapter.registrarAduana("sesion-01#0", false)`);
  const s01 = JSON.parse(fs.readFileSync(path.join(base, "curriculum/programacion/python-sistemas/sesiones/sesion-01.json"), "utf8"));
  await ir("#/repaso");
  comprobar("repaso del día abre la sala", Boolean(document.querySelector(".repaso-item")));
  comprobar("el repaso empieza por la pregunta vencida", document.querySelector(".repaso-item").textContent.includes(s01.aduana_repaso.pregunta.slice(0, 30)));
  comprobar("el repaso mezcla tipos de actividad", document.body.textContent.includes("1 / 8"));
  let pasosRepaso = 0;
  const vistos = { explica: false, mcq: false };
  while (!document.querySelector(".repaso-resumen") && pasosRepaso < 12) {
    if (document.getElementById("repaso-texto")) {
      vistos.explica = true;
      const area = document.getElementById("repaso-texto");
      area.value = "Con mis palabras: separo el contrato de la implementación.";
      area.dispatchEvent(new window.Event("input", { bubbles: true }));
      document.querySelector("[data-accion='repaso-referencia']")?.click();
      await esperar(20);
      document.querySelector("[data-accion='repaso-autoevaluar'][data-valor='2']")?.click();
      await esperar(20);
    } else {
      vistos.mcq = true;
      document.querySelector("[data-accion='repaso-opcion']")?.click();
      await esperar(20);
    }
    document.querySelector("[data-accion='repaso-siguiente']")?.click();
    await esperar(30);
    pasosRepaso++;
  }
  comprobar("el repaso intercala autoexplicación y opción múltiple", vistos.explica && vistos.mcq, `explica=${vistos.explica} mcq=${vistos.mcq}`);
  comprobar("el repaso completa la cola y muestra resumen", Boolean(document.querySelector(".repaso-resumen")));
  const repasoDia = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1")).repasoDia;
  comprobar("completar el repaso guarda la racha del día", repasoDia?.racha === 1);
  await ir("#/");
  comprobar("el campus muestra la racha del repaso", document.body.textContent.includes("Racha de 1 día") && document.querySelectorAll(".tira-dias .dia--hecho").length === 1);

  // Racha con fechas simuladas: consecutiva sube, mismo día no cambia, hueco reinicia
  const rachas = window.eval(`(() => {
    StorageAdapter.completarRepaso("2027-01-01");
    StorageAdapter.completarRepaso("2027-01-02");
    const a = StorageAdapter.repasoDia().racha;
    StorageAdapter.completarRepaso("2027-01-02");
    const b = StorageAdapter.repasoDia().racha;
    StorageAdapter.completarRepaso("2027-01-05");
    const c = StorageAdapter.repasoDia().racha;
    return [a, b, c];
  })()`);
  comprobar("racha: sube si es consecutiva, no cambia el mismo día y reinicia tras un hueco", rachas.join(",") === "2,2,1", `rachas=${rachas.join(",")}`);

  // Examen: puerta de inicio, cronómetro persistente y bloqueo al agotarse
  await dominarFase("sesion-05");
  await dominarFase("jefe-01");
  await ir("#/programacion/python-sistemas/examen-01");
  comprobar("examen disponible tras el jefe", Boolean(document.querySelector("[data-accion='iniciar-examen']")));
  document.querySelector("[data-accion='iniciar-examen']").click();
  await esperar(150);
  const cartuchoExamen = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("examen inicia el cronómetro y lo persiste", Boolean(document.getElementById("examen-reloj")) && typeof cartuchoExamen.sesiones["examen-01"]?.examenInicio === "number");
  window.eval("App.estado.ui.examenFin = Date.now() - 1;");
  await esperar(1200);
  const cartuchoAgotado = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("tiempo agotado bloquea el editor", document.getElementById("editor-codigo")?.hasAttribute("readonly") === true && document.body.textContent.includes("TIEMPO AGOTADO"));
  comprobar("el intento agotado queda registrado con puntuación", cartuchoAgotado.sesiones["examen-01"]?.examen?.ultimo?.agotado === true && Boolean(document.querySelector("#resultados .puntuacion")));

  // Taller de proyectos: guiado (hitos + pruebas) y libre (rúbrica + cierre)
  await ir("#/programacion/python-sistemas");
  document.querySelector("[data-accion='abrir-taller']").click();
  await esperar(300);
  comprobar("el taller lista los 4 proyectos", document.querySelectorAll(".tarjeta-taller").length === 4);
  comprobar("el taller separa guiados y libres", document.body.textContent.includes("Proyectos guiados") && document.body.textContent.includes("Proyectos libres"));
  document.querySelector("[data-accion='abrir-proyecto'][data-id='proyecto-01']").click();
  await esperar(300);
  comprobar("el proyecto guiado abre con sus 3 hitos y editor", document.querySelectorAll(".hito-item").length === 3 && Boolean(document.getElementById("editor-codigo")));
  const proyecto01 = JSON.parse(fs.readFileSync(path.join(base, "curriculum/programacion/python-sistemas/talleres/proyecto-01.json"), "utf8"));
  document.querySelector("[data-accion='hito'][data-id='hito-2']").click();
  await esperar(80);
  comprobar("cambiar de hito carga su plantilla", document.getElementById("editor-codigo").value.includes("def resumir"));
  document.querySelector("[data-accion='hito'][data-id='hito-1']").click();
  await esperar(80);
  const editorProyecto = document.getElementById("editor-codigo");
  editorProyecto.value = proyecto01.hitos[0].solucion_razonada.codigo;
  editorProyecto.dispatchEvent(new window.Event("input", { bubbles: true }));
  document.querySelector("[data-accion='ejecutar-proyecto']").click();
  await esperar(500);
  comprobar("el hito se aprueba con la solución de referencia", Boolean(document.querySelector("#resultados .feedback--ok")));
  const cartuchoTaller = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("el hito aprobado queda en el cartucho", cartuchoTaller.proyectos["proyecto-01"]?.hitos["hito-1"]?.aprobado === true);
  comprobar("el hito muestra su solución razonada tras aprobar", document.getElementById("solucion-razonada").textContent.includes("Solución razonada"));

  await ir("#/programacion/python-sistemas/taller");
  document.querySelector("[data-accion='abrir-proyecto'][data-id='proyecto-03']").click();
  await esperar(300);
  comprobar("el proyecto libre muestra su rúbrica", document.querySelectorAll(".lista-rubrica input").length >= 5);
  comprobar("completar está bloqueado sin marcar la rúbrica", document.getElementById("boton-completar-proyecto").disabled);
  document.querySelectorAll(".lista-rubrica input").forEach((casilla) => casilla.click());
  await esperar(50);
  comprobar("marcar la rúbrica habilita completar", !document.getElementById("boton-completar-proyecto").disabled);
  document.getElementById("boton-completar-proyecto").click();
  await esperar(120);
  const cartuchoLibre = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("el proyecto libre completado queda en el cartucho", cartuchoLibre.proyectos["proyecto-03"]?.completado === true);

  // Proyecto de trabajo real: incidente con postmortem
  await ir("#/programacion/python-sistemas/taller");
  document.querySelector("[data-accion='abrir-proyecto'][data-id='proyecto-04']").click();
  await esperar(300);
  comprobar("el incidente muestra alarma, logs y enfoque", Boolean(document.querySelector(".incidente-panel")) && document.body.textContent.includes("login_5xx_rate"));
  document.querySelector("[data-accion='hito'][data-id='hito-3']").click();
  await esperar(80);
  comprobar("el hito de artefacto abre el postmortem", Boolean(document.getElementById("artefacto-texto")));
  const postmortem = document.getElementById("artefacto-texto");
  postmortem.value = "x".repeat(400);
  postmortem.dispatchEvent(new window.Event("input", { bubbles: true }));
  comprobar("aprobar sigue bloqueado sin checklist", document.getElementById("boton-aprobar-artefacto").disabled);
  document.querySelectorAll(".lista-rubrica input").forEach((casilla) => casilla.click());
  await esperar(40);
  comprobar("postmortem y checklist habilitan aprobar", !document.getElementById("boton-aprobar-artefacto").disabled);
  document.getElementById("boton-aprobar-artefacto").click();
  await esperar(120);
  const cartuchoPostmortem = JSON.parse(window.localStorage.getItem("aula.ingenieria.progreso.v1"));
  comprobar("el postmortem aprobado queda en el cartucho", cartuchoPostmortem.proyectos["proyecto-04"]?.hitos["hito-3"]?.aprobado === true);

  const fallos = resultados.filter((r) => !r).length;
  console.log(fallos ? `\n${fallos} comprobaciones fallaron` : "\nTodas las comprobaciones pasaron");
  window.close();
  process.exit(fallos ? 1 : 0);
})();
