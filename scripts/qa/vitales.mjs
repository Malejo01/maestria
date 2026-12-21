// Tanda BL · BL4 — LCP, INP, CLS (y TBT y KB de JS) de las páginas clave, en 390 px, con CPU 4× y «Fast 3G».
//
// Contra un BUILD de producción servido contra STAGING (no contra `next dev`):
//   npm run build
//   MAESTRIA_RAIZ_ENV="C:/ruta/a/la/carpeta/principal" node scripts/qa/prod-contra-staging.mjs --puerto=3100
// La sesión sale del ingreso de desarrollo (/sign-in/dev), que sólo existe en `next dev` contra staging:
//   npm run dev:staging      (otra terminal, :3000)
// El script entra ahí como una docente y como un alumno, se queda con la cookie de sesión (mismo AUTH_SECRET
// de staging, así que la acepta el build) y mide cada página con ella. Nunca imprime la cookie.
//
//   node scripts/qa/vitales.mjs --base=<dirección> --ingreso=<dirección>
//        [--veces=3] [--codigo=ABC234] [--red=3g-rapida|4g-lenta] [--solo=/profes,/teacher] [--salida=docs/rendimiento/x.json]
//
// Sale con código 1 si alguna página pasa de las metas (LCP 2500 ms, INP 200 ms, CLS 0,1).
import { chromium } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { medirPagina, mediana, PANTALLA } from './lib/vitales.mjs'

const args = process.argv.slice(2)
const opcion = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d
const BASE = opcion('base', '')
const INGRESO = opcion('ingreso', '')
if (!BASE || !INGRESO) {
  console.error('Faltan --base=<dirección> y --ingreso=<dirección>: se piden siempre, no hay valor por defecto (:3000 solo si lo escribís).')
  process.exit(1)
}
const veces = Number(opcion('veces', 3))
const red = opcion('red', '3g-rapida')
const solo = opcion('solo', '')?.split(',').filter(Boolean)
const salida = opcion('salida', '')
const META = { lcp: 2500, inp: 200, cls: 0.1 }

/** Entra por /sign-in/dev como el primero de la lista del rol y devuelve las cookies de localhost. */
async function sesionDe(navegador, rol, criterio = 'materias') {
  const contexto = await navegador.newContext(PANTALLA)
  const pagina = await contexto.newPage()
  await pagina.goto(`${INGRESO}/sign-in/dev?rol=${rol}`, { waitUntil: 'load', timeout: 120_000 })
  await pagina.waitForTimeout(1500)
  // La lista dice «ALUMNO · 1 materias · 3 grupos»: se elige al que tiene más de lo que pide `criterio`.
  const botones = pagina.locator('ul li button')
  const textos = await botones.allInnerTexts()
  const cuenta = (t) => Number(t.match(new RegExp(`(\\d+) ${criterio}`))?.[1] ?? 0)
  const mejor = textos.reduce((m, t, i) => (cuenta(t) > cuenta(textos[m]) ? i : m), 0)
  const boton = botones.nth(mejor)
  if (!(await boton.count())) throw new Error(`No hay usuarios con rol ${rol} en /sign-in/dev (¿está corriendo npm run dev:staging en ${INGRESO}?).`)
  await boton.click()
  // El servidor de desarrollo puede tardar (compila al vuelo): se espera la cookie hasta 2 minutos.
  let cookies = []
  for (let i = 0; i < 60 && !cookies.length; i++) {
    await pagina.waitForTimeout(2000)
    cookies = (await contexto.cookies()).filter((c) => /session-token/.test(c.name))
  }
  const api = async (ruta) => {
    const r = await contexto.request.get(`${INGRESO}${ruta}`).catch(() => null)
    return r?.ok() ? await r.json().catch(() => null) : null
  }
  if (!cookies.length) throw new Error(`El ingreso como ${rol} no dejó cookie de sesión.`)
  return { contexto, cookies: cookies.map((c) => ({ name: c.name, value: c.value, url: new URL(BASE).origin, httpOnly: true, sameSite: 'Lax' })), api }
}

/** La primera clave `claves` (string o número) que aparezca en el JSON, a cualquier profundidad. */
function buscar(obj, claves) {
  if (obj == null || typeof obj !== 'object') return null
  for (const k of claves) if (typeof obj[k] === 'string' || typeof obj[k] === 'number') return obj[k]
  for (const v of Object.values(obj)) {
    const r = buscar(v, claves)
    if (r != null) return r
  }
  return null
}

const navegador = await chromium.launch()
const docente = await sesionDe(navegador, 'docente')
const alumno = await sesionDe(navegador, 'alumno', 'grupos')
const autodidacta = await sesionDe(navegador, 'alumno', 'materias')

// Los ids de las páginas con parámetro, de las propias API de cada rol (sin tocar la base).
const alumnos = await docente.api('/api/teacher/alumnos')
const alumnoId = buscar(alumnos, ['userId', 'user_id'])
const aulas = await alumno.api('/api/student/classrooms')
// La API del alumno no trae el código del grupo: se pasa con --codigo=ABC234 (el de un grupo de staging) para medir /aula/[código].
const codigo = opcion('codigo', '') || buscar(aulas, ['code', 'codigo', 'joinCode'])
const materias = await autodidacta.api('/api/autodidacta')
const materiaId = buscar(materias?.materias ?? materias, ['id'])

const PAGINAS = [
  { ruta: '/profes', sesion: null },
  { ruta: '/teacher', sesion: docente },
  { ruta: alumnoId ? `/teacher/alumnos/${alumnoId}` : null, etiqueta: '/teacher/alumnos/[id] (ficha)', sesion: docente },
  { ruta: '/teacher?seccion=tareas&armar=1', etiqueta: 'Armar (/teacher?seccion=tareas&armar=1)', sesion: docente },
  { ruta: '/aulas', sesion: alumno },
  { ruta: codigo ? `/aula/${codigo}` : null, etiqueta: '/aula/[código] (tarea)', sesion: alumno },
  { ruta: '/history', sesion: alumno },
  { ruta: materiaId ? `/autodidacta/${materiaId}` : null, etiqueta: '/autodidacta/[id] (materia)', sesion: autodidacta },
].filter((p) => !solo.length || solo.some((s) => (p.ruta ?? '').startsWith(s)))

const resultados = []
let pasan = true
for (const p of PAGINAS) {
  const nombre = p.etiqueta ?? p.ruta
  if (!p.ruta) {
    console.log(`${nombre}: sin id disponible en staging, no se mide.`)
    resultados.push({ pagina: nombre, omitida: true })
    continue
  }
  const corridas = []
  for (let i = 0; i < veces; i++) corridas.push(await medirPagina(navegador, `${BASE}${p.ruta}`, { cookies: p.sesion?.cookies ?? [], red }))
  const finalUrl = corridas[0].finalUrl
  const redirigida = /\/sign-in/.test(finalUrl) && !/\/sign-in/.test(p.ruta)
  const r = {
    pagina: nombre,
    lcp: Math.round(mediana(corridas.map((c) => c.lcp))),
    inp: mediana(corridas.map((c) => c.inp)),
    cls: Math.round(mediana(corridas.map((c) => c.cls)) * 1000) / 1000,
    tbt: Math.round(mediana(corridas.map((c) => c.tbt))),
    js: mediana(corridas.map((c) => c.js)),
    redirigida,
  }
  resultados.push(r)
  if (redirigida || r.lcp > META.lcp || (r.inp != null && r.inp > META.inp) || r.cls >= META.cls) pasan = false
  console.log(`${nombre}: LCP ${r.lcp} ms · INP ${r.inp == null ? '—' : Math.round(r.inp) + ' ms'} · CLS ${r.cls} · TBT ${r.tbt} ms · JS ${r.js} KB${redirigida ? ' · ¡redirigió al ingreso: la sesión no sirvió!' : ''}`)
}
await navegador.close()
console.log(`\nRed: ${red} · CPU 4× · ${PANTALLA.viewport.width} px · mediana de ${veces}. Metas: LCP ≤ ${META.lcp} ms, INP ≤ ${META.inp} ms, CLS < ${META.cls}.`)
if (salida) {
  mkdirSync(dirname(resolve(salida)), { recursive: true })
  writeFileSync(resolve(salida), JSON.stringify({ red, veces, resultados }, null, 2))
  console.log(`Escrito en ${resolve(salida)}`)
}
process.exit(pasan ? 0 : 1)
