const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..", "..");
const codigo = fs.readFileSync(path.join(base, "js/runners/respaldo.js"), "utf8");
vm.runInThisContext(codigo, { filename: "respaldo.js" });

function sesion(id) {
  return JSON.parse(fs.readFileSync(path.join(base, `curriculum/programacion/python-sistemas/sesiones/${id}.json`), "utf8"));
}

const soluciones = {
  "sesion-04": `def sumar_hasta(limite):
    total = 0
    actual = 1
    while actual <= limite:
        total = total + actual
        actual = actual + 1
    return total
`,
  "sesion-05": `def estadisticas(numeros):
    if not numeros:
        return {"minimo": None, "maximo": None, "promedio": None}
    return {"minimo": min(numeros), "maximo": max(numeros), "promedio": sum(numeros) / len(numeros)}
`,
  "sesion-06": `def totales_por_producto(ventas):
    resultado = {}
    for producto, cantidad in ventas:
        resultado[producto] = resultado.get(producto, 0) + cantidad
    return resultado
`,
  "sesion-11": `def crear_cuenta(correo, saldo_inicial):
    limpio = correo.strip().lower()
    if " " in limpio or limpio.count("@") != 1:
        raise ValueError("correo invalido")
    usuario, dominio = limpio.split("@")
    if not usuario or not dominio:
        raise ValueError("correo invalido")
    if not isinstance(saldo_inicial, int) or saldo_inicial < 0:
        raise ValueError("saldo invalido")
    return {"correo": limpio, "saldo": saldo_inicial}
`,
  "jefe-01": `def validar_registros(lineas):
    validos = []
    invalidos = []
    for linea in lineas:
        limpia = linea.strip()
        if not limpia:
            invalidos.append({"linea": linea, "motivo": "linea vacia"})
            continue
        partes = limpia.split(";")
        if len(partes) != 2:
            invalidos.append({"linea": linea, "motivo": "formato invalido"})
            continue
        try:
            valor = float(partes[1])
        except ValueError:
            invalidos.append({"linea": linea, "motivo": "valor no numerico"})
            continue
        validos.append({"sensor": partes[0].strip(), "valor": valor})
    return {"validos": validos, "invalidos": invalidos}
`,
  "sesion-16": `class Vector:
    def __init__(self, x, y):
        self.x = x
        self.y = y
`,
  "sesion-07": `def agrupar_por_ip(lineas):
    grupos = {}
    for linea in lineas:
        if not linea.strip():
            continue
        ip, ruta = linea.split()
        grupos.setdefault(ip, []).append(ruta)
    return grupos
`,
  "sesion-08": `def buscar_indice(ordenados, objetivo):
    bajo = 0
    alto = len(ordenados) - 1
    while bajo <= alto:
        medio = (bajo + alto) // 2
        if ordenados[medio] == objetivo:
            return medio
        if ordenados[medio] < objetivo:
            bajo = medio + 1
        else:
            alto = medio - 1
    return -1
`,
  "sesion-10": `def convertir_edad(texto):
    if not isinstance(texto, str):
        raise TypeError("la edad debe llegar como texto")
    try:
        valor = int(texto.strip())
    except ValueError:
        raise ValueError("edad no numerica: " + texto)
    if valor < 0 or valor > 130:
        raise ValueError("edad fuera de rango: " + str(valor))
    return valor
`,
  "sesion-09": `import json
from pathlib import Path

def guardar_inventario(ruta, inventario):
    pass
`,
  "jefe-02": `from pathlib import Path

def analizar_log(ruta):
    pass
`,
  "sesion-22": `import json
from pathlib import Path

def agregar_registro(ruta, datos):
    pass
`,
};

let fallos = 0;
for (const [id, solucion] of Object.entries(soluciones)) {
  const datos = sesion(id);
  const lab = datos.laboratorio || datos.tarea_sistemas;
  const resultado = Respaldo.evaluar(solucion, lab.pruebas_ocultas || []);
  const esperadoFuncional = ["sesion-16", "sesion-22", "sesion-09", "jefe-02"].includes(id) ? false : true;
  const ok = resultado.soportado
    ? resultado.resultados.every((r) => r.ok) && esperadoFuncional
    : !esperadoFuncional;
  if (!ok) fallos++;
  console.log(`[${ok ? "OK " : "MAL"}] ${id} · soportado=${resultado.soportado}${resultado.soportado ? ` · ${resultado.resultados.filter((r) => r.ok).length}/${resultado.resultados.length} pruebas` : ` · ${resultado.mensaje}`}`);
  if (resultado.soportado) {
    for (const r of resultado.resultados.filter((r) => !r.ok)) console.log(`      ✗ ${r.error}`);
  }
}

// Una solución incorrecta debe fallar
const malo = `def sumar_hasta(limite):
    return 0
`;
const datos = sesion("sesion-04");
const maloResultado = Respaldo.evaluar(malo, datos.laboratorio.pruebas_ocultas);
const detectado = maloResultado.resultados.some((r) => !r.ok);
console.log(`[${detectado ? "OK " : "MAL"}] solución incorrecta detectada: ${detectado}`);
if (!detectado) fallos++;

process.exit(fallos ? 1 : 0);
