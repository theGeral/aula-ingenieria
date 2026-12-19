# Arquitectura de Aula de Ingeniería

Este documento modela la arquitectura de la aplicación con los conceptos de
*ByteByteGo System Design 2025* (referenciado como BBG) y del resto de la
biblioteca del curso. No describe lo que quisiéramos ser: describe lo que hoy
está implementado, qué principio lo sostiene y qué carencias quedan.

La idea central: **Aula de Ingeniería es un monolito modular estático** con
fronteras explícitas entre contenido, dominio de aplicación, adaptadores e
infraestructura.

```
                        navegador (cliente sin estado propio en servidor)
 ┌───────────────────────────────────────────────────────────────────────────┐
 │                        FRAMEWORKS Y DRIVERS                               │
 │   DOM · localStorage · fetch estático · Pyodide (CDN/worker)              │
 │                                                                           │
 │   ┌───────────────────────────────────────────────────────────────────┐   │
 │   │                     ADAPTADORES                                  │   │
 │   │   StorageAdapter (localStorage + cartucho JSON)                   │   │
 │   │   RunnerRegistry → python-runner / traza-runner / respaldo        │   │
 │   │   Renderer (HTML) · biblioteca.json → PDFs locales                │   │
 │   │                                                                   │   │
 │   │   ┌───────────────────────────────────────────────────────────┐   │   │
 │   │   │                    CASOS DE USO (App)                    │   │   │
 │   │   │   router hash · sesiones · niveles · aduana adaptativa    │   │   │
 │   │   │   exámenes cronometrados · repaso espaciado · bitácora    │   │   │
 │   │   │                                                           │   │   │
 │   │   │   ┌───────────────────────────────────────────────────┐   │   │   │
 │   │   │   │              CONTENIDO / DOMINIO                  │   │   │   │
 │   │   │   │  manifest · curso · sesiones JSON · invariantes   │   │   │   │
 │   │   │   │  (el motor no contiene el temario)                │   │   │   │
 │   │   │   └───────────────────────────────────────────────────┘   │   │   │
 │   │   └───────────────────────────────────────────────────────────┘   │   │
 │   └───────────────────────────────────────────────────────────────────┘   │
 └───────────────────────────────────────────────────────────────────────────┘
              dependencias →  siempre hacia dentro (BBG pp. 264-265)
```

## 1 · Monolito modular, no microservicios por moda

Un monolito modular divide la aplicación en módulos independientes con
fronteras bien definidas, cada uno con una funcionalidad y una interfaz
pública, dentro de una sola unidad de despliegue (BBG pp. 353-354). Aquí la
unidad de despliegue es una carpeta servida por HTTP estático y los módulos son
los archivos de `js/`:

| Módulo | Interfaz pública | Detalle que oculta |
|---|---|---|
| `storage.js` | `StorageAdapter` | localStorage, esquema del cartucho, migraciones |
| `runners/registry.js` | `RunnerRegistry` | qué motor atiende cada `motor` |
| `runners/python-runner.js` | adaptador `python` | Pyodide, worker, fallback |
| `runners/respaldo.js` | adaptador de respaldo | traducción Python→JS |
| `runners/traza-runner.js` | adaptador `traza` | corrección paso a paso |
| `renderer.js` | `Renderer.*` | detalle del HTML y del sistema visual |
| `app.js` | `App` | estado, eventos, rutas y acciones |

Nadie fuera de `storage.js` llama a `localStorage`; nadie fuera de `app.js`
toca el estado de la UI; `renderer.js` no persiste nada. Esa es la frontera
módulo → interfaz que el libro pide: se puede cambiar el renderer sin tocar el
motor y viceversa.

**Trade-off**: el monolito es simple de entender y desplegar, pero comparte un
único proceso de carga: un error de sintaxis en un módulo tumba toda la app. La
mitigación actual es la verificación (`node --check`, smoke test jsdom) antes de
commitear, no un aislamiento en tiempo de ejecución.

## 2 · La regla de dependencia (Clean Architecture)

Las cuatro capas de Clean Architecture y la flecha que apunta hacia dentro
(BBG pp. 264-265) se mapean así:

1. **Entidades (contenido y reglas)**: el currículo JSON y sus invariantes
   (una fase tiene pruebas, una línea de pedido no nace inválida, el stock no es
   negativo). No sabe que existe un navegador.
2. **Casos de uso (`app.js`)**: abrir sesión, elegir nivel, responder aduana,
   iniciar examen, guardar bitácora, exportar/importar cartucho.
3. **Adaptadores (`storage.js`, `renderer.js`, `runners/`)**: convierten el
   mundo externo (localStorage, DOM, Python) a algo que los casos de uso
   entienden.
4. **Frameworks y drivers**: navegador, DOM, localStorage, Pyodide, servidor
   estático de Python.

La prueba de que la regla se cumple: el contenido del curso se puede validar
con `validar_aula.py` sin abrir un navegador, y el motor de respaldo se prueba
con Node sin renderizar una sola vista.

## 3 · Puertos y adaptadores

- **Persistencia**: `StorageAdapter` es el puerto (leer, guardar sesión,
  registrar aduana, intentos de examen, repaso). Hoy tiene un adaptador
  `localStorage`; mañana podría ser REST sin tocar la UI. El cartucho JSON es
  el contrato de exportación, y se normaliza al importar (un archivo ajeno no
  puede inyectar campos arbitrarios en el estado).
- **Ejecución de código**: `RunnerRegistry` es el puerto; `python` (Pyodide o
  respaldo) y `traza` son adaptadores. El caso de uso pide `obtener(lab.motor)`
  y no conoce al intérprete.
- **Biblioteca**: `biblioteca.json` es la configuración que relaciona una obra
  citada con su archivo real; la UI no tiene rutas de PDF hardcodeadas.
- **Taller de proyectos**: el mismo patrón otra vez. `talleres/indice.json` es
  la configuración del catálogo; cada proyecto es contenido; los hitos se
  ejecutan con `RunnerRegistry`; borradores, hitos aprobados y rúbrica se
  persisten por `StorageAdapter`. No hay un motor nuevo: hay un caso de uso
  nuevo sobre los puertos existentes.

**Modo degradado**: si Pyodide no está disponible, el adaptador de respaldo
intenta ejecutar el subconjunto soportado y, cuando no puede, lo dice
explícitamente ("no soporta clases", "no soporta import"). Degradar con
honestidad es parte del contrato: un resultado falso sería peor que un "no".

## 4 · Escritura, lectura y proyecciones (CQRS ligero)

El modelo de escritura es el cartucho de progreso; el de lectura son las vistas
que el renderer deriva (mapa, porcentajes, mejor examen, preguntas pendientes).
No hay una base de datos separada, pero la separación conceptual sí está:

- **Escritura**: `dominar`, `registrarAduana`, `registrarExamen`,
  `iniciarExamen`, `guardarBorrador`. Validan y persisten hechos.
- **Lectura/proyección**: `estadosDe(curso)`, `repasoPendientes()`,
  `mejor`/`intentos` del examen, el resumen del campus. Se recalculan desde el
  estado guardado; no son la verdad.
- **Eventos**: los intentos de examen y las respuestas de aduana se guardan
  como historial (último intento, mejor, fallos, racha, próximo repaso). Las
  vistas se pueden reconstruir desde ese historial (BBG pp. 186-187, 218-219).

La consistencia eventual aparece a pequeña escala: una pregunta fallada hoy se
ve en la próxima aduana, no en la actual, y el mejor examen se actualiza al
terminar el intento.

## 5 · Caché: dónde y cómo puede fallar

Capas de caché reales del proyecto (BBG pp. 246-247, 301-302):

| Capa | Qué guarda | Invalidación |
|---|---|---|
| Navegador/CDN | HTML, CSS, JS, JSON estáticos | versión del archivo (despliegue) |
| `cache` de `app.js` | JSON de currículo por ruta | recarga de página |
| `cursosCargados` / `uiPorSesion` | curso y estado de UI en memoria | navegación / recarga |
| `bibliotecaCache` | índice de libros | recarga |
| `localStorage` | progreso del jugador | escritura explícita |

No es una caché distribuida, pero sus fallos son analizables: un dato viejo
tras un despliegue (stale CDN) se resuelve versionando; una clave inexistente
(penetración) se resuelve tratando el 404 como error explícito y no cacheándolo;
la caída de la caché no pierde nada porque el origen es el servidor estático y
el cartucho. El `uiPorSesion` crece con las sesiones visitadas: en una sesión
larga es memoria retenida a propósito (para conservar borradores y niveles).

## 6 · Resiliencia y observabilidad

- **Resiliencia**: fallback de motor, validación del cartucho importado,
  mensajes de error con la causa probable ("¿estás sirviendo la carpeta con un
  servidor estático?"), y `try/catch` en las fronteras de carga.
- **Observabilidad**: hoy mínima: consola del laboratorio, mensajes
  `aria-live` y la bitácora del pipeline local. No hay métricas, trazas ni
  alertas (BBG pp. 34-35). Es una carencia declarada, no una virtud.
- **Seguridad**: no hay backend ni sesiones; el HTML se escapa en una sola
  función `esc`; el cartucho se normaliza. El código Python del estudiante se
  ejecuta en el navegador del propio estudiante: el aislamiento es del worker
  de Pyodide en el camino real y del transpilador en el respaldo, no un sandbox
  de servidor.
- **Configuración como datos**: niveles, exámenes, tiempo límite, lecturas y
  fuentes viven en JSON; añadir contenido no requiere tocar el motor
  (BBG pp. 249, "Configurability").

## 7 · Rendimiento: latencia contra throughput

La app no tiene servidor propio: la latencia dominante es la descarga inicial
de JS y de Pyodide (típicamente la primera vez), y el throughput relevante es
cuántas interacciones por segundo puede procesar el hilo del navegador
(BBG pp. 358-359). Decisiones alineadas:

- Contenido dividido por sesión: no se descarga el curso entero de golpe.
- Cachés en memoria para no repetir `fetch` del mismo JSON.
- Ejecución en un worker para no bloquear la UI mientras corre Python.
- Sin imágenes pesadas ni fuentes generadas: el SVG es texto.

Lo pendiente: medir el tamaño del payload y el tiempo de primera interacción
con presupuesto (hoy no hay métrica objetiva, solo la apreciación).

## 8 · Pruebas: la pirámide aplicada

BBG p. 294 distingue unitarias, de integración y E2E. Aquí:

- **Unitarias / de contrato**: `validar_aula.py` (esquema del currículo),
  `test_respaldo.js` y `test_niveles.js` (motor de respaldo contra soluciones
  de referencia), `verificar_python.py` (cada solución de referencia contra sus
  propias pruebas en Python real).
- **Integración**: `smoke_aula.js` con jsdom: monta la app, navega, responde
  aduanas, cambia niveles, guarda, examina y comprueba el cartucho.
- **E2E / visual**: manual en navegador; la puerta visual automatizada no corre
  en esta máquina (no hay Chrome/Edge headless). Es la capa más débil.

La regla que se intenta respetar: una prueba que no puede fallar no prueba
nada. Por eso las pruebas de motor incluyen soluciones incorrectas que deben
ser rechazadas.

## 9 · Despliegue y CI/CD

Hoy no hay pipeline remoto: la "producción" es un servidor estático local
(`python -m http.server`) y la integración es un conjunto de comandos locales
antes de commitear (`git`, `node --check`, validador, smoke, detector visual).
BBG pp. 184-185 y 290 describen el ciclo completo con etapas dev/QA/UAT/prod,
artefacto versionado y monitoreo; aquí están las etapas de prueba, no las de
despliegue. Si el curso se publica, el mínimo sería: servir estático con
versión, ejecutar la batería en un runner y no desplegar si falla.

## 10 · Decisiones y trade-offs

| Decisión | Alternativa | Por qué |
|---|---|---|
| SPA estática sin build | bundler + framework | cero instalación, cero backend, legible para enseñar |
| Contenido en JSON | contenido en código | el motor no cambia al añadir temario; validable |
| localStorage + cartucho | base de datos central | privacidad y portabilidad; el curso se comparte como carpeta |
| Pyodide + respaldo honesto | solo Pyodide | funciona offline en el subconjunto posible, sin mentir |
| Renderer por strings HTML | framework reactivo | control total del sistema visual SNES y del escape |
| Examen cronometrado con estado persistido | cronómetro solo en memoria | recargar no regala tiempo |
| Repaso espaciado por pregunta | repetición fija | refuerza exactamente lo fallado |

## Qué falta (sin maquillaje)

1. Pipeline de CI/CD y observabilidad de verdad (métricas, trazas, alertas).
   La batería local ya existe como un solo comando (`tools/verificar.py`); falta
   ejecutarla en un runner remoto.
2. Puerta visual automatizada en un navegador real.
3. Adaptador REST para sincronizar progreso entre dispositivos.
4. Medición de rendimiento con presupuesto (payload y primera interacción).
5. Un sandbox explícito para el código del estudiante en el modo respaldo.
