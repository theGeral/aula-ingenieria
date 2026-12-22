/* ============================================================
   Respaldo · evaluador instantáneo sin Pyodide.
   Transpila un subconjunto de Python a JavaScript y ejecuta el
   código del estudiante contra las pruebas ocultas.
   Límites conocidos (se informan en la interfaz): sin clases,
   sin archivos, sin módulos externos, sin comprensiones complejas.
   ============================================================ */
const Respaldo = (() => {
  const PRELUDE = `
const __salida = [];
const pyStr = (x) => x === null || x === undefined ? "None"
  : x === true ? "True" : x === false ? "False"
  : x instanceof Error ? String(x.message)
  : Array.isArray(x) ? "[" + x.map(pyStr).join(", ") + "]"
  : typeof x === "object" ? "{" + Object.entries(x).map(([k, v]) => pyStr(k) + ": " + pyStr(v)).join(", ") + "}"
  : String(x);
const pyPrint = (...xs) => { __salida.push(xs.map(pyStr).join(" ")); };
const pyLen = (x) => x == null ? 0
  : x instanceof Set ? x.size
  : (typeof x === "object" && !Array.isArray(x) && typeof x !== "string") ? Object.keys(x).length
  : x.length;
const pyRange = (a, b, c) => {
  if (b === undefined) { b = a; a = 0; }
  c = c === undefined ? 1 : c;
  const out = [];
  if (c > 0) { for (let i = a; i < b; i += c) out.push(i); }
  else { for (let i = a; i > b; i += c) out.push(i); }
  return out;
};
const pySum = (xs) => Array.from(xs).reduce((a, b) => a + b, 0);
const pyMin = (...xs) => Math.min(...(xs.length === 1 && xs[0] != null && typeof xs[0] !== "string" && typeof xs[0][Symbol.iterator] === "function" ? xs[0] : xs));
const pyMax = (...xs) => Math.max(...(xs.length === 1 && xs[0] != null && typeof xs[0] !== "string" && typeof xs[0][Symbol.iterator] === "function" ? xs[0] : xs));
const pyCompare = (a, b) => {
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const c = pyCompare(a[i], b[i]);
      if (c !== 0) return c;
    }
    return a.length - b.length;
  }
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  return a < b ? -1 : 1;
};
const pySorted = (xs) => Array.from(
  xs != null && typeof xs === "object" && !Array.isArray(xs) && typeof xs[Symbol.iterator] !== "function" ? Object.keys(xs) : xs
).sort(pyCompare);
const pyEnumerate = (xs) => Array.from(xs).map((x, i) => [i, x]);
const pyZip = (...ls) => { const n = Math.min(...ls.map((l) => l.length)); const out = []; for (let i = 0; i < n; i++) out.push(ls.map((l) => l[i])); return out; };
const pyTruthy = (x) => x == null ? false
  : typeof x === "number" ? x !== 0
  : typeof x === "string" ? x.length > 0
  : Array.isArray(x) ? x.length > 0
  : typeof x === "object" ? Object.keys(x).length > 0
  : Boolean(x);
const pyNot = (x) => !pyTruthy(x);
const pyCount = (x, y) => typeof x === "string" ? x.split(y).length - 1 : Array.from(x).filter((e) => pyEq(e, y)).length;
const pyIsInstance = (x, tipo) => tipo === "int" ? Number.isInteger(x)
  : tipo === "float" ? typeof x === "number"
  : tipo === "str" ? typeof x === "string"
  : tipo === "list" ? Array.isArray(x)
  : tipo === "dict" ? (x != null && typeof x === "object" && !Array.isArray(x))
  : tipo === "bool" ? typeof x === "boolean"
  : false;
const pyInt = (x) => { const n = Number(x); if (x === "" || x === null || Number.isNaN(n)) throw pyError("ValueError", "invalid literal for int(): " + pyStr(x)); return Math.trunc(n); };
const pyFloat = (x) => { const n = Number(x); if (x === "" || x === null || Number.isNaN(n)) throw pyError("ValueError", "could not convert string to float: " + pyStr(x)); return n; };
const pyAbs = (x) => Math.abs(x);
const pyOrd = (c) => { const s = String(c); if (s.length !== 1) throw pyError("TypeError", "ord() expected a character"); return s.charCodeAt(0); };
const pyBool = (x) => Boolean(x);
const pyRound = (x, n) => { const f = Math.pow(10, n || 0); return Math.round(x * f) / f; };
const pyIter = (x) => Array.isArray(x) || typeof x === "string" ? x
  : x != null && typeof x[Symbol.iterator] === "function" ? x
  : Object.keys(x);
const pyIn = (x, y) => y instanceof Set ? y.has(x)
  : Array.isArray(y) ? y.some((e) => pyEq(e, x))
  : typeof y === "string" ? y.includes(x)
  : y != null && Object.prototype.hasOwnProperty.call(Object(y), x);
const pyItems = (o) => Object.entries(o);
const pyGet = (o, k, d) => (o != null && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : (d === undefined ? null : d));
const pyJoin = (sep, xs) => Array.from(xs).join(sep);
const pyFloor = (a, b) => Math.floor(a / b);
const pySetDefault = (o, k, v) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : (o[k] = v));
const pySlice = (x, a, b) => x.slice(a, b === null || b === undefined ? undefined : b);
const pyAt = (x, i) => x[i < 0 ? x.length + i : i];
const pyEq = (a, b) => {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "string" && b !== "" && Number(b) === a) return true;
  if (typeof a === "string" && typeof b === "number" && a !== "" && Number(a) === b) return true;
  if (typeof a === "boolean" || typeof b === "boolean") return a == b;
  if (a == null || b == null) return a == null && b == null;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) || (typeof a === "object" && a.constructor === Object)) {
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => pyEq(a[k], b[k]));
  }
  return a === b;
};
const pyError = (tipo, mensaje) => { const e = new Error(String(mensaje)); e.pyType = tipo; return e; };
const pyAssert = (cond, msg) => { if (!cond) throw pyError("AssertionError", msg || "assert falló"); };
`;

  const VERBOS_PROHIBIDOS = [
    [/^\s*class\s/, "El motor de respaldo no soporta clases. Conéctate para usar Pyodide."],
    [/^\s*(import|from)\s/, "El motor de respaldo no soporta módulos ni archivos (import). Conéctate para usar Pyodide."],
    [/^\s*with\s/, "El motor de respaldo no soporta gestores de contexto (with). Conéctate para usar Pyodide."],
    [/^\s*async\s|^\s*await\s/, "El motor de respaldo no soporta asincronía (async/await). Conéctate para usar Pyodide."],
    [/^\s*(yield|lambda)\b/, "El motor de respaldo no soporta generadores ni lambdas. Conéctate para usar Pyodide."],
  ];

  function limpiarComentario(linea) {
    let enComilla = null;
    for (let i = 0; i < linea.length; i++) {
      const c = linea[i];
      if (enComilla) {
        if (c === "\\") { i++; continue; }
        if (c === enComilla) enComilla = null;
      } else if (c === '"' || c === "'") {
        enComilla = c;
      } else if (c === "#") {
        return { codigo: linea.slice(0, i), comentario: linea.slice(i) };
      }
    }
    return { codigo: linea, comentario: "" };
  }

  function traducirDivisionEntera(texto) {
    let salida = "";
    let i = 0;
    let comilla = null;
    while (i < texto.length) {
      const c = texto[i];
      if (comilla) {
        if (c === "\\" && i + 1 < texto.length) { salida += c + texto[i + 1]; i += 2; continue; }
        if (c === comilla) comilla = null;
        salida += c;
        i++;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") { comilla = c; salida += c; i++; continue; }
      if (c !== "/" || texto[i + 1] !== "/") { salida += c; i++; continue; }

      // operando izquierdo: retrocede sobre espacios, paréntesis balanceados y \w.
      let finIzq = i;
      while (finIzq > 0 && texto[finIzq - 1] === " ") finIzq--;
      let inicioIzq = finIzq;
      let profundidad = 0;
      while (inicioIzq > 0) {
        const anterior = texto[inicioIzq - 1];
        if (anterior === ")" || anterior === "]") { profundidad++; inicioIzq--; }
        else if (anterior === "(" || anterior === "[") {
          if (profundidad === 0) break;
          profundidad--;
          inicioIzq--;
        } else if (profundidad > 0) inicioIzq--;
        else if (/[\w.]/.test(anterior)) inicioIzq--;
        else break;
      }

      // operando derecho
      let inicioDer = i + 2;
      while (inicioDer < texto.length && texto[inicioDer] === " ") inicioDer++;
      let finDer = inicioDer;
      if (texto[finDer] === "(") {
        let prof = 0;
        while (finDer < texto.length) {
          if (texto[finDer] === "(") prof++;
          else if (texto[finDer] === ")") { prof--; if (prof === 0) { finDer++; break; } }
          finDer++;
        }
      } else {
        while (finDer < texto.length && /[\w.]/.test(texto[finDer])) finDer++;
      }

      const izquierda = texto.slice(inicioIzq, finIzq);
      const derecha = texto.slice(inicioDer, finDer);
      if (!izquierda || !derecha) { salida += "//"; i += 2; continue; }
      salida = salida.slice(0, salida.length - (i - inicioIzq)) + `pyFloor(${izquierda}, ${derecha})`;
      i = finDer;
    }
    return salida;
  }

  function traducirExpresion(expr) {
    let s = String(expr);

    // f-strings -> template literals (las expresiones internas se traducen)
    s = s.replace(/\bf(["'])((?:\\.|(?!\1).)*)\1/g, (m, q, cuerpo) =>
      "`" + cuerpo.replace(/\{([^{}]+)\}/g, (m2, e) => "${" + traducirExpresion(e) + "}") + "`"
    );

    // identidad con None, True y False
    s = s.replace(/\bis\s+not\s+None\b/g, "!== null").replace(/\bis\s+None\b/g, "=== null");
    s = s
      .replace(/\bis\s+not\s+(True|False)\b/g, (m, v) => (v === "True" ? "!== true" : "!== false"))
      .replace(/\bis\s+(True|False)\b/g, (m, v) => (v === "True" ? "=== true" : "=== false"));

    // literales
    s = s.replace(/\bTrue\b/g, "true").replace(/\bFalse\b/g, "false").replace(/\bNone\b/g, "null");

    // lógicos (not simple conserva la verdad de Python: [] y {} son falsos)
    s = s.replace(/\bnot\s+([A-Za-z_]\w*(?:\.[A-Za-z_]\w*(?:\((?:[^()]|\([^()]*\))*\))?)*)(?![\w.(])/g, "!pyTruthy($1)");
    s = s.replace(/\band\b/g, "&&").replace(/\bor\b/g, "||").replace(/\bnot\b/g, "!");

    // isinstance completa antes de tocar funciones
    s = s.replace(/isinstance\(([^,]+),\s*(\w+)\)/g, 'pyIsInstance($1, "$2")');

    // funciones integradas
    const funciones = {
      len: "pyLen", range: "pyRange", sum: "pySum", min: "pyMin", max: "pyMax",
      sorted: "pySorted", enumerate: "pyEnumerate", zip: "pyZip", int: "pyInt",
      float: "pyFloat", str: "pyStr", print: "pyPrint", abs: "pyAbs", bool: "pyBool",
      ord: "pyOrd",
      round: "pyRound",
    };
    for (const [py, js] of Object.entries(funciones)) {
      s = s.replace(new RegExp("\\b" + py + "\\(", "g"), js + "(");
    }

    // métodos de cadenas y listas
    s = s.replace(/\.append\(/g, ".push(")
      .replace(/\.replace\(/g, ".replaceAll(")
      .replace(/\.strip\(\)/g, ".trim()")
      .replace(/\.upper\(\)/g, ".toUpperCase()")
      .replace(/\.lower\(\)/g, ".toLowerCase()")
      .replace(/\.startswith\(/g, ".startsWith(")
      .replace(/\.endswith\(/g, ".endsWith(")
      .replace(/\.split\(\)/g, ".split(/\\s+/)");

    // métodos de diccionario
    s = s.replace(/([\w.\[\]]+)\.items\(\)/g, "pyItems($1)")
      .replace(/([\w.\[\]]+)\.keys\(\)/g, "Object.keys($1)")
      .replace(/([\w.\[\]]+)\.values\(\)/g, "Object.values($1)")
      .replace(/([\w.]+(?:\[[^\]]*\])*)\.get\(/g, "pyGet($1, ")
      .replace(/([\w.\[\]]+)\.setdefault\(/g, "pySetDefault($1, ")
      .replace(/([\w.\[\]]+)\.count\(/g, "pyCount($1, ");

    // unión de cadenas: sep.join(xs) -> pyJoin(sep, xs)
    s = s.replace(/("[^"]*"|'[^']*'|[\w.\[\]]+)\.join\(([^()]*)\)/g, "pyJoin($1, $2)");

    // tuplas literales: ("A", 2) -> ["A", 2] (en Python los paréntesis con
    // coma son tuplas; en JS serían una expresión coma que descarta lo anterior)
    s = s.replace(/(^|[=,\[(]\s*)\(([^()]*,[^()]*)\)/g, "$1[$2]");

    // rebanadas y índices negativos
    s = s.replace(/(\w+)\[(-?\d*):(-?\d*)\]/g, (m, nombre, a, b) => {
      const desde = a === "" ? "0" : a;
      const hasta = b === "" ? "null" : b;
      return `pySlice(${nombre}, ${desde}, ${hasta})`;
    });
    s = s.replace(/(\w+)\[(-\d+)\]/g, "pyAt($1, $2)");

    // división entera: analiza operandos reales (respeta paréntesis y comillas)
    s = traducirDivisionEntera(s);

    // conjunto vacío
    s = s.replace(/\bset\(\)/g, "new Set()");

    return s;
  }

  function dividirTupla(expresion) {
    const partes = [];
    let profundidad = 0;
    let comilla = null;
    let inicio = 0;
    for (let i = 0; i < expresion.length; i++) {
      const c = expresion[i];
      if (comilla) {
        if (c === "\\") { i++; continue; }
        if (c === comilla) comilla = null;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") comilla = c;
      else if ("([{".includes(c)) profundidad++;
      else if (")]}".includes(c)) profundidad--;
      else if (c === "," && profundidad === 0) {
        partes.push(expresion.slice(inicio, i).trim());
        inicio = i + 1;
      }
    }
    partes.push(expresion.slice(inicio).trim());
    return partes.filter((p) => p.length);
  }

  function traducirCondicion(cond) {
    let s = String(cond);
    // "in" / "not in": el operando izquierdo puede ser una cadena con paréntesis.
    s = s.replace(/([A-Za-z_][\w.()]*(?:\[[^\]]*\])*|"[^"]*"|'[^']*')\s+not\s+in\s+([A-Za-z_][\w.()]*(?:\[[^\]]*\])*|"[^"]*"|'[^']*')/g, "!pyIn($1, $2)");
    s = s.replace(/([A-Za-z_][\w.()]*(?:\[[^\]]*\])*|"[^"]*"|'[^']*')\s+in\s+([A-Za-z_][\w.()]*(?:\[[^\]]*\])*|"[^"]*"|'[^']*')/g, "pyIn($1, $2)");
    return `pyTruthy(${traducirExpresion(s)})`;
  }

  function separarMensaje(cond) {
    let profundidad = 0;
    let enComilla = null;
    for (let i = 0; i < cond.length; i++) {
      const c = cond[i];
      if (enComilla) {
        if (c === "\\") { i++; continue; }
        if (c === enComilla) enComilla = null;
        continue;
      }
      if (c === '"' || c === "'") enComilla = c;
      else if ("([{".includes(c)) profundidad++;
      else if (")]}".includes(c)) profundidad--;
      else if (c === "," && profundidad === 0) {
        return [cond.slice(0, i).trim(), cond.slice(i + 1).trim()];
      }
    }
    return [cond.trim(), null];
  }

  function tieneLogicoSuperior(expresion) {
    let profundidad = 0;
    let comilla = null;
    for (let i = 0; i < expresion.length; i++) {
      const c = expresion[i];
      if (comilla) {
        if (c === "\\") { i++; continue; }
        if (c === comilla) comilla = null;
        continue;
      }
      if (c === '"' || c === "'") comilla = c;
      else if ("([{".includes(c)) profundidad++;
      else if (")]}".includes(c)) profundidad--;
      else if (profundidad === 0 && (i === 0 || /\s/.test(expresion[i - 1])) && /^(and|or)\b/.test(expresion.slice(i))) {
        return true;
      }
    }
    return false;
  }

  function traducirAssert(cond) {
    const [expresion, mensaje] = separarMensaje(cond);
    const mensajeJs = mensaje ? traducirExpresion(mensaje) : "null";
    const m = tieneLogicoSuperior(expresion) ? null : expresion.match(/^(.+?)\s*(==|!=)\s*(.+)$/);
    let prueba;
    if (m) {
      const base = `pyEq(${traducirExpresion(m[1])}, ${traducirExpresion(m[3])})`;
      prueba = m[2] === "==" ? base : `!${base}`;
    } else {
      prueba = traducirCondicion(expresion);
    }
    return `pyAssert(${prueba}, ${mensajeJs});`;
  }

  function traducir(codigo) {
    const lineas = String(codigo).replace(/\r\n/g, "\n").split("\n");
    const salida = [];
    const pila = [];
    const ambitos = [{ nombres: new Set() }];
    let enDocstring = null;

    const declarada = (nombre) => ambitos.some((ambito) => ambito.nombres.has(nombre));
    const declarar = (nombre) => ambitos[ambitos.length - 1].nombres.add(nombre);

    for (const lineaOriginal of lineas) {
      if (enDocstring) {
        if (lineaOriginal.includes(enDocstring)) enDocstring = null;
        continue;
      }
      const { codigo: sinComentario, comentario } = limpiarComentario(lineaOriginal);
      if (!sinComentario.trim()) {
        if (comentario) salida.push(comentario.replace(/^#\s?/, "// "));
        continue;
      }
      for (const [patron, aviso] of VERBOS_PROHIBIDOS) {
        if (patron.test(sinComentario)) throw new Error(aviso);
      }

      const sangria = (sinComentario.match(/^[ \t]*/)[0].replace(/\t/g, "    ")).length;
      let texto = sinComentario.trim();

      // docstring (una o varias líneas)
      if (/^("""|''')/.test(texto)) {
        const comilla = texto.slice(0, 3);
        const resto = texto.slice(3);
        const cierre = resto.indexOf(comilla);
        if (cierre === -1) { enDocstring = comilla; continue; }
        texto = resto.slice(cierre + 3).trim();
        if (!texto) continue;
      }

      // Cierra bloques abiertos. Una continuación (elif/else/except/finally)
      // a la misma sangría no cierra: se maneja más abajo en la misma línea.
      const esContinuacion = /^(elif|else|except|finally)\b/.test(texto);
      while (pila.length && (sangria < pila[pila.length - 1].sangria || (sangria === pila[pila.length - 1].sangria && !esContinuacion))) {
        pila.pop();
        if (ambitos.length > 1) ambitos.pop();
        salida.push("}");
      }

      const tope = pila[pila.length - 1];

      // elif / else: cierra el bloque anterior en la misma línea
      if (tope && tope.sangria === sangria && /^(elif|else)\b/.test(texto)) {
        pila.pop();
        if (ambitos.length > 1) ambitos.pop();
        let m;
        if ((m = texto.match(/^elif\s+(.*):$/))) {
          salida.push(`} else if (${traducirCondicion(m[1])}) {`);
          pila.push({ sangria, tipo: "if" });
          ambitos.push({ nombres: new Set() });
        } else {
          salida.push("} else {");
          pila.push({ sangria, tipo: "else" });
          ambitos.push({ nombres: new Set() });
        }
        continue;
      }

      // except / finally: cierran el try en la misma línea
      if (tope && tope.sangria === sangria && /^(except|finally)\b/.test(texto)) {
        pila.pop();
        if (ambitos.length > 1) ambitos.pop();
        const m = texto.match(/^except\s+([\w.]+)(?:\s+as\s+(\w+))?\s*:$/);
        if (texto.startsWith("finally")) {
          salida.push("} finally {");
        } else if (m) {
          const enlace = m[2] ? ` var ${m[2]} = __e;` : "";
          salida.push(`} catch (__e) { if (!(__e && __e.pyType === "${m[1]}")) throw __e;${enlace}`);
        } else {
          salida.push("} catch (__e) {");
        }
        pila.push({ sangria, tipo: "except" });
        ambitos.push({ nombres: new Set() });
        continue;
      }

      let m;

      // def
      if ((m = texto.match(/^def\s+(\w+)\((.*)\)\s*(?:->\s*[^:]+)?:$/))) {
        const nombre = m[1];
        const parametros = m[2]
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => {
            const sinTipo = p.split(":")[0].trim();
            const [base, ...resto] = sinTipo.split("=");
            if (!resto.length) return base.trim();
            const valor = resto.join("=").trim()
              .replace(/\bNone\b/g, "null")
              .replace(/\bTrue\b/g, "true")
              .replace(/\bFalse\b/g, "false");
            return `${base.trim()} = ${valor}`;
          });
        salida.push(`function ${nombre}(${parametros.join(", ")}) {`);
        pila.push({ sangria, tipo: "def" });
        const ambito = { nombres: new Set(parametros.map((p) => p.split("=")[0].trim())) };
        ambitos.push(ambito);
        continue;
      }

      // if / while
      if ((m = texto.match(/^if\s+(.*):$/))) {
        salida.push(`if (${traducirCondicion(m[1])}) {`);
        pila.push({ sangria, tipo: "if" });
        ambitos.push({ nombres: new Set() });
        continue;
      }
      if ((m = texto.match(/^while\s+(.*):$/))) {
        salida.push(`while (${traducirCondicion(m[1])}) {`);
        pila.push({ sangria, tipo: "while" });
        ambitos.push({ nombres: new Set() });
        continue;
      }

      // for
      if ((m = texto.match(/^for\s+(.+?)\s+in\s+(.+):$/))) {
        const objetivo = m[1].trim();
        const iterable = traducirExpresion(m[2]);
        const nombres = objetivo.split(",").map((n) => n.trim());
        nombres.forEach(declarar);
        const patron = nombres.length > 1 ? `[${nombres.join(", ")}]` : nombres[0];
        salida.push(`for (const ${patron} of pyIter(${iterable})) {`);
        pila.push({ sangria, tipo: "for" });
        ambitos.push({ nombres: new Set(nombres) });
        continue;
      }

      // try
      if (/^try\s*:$/.test(texto)) {
        salida.push("try {");
        pila.push({ sangria, tipo: "try" });
        ambitos.push({ nombres: new Set() });
        continue;
      }

      // raise
      if ((m = texto.match(/^raise\s+(\w+)\((.*)\)$/))) {
        salida.push(`throw pyError("${m[1]}", ${traducirExpresion(m[2])});`);
        continue;
      }
      if ((m = texto.match(/^raise\s+(\w+)$/))) {
        salida.push(`throw pyError("${m[1]}", "${m[1]}");`);
        continue;
      }

      // return
      if ((m = texto.match(/^return\b\s*(.*)$/))) {
        if (!m[1]) {
          salida.push("return;");
        } else {
          const partes = dividirTupla(m[1]);
          salida.push(partes.length > 1 ? `return [${partes.map((p) => traducirExpresion(p)).join(", ")}];` : `return ${traducirExpresion(m[1])};`);
        }
        continue;
      }

      // pass / break / continue
      if (/^pass$/.test(texto)) continue;
      if (/^break$/.test(texto)) { salida.push("break;"); continue; }
      if (/^continue$/.test(texto)) { salida.push("continue;"); continue; }

      // assert
      if ((m = texto.match(/^assert\s+(.+)$/))) {
        salida.push(traducirAssert(m[1]));
        continue;
      }

      // asignación con desempaquetado: a, b = expr
      if ((m = texto.match(/^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)+)\s*=\s*(.+)$/))) {
        const nombres = m[1].split(",").map((n) => n.trim());
        const valor = traducirExpresion(m[2]);
        const nuevas = nombres.filter((n) => !declarada(n));
        nuevas.forEach(declarar);
        salida.push(`${nuevas.length ? "var " : ""}[${nombres.join(", ")}] = ${valor};`);
        continue;
      }

      // asignación simple
      if ((m = texto.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/))) {
        const nombre = m[1];
        const valor = traducirExpresion(m[2]);
        if (declarada(nombre)) {
          salida.push(`${nombre} = ${valor};`);
        } else {
          declarar(nombre);
          salida.push(`var ${nombre} = ${valor};`);
        }
        continue;
      }

      // asignación aumentada
      if ((m = texto.match(/^([A-Za-z_]\w*)\s*([+\-*/])=\s*(.+)$/))) {
        salida.push(`${m[1]} ${m[2]}= ${traducirExpresion(m[3])};`);
        continue;
      }

      // asignación a atributo o índice: obj.campo = ... / obj[clave] = ...
      if ((m = texto.match(/^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\[[^\]]+\])+)\s*=\s*(.+)$/))) {
        salida.push(`${m[1]} = ${traducirExpresion(m[2])};`);
        continue;
      }

      // expresión suelta (llamada a función, print, ...)
      salida.push(`${traducirExpresion(texto)};`);
    }

    while (pila.length) {
      pila.pop();
      if (ambitos.length > 1) ambitos.pop();
      salida.push("}");
    }

    return salida.join("\n");
  }

  function evaluar(codigo, pruebas) {
    let jsCodigo;
    try {
      jsCodigo = traducir(codigo);
    } catch (error) {
      return { soportado: false, mensaje: error.message, salida: "", error: null, resultados: [] };
    }

    const bloques = (pruebas || [])
      .map((prueba, indice) => {
        let jsPrueba;
        try {
          jsPrueba = traducir(prueba);
        } catch (error) {
          return `__resultados.push({ i: ${indice}, ok: false, error: ${JSON.stringify(
            "No soportado por el motor de respaldo: " + error.message
          )} });`;
        }
        return `try {\n${jsPrueba}\n__resultados.push({ i: ${indice}, ok: true, error: null });\n} catch (__e) { __resultados.push({ i: ${indice}, ok: false, error: String((__e && __e.message) || __e) }); }`;
      })
      .join("\n");

    const fuente = `${PRELUDE}
const __resultados = [];
try {
${jsCodigo}
} catch (__e) {
  return { soportado: true, salida: __salida.join("\\n"), error: String((__e && __e.message) || __e), resultados: [] };
}
${bloques}
return { soportado: true, salida: __salida.join("\\n"), error: null, resultados: __resultados };
`;

    try {
      const ejecutar = new Function(fuente);
      return ejecutar();
    } catch (error) {
      return {
        soportado: false,
        mensaje: "El motor de respaldo no pudo interpretar el código: " + String(error.message || error),
        salida: "",
        error: null,
        resultados: [],
      };
    }
  }

  return { evaluar, traducir };
})();

if (typeof window !== "undefined") window.Respaldo = Respaldo;
if (typeof self !== "undefined") self.Respaldo = Respaldo;
