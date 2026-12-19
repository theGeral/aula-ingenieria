# Aula de Ingeniería · Python & Sistemas

Aula universitaria interactiva de uso personal, con estética Retro 16-bit (Super Famicom) y contenido 100 % en español. Es una plataforma *data-driven*: el motor no sabe nada de Python; todo el contenido vive en `curriculum/`.

## Cómo abrirla

La app carga el currículo con `fetch`, así que necesita un servidor estático (no funciona con doble clic):

```powershell
cd C:\Users\geral\Documents\Aprendizaje\aula-ingenieria
python -m http.server 8000
```

Luego abre <http://localhost:8000>. También funciona en GitHub Pages o Vercel sin configuración extra (todo son rutas relativas y navegación por hash).

## Qué hay dentro

- **Campus** (`#/`): rejilla de cátedras (Programación, Redes, Seguridad, IA), progreso global, retomar última sesión y Exportar/Importar cartucho de progreso.
- **Mapa de mundos** (`#/programacion/python-sistemas`): 5 mundos y 34 nodos (24 fases + 5 jefes + 5 exámenes) con estado Bloqueado / Disponible / En curso / Dominado, y Modo repaso para reforzar fases ya dominadas.
- **El Aula** (`#/programacion/python-sistemas/sesion-01`): Aduana de repaso en modal, La Pizarra en tarjetas secuenciales con diagrama SVG, Clase Guiada paso a paso, lecturas de la biblioteca local, Laboratorio (enunciado + Cazador de Errores + pistas a la izquierda; editor con resaltado y consola a la derecha) y Punto de Guardado con bitácora.
- **Tres niveles por sesión** (donde el contenido los define): 1 · Guiado, 2 · Semi-guiado y 3 · Reto libre, cada uno con su plantilla, pruebas y pistas.
- **Aduana adaptativa**: además de la pregunta de la sesión, repasa hasta 2 preguntas falladas antes (repaso espaciado: 1 día tras el primer acierto, 7 tras el segundo seguido; dos aciertos seguidos la retiran).
- **Repaso del día** (`#/repaso`): cola diaria de 8 actividades intercaladas — lo vencido del repaso espaciado, micro-retos de otros mundos y autoexplicación con referencia — con racha de días consecutivos, tira de los últimos 7 días y plan de hoy en el campus.
- **Taller de proyectos** (`#/programacion/python-sistemas/taller`): proyectos guiados con hitos y pruebas de aceptación, proyectos de trabajo real (incidente en producción con mitigación, blindaje y postmortem) y proyectos libres con brief, criterios, rúbrica de autoevaluación, reflexión y exportación del artefacto. El progreso de cada hito vive en el cartucho.
- **Examen de mundo** tras cada jefe: prueba integradora sin pistas que certifica la etapa antes de pasar a la siguiente, con puntuación X/Y, mejor marca e intentos. El examen 1 es cronometrado (15 min, opcional por contenido): el cronómetro persiste al recargar y al agotarse se corrige el último código y se bloquea el editor.

### Contenido

- **Mundos 1-3 completos**: sesiones 01-15, jefes 1-3 y exámenes 1-3.
- **Sesiones representativas** de los Mundos 4-5: `sesion-16`, `sesion-22`.
- El resto de fases aparece en el mapa como "En preparación" y se añaden creando su JSON.
- La biblioteca local incluye *ByteByteGo System Design 2025*, citado con páginas reales en el Mundo 3.

## Motores de práctica (`RunnerRegistry`)

- `traza`: evalúa pasos de traza de memoria, tablas de verdad y respuestas numéricas o booleanas.
- `python`: ejecuta Python real con **Pyodide** (WebAssembly) en un Web Worker con tiempo límite, contra pruebas ocultas, capturando `stdout` y tracebacks, y traduciendo el error a un diagnóstico en español.
- **Respaldo instantáneo**: si Pyodide no está disponible (sin conexión), un transpilador de un subconjunto de Python a JavaScript evalúa el código. Soporta funciones, ciclos, condicionales, `try/except`, listas, tuplas y diccionarios. **No soporta** clases, imports, archivos ni asincronía: en esos temas el motor lo dice explícitamente.

La primera ejecución necesita conexión para descargar Pyodide desde el CDN.

## Estructura

```
aula-ingenieria/
├── index.html
├── ARQUITECTURA.md               Modelo de la arquitectura y sus trade-offs
├── GUIA_DE_ESTUDIO.md            Ruta, protocolo por sesión y ritmo recomendado
├── css/sistema-visual.css
├── js/
│   ├── app.js                  Enrutador por hash, estado y eventos
│   ├── renderer.js             Vistas: campus, mapa y aula
│   ├── storage.js              StorageAdapter (localStorage + cartucho JSON)
│   └── runners/
│       ├── registry.js         Registro polimórfico de motores
│       ├── traza-runner.js     Trazas, lógica y Big-O
│       ├── python-runner.js    Orquestador Pyodide + respaldo
│       ├── python-worker.js    Pyodide aislado en Web Worker
│       └── respaldo.js         Evaluador instantáneo sin Pyodide
└── curriculum/
    ├── manifest.json           Índice de cátedras
    └── programacion/python-sistemas/
        ├── curso.json          Mundos, fases y metadatos
        ├── sesiones/*.json     Esquema estándar de sesión
        └── talleres/           Proyectos: indice.json + proyecto-*.json
```

## Verificación a un comando

```powershell
cd C:\Users\geral\Documents\Aprendizaje\aula-ingenieria
npm ci                        # una vez: instala jsdom para la prueba de humo
python tools/verificar.py     # toda la batería
python tools/verificar.py --rapido   # sin humo jsdom ni detector
python tools/verificar.py --solo validar,python,talleres
```

Etapas: esquema del currículo y del taller, soluciones de referencia en Python
real, motor de respaldo (regresión), retos libres, sesiones y talleres en el
motor de respaldo, prueba de humo end-to-end con jsdom y detector de Impeccable.
Falla con código 1 si cualquier etapa falla: no imprime "todo en verde" a medias.

## Añadir contenido

1. Crea `sesiones/sesion-XX.json` con el esquema de cualquier sesión existente (`pizarra`, `clase_guiada`, `laboratorio` o `tarea_sistemas`, `aduana_repaso`, `fuentes_consenso`).
2. Registra la fase en `curso.json` con `"disponible": true`.
3. Si añades una cátedra nueva, regístrala en `manifest.json`.

No hay build: los JSON se cargan bajo demanda.

## Teclado

- `←` / `→`: avanzar tarjetas de La Pizarra o la Clase Guiada (según la sección activa).
- `Ctrl + Enter`: ejecutar las pruebas del laboratorio.
- `Escape`: cerrar modales.
- `Tab` dentro del editor: inserta 4 espacios.

## Persistencia

El progreso (estado, bitácora, aduana, laboratorio, puntuaciones de examen y repaso espaciado) se guarda en `localStorage` bajo `aula.ingenieria.progreso.v1`. El cartucho exportado es un JSON portable; se puede importar en otro equipo o navegador. `StorageAdapter` es la única capa que toca el almacenamiento: migrar a un backend REST no requiere tocar la UI.
