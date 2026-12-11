/**
 * LS242 · Lectura de fuentes para las guardias que recorren el repo.
 *
 * Medido con la máquina cargada: listar los 1.605 `.ts`/`.tsx` de app, components, hooks y lib tarda 0,1 s y `stat` de todos 0,3 s,
 * pero LEERLOS tarda de 4 a 10 s (el antivirus y los otros procesos escanean cada apertura). Cada archivo de test corre en su propio
 * proceso y repetía esa lectura. Acá se lee una vez y se guarda en `node_modules/.cache/` (fuera de git), con tamaño y fecha de
 * modificación de cada archivo: si cualquiera cambió, se vuelve a leer ese. Lo que verifica cada guardia no cambia: ve el mismo texto.
 *
 *  - `leerFuente(ruta)`: igual que `readFileSync(ruta, 'utf8')`, pero con ese caché. Ruta absoluta o relativa a la raíz.
 *  - `veredictos(nombre)`: para una guardia que decide por archivo (p. ej. «no tiene bytes de control»): guarda «este archivo, con este
 *    tamaño y esta fecha, ya pasó» y evita volver a abrirlo.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'
import { afterAll } from 'vitest'

const RAIZ = join(__dirname, '..', '..')
const CARPETA = join(RAIZ, 'node_modules', '.cache', 'guardias-de-fuente')
const HUELLA = createHash('sha1').update(RAIZ).digest('hex').slice(0, 8)
/** Por encima de esto se lee siempre de nuevo: no vale la pena guardarlo. */
const MAXIMO = 300_000

type Firma = readonly [number, number]
const firmaDe = (abs: string): Firma | null => {
  try {
    const s = statSync(abs)
    return [s.mtimeMs, s.size]
  } catch {
    return null
  }
}
const igual = (a: Firma, b: Firma) => a[0] === b[0] && a[1] === b[1]

function abrirArchivo<T>(nombre: string) {
  const ruta = join(CARPETA, `${nombre}-${HUELLA}.json`)
  let datos: Record<string, [number, number, T]> | null = null
  let sucio = false
  const cargar = () => {
    if (datos) return datos
    try {
      datos = JSON.parse(readFileSync(ruta, 'utf8'))
    } catch {
      datos = {}
    }
    return datos as Record<string, [number, number, T]>
  }
  const guardar = () => {
    if (!sucio || !datos) return
    sucio = false
    try {
      mkdirSync(CARPETA, { recursive: true })
      const tmp = `${ruta}.${process.pid}.tmp`
      writeFileSync(tmp, JSON.stringify(datos))
      renameSync(tmp, ruta)
    } catch {
      // un caché que no se puede escribir (disco lleno, otro proceso lo tiene abierto) solo deja de acelerar
    }
  }
  // Se engancha al crearse (a nivel de módulo o de `describe`): dentro de un `it` ya no se puede registrar un `afterAll`.
  try {
    afterAll(guardar)
  } catch {
    // fuera de un archivo de test no hay dónde engancharlo
  }
  return {
    obtener(clave: string, firma: Firma): T | undefined {
      const e = cargar()[clave]
      return e && igual([e[0], e[1]], firma) ? e[2] : undefined
    },
    poner(clave: string, firma: Firma, valor: T) {
      cargar()[clave] = [firma[0], firma[1], valor]
      sucio = true
    },
  }
}

const textos = abrirArchivo<string>('texto')
const enMemoria = new Map<string, { firma: Firma; texto: string }>()

/** `readFileSync(ruta, 'utf8')` con caché por archivo (ver arriba). Lanza lo mismo que `readFileSync` si no existe. */
export function leerFuente(ruta: string, _codificacion?: 'utf8'): string {
  const abs = isAbsolute(ruta) ? ruta : join(RAIZ, ruta)
  const rel = relative(RAIZ, abs).replace(/\\/g, '/')
  if (rel.startsWith('..') || rel.startsWith('node_modules/')) return readFileSync(abs, 'utf8')
  const firma = firmaDe(abs)
  if (!firma) return readFileSync(abs, 'utf8') // lanza ENOENT como siempre
  const memo = enMemoria.get(rel)
  if (memo && igual(memo.firma, firma)) return memo.texto
  const guardado = textos.obtener(rel, firma)
  if (guardado !== undefined) {
    enMemoria.set(rel, { firma, texto: guardado })
    return guardado
  }
  const texto = readFileSync(abs, 'utf8')
  if (firma[1] <= MAXIMO) textos.poner(rel, firma, texto)
  enMemoria.set(rel, { firma, texto })
  return texto
}

/** Veredictos por archivo: `pasoYa(rel)` dice si, con su tamaño y fecha actuales, ya se comprobó que está bien. */
export function veredictos(nombre: string) {
  const caché = abrirArchivo<true>(`veredicto-${nombre}`)
  return {
    pasoYa: (rel: string): boolean => {
      const f = firmaDe(join(RAIZ, rel))
      return !!f && caché.obtener(rel, f) === true
    },
    anotar: (rel: string) => {
      const f = firmaDe(join(RAIZ, rel))
      if (f) caché.poner(rel, f, true)
    },
  }
}
