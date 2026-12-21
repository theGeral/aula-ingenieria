/* ============================================================
   Renderer · construye las vistas (campus, mapa de mundos, aula).
   Devuelve HTML; el estado y los eventos viven en app.js.
   ============================================================ */
const Renderer = (() => {
  const PALABRAS = new Set([
    "def", "return", "if", "elif", "else", "for", "while", "in", "not", "and", "or",
    "import", "from", "as", "class", "try", "except", "finally", "raise", "with",
    "pass", "break", "continue", "lambda", "yield", "assert", "is", "None", "True",
    "False", "global", "del", "async", "await", "nonlocal",
  ]);
  const PATRON = /("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;

  function esc(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function normalizarTitulo(texto) {
    return String(texto).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function libroDe(obra, biblioteca) {
    if (!biblioteca || !Array.isArray(biblioteca.libros)) return null;
    const objetivo = normalizarTitulo(obra);
    return biblioteca.libros.find((libro) => {
      const titulo = normalizarTitulo(libro.titulo);
      return objetivo.startsWith(titulo) || titulo.startsWith(objetivo);
    }) || null;
  }

  function resaltar(codigo) {
    let salida = "";
    let ultimo = 0;
    let m;
    PATRON.lastIndex = 0;
    const texto = String(codigo ?? "");
    while ((m = PATRON.exec(texto)) !== null) {
      salida += esc(texto.slice(ultimo, m.index));
      const token = m[0];
      let clase = "";
      if (token.startsWith("#")) clase = "com";
      else if (/^["']/.test(token)) clase = "cad";
      else if (/^\d/.test(token)) clase = "num";
      else if (PALABRAS.has(token)) clase = /^(None|True|False)$/.test(token) ? "num" : "kw";
      else if (/^\s*\(/.test(texto.slice(m.index + token.length))) clase = "fn";
      salida += clase ? `<span class="${clase}">${esc(token)}</span>` : esc(token);
      ultimo = m.index + token.length;
    }
    salida += esc(texto.slice(ultimo));
    return salida;
  }

  function codigo(texto) {
    return `<pre class="codigo"><code>${resaltar(texto)}</code></pre>`;
  }

  function insignia(texto, tipo = "") {
    return `<span class="insignia${tipo ? " insignia--" + tipo : ""}">${esc(texto)}</span>`;
  }

  function tecla(texto, accion = false) {
    const flecha = ["◂", "▸", "▴", "▾"].includes(texto);
    return `<kbd class="tecla${accion ? " tecla--accion" : ""}${flecha ? " tecla--flecha" : ""}">${esc(texto)}</kbd>`;
  }

  function ventana({ titulo = "", insignia: bad = "", cuerpo = "", clase = "", id = "", barra = "" }) {
    return `<section class="ventana ${clase}" ${id ? `id="${id}"` : ""}>
  ${titulo || bad || barra ? `<div class="ventana-barra">${bad}${titulo ? `<span class="titulo">${esc(titulo)}</span>` : ""}${barra}</div>` : ""}
  <div class="ventana-cuerpo">${cuerpo}</div>
</section>`;
  }

  function barraProgreso(hechos, total, clase = "") {
    const porcentaje = total > 0 ? Math.round((100 * hechos) / total) : 0;
    return `<div class="barra-progreso ${clase}" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${hechos}"><span style="width:${porcentaje}%"></span></div>`;
  }

  const ETIQUETAS_ESTADO = {
    dominado: "Dominado",
    disponible: "Disponible",
    en_curso: "En curso",
    bloqueado: "Bloqueado",
    preparacion: "En preparación",
  };

  const ICONOS_ESTADO = {
    dominado: "icono-pixel--dominado",
    disponible: "icono-pixel--disponible",
    en_curso: "icono-pixel--en-curso",
    bloqueado: "icono-pixel--bloqueado",
    preparacion: "icono-pixel--bloqueado",
  };

  function nodoHtml(fase, estado, opciones = {}) {
    const compacto = Boolean(opciones.compacto);
    const clases = ["nodo", `nodo--${estado}`];
    if (fase.tipo === "jefe") clases.push("nodo--jefe");
    if (fase.tipo === "examen") clases.push("nodo--examen");
    const clicable = estado !== "bloqueado" && estado !== "preparacion";
    const etiqueta = fase.tipo === "jefe" ? "JEFE" : fase.etiqueta;
    const titulo = `${ETIQUETAS_ESTADO[estado] || estado}${fase.resumen ? " · " + fase.resumen : ""}`;
    const contenido = `
  <span class="etiqueta">${esc(etiqueta)}</span>
  <span class="info">
    <strong>${esc(fase.titulo)}</strong>
    <span>${esc(fase.resumen || "")}</span>
  </span>
  <span class="estado-nodo" aria-hidden="true"><span class="icono-pixel ${ICONOS_ESTADO[estado] || ""}"></span> ${ETIQUETAS_ESTADO[estado] || estado}</span>`;
    if (!clicable) {
      return `<div class="${clases.join(" ")}" title="${esc(titulo)}" aria-disabled="true">${contenido}</div>`;
    }
    return `<button type="button" class="${clases.join(" ")}" title="${esc(titulo)}" data-accion="abrir-sesion" data-id="${esc(fase.id)}" ${compacto ? 'data-compacto="1"' : ""}>${contenido}</button>`;
  }

  /* ------------------------------ Campus ------------------------------ */
  function campus({ manifiesto, cursos, progreso, repaso = null }) {
    const total = cursos.reduce((acc, c) => acc + c.total, 0);
    const hechas = cursos.reduce((acc, c) => acc + c.dominadas, 0);
    const ultima = progreso.ultima ? progreso.ultima.id : null;

    const tarjetas = manifiesto.catedras
      .map((catedra) => {
        const enlaces = catedra.asignaturas.length
          ? catedra.asignaturas
              .map((asignatura) => {
                const clave = `${catedra.id}/${asignatura.id}`;
                const datos = cursos.find((c) => c.clave === clave);
                const avance = datos ? `${datos.dominadas}/${datos.total}` : "";
                return `<a class="asignatura-enlace" href="#/${esc(clave)}">
                  <span>${esc(asignatura.titulo)}</span>
                  <span class="estado">${esc(avance)} ▸</span>
                </a>`;
              })
              .join("")
          : `<span class="mudo">Sin asignaturas todavía · en preparación</span>`;
        return `<article class="ventana tarjeta-catedra">
  <div class="icono" aria-hidden="true">${esc(catedra.icono || "◆")}</div>
  <h3>${esc(catedra.titulo)}</h3>
  <p>${esc(catedra.descripcion)}</p>
  <div class="pie">${enlaces}</div>
</article>`;
      })
      .join("");

    return `
<div class="panel-progreso-global ventana">
  ${insignia("PROGRESO GLOBAL", "indigo")}
  ${barraProgreso(hechas, total)}
  <span class="dato">${hechas}/${total} fases</span>
  <button class="boton boton--pequeno" data-accion="exportar">Exportar cartucho</button>
  <button class="boton boton--pequeno" data-accion="importar">Importar cartucho</button>
  <input type="file" id="archivo-cartucho" accept="application/json,.json" class="oculto">
</div>
${repaso ? `<section class="ventana plan-hoy" aria-label="Plan de hoy">
  <div class="plan-hoy-texto">
    ${insignia("PLAN DE HOY", "amarillo")}
    <h2>10 minutos, sin negociación</h2>
    <p class="mudo">${repaso.racha ? `Racha de ${repaso.racha} día${repaso.racha === 1 ? "" : "s"}. ` : ""}${esc(repaso.mensaje)}</p>
  </div>
  <div class="tira-dias" role="img" aria-label="Últimos 7 días de repaso">${(repaso.dias || [])
    .map((dia) => `<span class="dia ${dia.hecho ? "dia--hecho" : ""} ${dia.hoy ? "dia--hoy" : ""}" title="${esc(dia.fecha)}">${esc(dia.etiqueta)}</span>`)
    .join("")}</div>
  <div class="plan-hoy-acciones">
    <button class="boton boton--primario" data-accion="abrir-repaso">Repaso del día${repaso.pendientes ? ` · ${repaso.pendientes} pendiente${repaso.pendientes === 1 ? "" : "s"}` : ""}</button>
    ${ultima ? `<button class="boton" data-accion="retomar">Continuar sesión</button>` : ""}
  </div>
</section>` : ""}
<div class="cabecera-vista">
  <h1>Campus</h1>
  <span class="mudo">Elige una cátedra para entrar</span>
</div>
<div class="rejilla-catedras">${tarjetas}</div>`;
  }

  /* --------------------------- Mapa de mundos --------------------------- */
  function mapa({ curso, estados, puedeRepaso = false }) {
    const bloques = curso.mundos.map((mundo) => {
      const ids = [...mundo.fases, ...(mundo.jefe ? [mundo.jefe] : []), ...(mundo.examen ? [mundo.examen] : [])];
      const nodos = ids
        .map((id) => {
          const fase = curso.fases.find((f) => f.id === id);
          if (!fase) return "";
          return nodoHtml(fase, estados.get(id) || "bloqueado");
        })
        .join("");
      return `<section class="ventana mundo">
  <div class="mundo-encabezado">
    ${insignia(`MUNDO ${mundo.numero}`, "indigo")}
    <h2>${esc(mundo.titulo)}</h2>
    <p class="enfoque">${esc(mundo.enfoque)}</p>
  </div>
  <ul class="fases">${nodos}</ul>
</section>`;
    });
    const conectadas = bloques.join('<div class="ruta-conector" aria-hidden="true"><span></span></div>');
    return `
<div class="cabecera-vista">
  <div>
    ${insignia("ASIGNATURA", "azul")}
    <h1 style="margin-top:8px">${esc(curso.titulo)}</h1>
    <p class="mudo" style="margin:0">${esc(curso.descripcion)}</p>
  </div>
  ${puedeRepaso ? '<button type="button" class="boton boton--primario" data-accion="modo-repaso">Modo repaso ▸</button>' : ""}
  <button type="button" class="boton" data-accion="abrir-taller">Taller de proyectos ▸</button>
</div>
<div class="mundos">${conectadas}</div>`;
  }

  /* ------------------------------ Aula ------------------------------ */
  function tarjetasPizarra(pizarra) {
    const tarjetas = (pizarra.dialogo || []).map(
      (dialogo, indice) => `
  <span class="retrato" aria-hidden="true"><span class="retrato-pixel"></span></span>
  <h3><span class="marca-dialogo">DIÁLOGO ${indice + 1}</span> ${esc(dialogo.titulo)}</h3>
  <div class="lectura"><p>${esc(dialogo.texto)}</p></div>`
    );
    if (pizarra.modelo_mental) {
      tarjetas.push(`<h3><span class="marca-dialogo">MODELO</span> Modelo mental</h3><div class="modelo-mental">${esc(pizarra.modelo_mental)}</div>`);
    }
    if (pizarra.diagrama_svg) {
      tarjetas.push(`<h3><span class="marca-dialogo">DIAGRAMA</span> Diagrama</h3><div class="diagrama">${pizarra.diagrama_svg}</div>`);
    }
    if ((pizarra.invariantes || []).length) {
      tarjetas.push(`<h3><span class="marca-dialogo">INVARIANTES</span> Lo que nunca puede ser falso</h3><ul class="lista-invariantes">${pizarra.invariantes.map((inv) => `<li>${esc(inv)}</li>`).join("")}</ul>`);
    }
    if ((pizarra.casos_borde || []).length) {
      tarjetas.push(`<h3><span class="marca-dialogo">BORDES</span> Casos borde a vigilar</h3><ul class="casos-borde">${pizarra.casos_borde.map((caso) => `<li>${esc(caso)}</li>`).join("")}</ul>`);
    }
    return tarjetas;
  }

  function pizarra({ sesion, ui }) {
    const tarjetas = tarjetasPizarra(sesion.pizarra);
    const total = tarjetas.length;
    const indice = Math.max(0, Math.min(ui.pizarra, total - 1));
    return `<section class="ventana seccion" id="seccion-pizarra">
  <div class="seccion-cabecera">
    ${insignia("LA PIZARRA", "indigo")}
    <h2>Planteamiento del problema</h2>
    <span class="contador">${indice + 1} / ${total}</span>
  </div>
  <div class="tarjeta-dialogo lectura ${indice < (sesion.pizarra.dialogo || []).length ? "tarjeta-dialogo--rpg" : ""}">
    ${tarjetas[indice]}
    <div class="fila" style="justify-content:space-between;margin-top:16px">
      <button type="button" class="boton boton--pequeno" data-accion="pizarra-anterior" ${indice === 0 ? "disabled" : ""}>◂ Anterior</button>
      <span class="ayuda pista-teclas">${tecla("◂")} ${tecla("▸")}</span>
      <button type="button" class="boton boton--primario boton--pequeno" data-accion="pizarra-siguiente" ${indice === total - 1 ? "disabled" : ""}>Siguiente ▾</button>
    </div>
  </div>
</section>`;
  }

  function claseGuiada({ sesion, ui }) {
    const pasos = sesion.clase_guiada?.pasos || [];
    if (!pasos.length) return "";
    const indice = Math.max(0, Math.min(ui.clase, pasos.length - 1));
    const paso = pasos[indice];
    return `<section class="ventana seccion" id="seccion-clase">
  <div class="seccion-cabecera">
    ${insignia("CLASE GUIADA", "azul")}
    <h2>De la idea al código limpio</h2>
    <span class="contador">${indice + 1} / ${pasos.length}</span>
  </div>
  <div class="tarjeta-dialogo lectura">
    <h3>${esc(paso.titulo)}</h3>
    <p>${esc(paso.explicacion)}</p>
    ${paso.codigo ? codigo(paso.codigo) : ""}
    <div class="fila" style="justify-content:space-between;margin-top:16px">
      <button type="button" class="boton boton--pequeno" data-accion="clase-anterior" ${indice === 0 ? "disabled" : ""}>◂ Anterior</button>
      <button type="button" class="boton boton--primario boton--pequeno" data-accion="clase-siguiente" ${indice === pasos.length - 1 ? "disabled" : ""}>Siguiente ▾</button>
    </div>
  </div>
</section>`;
  }

  function editor(codigoInicial, soloLectura = false) {
    const lineas = String(codigoInicial || "").split("\n").length;
    const gutter = Array.from({ length: Math.max(lineas, 12) }, (_, i) => i + 1).join("\n");
    return `<div class="editor-caja">
  <div class="editor-gutter" id="editor-gutter">${gutter}</div>
  <div class="editor-area">
    <pre class="editor-resaltado" id="editor-resaltado" aria-hidden="true">${resaltar(codigoInicial)}</pre>
    <textarea class="editor-texto" id="editor-codigo" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-label="Editor de código"${soloLectura ? " readonly aria-readonly=\"true\"" : ""}>${esc(codigoInicial)}</textarea>
  </div>
</div>`;
  }

  function formatearTiempo(ms) {
    const total = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
    const minutos = Math.floor(total / 60);
    const segundos = total % 60;
    return `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;
  }

  function consola(entradas) {
    const lista = entradas && entradas.length ? entradas : [{ tipo: "info", texto: "La consola está vacía. Ejecuta tu código para ver el resultado." }];
    return `<div class="consola" id="consola" aria-live="polite">
  <div class="titulo-consola">CONSOLA</div>
  ${lista.map((e) => `<div class="linea-${esc(e.tipo)}">${esc(e.texto)}</div>`).join("")}
</div>`;
  }

  function pruebas(resultado, totalEsperado = 0) {
    if (!resultado) return `<div id="resultados"></div>`;
    const motor = resultado.motor === "pyodide" ? "Pyodide (Python real)" : resultado.motor === "respaldo" ? "Motor de respaldo" : "";
    const filas = (resultado.resultados || [])
      .map(
        (r, i) => `<div class="prueba prueba--${r.ok ? "ok" : "mal"}">
  <span class="marca">${r.ok ? "✓" : "✗"}</span>
  <span class="texto">Prueba ${i + 1}${r.ok ? " superada" : " fallida"}${r.error ? `<span class="detalle">${esc(r.error)}</span>` : ""}</span>
</div>`
      )
      .join("");
    const total = Math.max(Number(totalEsperado) || 0, (resultado.resultados || []).length);
    const aprobadas = (resultado.resultados || []).filter((r) => r.ok).length;
    const porcentaje = total ? Math.round((100 * aprobadas) / total) : 0;
    const puntuacion = totalEsperado > 0
      ? `<div class="puntuacion ${resultado.aprobado ? "puntuacion--ok" : ""}">
  <span>Puntuación del examen</span>
  <strong>${aprobadas}/${total}</strong>
  <em>${porcentaje} %</em>
</div>`
      : "";
    const examenNota = totalEsperado > 0
      ? `<p class="mudo" style="margin:6px 0 0">${resultado.aprobado ? "Certificado: todas las pruebas del examen están superadas." : "Para certificar el examen necesitas superar todas las pruebas."}</p>`
      : "";
    return `<div id="resultados" style="margin-top:10px">
  ${puntuacion}
  ${resultado.aprobado ? `<div class="feedback feedback--ok">${insignia("APROBADO", "verde")} Todas las pruebas pasaron${motor ? ` · ${esc(motor)}` : ""}.</div>` : `<div class="feedback feedback--mal">${insignia("FALLÓ", "rojo")} Aún hay pruebas sin pasar${motor ? ` · ${esc(motor)}` : ""}.</div>`}
  ${examenNota}
  ${resultado.aviso ? `<div class="feedback feedback--aviso">${esc(resultado.aviso)}</div>` : ""}
  ${resultado.error ? `<div class="feedback feedback--mal"><strong>Error:</strong> ${esc(resultado.error)}${resultado.diagnostico ? `<br><em>${esc(resultado.diagnostico)}</em>` : ""}</div>` : ""}
  ${filas}
</div>`;
  }

  function laboratorioTraza({ laboratorio, ui }) {
    const pasos = laboratorio.pasos || [];
    const resultado = ui.trazaResultado;
    const filas = pasos
      .map((paso, indice) => {
        const revision = resultado ? resultado.pasos[indice] : null;
        const clase = revision ? (revision.ok ? "feedback--ok" : "feedback--mal") : "";
        return `<div class="${clase}" style="margin:10px 0;padding:10px 12px;border-radius:6px">
  <label for="traza-${indice}" style="display:block;font-weight:700;margin-bottom:6px">${esc(paso.pregunta)}</label>
  <input class="campo" id="traza-${indice}" data-traza="${indice}" value="${esc(ui.trazaRespuestas[indice] || "")}" autocomplete="off">
  ${revision ? `<div style="margin-top:6px;font-size:0.85rem">${revision.ok ? "✓ Correcto." : `✗ Esperado: <strong>${esc(revision.esperada)}</strong> · Tú: ${esc(revision.dada || "(vacío)")}`} ${esc(revision.explicacion)}</div>` : ""}
</div>`;
      })
      .join("");
    return `${codigo(laboratorio.codigo || "")}
${filas}
<button type="button" class="boton boton--primario" data-accion="corregir-traza">Corregir traza</button>
${resultado ? `<div class="feedback ${resultado.aprobado ? "feedback--ok" : "feedback--mal"}" style="margin-top:10px">${resultado.aprobado ? "Traza completa: todos los pasos son correctos." : "Hay pasos incorrectos: revisa la tabla de memoria y vuelve a intentar."}</div>` : ""}
<div id="solucion-razonada">${solucionRazonada(laboratorio.solucion_razonada, resultado?.aprobado)}</div>`;
  }

  function bugHunt({ bug, ui }) {
    if (!bug) return `<p class="mudo">Sin Cazador de Errores en esta sesión.</p>`;
    const diagnostico = ui.bugDiagnostico || "";
    const opciones = (bug.opciones || [])
      .map((opcion, indice) => {
        let clase = "";
        if (ui.bugComprobado) {
          if (indice === bug.correcta) clase = "elegida-ok";
          else if (indice === ui.bugSeleccion) clase = "elegida-mal";
        } else if (indice === ui.bugSeleccion) {
          clase = "elegida-ok";
        }
        return `<button type="button" class="aduana-opcion ${clase}" data-accion="bug-opcion" data-indice="${indice}" ${ui.bugComprobado ? "disabled" : ""}>${String.fromCharCode(65 + indice)}) ${esc(opcion)}</button>`;
      })
      .join("");
    const listo = diagnostico.trim().length >= 10 && ui.bugSeleccion !== null && !ui.bugComprobado;
    return `${codigo(bug.codigo)}
<p><strong>${esc(bug.pregunta)}</strong></p>
<label class="etiqueta-campo" for="bug-diagnostico">Tu diagnóstico, antes de comprobar</label>
<textarea class="campo" id="bug-diagnostico" rows="3" placeholder="Creo que falla porque...">${esc(diagnostico)}</textarea>
<div class="aduana-opciones">${opciones}</div>
<button type="button" class="boton boton--primario boton--pequeno" data-accion="bug-comprobar" ${listo ? "" : "disabled"}>Comprobar diagnóstico</button>
${ui.bugComprobado ? `<div class="feedback ${ui.bugSeleccion === bug.correcta ? "feedback--ok" : "feedback--mal"}" style="margin-top:10px">
  <p style="margin:0 0 6px"><strong>${ui.bugSeleccion === bug.correcta ? "✓ Elegiste la causa correcta." : "✗ Esa no es la causa principal."}</strong></p>
  <p style="margin:0 0 6px"><em>Explicación:</em> ${esc(bug.explicacion)}</p>
  <p style="margin:0" class="mudo"><em>Tu diagnóstico:</em> ${esc(diagnostico || "(vacío)")}</p>
</div>` : ""}`;
  }

  function pistasAcordeon(pistas) {
    if (!pistas || !pistas.length) return "";
    return `<details class="acordeon"><summary>Pistas progresivas (${pistas.length})</summary><div class="acordeon-cuerpo"><ol>${pistas.map((p) => `<li>${esc(p)}</li>`).join("")}</ol></div></details>`;
  }

  const NOMBRES_NIVEL = ["Guiado", "Semi-guiado", "Reto libre"];

  function resolverNivel(laboratorio, indice) {
    if (!laboratorio || !laboratorio.niveles || !indice) return laboratorio;
    const extra = laboratorio.niveles[indice - 1];
    return extra ? { ...laboratorio, ...extra } : laboratorio;
  }

  function selectorNiveles(base, ui) {
    if (!base.niveles || !base.niveles.length) return "";
    const total = 1 + base.niveles.length;
    const botones = Array.from({ length: total }, (_, i) =>
      `<button type="button" class="pestana nivel" role="tab" aria-selected="${(ui.nivel || 0) === i}" data-accion="nivel" data-nivel="${i}">${i + 1} · ${NOMBRES_NIVEL[i] || "Nivel " + (i + 1)}</button>`
    ).join("");
    return `<div class="niveles" role="tablist" aria-label="Nivel de práctica">${botones}</div>`;
  }

  function laboratorio({ sesion, ui, examen = false, guardada = null }) {
    const base = sesion.laboratorio;
    if (!base) return "";
    const lab = resolverNivel(base, ui.nivel || 0);
    const esPython = lab.motor === "python";
    const limite = examen && base.tiempo_limite_segundos ? Number(base.tiempo_limite_segundos) : 0;
    const bloqueado = Boolean(examen && ui.examenAgotado);
    const sinIniciar = Boolean(examen && limite && !ui.examenIniciado && !bloqueado);
    const mejor = examen ? guardada?.examen?.mejor : null;
    const historial = examen
      ? `<p class="examen-historial mudo">${mejor ? `Mejor puntuación: <strong>${mejor.aprobadas}/${mejor.total}</strong> · ${guardada.examen.intentos} intento${guardada.examen.intentos === 1 ? "" : "s"}.` : "Aún no hay intentos registrados para este examen."}</p>`
      : "";
    const izquierda = examen
      ? `<div class="lectura"><p>${esc(lab.enunciado)}</p></div>${historial}`
      : esPython
        ? `${selectorNiveles(base, ui)}<div class="pestanas" role="tablist">
  <button type="button" class="pestana" role="tab" aria-selected="${ui.pestana === "laboratorio"}" data-accion="pestana" data-pestana="laboratorio">Laboratorio</button>
  <button type="button" class="pestana" role="tab" aria-selected="${ui.pestana === "cazador"}" data-accion="pestana" data-pestana="cazador">Cazador de Errores</button>
</div>
${ui.pestana === "cazador" ? bugHunt({ bug: base.bug_hunt, ui }) : `<div class="lectura"><p>${esc(lab.enunciado)}</p></div>${pistasAcordeon(lab.pistas)}`}`
        : `${selectorNiveles(base, ui)}<div class="lectura"><p>${esc(lab.enunciado)}</p></div>
${pistasAcordeon(lab.pistas)}
<div style="margin-top:16px">${bugHunt({ bug: base.bug_hunt, ui })}</div>`;

    const reloj = limite && !sinIniciar
      ? `<div class="examen-cronometro${bloqueado ? " examen-cronometro--agotado" : ""}" role="timer" aria-label="Tiempo restante del examen">
  <span class="etiqueta-cronometro">TIEMPO RESTANTE</span>
  <strong id="examen-reloj">${bloqueado ? "00:00" : formatearTiempo((ui.examenFin || 0) - Date.now())}</strong>
</div>`
      : "";
    const panelInicio = `<div class="examen-inicio">
  <h3>Examen cronometrado</h3>
  <p>Dispones de <strong>${formatearTiempo(limite * 1000)}</strong> para resolver el reto. El cronómetro empieza al pulsar el botón: cuando llegue a cero se corregirá tu último código y el editor quedará bloqueado.</p>
  <p class="mudo">Sin pistas ni ayudas. Certificas el mundo si superas todas las pruebas.</p>
  <button type="button" class="boton boton--primario" data-accion="iniciar-examen">Comenzar examen</button>
</div>`;
    const avisoAgotado = bloqueado
      ? `<div class="feedback feedback--mal">${insignia("TIEMPO AGOTADO", "rojo")} Se acabó el tiempo. Tu último código quedó corregido y ya no se puede editar.</div>`
      : "";

    const derecha = esPython
      ? sinIniciar
        ? panelInicio
        : `${reloj}${avisoAgotado}${editor(ui.codigo, bloqueado)}
<div class="editor-acciones">
  <button type="button" class="boton boton--exito" data-accion="ejecutar"${bloqueado ? " disabled" : ""}>▶ Ejecutar pruebas</button>
  <span class="ayuda">${bloqueado ? "Tiempo agotado" : `${tecla("Ctrl")} + ${tecla("Enter")} también ejecuta`}</span>
</div>
${consola(ui.consola)}
${pruebas(ui.resultados, examen ? (base.pruebas_ocultas || []).length : 0)}
<div id="solucion-razonada">${solucionRazonada(lab.solucion_razonada, ui.resultados?.aprobado)}</div>`
      : `${reloj}${avisoAgotado}${laboratorioTraza({ laboratorio: lab, ui })}`;

    const subtitulo = sinIniciar ? "Examen cronometrado" : bloqueado ? "Examen finalizado por tiempo" : "Certificación sin pistas";
    return `<section class="ventana seccion" id="seccion-laboratorio">
  <div class="seccion-cabecera">
    ${insignia(examen ? "EXAMEN" : "LABORATORIO", examen ? "rojo" : "amarillo")}
    <h2>${subtitulo}</h2>
    ${insignia(esPython ? "MOTOR PYTHON" : "MOTOR TRAZA", esPython ? "azul" : "indigo")}
  </div>
  <div class="laboratorio">
    <div class="lab-izquierda">${izquierda}</div>
    <div class="lab-derecha">${derecha}</div>
  </div>
</section>`;
  }

  function tareaSistemas({ sesion, ui }) {
    const tarea = sesion.tarea_sistemas;
    if (!tarea) return "";
    const requisitos = tarea.requisitos || [];
    const cumplidos = requisitos.filter((_, i) => ui.requisitos.has(i)).length;
    const lista = requisitos
      .map(
        (requisito, indice) => `<li class="${ui.requisitos.has(indice) ? "cumplido" : ""}">
  <input type="checkbox" id="req-${indice}" data-accion="requisito" data-indice="${indice}" ${ui.requisitos.has(indice) ? "checked" : ""}>
  <label for="req-${indice}">${esc(requisito)}</label>
</li>`
      )
      .join("");
    return `<section class="ventana seccion" id="seccion-jefe">
  <div class="seccion-cabecera">
    ${insignia("JEFE DE MUNDO", "rojo")}
    <h2>${esc(tarea.titulo)}</h2>
  </div>
  <div class="laboratorio">
    <div class="lab-izquierda">
      <div class="lectura"><p>${esc(tarea.enunciado)}</p></div>
      <div class="integridad">
        <span class="dato">INTEGRIDAD</span>
        ${barraProgreso(cumplidos, requisitos.length)}
        <span class="dato">${cumplidos}/${requisitos.length}</span>
      </div>
      <h3 style="font-size:0.95rem;margin-top:14px">Requisitos del reto</h3>
      <ul class="lista-requisitos">${lista}</ul>
      ${pistasAcordeon(tarea.pistas)}
    </div>
    <div class="lab-derecha">
      ${editor(ui.codigo)}
      <div class="editor-acciones">
        <button type="button" class="boton boton--exito" data-accion="ejecutar">▶ Ejecutar pruebas</button>
        <span class="ayuda">${tecla("Ctrl")} + ${tecla("Enter")} también ejecuta</span>
      </div>
      ${consola(ui.consola)}
      ${pruebas(ui.resultados)}
      <div id="solucion-razonada">${solucionRazonada(tarea.solucion_razonada, ui.resultados?.aprobado)}</div>
    </div>
  </div>
</section>`;
  }

  function bitacora({ sesion, guardada, ui }) {
    if (guardada && guardada.estado === "dominado") {
      return `<section class="ventana seccion bitacora" id="seccion-bitacora">
  <div class="seccion-cabecera">${insignia("PUNTO DE GUARDADO", "verde")}<h2>Bitácora de ingeniería</h2></div>
  <div class="ventana-cuerpo">
    <div class="feedback feedback--ok">${insignia("FASE DOMINADA", "verde")} Guardada${guardada.fecha ? ` el ${esc(guardada.fecha.slice(0, 10))}` : ""}.</div>
    <blockquote class="modelo-mental">${esc(guardada.bitacora || "(sin bitácora)")}</blockquote>
    <button type="button" class="boton boton--primario" data-accion="siguiente-fase">Ir a la siguiente fase ▸</button>
  </div>
</section>`;
    }
    return `<section class="ventana seccion bitacora" id="seccion-bitacora">
  <div class="seccion-cabecera">${insignia("PUNTO DE GUARDADO", "amarillo")}<h2>Estación de guardado</h2></div>
  <div class="ventana-cuerpo">
    <p class="lectura" style="margin-top:0">Antes de guardar la partida, explica con tus palabras la regla o principio que aprendiste. Es la diferencia entre reconocer y saber.</p>
    <label class="etiqueta-campo" for="bitacora-texto">Tu regla o principio, en tus palabras</label>
    <textarea class="campo" id="bitacora-texto" rows="5" placeholder="Con mis palabras: ...">${esc(ui.bitacoraTexto || "")}</textarea>
    <div class="pie">
      <span class="mudo">Guardar desbloquea la siguiente fase.</span>
      <button type="button" class="boton boton--exito" data-accion="guardar-bitacora">Guardar partida</button>
    </div>
  </div>
</section>`;
  }

  function lecturas({ sesion, biblioteca }) {
    const lista = sesion.lecturas_recomendadas || [];
    if (!lista.length) return "";
    const items = lista
      .map((lectura) => {
        const libro = libroDe(lectura.obra, biblioteca);
        return `<article class="lectura-item">
  <div class="fila" style="gap:8px">
    ${insignia(lectura.obra, "apagada")}
    <strong>${esc(lectura.capitulo)}</strong>
    ${lectura.paginas ? `<span class="mudo">págs. ${esc(lectura.paginas)}</span>` : ""}
  </div>
  <p>${esc(lectura.por_que)}</p>
  ${lectura.cita ? `<blockquote class="cita-libro">«${esc(lectura.cita)}»</blockquote>` : ""}
  ${libro ? `<button type="button" class="boton boton--pequeno" style="margin-top:8px" data-accion="ruta-libro" data-titulo="${esc(libro.titulo)}" data-archivo="${esc(libro.archivo)}" data-carpeta="${esc(biblioteca.carpeta)}" data-paginas="${esc(lectura.paginas || "")}">Ruta del libro ▸</button>` : ""}
</article>`;
      })
      .join("");
    return `<section class="ventana seccion" id="seccion-lecturas">
  <div class="seccion-cabecera">
    ${insignia("BIBLIOTECA", "azul")}
    <h2>Para leer en tus libros</h2>
  </div>
  <div class="ventana-cuerpo"><div class="lecturas">${items}</div></div>
</section>`;
  }

  function solucionRazonada(solucion, visible) {
    if (!solucion || !visible) return "";
    return `<details class="acordeon" style="margin-top:12px" open>
  <summary>Solución razonada</summary>
  <div class="acordeon-cuerpo">
    <p>${esc(solucion.explicacion)}</p>
    ${solucion.codigo ? codigo(solucion.codigo) : ""}
  </div>
</details>`;
  }

  function aduana({ sesion, guardada }) {
    const aduana = sesion.aduana_repaso;
    if (!aduana) return "";
    return `<section class="ventana seccion" id="seccion-aduana">
  <div class="seccion-cabecera">${insignia("ADUANA DE REPASO", guardada?.aduana ? "verde" : "amarillo")}<h2>Encuentro de entrada</h2></div>
  <div class="ventana-cuerpo fila" style="justify-content:space-between">
    <span class="mudo">${guardada?.aduana ? "Aduana superada. El aula está abierta." : "Un micro-reto de diagnóstico antes de la clase nueva."}</span>
    ${guardada?.aduana ? "" : `<button type="button" class="boton boton--primario boton--pequeno" data-accion="abrir-aduana">Abrir aduana</button>`}
  </div>
</section>`;
  }

  function aula({ curso, sesion, fase, estados, guardada, ui, biblioteca = null, repaso = false }) {
    const compacto = curso.fases
      .filter((f) => f.mundo === fase.mundo)
      .map((f) => nodoHtml(f, estados.get(f.id) || "bloqueado", { compacto: true }))
      .join("");
    const esJefe = fase.tipo === "jefe";
    const esExamen = fase.tipo === "examen";
    return `<div class="aula ${ui.foco ? "modo-foco" : ""} ${ui.mapaMovil ? "mapa-abierto" : ""}">
  <aside class="ventana mapa-lateral" aria-label="Mapa del mundo">
    <div class="mundo-encabezado">
      ${insignia(`MUNDO ${fase.mundo}`, "indigo")}
      <h2>${esc(curso.mundos.find((m) => m.numero === fase.mundo)?.titulo || "Mapa")}</h2>
    </div>
    <ul class="fases">${compacto}</ul>
    <div style="padding:10px"><button type="button" class="boton boton--pequeno" data-accion="volver-mapa" style="width:100%">◂ Mapa completo</button></div>
  </aside>
  <div class="aula-contenido">
    ${repaso ? `<div class="feedback feedback--aviso repaso-banner">
      ${insignia("MODO REPASO", "amarillo")} Estás repasando una fase ya dominada: refuerza lo aprendido sin presión.
      <button type="button" class="boton boton--pequeno" data-accion="salir-repaso">Salir del repaso</button>
    </div>` : ""}
    <header class="ventana sesion-cabecera">
      <div class="fila">
        ${insignia(sesion.mundo_fase, "indigo")}
        ${guardada?.estado === "dominado" ? insignia("DOMINADA", "verde") : insignia(esJefe ? "JEFE FINAL" : "SESIÓN", "azul")}
        ${guardada?.laboratorio === "aprobado" ? insignia("LAB APROBADO", "verde") : ""}
        <span style="margin-left:auto" class="fila">
          <button type="button" class="boton boton--pequeno" data-accion="foco">${ui.foco ? "Salir de modo foco" : "Modo foco"}</button>
          <button type="button" class="boton boton--pequeno boton--mapa-movil" data-accion="alternar-mapa-movil">Mapa</button>
        </span>
      </div>
      <h1>${esc(sesion.titulo)}</h1>
      <div class="fuentes">${(sesion.fuentes_consenso || []).map((fuente) => {
        const libro = libroDe(fuente, biblioteca);
        if (!libro) return `<span class="fuente-chip">${esc(fuente)}</span>`;
        return `<button type="button" class="fuente-chip fuente-chip--boton" title="${esc(libro.archivo)}" data-accion="ruta-libro" data-titulo="${esc(libro.titulo)}" data-archivo="${esc(libro.archivo)}" data-carpeta="${esc(biblioteca.carpeta)}" data-paginas="">${esc(fuente)}</button>`;
      }).join("")}</div>
    </header>
    ${esExamen ? "" : aduana({ sesion, guardada })}
    ${esExamen ? "" : pizarra({ sesion, ui })}
    ${esExamen ? "" : claseGuiada({ sesion, ui })}
    ${esExamen ? "" : lecturas({ sesion, biblioteca })}
    ${esJefe ? tareaSistemas({ sesion, ui }) : laboratorio({ sesion, ui, examen: esExamen, guardada })}
    ${bitacora({ sesion, guardada, ui })}
  </div>
</div>`;
  }

  /* --------------------------- Taller de proyectos --------------------------- */
  function taller({ indice, progreso, detalles = {} }) {
    const tarjeta = (entrada) => {
      const guardado = progreso[entrada.id];
      const total = detalles[entrada.id]?.total || 0;
      const hechos =
        entrada.tipo !== "libre"
          ? Object.values(guardado?.hitos || {}).filter((hito) => hito.aprobado).length
          : (guardado?.rubrica || []).filter(Boolean).length;
      const estado = guardado?.completado ? insignia("COMPLETADO", "verde") : guardado ? insignia("EN CURSO", "amarillo") : "";
      const tipo = entrada.tipo === "guiado" ? insignia("GUIADO", "azul") : entrada.tipo === "incidente" ? insignia("INCIDENTE", "rojo") : insignia("LIBRE", "verde");
      return `<article class="ventana tarjeta-taller">
  <div class="fila" style="gap:8px">${tipo}${estado}</div>
  <h3>${esc(entrada.titulo)}</h3>
  <p>${esc(entrada.resumen)}</p>
  <div class="fila" style="gap:12px">
    <span class="mudo">${esc(entrada.dificultad || "")}</span>
    <span class="mudo">${esc(entrada.horas || "")}</span>
  </div>
  ${barraProgreso(Math.min(hechos, total), total || 1)}
  <span class="dato">${hechos}/${total} ${entrada.tipo !== "libre" ? "hitos" : "criterios"}</span>
  <button type="button" class="boton boton--primario" data-accion="abrir-proyecto" data-id="${esc(entrada.id)}">${guardado ? "Continuar ▸" : "Empezar ▸"}</button>
</article>`;
    };
    const proyectos = indice.proyectos || [];
    const guiados = proyectos.filter((p) => p.tipo === "guiado").map(tarjeta).join("");
    const trabajo = proyectos.filter((p) => p.tipo === "incidente").map(tarjeta).join("");
    const libres = proyectos.filter((p) => p.tipo === "libre").map(tarjeta).join("");
    return `<div class="cabecera-vista">
  <div>
    ${insignia("TALLER", "verde")}
    <h1 style="margin-top:8px">${esc(indice.titulo)}</h1>
    <p class="mudo" style="max-width:70ch;margin:0">${esc(indice.introduccion)}</p>
  </div>
  <button type="button" class="boton" data-accion="volver-mapa">← Mapa del curso</button>
</div>
${guiados ? `<h2>Proyectos guiados</h2><div class="rejilla-talleres">${guiados}</div>` : ""}
${trabajo ? `<h2 style="margin-top:24px">Del trabajo real</h2><div class="rejilla-talleres">${trabajo}</div>` : ""}
${libres ? `<h2 style="margin-top:24px">Proyectos libres</h2><div class="rejilla-talleres">${libres}</div>` : ""}`;
  }

  function artefacto({ hito, ui, guardado }) {
    const checklist = hito.checklist || [];
    const marcados = guardado?.rubrica || [];
    const hechos = marcados.filter(Boolean).length;
    return `<label class="etiqueta-campo" for="artefacto-texto">Documento del postmortem</label>
<textarea class="campo" id="artefacto-texto" rows="18">${esc(ui.codigo)}</textarea>
<div class="editor-acciones">
  <button type="button" class="boton" data-accion="guardar-proyecto">Guardar borrador</button>
  <button type="button" class="boton boton--exito" id="boton-aprobar-artefacto" data-accion="aprobar-artefacto" ${hechos < checklist.length ? "disabled" : ""}>Aprobar hito</button>
  <span class="ayuda">Mínimo ${hito.minimo_caracteres || 0} caracteres</span>
</div>
<h3 style="font-size:0.95rem">Definición de terminado</h3>
<ul class="lista-rubrica">${checklist
      .map(
        (criterio, i) => `<li>
  <input type="checkbox" id="check-${i}" data-accion="rubrica" data-indice="${i}" ${marcados[i] ? "checked" : ""}>
  <label for="check-${i}">${esc(criterio)}</label>
</li>`
      )
      .join("")}</ul>
${guardado?.hitos?.[hito.id]?.aprobado ? `<div class="feedback feedback--ok">Hito aprobado y guardado en el cartucho.</div>` : ""}`;
  }

  function proyecto({ proyecto, ui, guardado, biblioteca = null }) {
    const esLibre = proyecto.tipo === "libre";
    const esTrabajo = proyecto.tipo === "incidente";
    const hito = esLibre ? null : (proyecto.hitos || []).find((h) => h.id === ui.hitoId) || null;
    const cabecera = `<div class="cabecera-vista">
  <div>
    <div class="fila" style="gap:8px">
      ${insignia(esLibre ? "PROYECTO LIBRE" : esTrabajo ? "INCIDENTE EN PRODUCCIÓN" : "PROYECTO GUIADO", esLibre ? "verde" : esTrabajo ? "rojo" : "azul")}
      ${guardado?.completado ? insignia("COMPLETADO", "verde") : ""}
    </div>
    <h1 style="margin-top:8px">${esc(proyecto.titulo)}</h1>
    <p class="mudo" style="max-width:70ch;margin:0">${esc(proyecto.resumen)}</p>
    ${proyecto.enfoque ? `<p class="mudo" style="margin:4px 0 0">${esc(proyecto.enfoque.rol)} · ${esc(proyecto.enfoque.equipo)} · ${esc(proyecto.enfoque.contexto)}</p>` : ""}
  </div>
  <button type="button" class="boton" data-accion="volver-taller">← Taller</button>
</div>`;
    const contexto = `<section class="ventana seccion">
  <div class="seccion-cabecera">${insignia("CONTEXTO", "indigo")}<h2>El problema</h2></div>
  <div class="ventana-cuerpo">
    <p>${esc(proyecto.contexto || proyecto.brief || "")}</p>
    <p class="mudo">${esc(proyecto.objetivo || "")}</p>
    <h3 style="font-size:0.95rem">Entregables</h3>
    <ul>${(proyecto.entregables || []).map((entregable) => `<li>${esc(entregable)}</li>`).join("")}</ul>
  </div>
</section>`;
    const lecturasHtml = lecturas({ sesion: proyecto, biblioteca });
    const panelIncidente = esTrabajo && proyecto.incidente
      ? `<section class="ventana seccion incidente-panel">
  <div class="seccion-cabecera">${insignia("ALARMA", "rojo")}<h2>${esc(proyecto.incidente.alarma)}</h2></div>
  <div class="ventana-cuerpo">
    <p><strong>Impacto:</strong> ${esc(proyecto.incidente.impacto)}</p>
    <p>${esc(proyecto.incidente.sintoma)}</p>
    <h3 style="font-size:0.95rem">Código desplegado</h3>
    ${codigo(proyecto.incidente.codigo_desplegado || "")}
    <h3 style="font-size:0.95rem">Logs del servicio</h3>
    ${codigo(proyecto.incidente.logs || "")}
  </div>
</section>`
      : "";

    if (esLibre) {
      const rubrica = proyecto.rubrica || [];
      const marcados = guardado?.rubrica || [];
      const hechos = marcados.filter(Boolean).length;
      return `<section id="seccion-proyecto">${cabecera}
<div class="laboratorio">
  <div class="lab-izquierda">
    ${contexto}
    <section class="ventana seccion">
      <div class="seccion-cabecera">${insignia("CRITERIOS DE ACEPTACIÓN", "amarillo")}<h2>Qué debe cumplir</h2></div>
      <div class="ventana-cuerpo"><ul>${(proyecto.criterios_aceptacion || []).map((criterio) => `<li>${esc(criterio)}</li>`).join("")}</ul></div>
    </section>
    ${lecturasHtml}
  </div>
  <div class="lab-derecha">
    ${editor(ui.codigo)}
    <div class="editor-acciones">
      <button type="button" class="boton" data-accion="guardar-proyecto">Guardar borrador</button>
      <button type="button" class="boton boton--primario" data-accion="exportar-proyecto">Exportar .py</button>
      <span class="ayuda">Se guarda automáticamente al escribir</span>
    </div>
    <section class="ventana seccion" style="margin-top:16px">
      <div class="seccion-cabecera">${insignia("RÚBRICA", "verde")}<h2>Autoevaluación</h2></div>
      <div class="ventana-cuerpo">
        <ul class="lista-rubrica">${rubrica
          .map(
            (criterio, i) => `<li>
  <input type="checkbox" id="rubrica-${i}" data-accion="rubrica" data-indice="${i}" ${marcados[i] ? "checked" : ""}>
  <label for="rubrica-${i}">${esc(criterio)}</label>
</li>`
          )
          .join("")}</ul>
        <p class="mudo">${hechos}/${rubrica.length} criterios marcados. La rúbrica no aprueba: te obliga a mirar.</p>
        <label class="etiqueta-campo" for="proyecto-reflexion">${esc(proyecto.reflexion_pregunta || "Reflexión")}</label>
        <textarea class="campo" id="proyecto-reflexion" rows="4">${esc(guardado?.reflexion || "")}</textarea>
        <div class="fila" style="margin-top:10px;justify-content:space-between">
          <span class="mudo">Completado es una declaración tuya, no una nota.</span>
          <button type="button" class="boton boton--exito" id="boton-completar-proyecto" data-accion="completar-proyecto" ${hechos < rubrica.length ? "disabled" : ""}>Marcar proyecto completado</button>
        </div>
      </div>
    </section>
  </div>
</div></section>`;
    }

    const hitos = proyecto.hitos || [];
    const aprobados = hitos.filter((h) => guardado?.hitos?.[h.id]?.aprobado).length;
    const listaHitos = hitos
      .map(
        (h, i) => `<li class="hito-item ${ui.hitoId === h.id ? "hito-item--activo" : ""}">
  <button type="button" class="hito-boton" data-accion="hito" data-id="${esc(h.id)}" aria-current="${ui.hitoId === h.id}">
    <span class="hito-marca">${guardado?.hitos?.[h.id]?.aprobado ? "✓" : i + 1}</span>
    <span>${esc(h.titulo)}</span>
  </button>
</li>`
      )
      .join("");
    return `<section id="seccion-proyecto">${cabecera}
<div class="laboratorio">
  <div class="lab-izquierda">
    ${contexto}
    ${panelIncidente}
    <section class="ventana seccion">
      <div class="seccion-cabecera">${insignia("HITOS", "azul")}<h2>${aprobados}/${hitos.length} aprobados</h2></div>
      <div class="ventana-cuerpo"><ul class="hitos-lista">${listaHitos}</ul></div>
    </section>
    ${hito
      ? `<section class="ventana seccion">
  <div class="seccion-cabecera">${insignia("HITO ACTUAL", "amarillo")}<h2>${esc(hito.titulo)}</h2></div>
  <div class="ventana-cuerpo">
    <p>${esc(hito.descripcion)}</p>
    <h3 style="font-size:0.95rem">Criterios de aceptación</h3>
    <ul>${(hito.criterios || []).map((criterio) => `<li>${esc(criterio)}</li>`).join("")}</ul>
    ${pistasAcordeon(hito.pistas)}
  </div>
</section>`
      : ""}
    ${lecturasHtml}
  </div>
  <div class="lab-derecha">
    ${hito?.tipo === "artefacto"
      ? artefacto({ hito, ui, guardado })
      : `${editor(ui.codigo)}
<div class="editor-acciones">
  <button type="button" class="boton boton--exito" data-accion="ejecutar-proyecto">▶ Ejecutar pruebas</button>
  <span class="ayuda">${tecla("Ctrl")} + ${tecla("Enter")} también ejecuta</span>
</div>
${consola(ui.consola)}
${pruebas(ui.resultados)}
<div id="solucion-razonada">${solucionRazonada(hito?.solucion_razonada, ui.resultados?.aprobado)}</div>`}
  </div>
</div></section>`;
  }

  /* --------------------------- Repaso del día --------------------------- */
  function repaso({ ui, total, dia }) {
    const racha = (ui.dia && ui.dia.racha) || (dia && dia.racha) || 0;
    const cabecera = `<div class="cabecera-vista">
  <div>
    ${insignia("REPASO DEL DÍA", "indigo")}
    <h1>Sala de repaso</h1>
    <p class="enfoque">Mezcla de lo fallado, micro-retos de otros mundos y explicación en tus palabras.</p>
  </div>
  ${racha ? `<span class="repaso-racha">Racha: ${racha} día${racha === 1 ? "" : "s"}</span>` : ""}
</div>`;

    if (ui.terminado) {
      return `${cabecera}
<section class="ventana seccion repaso-resumen">
  <div class="seccion-cabecera">${insignia("REPASO COMPLETADO", "verde")}<h2>Resumen de hoy</h2></div>
  <div class="ventana-cuerpo">
    <div class="rejilla-resumen">
      <div><strong>${ui.aciertos}</strong><span>aciertos</span></div>
      <div><strong>${ui.fallos}</strong><span>fallos</span></div>
      <div><strong>${ui.explicadas}</strong><span>explicaciones</span></div>
      <div><strong>${racha}</strong><span>días de racha</span></div>
    </div>
    <p>${ui.fallos ? "Lo fallado queda anotado y volverá en el próximo repaso: recuperarlo es lo que lo fija." : "Todo correcto. Mañana la cola mezcla preguntas nuevas con lo que ya venció."}</p>
    <div class="fila">
      <button type="button" class="boton boton--primario" data-accion="ir-campus">Volver al campus</button>
      <button type="button" class="boton" data-accion="repaso-reiniciar">Repetir el repaso de hoy</button>
    </div>
  </div>
</section>`;
    }

    const item = (ui.items || [])[ui.indice];
    if (!item) {
      return `${cabecera}
<section class="ventana"><div class="ventana-cuerpo">
  <p>No hay material suficiente para armar el repaso todavía. Abre alguna sesión y vuelve.</p>
  <button type="button" class="boton boton--primario" data-accion="ir-campus">Volver al campus</button>
</div></section>`;
    }

    const progreso = `<div class="repaso-progreso">
  <span class="dato">${ui.indice + 1} / ${total}</span>
  ${barraProgreso(ui.indice, total)}
</div>`;

    let cuerpo = "";
    if (item.tipo === "explica") {
      cuerpo = `<p class="mudo">Autoexplicación · se autoevalúa, no lleva nota</p>
<p><strong>Explica con tus palabras qué aprendiste en «${esc(item.titulo)}».</strong> Como si se lo contaras a alguien que no lo sabe.</p>
<textarea class="campo repaso-texto" id="repaso-texto" rows="5" placeholder="Con mis palabras...">${esc(ui.texto || "")}</textarea>
<div class="fila" style="margin-top:8px">
  <button type="button" class="boton" data-accion="repaso-referencia" ${ui.referenciaVisible ? "disabled" : ""}>Mostrar referencia</button>
</div>
${ui.referenciaVisible ? `<blockquote class="repaso-referencia"><strong>Referencia de la sesión:</strong><ul>${item.referencia.map((texto) => `<li>${esc(texto)}</li>`).join("")}</ul></blockquote>` : ""}
${ui.referenciaVisible ? `<div class="fila repaso-autoevaluacion">
  <span>¿Qué tan cerca estuviste?</span>
  <button type="button" class="boton boton--pequeno ${ui.autoevaluacion === 2 ? "boton--exito" : ""}" data-accion="repaso-autoevaluar" data-valor="2">La tenía</button>
  <button type="button" class="boton boton--pequeno ${ui.autoevaluacion === 1 ? "boton--primario" : ""}" data-accion="repaso-autoevaluar" data-valor="1">A medias</button>
  <button type="button" class="boton boton--pequeno ${ui.autoevaluacion === 0 ? "boton--peligro" : ""}" data-accion="repaso-autoevaluar" data-valor="0">No la tenía</button>
</div>` : ""}`;
    } else {
      const datos = item.tipo === "aduana" ? item.aduana : item.bug;
      const opciones = (datos.opciones || [])
        .map((opcion, i) => {
          let clase = "";
          if (ui.respondida) {
            if (i === datos.correcta) clase = "elegida-ok";
            else if (i === ui.seleccion) clase = "elegida-mal";
          }
          return `<button type="button" class="aduana-opcion ${clase}" data-accion="repaso-opcion" data-indice="${i}" ${ui.respondida ? "disabled" : ""}>${String.fromCharCode(65 + i)}) ${esc(opcion)}</button>`;
        })
        .join("");
      cuerpo = `${item.tipo === "bug" ? codigo(datos.codigo) : ""}
<p><strong>${esc(datos.pregunta)}</strong></p>
<div class="aduana-opciones">${opciones}</div>
${ui.respondida
  ? `<div class="feedback ${ui.seleccion === datos.correcta ? "feedback--ok" : "feedback--mal"}">${ui.seleccion === datos.correcta ? "✓ Correcto." : "✗ No exactamente."} ${esc(datos.explicacion)}</div>`
  : `<p class="mudo">Responde sin mirar las lecturas: recuperar es lo que fija.</p>`}`;
    }

    const listo = ui.respondida || (item.tipo === "explica" && ui.autoevaluacion !== null);
    const pie = listo
      ? `<div class="fila" style="justify-content:flex-end">
  <button type="button" class="boton boton--primario" data-accion="repaso-siguiente">${ui.indice + 1 >= total ? "Ver resumen" : "Siguiente →"}</button>
</div>`
      : `<div class="fila" style="justify-content:space-between">
  <button type="button" class="boton" data-accion="ir-campus">Salir</button>
  <button type="button" class="boton" data-accion="repaso-siguiente">Saltar</button>
</div>`;

    return `${cabecera}${progreso}
<section class="ventana seccion repaso-item">
  <div class="seccion-cabecera">
    ${insignia(item.tipo === "aduana" ? "ADUANA" : item.tipo === "bug" ? "CAZADOR" : "EXPLICA", item.tipo === "aduana" ? "amarillo" : item.tipo === "bug" ? "rojo" : "azul")}
    <span class="mudo">${esc(item.titulo)}</span>
  </div>
  <div class="ventana-cuerpo">${cuerpo}${pie}</div>
</section>`;
  }

  /* ------------------------------ Modales ------------------------------ */
  function modal({ titulo = "", insignia: bad = "", cuerpo = "", pie = "", id = "modal-principal" }) {
    return `<div class="velo" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
  <div class="ventana modal" id="${esc(id)}">
    <div class="ventana-barra">${bad}<span class="titulo">${esc(titulo)}</span></div>
    <div class="ventana-cuerpo">${cuerpo}<div class="modal-pie">${pie}</div></div>
  </div>
</div>`;
  }

  function modalAduana({ aduana, seleccion, respondida, indice = 0, total = 1, deRepaso = false }) {
    const opciones = (aduana.opciones || [])
      .map((opcion, i) => {
        let clase = "";
        if (respondida) {
          if (i === aduana.correcta) clase = "elegida-ok";
          else if (i === seleccion) clase = "elegida-mal";
        } else if (i === seleccion) {
          clase = "elegida-ok";
        }
        return `<button type="button" class="aduana-opcion ${clase}" data-accion="aduana-opcion" data-indice="${i}" ${respondida ? "disabled" : ""}>${String.fromCharCode(65 + i)}) ${esc(opcion)}</button>`;
      })
      .join("");
    const progreso = total > 1
      ? `<p class="aduana-progreso"><span>Pregunta ${indice + 1} de ${total}</span><span class="aduana-puntos" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < indice ? "hecha" : i === indice ? "actual" : ""}"></i>`).join("")}</span></p>`
      : "";
    const notaRepaso = deRepaso
      ? `<p class="aduana-repaso-aviso">${insignia("REPASO ESPACIADO", "indigo")} Esta pregunta vuelve porque falló en una aduana anterior. Un acierto la aplaza; dos aciertos seguidos la retiran del repaso.</p>`
      : "";
    const pie = respondida
      ? indice + 1 < total
        ? `<button type="button" class="boton boton--primario" data-accion="aduana-siguiente">Siguiente pregunta →</button>`
        : `<button type="button" class="boton boton--primario" data-accion="cerrar-aduana">Entrar al aula</button>`
      : `<button type="button" class="boton" data-accion="cerrar-modal">Después</button>`;
    return modal({
      titulo: "Aduana de repaso",
      insignia: insignia(total > 1 ? "ADAPTATIVA" : "1 MINUTO", "amarillo"),
      cuerpo: `${progreso}${notaRepaso}
<p style="margin-top:0"><strong>${esc(aduana.pregunta)}</strong></p>
<div class="aduana-opciones">${opciones}</div>
${respondida ? `<div class="feedback ${seleccion === aduana.correcta ? "feedback--ok" : "feedback--mal"}">${seleccion === aduana.correcta ? "✓ Correcto." : "✗ No exactamente."} ${esc(aduana.explicacion)}</div>${seleccion === aduana.correcta ? "" : `<p class="mudo">Esta pregunta quedó anotada y volverá en una próxima aduana hasta que la aciertes dos veces seguidas.</p>`}` : `<p class="mudo">Elige una opción para diagnosticar tu punto de partida.</p>`}`,
      pie,
      id: "modal-aduana",
    });
  }

  function totalPizarra(sesion) {
    return tarjetasPizarra(sesion.pizarra).length;
  }

  function totalClase(sesion) {
    return (sesion.clase_guiada?.pasos || []).length;
  }

  return { campus, mapa, taller, proyecto, repaso, aula, modal, modalAduana, consola, pruebas, pizarra, claseGuiada, laboratorio, tareaSistemas, bitacora, solucionRazonada, totalPizarra, totalClase, resaltar, insignia, formatearTiempo };
})();

window.Renderer = Renderer;
