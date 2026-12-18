/* ============================================================
   App · enrutador por hash, estado global y control de la interfaz.
   Rutas:
     #/                                       Campus
     #/<catedra>/<asignatura>                 Mapa de mundos
     #/<catedra>/<asignatura>/<sesion>        Aula en modo foco
   ============================================================ */
const App = (() => {
  const RAIZ = "curriculum/";
  const cache = new Map();
  const cursosCargados = new Map();
  const uiPorSesion = new Map();
  const uiProyectos = new Map();
  let uiRepaso = null;
  let relojExamen = null;

  const estado = {
    manifiesto: null,
    curso: null,
    sesion: null,
    fase: null,
    taller: null,
    proyecto: null,
    biblioteca: null,
    baseCurso: null,
    repaso: false,
    ruta: { catedra: null, asignatura: null, sesionId: null },
    ui: null,
  };

  function esc(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  async function cargarJson(ruta) {
    if (cache.has(ruta)) return cache.get(ruta);
    const respuesta = await fetch(ruta);
    if (!respuesta.ok) throw new Error(`No se pudo cargar ${ruta} (HTTP ${respuesta.status}). ¿Estás sirviendo la carpeta con un servidor estático?`);
    const datos = await respuesta.json();
    cache.set(ruta, datos);
    return datos;
  }

  async function manifiesto() {
    if (!estado.manifiesto) estado.manifiesto = await cargarJson(RAIZ + "manifest.json");
    return estado.manifiesto;
  }

  let bibliotecaCache;
  async function bibliotecaDatos() {
    if (bibliotecaCache !== undefined) return bibliotecaCache;
    try {
      bibliotecaCache = await cargarJson(RAIZ + "biblioteca.json");
    } catch (error) {
      bibliotecaCache = null;
    }
    return bibliotecaCache;
  }

  async function cargarCurso(catedraId, asignaturaId) {
    const datos = await manifiesto();
    const catedra = datos.catedras.find((c) => c.id === catedraId);
    const asignatura = catedra?.asignaturas.find((a) => a.id === asignaturaId);
    if (!catedra || !asignatura) throw new Error("Cátedra o asignatura inexistente.");
    const curso = await cargarJson(asignatura.curso);
    cursosCargados.set(`${catedraId}/${asignaturaId}`, curso);
    return { catedra, asignatura, curso };
  }

  function baseDeCurso(asignatura) {
    return asignatura.curso.replace(/curso\.json$/, "");
  }

  function fasesDisponibles(curso) {
    return curso.fases.filter((f) => f.disponible);
  }

  function estadosDe(curso) {
    const progreso = StorageAdapter.todo();
    const disponibles = fasesDisponibles(curso);
    const estados = new Map();
    for (const fase of curso.fases) {
      const guardada = progreso.sesiones[fase.id];
      let valor;
      if (!fase.disponible) valor = "preparacion";
      else if (guardada?.estado === "dominado") valor = "dominado";
      else {
        const indice = disponibles.findIndex((f) => f.id === fase.id);
        const previa = indice > 0 ? disponibles[indice - 1] : null;
        const previaLista = !previa || progreso.sesiones[previa.id]?.estado === "dominado";
        if (!previaLista) valor = "bloqueado";
        else if (guardada) valor = "en_curso";
        else valor = "disponible";
      }
      estados.set(fase.id, valor);
    }
    return estados;
  }

  function migas(partes) {
    const nodo = document.getElementById("migas");
    if (!nodo) return;
    nodo.innerHTML = partes
      .map((parte, indice) => {
        const contenido = parte.href ? `<a href="${esc(parte.href)}">${esc(parte.texto)}</a>` : `<span>${esc(parte.texto)}</span>`;
        return (indice ? '<span class="sep">›</span>' : "") + contenido;
      })
      .join("");
  }

  /* ------------------------------ Vistas ------------------------------ */
  async function vistaCampus() {
    detenerReloj();
    estado.ruta = { catedra: null, asignatura: null, sesionId: null };
    estado.curso = null;
    estado.sesion = null;
    estado.fase = null;
    estado.proyecto = null;
    estado.ui = null;
    const datos = await manifiesto();
    const cursos = [];
    for (const catedra of datos.catedras) {
      for (const asignatura of catedra.asignaturas) {
        const curso = await cargarJson(asignatura.curso);
        cursosCargados.set(`${catedra.id}/${asignatura.id}`, curso);
        const progreso = StorageAdapter.todo();
        const disponibles = fasesDisponibles(curso);
        const dominadas = disponibles.filter((f) => progreso.sesiones[f.id]?.estado === "dominado").length;
        cursos.push({ clave: `${catedra.id}/${asignatura.id}`, curso, dominadas, total: disponibles.length });
      }
    }
    migas([{ texto: "Campus" }]);
    const repasoDia = StorageAdapter.repasoDia();
    document.getElementById("app").innerHTML = Renderer.campus({
      manifiesto: datos,
      cursos,
      progreso: StorageAdapter.todo(),
      repaso: {
        pendientes: StorageAdapter.repasoPendientes().length,
        racha: repasoDia.racha,
        dias: tiraDeRacha(repasoDia),
        mensaje: mensajeDeRacha(repasoDia),
      },
    });
    document.title = "Aula de Ingeniería · Campus";
  }

  async function vistaMapa(catedraId, asignaturaId) {
    detenerReloj();
    const { catedra, asignatura, curso } = await cargarCurso(catedraId, asignaturaId);
    estado.curso = curso;
    estado.sesion = null;
    estado.fase = null;
    estado.proyecto = null;
    estado.ui = null;
    estado.ruta = { catedra: catedraId, asignatura: asignaturaId, sesionId: null };
    migas([{ texto: "Campus", href: "#/" }, { texto: catedra.titulo }, { texto: asignatura.titulo }]);
    const estados = estadosDe(curso);
    const puedeRepaso = [...estados.values()].includes("dominado");
    document.getElementById("app").innerHTML = Renderer.mapa({ curso, estados, puedeRepaso });
    document.title = `${curso.titulo} · Aula de Ingeniería`;
  }

  /* --------------------------- Repaso del día --------------------------- */
  function fechaISO(fecha) {
    const dos = (n) => String(n).padStart(2, "0");
    return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
  }

  function hoyISO() {
    return fechaISO(new Date());
  }

  function diasEntre(desde, hasta) {
    const a = new Date(desde + "T00:00:00");
    const b = new Date(hasta + "T00:00:00");
    return Math.round((b - a) / 86400000);
  }

  function tiraDeRacha({ ultimo, racha }, total = 7) {
    const dias = [];
    const hoy = new Date();
    for (let i = total - 1; i >= 0; i--) {
      const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i);
      const iso = fechaISO(fecha);
      let hecho = false;
      if (ultimo && racha > 0) {
        const distancia = diasEntre(iso, ultimo);
        hecho = distancia >= 0 && distancia <= racha - 1;
      }
      dias.push({ fecha: iso, etiqueta: ["D", "L", "M", "X", "J", "V", "S"][fecha.getDay()], hecho, hoy: i === 0 });
    }
    return dias;
  }

  function mensajeDeRacha({ ultimo, racha }) {
    if (!ultimo) return "Aún no hay racha. Hoy es el día 1: con 10 minutos alcanza.";
    const diferencia = diasEntre(ultimo, hoyISO());
    if (diferencia <= 0) return "Repaso hecho hoy. La racha está a salvo.";
    if (diferencia === 1) return "Ayer repasaste. Hoy toca no romper la cadena.";
    return `La racha se cortó hace ${diferencia} días. Nunca dos seguidos: hoy reinicias con 10 minutos.`;
  }

  function hashTexto(texto) {
    let hash = 2166136261;
    for (let i = 0; i < texto.length; i++) {
      hash ^= texto.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function crearUiRepaso() {
    return {
      items: null,
      indice: 0,
      seleccion: null,
      respondida: false,
      texto: "",
      referenciaVisible: false,
      autoevaluacion: null,
      aciertos: 0,
      fallos: 0,
      explicadas: 0,
      terminado: false,
      dia: null,
    };
  }

  /* Arma la cola del día: hasta 3 preguntas vencidas del repaso espaciado,
     luego un ciclo intercalado de autoexplicación, aduana y Cazador, con una
     sola pregunta por sesión y en orden determinista según la fecha. */
  async function construirRepasoDiario() {
    const fecha = hoyISO();
    const datos = await manifiesto();
    const pool = { aduana: [], bug: [], explica: [] };
    const vencidas = new Set(StorageAdapter.repasoPendientes().map((p) => p.clave));
    for (const catedra of datos.catedras) {
      for (const asignatura of catedra.asignaturas) {
        const curso = await cargarJson(asignatura.curso);
        const base = baseDeCurso(asignatura);
        for (const fase of curso.fases) {
          if (!fase.disponible || !fase.archivo) continue;
          let sesion;
          try {
            sesion = await cargarJson(base + fase.archivo);
          } catch (error) {
            continue;
          }
          if (sesion.aduana_repaso) {
            const clave = claveAduana(fase.id, 0);
            pool.aduana.push({ tipo: "aduana", clave, sesionId: fase.id, titulo: sesion.titulo, aduana: sesion.aduana_repaso, pendiente: vencidas.has(clave) });
          }
          if (sesion.laboratorio?.bug_hunt) {
            pool.bug.push({ tipo: "bug", clave: `bug:${fase.id}`, sesionId: fase.id, titulo: sesion.titulo, bug: sesion.laboratorio.bug_hunt });
          }
          const referencia = [sesion.pizarra?.modelo_mental, ...(sesion.pizarra?.invariantes || []).slice(0, 2)].filter(Boolean);
          if (referencia.length) {
            pool.explica.push({ tipo: "explica", clave: `explica:${fase.id}`, sesionId: fase.id, titulo: sesion.titulo, referencia });
          }
        }
      }
    }
    for (const tipo of Object.keys(pool)) {
      pool[tipo].sort((a, b) => hashTexto(fecha + a.clave) - hashTexto(fecha + b.clave));
    }
    pool.aduana.sort((a, b) => Number(b.pendiente) - Number(a.pendiente));

    const items = [];
    const usadas = new Set();
    function tomar(tipo) {
      while (pool[tipo].length) {
        const item = pool[tipo].shift();
        if (usadas.has(item.sesionId)) continue;
        usadas.add(item.sesionId);
        items.push(item);
        return true;
      }
      return false;
    }
    let debidos = 0;
    while (debidos < 3 && pool.aduana.length && pool.aduana[0].pendiente) {
      const item = pool.aduana.shift();
      if (usadas.has(item.sesionId)) continue;
      usadas.add(item.sesionId);
      items.push(item);
      debidos += 1;
    }
    const ciclo = ["explica", "aduana", "bug", "aduana"];
    let vuelta = 0;
    while (items.length < 8 && vuelta < 64) {
      tomar(ciclo[vuelta % ciclo.length]);
      vuelta += 1;
    }
    return items;
  }

  async function vistaRepaso() {
    detenerReloj();
    estado.ruta = { catedra: null, asignatura: null, sesionId: null };
    estado.curso = null;
    estado.sesion = null;
    estado.fase = null;
    estado.proyecto = null;
    estado.ui = null;
    if (!uiRepaso) uiRepaso = crearUiRepaso();
    if (!uiRepaso.items) uiRepaso.items = await construirRepasoDiario();
    migas([{ texto: "Campus", href: "#/" }, { texto: "Repaso del día" }]);
    renderRepaso();
    document.title = "Repaso del día · Aula de Ingeniería";
  }

  function renderRepaso() {
    document.getElementById("app").innerHTML = Renderer.repaso({
      ui: uiRepaso,
      total: uiRepaso.items?.length || 0,
      dia: StorageAdapter.repasoDia(),
    });
  }

  function itemRepaso() {
    return uiRepaso && uiRepaso.items ? uiRepaso.items[uiRepaso.indice] || null : null;
  }

  function responderRepaso(indice) {
    const item = itemRepaso();
    if (!item || item.tipo === "explica" || uiRepaso.respondida) return;
    const datos = item.tipo === "aduana" ? item.aduana : item.bug;
    uiRepaso.seleccion = indice;
    uiRepaso.respondida = true;
    const correcta = indice === datos.correcta;
    if (correcta) uiRepaso.aciertos += 1;
    else uiRepaso.fallos += 1;
    if (item.tipo === "aduana") StorageAdapter.registrarAduana(item.clave, correcta);
    renderRepaso();
  }

  function autoevaluarRepaso(valor) {
    const item = itemRepaso();
    if (!item || item.tipo !== "explica" || uiRepaso.autoevaluacion !== null) return;
    uiRepaso.autoevaluacion = valor;
    uiRepaso.explicadas += 1;
    if (valor === 2) uiRepaso.aciertos += 1;
    else if (valor === 0) uiRepaso.fallos += 1;
    renderRepaso();
  }

  function siguienteRepaso() {
    if (!uiRepaso || !uiRepaso.items) return;
    if (uiRepaso.indice + 1 >= uiRepaso.items.length) {
      uiRepaso.terminado = true;
      uiRepaso.dia = StorageAdapter.completarRepaso(hoyISO());
    } else {
      uiRepaso.indice += 1;
    }
    uiRepaso.seleccion = null;
    uiRepaso.respondida = false;
    uiRepaso.texto = "";
    uiRepaso.referenciaVisible = false;
    uiRepaso.autoevaluacion = null;
    renderRepaso();
  }

  function sincronizarRepaso() {
    const area = document.getElementById("repaso-texto");
    if (area && uiRepaso) uiRepaso.texto = area.value;
  }

  /* ---------------------------- Taller de proyectos ---------------------------- */
  async function cargarIndiceTaller(asignatura) {
    return cargarJson(baseDeCurso(asignatura) + "talleres/indice.json");
  }

  function crearUiProyecto(proyecto, guardado) {
    const hitos = proyecto.hitos || [];
    const primero = hitos.length ? hitos[0].id : "libre";
    let hitoId = primero;
    if (guardado?.hitoActual && (!hitos.length || hitos.some((hito) => hito.id === guardado.hitoActual))) {
      hitoId = guardado.hitoActual;
    }
    const hito = hitos.find((h) => h.id === hitoId);
    const borrador = guardado?.hitos?.[hitoId]?.borrador;
    return {
      hitoId,
      codigo: typeof borrador === "string" ? borrador : (hito?.plantilla_codigo ?? hito?.plantilla ?? proyecto.plantilla_codigo ?? ""),
      consola: [],
      resultados: null,
      ejecutando: false,
    };
  }

  async function vistaTaller(catedraId, asignaturaId) {
    detenerReloj();
    const { asignatura } = await cargarCurso(catedraId, asignaturaId);
    estado.ruta = { catedra: catedraId, asignatura: asignaturaId, sesionId: null };
    estado.curso = null;
    estado.sesion = null;
    estado.fase = null;
    estado.proyecto = null;
    estado.ui = null;
    estado.taller = await cargarIndiceTaller(asignatura);
    const detalles = {};
    for (const entrada of estado.taller.proyectos || []) {
      try {
        const proyecto = await cargarJson(baseDeCurso(asignatura) + entrada.archivo);
        detalles[entrada.id] = { total: entrada.tipo === "guiado" ? (proyecto.hitos || []).length : (proyecto.rubrica || []).length };
      } catch (error) {
        detalles[entrada.id] = { total: 0 };
      }
    }
    migas([
      { texto: "Campus", href: "#/" },
      { texto: asignatura.titulo, href: `#/${catedraId}/${asignaturaId}` },
      { texto: "Taller" },
    ]);
    document.getElementById("app").innerHTML = Renderer.taller({ indice: estado.taller, progreso: StorageAdapter.proyectos(), detalles });
    document.title = "Taller de proyectos · Aula de Ingeniería";
  }

  async function vistaProyecto(catedraId, asignaturaId, proyectoId) {
    detenerReloj();
    const { asignatura } = await cargarCurso(catedraId, asignaturaId);
    const indice = await cargarIndiceTaller(asignatura);
    const entrada = (indice.proyectos || []).find((p) => p.id === proyectoId);
    if (!entrada) throw new Error(`El proyecto ${proyectoId} no existe.`);
    const proyecto = await cargarJson(baseDeCurso(asignatura) + entrada.archivo);
    estado.ruta = { catedra: catedraId, asignatura: asignaturaId, sesionId: null };
    estado.taller = indice;
    estado.proyecto = proyecto;
    estado.curso = null;
    estado.sesion = null;
    estado.fase = null;
    estado.biblioteca = await bibliotecaDatos();
    if (!uiProyectos.has(proyectoId)) uiProyectos.set(proyectoId, crearUiProyecto(proyecto, StorageAdapter.proyecto(proyectoId)));
    estado.ui = uiProyectos.get(proyectoId);
    migas([
      { texto: "Campus", href: "#/" },
      { texto: asignatura.titulo, href: `#/${catedraId}/${asignaturaId}` },
      { texto: "Taller", href: `#/${catedraId}/${asignaturaId}/taller` },
      { texto: proyecto.titulo },
    ]);
    renderProyecto();
    document.title = `${proyecto.titulo} · Taller`;
  }

  function renderProyecto() {
    document.getElementById("app").innerHTML = Renderer.proyecto({
      proyecto: estado.proyecto,
      ui: estado.ui,
      guardado: StorageAdapter.proyecto(estado.proyecto.id),
      biblioteca: estado.biblioteca,
    });
    conectarEditor();
  }

  function cambiarHito(hitoId) {
    if (!estado.proyecto || !estado.ui) return;
    sincronizarEditor();
    StorageAdapter.guardarHitoProyecto(estado.proyecto.id, estado.ui.hitoId, { borrador: estado.ui.codigo });
    const hito = (estado.proyecto.hitos || []).find((h) => h.id === hitoId);
    estado.ui.hitoId = hitoId;
    const guardado = StorageAdapter.proyecto(estado.proyecto.id);
    const borrador = guardado?.hitos?.[hitoId]?.borrador;
    estado.ui.codigo = typeof borrador === "string" ? borrador : (hito?.plantilla_codigo ?? hito?.plantilla ?? "");
    estado.ui.resultados = null;
    estado.ui.consola = [];
    StorageAdapter.guardarHitoProyecto(estado.proyecto.id, hitoId, { borrador: estado.ui.codigo, actual: true });
    renderProyecto();
  }

  function marcarProyectoSiCompleto() {
    if (!estado.proyecto) return;
    const guardado = StorageAdapter.proyecto(estado.proyecto.id);
    const todos = (estado.proyecto.hitos || []).every((h) => guardado?.hitos?.[h.id]?.aprobado);
    if (todos) StorageAdapter.completarProyecto(estado.proyecto.id);
  }

  async function ejecutarProyecto() {
    if (!estado.proyecto || !estado.ui || estado.ui.ejecutando) return;
    const hito = (estado.proyecto.hitos || []).find((h) => h.id === estado.ui.hitoId);
    if (!hito || hito.tipo === "artefacto") return;
    const editor = document.getElementById("editor-codigo");
    if (editor) estado.ui.codigo = editor.value;
    const motor = RunnerRegistry.obtener(hito.motor || "python");
    if (!motor) {
      aviso("Motor no disponible", `No hay motor registrado para "${hito.motor || "python"}".`);
      return;
    }
    estado.ui.ejecutando = true;
    let resultado;
    try {
      resultado = await motor.evaluar({ ...hito, codigo: estado.ui.codigo, pruebas_ocultas: hito.pruebas_ocultas || [] });
    } catch (error) {
      resultado = { motor: hito.motor || "python", aprobado: false, salida: "", error: String(error.message || error), diagnostico: "", resultados: [], aviso: null };
    }
    estado.ui.ejecutando = false;
    estado.ui.resultados = resultado;
    const entradas = [];
    if (resultado.salida) entradas.push({ tipo: "salida", texto: resultado.salida });
    if (resultado.aviso) entradas.push({ tipo: "aviso", texto: resultado.aviso });
    if (resultado.error) entradas.push({ tipo: "mal", texto: resultado.error + (resultado.diagnostico ? `\n→ ${resultado.diagnostico}` : "") });
    if (resultado.aprobado) entradas.push({ tipo: "ok", texto: "HITO APROBADO: todas las pruebas pasaron." });
    else if (!resultado.error) entradas.push({ tipo: "mal", texto: "HITO SIN APROBAR: aún hay pruebas sin pasar." });
    estado.ui.consola = entradas.length ? entradas : [{ tipo: "info", texto: "Sin salida." }];
    StorageAdapter.guardarHitoProyecto(estado.proyecto.id, hito.id, {
      borrador: estado.ui.codigo,
      aprobado: resultado.aprobado,
      actual: true,
    });
    if (resultado.aprobado) marcarProyectoSiCompleto();
    renderProyecto();
  }

  function guardarProyecto() {
    if (!estado.proyecto || !estado.ui) return;
    sincronizarEditor();
    StorageAdapter.guardarHitoProyecto(estado.proyecto.id, estado.ui.hitoId, { borrador: estado.ui.codigo, actual: true });
    const reflexion = document.getElementById("proyecto-reflexion");
    if (reflexion) StorageAdapter.guardarReflexionProyecto(estado.proyecto.id, reflexion.value);
    aviso("Borrador guardado", "Tu código y tu reflexión quedaron en el cartucho de progreso.");
  }

  function exportarProyecto() {
    if (!estado.proyecto || !estado.ui) return;
    sincronizarEditor();
    const blob = new Blob([estado.ui.codigo], { type: "text/x-python" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `${estado.proyecto.id}-${estado.ui.hitoId}.py`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
  }

  function alternarRubrica(elemento) {
    if (!estado.proyecto) return;
    const indice = Number(elemento.dataset.indice);
    const guardado = StorageAdapter.proyecto(estado.proyecto.id);
    const rubrica = (guardado?.rubrica || []).slice();
    rubrica[indice] = elemento.checked;
    StorageAdapter.guardarRubricaProyecto(estado.proyecto.id, rubrica);
    const total = document.querySelectorAll(".lista-rubrica input").length;
    const hechos = document.querySelectorAll(".lista-rubrica input:checked").length;
    const botonCompletar = document.getElementById("boton-completar-proyecto");
    if (botonCompletar) botonCompletar.disabled = hechos < total;
    const botonArtefacto = document.getElementById("boton-aprobar-artefacto");
    if (botonArtefacto) botonArtefacto.disabled = hechos < total;
  }

  function aprobarArtefacto() {
    if (!estado.proyecto || !estado.ui) return;
    const hito = (estado.proyecto.hitos || []).find((h) => h.id === estado.ui.hitoId);
    if (!hito || hito.tipo !== "artefacto") return;
    const area = document.getElementById("artefacto-texto");
    if (area) estado.ui.codigo = area.value;
    const texto = String(estado.ui.codigo || "").trim();
    if (texto.length < (hito.minimo_caracteres || 0)) {
      aviso("Postmortem incompleto", `Escribe al menos ${hito.minimo_caracteres || 0} caracteres: un postmortem útil explica impacto, causa y acciones.`);
      return;
    }
    const guardado = StorageAdapter.proyecto(estado.proyecto.id);
    const total = (hito.checklist || []).length;
    const hechos = (guardado?.rubrica || []).filter(Boolean).length;
    if (hechos < total) {
      aviso("Definición de terminado incompleta", "Marca todos los criterios: el checklist es lo que separa un postmortem de un párrafo.");
      return;
    }
    StorageAdapter.guardarHitoProyecto(estado.proyecto.id, hito.id, { borrador: estado.ui.codigo, aprobado: true, actual: true });
    marcarProyectoSiCompleto();
    renderProyecto();
  }

  function completarProyecto() {
    if (!estado.proyecto) return;
    const guardado = StorageAdapter.proyecto(estado.proyecto.id);
    const total = (estado.proyecto.rubrica || []).length;
    const hechos = (guardado?.rubrica || []).filter(Boolean).length;
    if (total && hechos < total) {
      aviso("Rúbrica incompleta", "Marca todos los criterios antes de cerrar el proyecto: la rúbrica es tu contrato contigo mismo.");
      return;
    }
    StorageAdapter.completarProyecto(estado.proyecto.id);
    renderProyecto();
    aviso("Proyecto completado", "Quedó registrado en el cartucho. Exporta tu artefacto y guárdalo junto al README.");
  }

  function crearUi(sesion, guardada) {
    return {
      pizarra: 0,
      clase: 0,
      pestana: "laboratorio",
      nivel: 0,
      codigoPorNivel: {},
      codigo: guardada?.borrador ? guardada.borrador : (sesion.laboratorio?.plantilla_codigo ?? sesion.tarea_sistemas?.plantilla_codigo ?? ""),
      consola: [],
      resultados: null,
      trazaRespuestas: [],
      trazaResultado: null,
      bugSeleccion: null,
      bugComprobado: false,
      bugDiagnostico: "",
      requisitos: new Set(),
      bitacoraTexto: "",
      aduanaCola: null,
      aduanaIndice: 0,
      aduanaSeleccion: null,
      aduanaRespondida: false,
      examenIniciado: false,
      examenFin: null,
      examenAgotado: false,
      carruselActivo: "pizarra",
      foco: false,
      mapaMovil: false,
      ejecutando: false,
    };
  }

  async function vistaAula(catedraId, asignaturaId, sesionId) {
    detenerReloj();
    const { catedra, asignatura, curso } = await cargarCurso(catedraId, asignaturaId);
    const fase = curso.fases.find((f) => f.id === sesionId);
    if (!fase) throw new Error(`La sesión ${sesionId} no existe.`);
    if (!fase.disponible) throw new Error("Esa fase todavía está en preparación.");
    const estados = estadosDe(curso);
    if (estados.get(sesionId) === "bloqueado") {
      history.replaceState(null, "", `#/${catedraId}/${asignaturaId}`);
      return vistaMapa(catedraId, asignaturaId);
    }

    const sesion = await cargarJson(baseDeCurso(asignatura) + fase.archivo);
    estado.curso = curso;
    estado.sesion = sesion;
    estado.fase = fase;
    estado.proyecto = null;
    estado.baseCurso = baseDeCurso(asignatura);
    estado.ruta = { catedra: catedraId, asignatura: asignaturaId, sesionId };

    if (!uiPorSesion.has(sesionId)) uiPorSesion.set(sesionId, crearUi(sesion, StorageAdapter.sesion(sesionId)));
    estado.ui = uiPorSesion.get(sesionId);
    estado.biblioteca = await bibliotecaDatos();
    estado.repaso = window.sessionStorage.getItem("aula.repaso") === sesionId;
    const guardada = StorageAdapter.sesion(sesionId);

    const esExamen = fase.tipo === "examen";
    const limite = esExamen ? Number(sesion.laboratorio?.tiempo_limite_segundos || 0) : 0;
    if (limite) {
      if (!estado.ui.examenIniciado && guardada?.examenInicio) {
        estado.ui.examenIniciado = true;
        estado.ui.examenFin = guardada.examenInicio + limite * 1000;
      }
      if (estado.ui.examenIniciado && (estado.ui.examenFin || 0) <= Date.now()) {
        estado.ui.examenAgotado = true;
      }
    }

    migas([
      { texto: "Campus", href: "#/" },
      { texto: asignatura.titulo, href: `#/${catedraId}/${asignaturaId}` },
      { texto: sesion.titulo },
    ]);
    renderAula();
    document.title = `${sesion.titulo} · Aula de Ingeniería`;

    if (limite && estado.ui.examenIniciado && !estado.ui.examenAgotado) {
      arrancarReloj();
    } else if (limite && estado.ui.examenAgotado && !estado.ui.resultados) {
      ejecutarCodigo({ porTiempo: true });
    }

    if (!esExamen && !guardada?.aduana && sesion.aduana_repaso) {
      await mostrarAduanaAdaptativa();
    }
  }

  /* --------------------------- Render y estado --------------------------- */
  function renderAula() {
    document.getElementById("app").innerHTML = Renderer.aula({
      curso: estado.curso,
      sesion: estado.sesion,
      fase: estado.fase,
      estados: estadosDe(estado.curso),
      guardada: StorageAdapter.sesion(estado.sesion.id),
      ui: estado.ui,
      biblioteca: estado.biblioteca,
      repaso: estado.repaso,
    });
    conectarEditor();
  }

  function reemplazar(selector, html) {
    const nodo = document.querySelector(selector);
    if (nodo) nodo.outerHTML = html;
  }

  function sincronizarEditor() {
    const editor = document.getElementById("editor-codigo");
    if (editor && estado.ui) estado.ui.codigo = editor.value;
    const bitacora = document.getElementById("bitacora-texto");
    if (bitacora && estado.ui) estado.ui.bitacoraTexto = bitacora.value;
  }

  function actualizarEditor() {
    const editor = document.getElementById("editor-codigo");
    if (!editor) return;
    const pre = document.getElementById("editor-resaltado");
    if (pre) pre.innerHTML = Renderer.resaltar(editor.value) + "\n";
    const gutter = document.getElementById("editor-gutter");
    if (gutter) {
      const total = Math.max(editor.value.split("\n").length, 12);
      gutter.textContent = Array.from({ length: total }, (_, i) => i + 1).join("\n");
    }
  }

  function conectarEditor() {
    const editor = document.getElementById("editor-codigo");
    if (!editor) return;
    actualizarEditor();
    editor.onscroll = () => {
      const pre = document.getElementById("editor-resaltado");
      if (pre) {
        pre.scrollTop = editor.scrollTop;
        pre.scrollLeft = editor.scrollLeft;
      }
      const gutter = document.getElementById("editor-gutter");
      if (gutter) gutter.scrollTop = editor.scrollTop;
    };
  }

  /* ------------------------------ Modales ------------------------------ */
  function abrirModal(html) {
    document.getElementById("modal-raiz").innerHTML = html;
  }

  function cerrarModal() {
    document.getElementById("modal-raiz").innerHTML = "";
  }

  function aviso(titulo, mensaje, tipo = "amarillo") {
    abrirModal(
      Renderer.modal({
        titulo,
        insignia: Renderer.insignia("AVISO", tipo),
        cuerpo: `<p>${esc(mensaje)}</p>`,
        pie: '<button type="button" class="boton boton--primario" data-accion="cerrar-modal">Entendido</button>',
      })
    );
  }

  function htmlLaboratorio() {
    return Renderer.laboratorio({
      sesion: estado.sesion,
      ui: estado.ui,
      examen: estado.fase?.tipo === "examen",
      guardada: StorageAdapter.sesion(estado.sesion.id),
    });
  }

  /* ----------------------- Aduana con repaso espaciado ----------------------- */
  function claveAduana(sesionId, indice = 0) {
    return `${sesionId}#${indice}`;
  }

  function aduanaPreguntaActual() {
    const cola = estado.ui?.aduanaCola || [];
    return cola[estado.ui?.aduanaIndice || 0] || null;
  }

  async function cargarAduanaDe(sesionId) {
    const fase = estado.curso?.fases.find((f) => f.id === sesionId);
    if (!fase || !fase.disponible || !fase.archivo || !estado.baseCurso) return null;
    try {
      const documento = await cargarJson(estado.baseCurso + fase.archivo);
      return documento.aduana_repaso || null;
    } catch (error) {
      return null;
    }
  }

  /* Cola de la aduana: hasta 2 preguntas pendientes de repaso espaciado
     (falladas antes y ya vencidas) + la pregunta propia de esta sesión. */
  async function prepararColaAduana() {
    if (estado.ui.aduanaCola) return;
    const cola = [];
    let revisadas = 0;
    for (const pendiente of StorageAdapter.repasoPendientes()) {
      if (revisadas >= 2) break;
      if (pendiente.sesionId === estado.sesion.id) continue;
      const aduana = await cargarAduanaDe(pendiente.sesionId);
      if (!aduana) continue;
      cola.push({ clave: pendiente.clave, sesionId: pendiente.sesionId, indice: pendiente.indice, aduana, deRepaso: true });
      revisadas += 1;
    }
    if (estado.sesion.aduana_repaso) {
      cola.push({ clave: claveAduana(estado.sesion.id, 0), sesionId: estado.sesion.id, indice: 0, aduana: estado.sesion.aduana_repaso, deRepaso: false });
    }
    estado.ui.aduanaCola = cola;
    estado.ui.aduanaIndice = 0;
    estado.ui.aduanaSeleccion = null;
    estado.ui.aduanaRespondida = false;
  }

  function pintarModalAduana() {
    const actual = aduanaPreguntaActual();
    if (!actual) return;
    abrirModal(
      Renderer.modalAduana({
        aduana: actual.aduana,
        seleccion: estado.ui.aduanaSeleccion,
        respondida: estado.ui.aduanaRespondida,
        indice: estado.ui.aduanaIndice,
        total: estado.ui.aduanaCola.length,
        deRepaso: actual.deRepaso,
      })
    );
  }

  async function mostrarAduanaAdaptativa() {
    if (!estado.ui || !estado.sesion) return;
    await prepararColaAduana();
    if (!estado.ui.aduanaCola?.length) return;
    pintarModalAduana();
  }

  /* ------------------------ Examen cronometrado ------------------------ */
  function detenerReloj() {
    if (relojExamen) {
      clearInterval(relojExamen);
      relojExamen = null;
    }
  }

  function actualizarReloj() {
    if (!estado.ui || !estado.sesion || estado.fase?.tipo !== "examen") return;
    const restante = (estado.ui.examenFin || 0) - Date.now();
    const nodo = document.getElementById("examen-reloj");
    if (nodo && !estado.ui.examenAgotado) nodo.textContent = Renderer.formatearTiempo(restante);
    if (restante <= 0 && !estado.ui.examenAgotado) agotarTiempo();
  }

  function arrancarReloj() {
    detenerReloj();
    if (!estado.ui?.examenIniciado || estado.ui.examenAgotado) return;
    if (estado.fase?.tipo !== "examen" || !estado.sesion?.laboratorio?.tiempo_limite_segundos) return;
    relojExamen = setInterval(actualizarReloj, 500);
    actualizarReloj();
  }

  function agotarTiempo() {
    if (!estado.ui || estado.ui.examenAgotado) return;
    estado.ui.examenAgotado = true;
    estado.ui.examenIniciado = true;
    detenerReloj();
    sincronizarEditor();
    renderAula();
    if (estado.sesion?.laboratorio?.motor === "traza") {
      if (estado.ui.trazaResultado) {
        const pasos = estado.ui.trazaResultado.pasos || [];
        StorageAdapter.registrarExamen(estado.sesion.id, {
          aprobadas: pasos.filter((paso) => paso.ok).length,
          total: pasos.length,
          agotado: !estado.ui.trazaResultado.aprobado,
        });
      }
      return;
    }
    ejecutarCodigo({ porTiempo: true });
  }

  function iniciarExamen() {
    if (!estado.ui || !estado.sesion || estado.fase?.tipo !== "examen") return;
    const limite = Number(estado.sesion.laboratorio?.tiempo_limite_segundos || 0);
    if (!limite) return;
    const ahora = Date.now();
    estado.ui.examenIniciado = true;
    estado.ui.examenFin = ahora + limite * 1000;
    estado.ui.examenAgotado = false;
    estado.ui.resultados = null;
    StorageAdapter.iniciarExamen(estado.sesion.id, ahora);
    sincronizarEditor();
    renderAula();
    arrancarReloj();
  }

  /* ------------------------------ Acciones ------------------------------ */
  function moverCarrusel(cual, delta) {
    if (!estado.ui || !estado.sesion) return;
    estado.ui.carruselActivo = cual;
    if (cual === "pizarra") {
      const total = Renderer.totalPizarra(estado.sesion);
      estado.ui.pizarra = Math.max(0, Math.min(estado.ui.pizarra + delta, total - 1));
      reemplazar("#seccion-pizarra", Renderer.pizarra({ sesion: estado.sesion, ui: estado.ui }));
    } else {
      const total = Renderer.totalClase(estado.sesion);
      if (!total) return;
      estado.ui.clase = Math.max(0, Math.min(estado.ui.clase + delta, total - 1));
      reemplazar("#seccion-clase", Renderer.claseGuiada({ sesion: estado.sesion, ui: estado.ui }));
    }
  }

  async function ejecutarCodigo(opciones = {}) {
    if (!estado.sesion || !estado.ui) return;
    const lab = laboratorioActivo();
    if (!lab) return;
    if (estado.ui.ejecutando) return;
    if (estado.ui.examenAgotado && !opciones.porTiempo) return;

    const editor = document.getElementById("editor-codigo");
    if (editor) estado.ui.codigo = editor.value;
    const esExamen = estado.fase?.tipo === "examen";
    const totalEsperado = esExamen ? (lab.pruebas_ocultas || []).length : 0;

    estado.ui.ejecutando = true;
    const botonEjecutar = document.querySelector("[data-accion='ejecutar']");
    if (botonEjecutar) botonEjecutar.disabled = true;
    estado.ui.consola = [{ tipo: "info", texto: opciones.porTiempo ? "Tiempo agotado: corrigiendo tu último código…" : "Ejecutando… (la primera vez se descarga el motor Python; puede tardar unos segundos)" }];
    reemplazar("#consola", Renderer.consola(estado.ui.consola));

    const motor = RunnerRegistry.obtener(lab.motor);
    if (!motor) {
      estado.ui.ejecutando = false;
      if (botonEjecutar && botonEjecutar.isConnected) botonEjecutar.disabled = Boolean(estado.ui.examenAgotado);
      estado.ui.consola = [{ tipo: "mal", texto: `No hay motor registrado para "${lab.motor}".` }];
      reemplazar("#consola", Renderer.consola(estado.ui.consola));
      return;
    }

    let resultado;
    try {
      resultado = await motor.evaluar({ ...lab, codigo: estado.ui.codigo, pruebas_ocultas: lab.pruebas_ocultas || [] });
    } catch (error) {
      resultado = { motor: lab.motor, aprobado: false, salida: "", error: String(error.message || error), diagnostico: "", resultados: [], aviso: null };
    }

    estado.ui.ejecutando = false;
    estado.ui.resultados = resultado;
    const entradas = [];
    if (resultado.salida) entradas.push({ tipo: "salida", texto: resultado.salida });
    if (resultado.aviso) entradas.push({ tipo: "aviso", texto: resultado.aviso });
    if (resultado.error) entradas.push({ tipo: "mal", texto: resultado.error + (resultado.diagnostico ? `\n→ ${resultado.diagnostico}` : "") });
    if (resultado.aprobado) entradas.push({ tipo: "ok", texto: "APROBADO: todas las pruebas pasaron." });
    else if (!resultado.error) entradas.push({ tipo: "mal", texto: "FALLÓ: aún hay pruebas sin pasar." });
    estado.ui.consola = entradas.length ? entradas : [{ tipo: "info", texto: "Sin salida." }];

    StorageAdapter.registrarLaboratorio(estado.sesion.id, resultado.aprobado ? "aprobado" : "fallido");

    if (esExamen) {
      const filas = resultado.resultados || [];
      const aprobadas = filas.filter((r) => r.ok).length;
      const total = Math.max(totalEsperado, filas.length);
      StorageAdapter.registrarExamen(estado.sesion.id, {
        aprobadas,
        total,
        agotado: Boolean(estado.ui.examenAgotado) && !resultado.aprobado,
      });
      if (resultado.aprobado) {
        estado.ui.examenIniciado = false;
        estado.ui.examenFin = null;
        estado.ui.examenAgotado = false;
        StorageAdapter.terminarExamen(estado.sesion.id);
        detenerReloj();
      }
    }

    reemplazar("#consola", Renderer.consola(estado.ui.consola));
    reemplazar("#resultados", Renderer.pruebas(estado.ui.resultados, totalEsperado));
    if (botonEjecutar && botonEjecutar.isConnected) botonEjecutar.disabled = Boolean(estado.ui.examenAgotado);

    const bloque = estado.sesion.laboratorio || estado.sesion.tarea_sistemas;
    const contenedorSolucion = document.getElementById("solucion-razonada");
    if (contenedorSolucion) {
      contenedorSolucion.innerHTML =
        resultado.aprobado && bloque?.solucion_razonada ? Renderer.solucionRazonada(bloque.solucion_razonada, true) : "";
    }
  }

  function siguienteFase() {
    const disponibles = fasesDisponibles(estado.curso);
    const indice = disponibles.findIndex((f) => f.id === estado.fase.id);
    return indice >= 0 ? disponibles[indice + 1] || null : null;
  }

  function laboratorioActivo() {
    const base = estado.sesion?.laboratorio || estado.sesion?.tarea_sistemas;
    if (!base) return null;
    const indice = estado.ui?.nivel || 0;
    if (!base.niveles || !indice) return base;
    const extra = base.niveles[indice - 1];
    return extra ? { ...base, ...extra } : base;
  }

  function cambiarNivel(indice) {
    if (!estado.ui || !estado.sesion) return;
    const editor = document.getElementById("editor-codigo");
    if (editor) estado.ui.codigoPorNivel[estado.ui.nivel] = editor.value;
    estado.ui.nivel = indice;
    const lab = laboratorioActivo();
    estado.ui.codigo = estado.ui.codigoPorNivel[indice] ?? lab?.plantilla_codigo ?? "";
    estado.ui.resultados = null;
    estado.ui.trazaResultado = null;
    estado.ui.trazaRespuestas = [];
    reemplazar("#seccion-laboratorio", htmlLaboratorio());
    conectarEditor();
  }

  function irSiguienteFase() {
    const siguiente = siguienteFase();
    if (siguiente) location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}/${siguiente.id}`;
  }

  function guardarBitacora(forzado = false) {
    sincronizarEditor();
    const texto = (estado.ui.bitacoraTexto || "").trim();
    if (!texto) {
      aviso("Bitácora vacía", "Escribe con tus palabras la regla o principio aprendido antes de guardar la partida.");
      return;
    }
    if (estado.fase.tipo === "jefe") {
      const requisitos = estado.sesion.tarea_sistemas?.requisitos || [];
      if (requisitos.length && estado.ui.requisitos.size < requisitos.length) {
        aviso("Requisitos pendientes", `Marca los ${requisitos.length} requisitos del reto antes de guardar (llevas ${estado.ui.requisitos.size}).`);
        return;
      }
    }
    if (!forzado) {
      const lab = laboratorioActivo();
      const aprobado = estado.ui.resultados?.aprobado || estado.ui.trazaResultado?.aprobado;
      if (lab && !aprobado) {
        abrirModal(
          Renderer.modal({
            titulo: "Laboratorio sin aprobar",
            insignia: Renderer.insignia("¿SEGURO?", "amarillo"),
            cuerpo: "<p>Aún no apruebas el laboratorio de esta fase. Puedes volver a intentarlo o guardar la bitácora de todos modos.</p>",
            pie: `<button type="button" class="boton" data-accion="cerrar-modal">Volver al laboratorio</button>
<button type="button" class="boton boton--primario" data-accion="guardar-forzado">Guardar de todos modos</button>`,
          })
        );
        return;
      }
    }
    StorageAdapter.dominar(estado.sesion.id, texto);
    renderAula();
    const siguiente = siguienteFase();
    abrirModal(
      Renderer.modal({
        titulo: "¡Fase dominada!",
        insignia: Renderer.insignia("PARTIDA GUARDADA", "verde"),
        cuerpo: `<p>Bitácora guardada. ${siguiente ? "La siguiente fase quedó desbloqueada." : "Has completado todo el contenido disponible."}</p>`,
        pie: `<button type="button" class="boton" data-accion="cerrar-modal">Seguir aquí</button>${siguiente ? '<button type="button" class="boton boton--primario" data-accion="siguiente-fase">Siguiente fase ▸</button>' : ""}`,
      })
    );
  }

  function descargarCartucho() {
    const blob = new Blob([StorageAdapter.exportar()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "cartucho-aula-ingenieria.json";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
  }

  function accionAbrirSesion(elemento) {
    const id = elemento.dataset.id;
    if (!id || !estado.ruta.catedra) return;
    location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}/${id}`;
  }

  function accionRetomar() {
    const ultima = StorageAdapter.ultima();
    if (!ultima) return;
    for (const [clave, curso] of cursosCargados) {
      const fase = curso.fases.find((f) => f.id === ultima.id);
      if (fase && fase.disponible) {
        location.hash = `#/${clave}/${fase.id}`;
        return;
      }
    }
  }

  function accionPestana(elemento) {
    sincronizarEditor();
    estado.ui.pestana = elemento.dataset.pestana;
    reemplazar("#seccion-laboratorio", htmlLaboratorio());
  }

  function accionBugOpcion(elemento) {
    if (estado.ui.bugComprobado) return;
    estado.ui.bugSeleccion = Number(elemento.dataset.indice);
    const contenedor = document.getElementById("seccion-laboratorio") || document.getElementById("seccion-jefe");
    if (contenedor && estado.sesion.laboratorio) {
      reemplazar("#seccion-laboratorio", htmlLaboratorio());
    } else if (contenedor && estado.sesion.tarea_sistemas) {
      reemplazar("#seccion-jefe", Renderer.tareaSistemas({ sesion: estado.sesion, ui: estado.ui }));
    }
  }

  function accionBugComprobar() {
    if (estado.ui.bugSeleccion === null) return;
    if ((estado.ui.bugDiagnostico || "").trim().length < 10) return;
    estado.ui.bugComprobado = true;
    if (estado.sesion.laboratorio) reemplazar("#seccion-laboratorio", htmlLaboratorio());
    else if (estado.sesion.tarea_sistemas) reemplazar("#seccion-jefe", Renderer.tareaSistemas({ sesion: estado.sesion, ui: estado.ui }));
  }

  function accionCorregirTraza() {
    const respuestas = Array.from(document.querySelectorAll("[data-traza]")).map((input) => input.value);
    estado.ui.trazaRespuestas = respuestas;
    const runner = RunnerRegistry.obtener("traza");
    estado.ui.trazaResultado = runner.evaluar(estado.sesion.laboratorio, respuestas);
    if (estado.ui.trazaResultado.aprobado) StorageAdapter.registrarLaboratorio(estado.sesion.id, "aprobado");
    if (estado.fase?.tipo === "examen") {
      const pasos = estado.ui.trazaResultado.pasos || [];
      StorageAdapter.registrarExamen(estado.sesion.id, {
        aprobadas: pasos.filter((paso) => paso.ok).length,
        total: pasos.length,
        agotado: Boolean(estado.ui.examenAgotado) && !estado.ui.trazaResultado.aprobado,
      });
    }
    reemplazar("#seccion-laboratorio", htmlLaboratorio());
  }

  function accionAduanaOpcion(elemento) {
    if (!estado.ui || estado.ui.aduanaRespondida) return;
    const actual = aduanaPreguntaActual();
    if (!actual) return;
    const indice = Number(elemento.dataset.indice);
    estado.ui.aduanaSeleccion = indice;
    estado.ui.aduanaRespondida = true;
    StorageAdapter.registrarAduana(actual.clave, indice === actual.aduana.correcta);
    pintarModalAduana();
  }

  function accionAduanaSiguiente() {
    if (!estado.ui?.aduanaCola) return;
    estado.ui.aduanaIndice += 1;
    estado.ui.aduanaSeleccion = null;
    estado.ui.aduanaRespondida = false;
    pintarModalAduana();
  }

  function accionCerrarAduana() {
    StorageAdapter.marcarAduana(estado.sesion.id);
    estado.ui.aduanaCola = null;
    estado.ui.aduanaIndice = 0;
    estado.ui.aduanaSeleccion = null;
    estado.ui.aduanaRespondida = false;
    cerrarModal();
    renderAula();
  }

  function manejar(accion, elemento) {
    switch (accion) {
      case "ir-campus":
        location.hash = "#/";
        break;
      case "abrir-sesion":
        accionAbrirSesion(elemento);
        break;
      case "retomar":
        accionRetomar();
        break;
      case "exportar":
        descargarCartucho();
        break;
      case "importar":
        document.getElementById("archivo-cartucho")?.click();
        break;
      case "pizarra-siguiente":
        moverCarrusel("pizarra", 1);
        break;
      case "pizarra-anterior":
        moverCarrusel("pizarra", -1);
        break;
      case "clase-siguiente":
        moverCarrusel("clase", 1);
        break;
      case "clase-anterior":
        moverCarrusel("clase", -1);
        break;
      case "pestana":
        accionPestana(elemento);
        break;
      case "bug-opcion":
        accionBugOpcion(elemento);
        break;
      case "bug-comprobar":
        accionBugComprobar();
        break;
      case "corregir-traza":
        accionCorregirTraza();
        break;
      case "ejecutar":
        ejecutarCodigo();
        break;
      case "guardar-bitacora":
        guardarBitacora();
        break;
      case "guardar-forzado":
        cerrarModal();
        guardarBitacora(true);
        break;
      case "nivel":
        cambiarNivel(Number(elemento.dataset.nivel));
        break;
      case "iniciar-examen":
        iniciarExamen();
        break;
      case "siguiente-fase":
        cerrarModal();
        irSiguienteFase();
        break;
      case "foco":
        sincronizarEditor();
        estado.ui.foco = !estado.ui.foco;
        renderAula();
        break;
      case "alternar-mapa-movil":
        document.querySelector(".aula")?.classList.toggle("mapa-abierto");
        break;
      case "volver-mapa":
        location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}`;
        break;
      case "abrir-aduana":
        mostrarAduanaAdaptativa();
        break;
      case "aduana-opcion":
        accionAduanaOpcion(elemento);
        break;
      case "aduana-siguiente":
        accionAduanaSiguiente();
        break;
      case "cerrar-aduana":
        accionCerrarAduana();
        break;
      case "cerrar-modal":
        cerrarModal();
        break;
      case "abrir-repaso":
        location.hash = "#/repaso";
        break;
      case "abrir-taller":
        if (estado.ruta.catedra && estado.ruta.asignatura) location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}/taller`;
        break;
      case "abrir-proyecto":
        if (estado.ruta.catedra && estado.ruta.asignatura) location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}/taller/${elemento.dataset.id}`;
        break;
      case "volver-taller":
        if (estado.ruta.catedra && estado.ruta.asignatura) location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}/taller`;
        break;
      case "hito":
        cambiarHito(elemento.dataset.id);
        break;
      case "ejecutar-proyecto":
        ejecutarProyecto();
        break;
      case "aprobar-artefacto":
        aprobarArtefacto();
        break;
      case "guardar-proyecto":
        guardarProyecto();
        break;
      case "exportar-proyecto":
        exportarProyecto();
        break;
      case "rubrica":
        alternarRubrica(elemento);
        break;
      case "completar-proyecto":
        completarProyecto();
        break;
      case "repaso-opcion":
        responderRepaso(Number(elemento.dataset.indice));
        break;
      case "repaso-siguiente":
        siguienteRepaso();
        break;
      case "repaso-referencia":
        sincronizarRepaso();
        uiRepaso.referenciaVisible = true;
        renderRepaso();
        break;
      case "repaso-autoevaluar":
        autoevaluarRepaso(Number(elemento.dataset.valor));
        break;
      case "repaso-reiniciar":
        uiRepaso = null;
        vistaRepaso();
        break;
      case "modo-repaso": {
        const estados = estadosDe(estado.curso);
        const dominadas = estado.curso.fases.filter((f) => estados.get(f.id) === "dominado");
        if (!dominadas.length) {
          aviso("Sin fases dominadas", "Domina al menos una fase para usar el modo repaso.");
          break;
        }
        const elegida = dominadas[Math.floor(Math.random() * dominadas.length)];
        window.sessionStorage.setItem("aula.repaso", elegida.id);
        location.hash = `#/${estado.ruta.catedra}/${estado.ruta.asignatura}/${elegida.id}`;
        break;
      }
      case "salir-repaso":
        window.sessionStorage.removeItem("aula.repaso");
        estado.repaso = false;
        renderAula();
        break;
      case "ruta-libro": {
        const { archivo, carpeta, titulo, paginas } = elemento.dataset;
        abrirModal(
          Renderer.modal({
            titulo: "Ruta del libro",
            insignia: Renderer.insignia("BIBLIOTECA", "azul"),
            cuerpo: `<p><strong>${esc(titulo)}</strong></p>
${paginas ? `<p class="mudo">Páginas recomendadas: ${esc(paginas)}</p>` : ""}
<label class="etiqueta-campo" for="ruta-libro-texto">Ruta completa del PDF</label>
<input class="campo" id="ruta-libro-texto" readonly value="${esc(carpeta + "\\" + archivo)}">`,
            pie: `<button type="button" class="boton" data-accion="copiar-ruta">Copiar ruta</button>
<button type="button" class="boton boton--primario" data-accion="cerrar-modal">Cerrar</button>`,
          })
        );
        break;
      }
      case "copiar-ruta": {
        const campo = document.getElementById("ruta-libro-texto");
        if (!campo) break;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(campo.value)
            .then(() => {
              if (elemento) elemento.textContent = "¡Copiada!";
            })
            .catch(() => campo.select());
        } else {
          campo.select();
        }
        break;
      }
      default:
        break;
    }
  }

  /* ------------------------------ Eventos ------------------------------ */
  document.addEventListener("click", (evento) => {
    const elemento = evento.target.closest("[data-accion]");
    if (!elemento) return;
    manejar(elemento.dataset.accion, elemento);
  });

  document.addEventListener("input", (evento) => {
    if (evento.target.id === "editor-codigo") {
      if (estado.ui) estado.ui.codigo = evento.target.value;
      actualizarEditor();
      if (estado.sesion && estado.ui) StorageAdapter.guardarBorrador(estado.sesion.id, evento.target.value);
      else if (estado.proyecto && estado.ui) StorageAdapter.guardarHitoProyecto(estado.proyecto.id, estado.ui.hitoId, { borrador: evento.target.value });
    } else if (evento.target.id === "proyecto-reflexion" && estado.proyecto) {
      StorageAdapter.guardarReflexionProyecto(estado.proyecto.id, evento.target.value);
    } else if (evento.target.id === "artefacto-texto" && estado.proyecto && estado.ui) {
      estado.ui.codigo = evento.target.value;
      StorageAdapter.guardarHitoProyecto(estado.proyecto.id, estado.ui.hitoId, { borrador: evento.target.value });
    } else if (evento.target.id === "bitacora-texto") {
      estado.ui.bitacoraTexto = evento.target.value;
    } else if (evento.target.id === "repaso-texto") {
      if (uiRepaso) uiRepaso.texto = evento.target.value;
    } else if (evento.target.id === "bug-diagnostico") {
      estado.ui.bugDiagnostico = evento.target.value;
      const boton = document.querySelector("[data-accion='bug-comprobar']");
      if (boton) {
        boton.disabled = !(evento.target.value.trim().length >= 10 && estado.ui.bugSeleccion !== null && !estado.ui.bugComprobado);
      }
    }
  });

  document.addEventListener("change", async (evento) => {
    if (evento.target.matches("[data-accion='requisito']")) {
      const indice = Number(evento.target.dataset.indice);
      sincronizarEditor();
      if (evento.target.checked) estado.ui.requisitos.add(indice);
      else estado.ui.requisitos.delete(indice);
      reemplazar("#seccion-jefe", Renderer.tareaSistemas({ sesion: estado.sesion, ui: estado.ui }));
      return;
    }
    if (evento.target.id === "archivo-cartucho") {
      const archivo = evento.target.files && evento.target.files[0];
      if (!archivo) return;
      const texto = await archivo.text();
      const resultado = StorageAdapter.importar(texto);
      abrirModal(
        Renderer.modal({
          titulo: resultado.ok ? "Cartucho importado" : "No se pudo importar",
          insignia: Renderer.insignia(resultado.ok ? "OK" : "ERROR", resultado.ok ? "verde" : "rojo"),
          cuerpo: `<p>${esc(resultado.mensaje)}</p>`,
          pie: '<button type="button" class="boton boton--primario" data-accion="cerrar-modal">Entendido</button>',
        })
      );
      if (resultado.ok) navegar();
      evento.target.value = "";
    }
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") {
      cerrarModal();
      return;
    }
    if ((evento.ctrlKey || evento.metaKey) && evento.key === "Enter") {
      if (document.getElementById("editor-codigo")) {
        evento.preventDefault();
        if (estado.proyecto) ejecutarProyecto();
        else ejecutarCodigo();
      }
      return;
    }
    if (evento.target.id === "editor-codigo" && evento.key === "Tab") {
      evento.preventDefault();
      const editor = evento.target;
      const inicio = editor.selectionStart;
      const fin = editor.selectionEnd;
      editor.value = editor.value.slice(0, inicio) + "    " + editor.value.slice(fin);
      editor.selectionStart = editor.selectionEnd = inicio + 4;
      estado.ui.codigo = editor.value;
      actualizarEditor();
      return;
    }
    if (evento.target.matches("input, textarea, select")) return;
    if (!estado.ruta.sesionId || !estado.ui) return;
    if (evento.key === "ArrowRight" || evento.key === "ArrowLeft") {
      const delta = evento.key === "ArrowRight" ? 1 : -1;
      if (estado.ui.carruselActivo === "clase") moverCarrusel("clase", delta);
      else moverCarrusel("pizarra", delta);
    }
  });

  /* ------------------------------ Router ------------------------------ */
  async function navegar() {
    const partes = (location.hash || "#/").replace(/^#\/?/, "").split("/").filter(Boolean);
    try {
      if (partes.length === 0) await vistaCampus();
      else if (partes.length === 1 && partes[0] === "repaso") await vistaRepaso();
      else if (partes.length === 3 && partes[2] === "taller") await vistaTaller(partes[0], partes[1]);
      else if (partes.length === 4 && partes[2] === "taller") await vistaProyecto(partes[0], partes[1], partes[3]);
      else if (partes.length === 2) await vistaMapa(partes[0], partes[1]);
      else if (partes.length === 3) await vistaAula(partes[0], partes[1], partes[2]);
      else {
        location.hash = "#/";
        return;
      }
    } catch (error) {
      document.getElementById("app").innerHTML = `<div class="ventana"><div class="ventana-cuerpo">
        <div class="feedback feedback--mal"><strong>No se pudo cargar la vista.</strong><br>${esc(error.message)}</div>
        <p class="mudo">Recuerda abrir la app desde la carpeta <code>aula-ingenieria</code> con un servidor estático:</p>
        <pre class="codigo">python -m http.server 8000</pre>
        <p><a class="boton" href="#/">Volver al campus</a></p>
      </div></div>`;
    }
  }

  window.addEventListener("hashchange", navegar);

  return {
    iniciar() {
      navegar();
    },
    estado,
  };
})();

document.addEventListener("DOMContentLoaded", () => App.iniciar());
