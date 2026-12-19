# Guía de estudio · Aula de Ingeniería

Cómo usar el aula para que lo aprendido se quede. No es un temario paralelo: es el
protocolo de uso del material que ya existe.

## 1 · Antes de empezar

```powershell
cd C:\Users\geral\Documents\Aprendizaje\aula-ingenieria
python -m http.server 8000
```

Abre <http://localhost:8000>. La primera vez que ejecutes un laboratorio Python
en un tema con clases/imports necesitas conexión para descargar Pyodide; el
respaldo offline cubre el resto y dice honestamente lo que no puede ejecutar.

## 2 · La ruta

| Orden | Bloque | Qué haces |
|---|---|---|
| 1 | Mundo 1 · sesiones 01-05 | Fundamentos: contrato, estado, ciclos, funciones, colecciones |
| 2 | Jefe 1 y Examen 1 | Certificas el Mundo 1 (el examen es cronometrado) |
| 3 | Mundo 2 · sesiones 06-10 | Mutabilidad, hashing, algoritmos, archivos, excepciones |
| 4 | Jefe 2 y Examen 2 | Certificas el Mundo 2 |
| 5 | Taller · proyecto 01 | Analizador de bitácoras (después del Mundo 2) |
| 6 | Mundo 3 · sesiones 11-15 | DDD, arquitectura limpia, contratos, verificación |
| 7 | Jefe 3 y Examen 3 | Certificas el Mundo 3 |
| 8 | Taller · proyecto 02 y 04 | Reservas con repositorio e incidente en producción |
| 9 | Mundo 4 · sesiones 16-21 | Dunders, referencias, generadores, decoradores, contexto y asyncio |
| 10 | Jefe 4 y Examen 4 | Monitor concurrente y certificación del Mundo 4 |
| 11 | Mundo 5 · sesiones 22-24 | Automatización, red y expresiones regulares |
| 12 | Jefe 5 y Examen 5 | Auditoría de bitácoras y certificación final |
| 13 | Taller · proyecto 03 | Tu herramienta libre, al final |

Regla: **no abras un mundo nuevo hasta que el examen del anterior esté aprobado.**
Si el examen falla, ese es tu plan de la semana siguiente.

## 3 · Protocolo de una sesión (45-90 min)

1. **Aduana** (1 min): respóndela sin mirar nada. Si fallas, anótalo.
2. **La Pizarra**: recorre todas las tarjetas. Al final de cada una, resume en una
   frase propia. Si no puedes, vuelve a leerla.
3. **Clase Guiada**: escribe el código, no lo copies-peques. Al terminar cada paso,
   predice qué pasará antes de ejecutarlo.
4. **Laboratorio**: intenta el nivel 1 sin pistas. Usa una pista solo tras 10
   minutos atascado. Si pasas, intenta el nivel 2 o 3 si existe.
5. **Bitácora**: 3-5 líneas con tus palabras: la regla que aprendiste y el error
   que cometiste. Sin esto, la fase no está cerrada.
6. **Al día siguiente**, antes de la sesión nueva: **Repaso del día** (10-15 min).

## 4 · Ritmo semanal

| Horas/semana | Duración estimada de los Mundos 1-3 |
|---|---|
| 4 h | ~15 semanas |
| 6 h | ~10 semanas |
| 8 h | ~7 semanas |

Reparto sugerido de 6 h: 2 sesiones nuevas (2 × 1.5 h) + repaso diario
(7 × 10 min) + un bloque de taller (1 h). Nunca tres sesiones seguidas sin repasar.

## 5 · Cómo saber que lo dominas

Puedes marcar una fase como dominada cuando cumples las tres:

- Apruebas el laboratorio del nivel 1 **sin pistas**.
- Explicas los invariantes de la pizarra sin leerlos.
- Apruebas el examen del mundo dentro del tiempo.

Si necesitas guardar con el aviso de "Laboratorio sin aprobar", la fase está
vista, no dominada. El examen lo notará.

## 6 · Si te atascas

1. Vuelve a la tarjeta de la pizarra que habla de eso.
2. Escribe en papel la entrada y la salida esperada de un caso mínimo.
3. Ejecuta un caso a la vez: la consola te dice qué falló y por qué.
4. Pide una pista más, no la solución.
5. Si sigues atascado: duerme. Vuelve al día siguiente con el Repaso del día.

Registrar el error en la bitácora vale más que resolverlo por suerte.

## 7 · Qué evitar

- Encadenar sesiones para "terminar rápido": se olvida.
- Copiar la solución en vez de escribirla.
- Guardar de todos modos para desbloquear la siguiente fase.
- Leer la pizarra sin hacer el laboratorio (reconocer no es saber).
- Empezar los Mundos 4-5 sin los Mundos 1-3.
## 8 · Respaldo

El progreso vive en `localStorage`. De vez en cuando usa **Exportar cartucho**
en el campus y guarda el JSON: puedes importarlo en otro navegador o recuperarlo
si limpias los datos del sitio.

## 9 · Por qué este protocolo

- **Recuperación**: la aduana y el Repaso del día te obligan a producir, no a releer.
- **Espaciado**: volver al día siguiente es lo que convierte memoria frágil en duradera.
- **Intercalado**: el Repaso del día mezcla mundos y tipos de actividad.
- **Elaboración**: la bitácora y la autoexplicación te obligan a conectar y reformular.
- **Transferencia**: el Taller te da problemas que no se parecen a los ejercicios.
- **Metacognición**: los exámenes y la rúbrica te dicen qué no sabes todavía.
