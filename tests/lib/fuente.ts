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
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'
import { afterAll } from 'vitest'

const RAIZ = join(__dirname, '..', '..')
/** `GUARDIAS_CACHE_DIR` cambia la carpeta (el test del propio caché usa una temporal para no pisar el de las demás guardias). */
const CARPETA = process.env.GUARDIAS_CACHE_DIR || join(RAIZ, 'node_modules', '.cache', 'guardias-de-fuente')
const HUELLA = createHash('sha1').update(RAIZ).digest('hex').slice(0, 8)
/** Por encima de esto se lee siempre de nuevo: no vale la pena guardarlo. */
const MAXIMO = 300_000

/** Tamaño y fecha de modificación y de cambio (`ctime`: lo mueve `cp -p`, `touch -r` o `utimes`, que dejan igual la de modificación). */
export type Firma = readonly [number, number, number]
const firmaDe = (abs: string): Firma | null => {
  try {
    const s = statSync(abs)
    return [s.mtimeMs, s.size, s.ctimeMs]
  } catch {
    return null
  }
}
const igual = (a: Firma, b: Firma) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
const claveDe = (abs: string) => {
  const rel = relative(RAIZ, abs).replace(/\\/g, '/')
  return rel.startsWith('..') ? abs.replace(/\\/g, '/') : rel
}

const guardadores = new Set<() => void>()
/** Escribe ya todo lo anotado (los tests lo hacen al terminar; esto es para probar el caché de disco). */
export function guardarCaches() {
  for (const g of guardadores) g()
}

const abiertos = new Map<string, ReturnType<typeof crearArchivo>>()
/** Un solo caché por archivo dentro del proceso, para que quien lo abra de nuevo vea lo que ya se anotó. */
function abrirArchivo<T>(nombre: string) {
  const ruta = join(CARPETA, `${nombre}-${HUELLA}.json`)
  let a = abiertos.get(ruta)
  if (!a) abiertos.set(ruta, (a = crearArchivo<T>(ruta)))
  return a as ReturnType<typeof crearArchivo<T>>
}

function crearArchivo<T>(ruta: string) {
  let datos: Record<string, [number, number, number, T]> | null = null
  let sucio = false
  const cargar = () => {
    if (datos) return datos
    try {
      datos = JSON.parse(readFileSync(ruta, 'utf8'))
    } catch {
      datos = {}
    }
    return datos as Record<string, [number, number, number, T]>
  }
  const guardar = () => {
    if (!sucio || !datos) return
    sucio = false
    try {
      mkdirSync(CARPETA, { recursive: true })
      // Otro worker pudo escribir mientras tanto: se combina con lo que hay en disco (lo propio manda) en vez de pisarlo entero.
      let enDisco: Record<string, [number, number, number, T]> = {}
      try {
        enDisco = JSON.parse(readFileSync(ruta, 'utf8'))
      } catch {
        // no existe o está a medio escribir: se guarda solo lo propio
      }
      datos = { ...enDisco, ...datos }
      const tmp = `${ruta}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
      writeFileSync(tmp, JSON.stringify(datos))
      renameSync(tmp, ruta)
    } catch {
      // un caché que no se puede escribir (disco lleno, otro proceso lo tiene abierto) solo deja de acelerar
    }
  }
  // Se engancha al crearse (a nivel de módulo o de `describe`): dentro de un `it` ya no se puede registrar un `afterAll`.
  guardadores.add(guardar)
  try {
    afterAll(guardar)
  } catch {
    // fuera de un archivo de test no hay dónde engancharlo
  }
  return {
    obtener(clave: string, firma: Firma): T | undefined {
      const e = cargar()[clave]
      return e && igual([e[0], e[1], e[2]], firma) ? e[3] : undefined
    },
    poner(clave: string, firma: Firma, valor: T) {
      cargar()[clave] = [firma[0], firma[1], firma[2], valor]
      sucio = true
    },
  }
}

const textos = abrirArchivo<string>('texto-v2')
const enMemoria = new Map<string, { firma: Firma; texto: string }>()

/** `readFileSync(ruta, 'utf8')` con caché por archivo (ver arriba). Lanza lo mismo que `readFileSync` si no existe. */
export function leerFuente(ruta: string, _codificacion?: 'utf8'): string {
  const abs = isAbsolute(ruta) ? ruta : join(RAIZ, ruta)
  const rel = claveDe(abs)
  if (rel.startsWith('node_modules/') || rel.includes('/node_modules/')) return readFileSync(abs, 'utf8')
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

/**
 * Veredictos por archivo: `pasoYa(rel)` dice si, con su tamaño y fecha actuales, ya se comprobó que está bien.
 *
 * `archivoDeLaRegla` es el archivo del test que decide (pasá `__filename`): su contenido entra en el nombre del caché, así que si la
 * regla cambia, los veredictos viejos no valen. Se lee directo del disco, NO con `leerFuente`: un caché viejo no puede esconder el cambio.
 */
export function veredictos(nombre: string, archivoDeLaRegla: string) {
  const regla = createHash('sha1').update(readFileSync(archivoDeLaRegla)).digest('hex').slice(0, 8)
  const caché = abrirArchivo<true>(`veredicto-${nombre}-${regla}`)
  const absoluta = (rel: string) => (isAbsolute(rel) ? rel : join(RAIZ, rel))
  return {
    /**
     * La firma del archivo AHORA. Se mide ANTES de leerlo y es la que se pasa a `anotar`: si otro proceso lo cambia entre la lectura y
     * el anotado, el veredicto queda atado a la versión que no se miró y el próximo recorrido lo revisa de nuevo.
     */
    medir: (rel: string): Firma | null => firmaDe(absoluta(rel)),
    pasoYa: (rel: string, firma: Firma | null = firmaDe(absoluta(rel))): boolean => !!firma && caché.obtener(rel, firma) === true,
    anotar: (rel: string, firma: Firma | null) => {
      if (firma) caché.poner(rel, firma, true)
    },
  }
}
