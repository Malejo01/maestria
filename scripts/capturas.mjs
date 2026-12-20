/**
 * Capturas de pantalla para los reportes del rediseño: cada ruta a 1440 y a
 * 390 px, en modo claro y oscuro.
 *
 *   node scripts/capturas.mjs <carpeta-de-salida> <ruta> [<ruta>…]
 *   node scripts/capturas.mjs docs/capturas/bloque-1 / /sign-in?rol=docente
 *
 * En Git Bash anteponé MSYS_NO_PATHCONV=1: si no, convierte "/" en la carpeta
 * de instalación de Git y el navegador recibe una URL inválida.
 *
 * Variables opcionales:
 *   BASE=<dirección>   (obligatoria) de dónde se sirven las rutas
 *   MODOS=claro,oscuro           qué modos capturar
 *   ANCHOS=1440,390              qué anchos capturar
 *   ESPERA=3000                  milisegundos a esperar en cada pantalla antes de la foto
 *   COOKIE="nombre=valor"        cookie de sesión, para pantallas con login
 *   ENTRAR_COMO="Nombre"         entra por el ingreso de desarrollo (/sign-in/dev,
 *                                sólo con `npm run dev:staging`) como el usuario
 *                                cuyo nombre contenga ese texto
 *   ANTES=scripts/capturas/x.js  archivo con JavaScript que se ejecuta en la
 *                                página ya cargada, antes de la foto, y se
 *                                espera si devuelve una promesa. Es lo que
 *                                permite capturar un diálogo o un paso de un
 *                                flujo: el script hace los clicks. Varios
 *                                archivos separados por coma corren en orden.
 *   ABRIR="rol:nombre>rol:nombre>…"
 *                                abre un diálogo (o recorre un flujo) con clics
 *                                por rol y nombre accesible, sin escribir JS.
 *                                Corre después de ANTES, en cada ruta y ancho.
 *                                Cada paso es `rol:nombre`; el rol es button,
 *                                link, tab, radio o checkbox, y el nombre es un
 *                                texto que CONTENGA el nombre accesible
 *                                (aria-label, texto o title; sin distinguir
 *                                mayúsculas). Busca sólo entre lo visible y lo
 *                                que no está detrás de un diálogo abierto
 *                                (aria-hidden), así que «Continuar» dentro del
 *                                wizard no se confunde con la página de abajo.
 *                                Espera hasta 8 s a que aparezca cada elemento.
 *                                El paso especial `dialogo` (o `dialogo:título`)
 *                                exige que haya un role=dialog con
 *                                data-state=open (y, si se da, que su texto
 *                                contenga el título); falla si no aparece.
 *                                El paso `escribir:Etiqueta=valor` llena el campo cuya etiqueta (o
 *                                placeholder) contiene «Etiqueta».
 *                                El paso `ir:texto` lleva a la vista, arriba, el primer título
 *                                (h1 a h4) que contenga el texto.
 *                                El paso `arriba` lleva el scroll del diálogo (o de la página) al
 *                                principio, para fotografiar desde arriba lo que se llenó.
 *                                Después del último paso, si hay un diálogo, se
 *                                espera a que esté abierto y a que terminen sus
 *                                animaciones (con MOVIMIENTO=reducido no hay).
 *                                Ejemplos (los nombres son los de lib/textos.ts):
 *                                  wizard      ABRIR="button:Nueva materia>dialogo:Crear materia"
 *                                              (agregá >button:Continuar para ir al paso 2)
 *                                  agregar     ABRIR="button:Agregar alumno>dialogo:Agregar alumno"
 *                                  compartir   ABRIR="button:Mandar la tarea>dialogo"
 *                                  muro        ABRIR="button:Agregar alumno>dialogo" entrando
 *                                              como un docente que ya tiene 2 alumnos (ver MURO)
 *   CON_HERRAMIENTAS_NEXT=1      deja el botón «N» de las herramientas de desarrollo de Next, que por
 *                                defecto se oculta antes de cada foto (en producción no existe)
 *   ESPERA_DIALOGO=800           ms extra tras abrir, para lo que el diálogo trae por fetch
 *   RECORTE=dialogo              la foto es sólo el diálogo abierto, entero (no
 *                                se corta aunque tenga scroll interno)
 *   NOMBRE=explicacion           nombre del archivo, en lugar del de la ruta
 *   MOVIMIENTO=reducido          emula prefers-reduced-motion: reduce
 *   MEDIO=print                  emula el medio de impresión (@media print): lo que sale en papel
 *   COMPLETA=1                   la página entera, de arriba abajo, no sólo la pantalla
 *   PUERTO=9333                  puerto de DevTools (otro para correr dos a la vez)
 *
 * No usa Playwright ni Puppeteer: levanta el navegador instalado (Edge o
 * Chrome) sin ventana y lo maneja por el protocolo de DevTools con el
 * WebSocket que trae Node. No toca la base: sólo navega y saca fotos.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [, , salida, ...rutas] = process.argv
if (!salida || rutas.length === 0) {
  console.error('Uso: node scripts/capturas.mjs <carpeta-de-salida> <ruta> [<ruta>…]')
  process.exit(1)
}

const BASE = process.env.BASE
if (!BASE) {
  console.error('Falta BASE: la dirección se pide siempre, no hay valor por defecto (por ejemplo BASE=http://localhost:3100; :3000 solo si lo escribís).')
  process.exit(1)
}
const MODOS = (process.env.MODOS ?? 'claro,oscuro').split(',')
const ANCHOS = (process.env.ANCHOS ?? '1440,390').split(',').map(Number)
const ALTO = { 1440: 900, 1280: 800, 390: 844 }
// Varios archivos separados por coma se ejecutan en orden, cada uno esperando al anterior.
const ANTES = process.env.ANTES
  ? await Promise.all(process.env.ANTES.split(',').map((archivo) => readFile(archivo.trim(), 'utf8')))
  : []
const PUERTO = Number(process.env.PUERTO ?? 9333)

// ABRIR="button:Nueva materia>dialogo:Crear materia" → [{ rol, nombre }…]
const ABRIR = (process.env.ABRIR ?? '')
  .split('>')
  .map((paso) => paso.trim())
  .filter(Boolean)
  .map((paso) => {
    const corte = paso.indexOf(':')
    return corte < 0 ? { rol: paso, nombre: '' } : { rol: paso.slice(0, corte).trim(), nombre: paso.slice(corte + 1).trim() }
  })
const SELECTOR_DE_ROL = {
  button: 'button,[role=button],input[type=button],input[type=submit]',
  link: 'a[href],[role=link]',
  tab: '[role=tab]',
  radio: 'input[type=radio],[role=radio]',
  checkbox: 'input[type=checkbox],[role=checkbox]',
}
for (const { rol } of ABRIR) {
  if (!['dialogo', 'arriba', 'escribir', 'ir'].includes(rol) && !SELECTOR_DE_ROL[rol]) {
    console.error(`ABRIR: rol desconocido "${rol}". Usá ${Object.keys(SELECTOR_DE_ROL).join(', ')} dialogo, arriba, escribir o ir.`)
    process.exit(1)
  }
}

/** JS de página que espera (hasta `limite` ms) a que `buscar()` devuelva algo. */
const ESPERAR_EN_PAGINA = `
  const esperarHasta = async (buscar, limite = 8000) => {
    const hasta = Date.now() + limite
    for (;;) {
      const encontrado = buscar()
      if (encontrado) return encontrado
      if (Date.now() > hasta) return null
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  // Detrás de un diálogo modal el resto de la página queda aria-hidden o inert.
  const accesible = (el) => !el.closest('[aria-hidden="true"],[inert]')
  const dialogoAbierto = () =>
    [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].find(
      (d) => visible(d) && (d.getAttribute('data-state') ?? 'open') === 'open',
    )
  const asentar = async () => {
    // Que terminen las animaciones de entrada (Framer Motion, tw-animate-css).
    const hasta = Date.now() + 3000
    while (Date.now() < hasta) {
      const corriendo = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity)
      if (corriendo.length === 0) break
      await new Promise((r) => setTimeout(r, 100))
    }
  }
`

/** Expresión que ejecuta un paso de ABRIR en la página. Devuelve null si salió bien, o el motivo del fallo. */
function expresionDePaso({ rol, nombre }) {
  if (rol === 'escribir') {
    // `escribir:Etiqueta=valor`: llena el campo cuya etiqueta (o placeholder) contiene «Etiqueta».
    const corte = nombre.indexOf('=')
    const etiqueta = nombre.slice(0, corte).toLowerCase()
    const valor = nombre.slice(corte + 1)
    return `(async () => {${ESPERAR_EN_PAGINA}
      const etiqueta = ${JSON.stringify(etiqueta)}
      const campo = await esperarHasta(() => {
        const porEtiqueta = [...document.querySelectorAll('label')].find((l) => accesible(l) && l.textContent.toLowerCase().includes(etiqueta))
        const control = porEtiqueta && (porEtiqueta.control ?? document.getElementById(porEtiqueta.htmlFor))
        if (control && visible(control)) return control
        return [...document.querySelectorAll('input,textarea')].find((c) => visible(c) && accesible(c) && (c.placeholder ?? '').toLowerCase().includes(etiqueta))
      })
      if (!campo) return 'No encontré el campo "' + etiqueta + '".'
      const proto = campo.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(campo, ${JSON.stringify(valor)})
      campo.dispatchEvent(new Event('input', { bubbles: true }))
      return null
    })()`
  }
  if (rol === 'ir') {
    // `ir:texto`: lleva a la vista, arriba de la pantalla, el primer título (h1 a h4) que contenga el texto.
    return `(async () => {${ESPERAR_EN_PAGINA}
      const texto = ${JSON.stringify(nombre.toLowerCase())}
      const el = await esperarHasta(() => [...document.querySelectorAll('h1,h2,h3,h4')].find((h) => visible(h) && h.textContent.toLowerCase().includes(texto)))
      if (!el) return 'No encontré un título que diga "' + texto + '".'
      el.scrollIntoView({ block: 'start' })
      window.scrollBy(0, -70)
      return null
    })()`
  }
  if (rol === 'arriba') {
    // Lleva el scroll del diálogo (o de la página, si no hay) al principio.
    return `(async () => {
      const d = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].find((e) => e.getClientRects().length > 0)
      if (d) d.scrollTop = 0
      window.scrollTo(0, 0)
      return null
    })()`
  }
  if (rol === 'dialogo') {
    return `(async () => {${ESPERAR_EN_PAGINA}
      const titulo = ${JSON.stringify(nombre.toLowerCase())}
      const d = await esperarHasta(() => {
        const abierto = dialogoAbierto()
        return abierto && (!titulo || abierto.textContent.toLowerCase().includes(titulo)) ? abierto : null
      })
      if (!d) return 'No se abrió ningún diálogo' + (titulo ? ' que diga "' + titulo + '"' : '') + '.'
      await asentar()
      return null
    })()`
  }
  return `(async () => {${ESPERAR_EN_PAGINA}
    const nombre = ${JSON.stringify(nombre.toLowerCase())}
    const selector = ${JSON.stringify(SELECTOR_DE_ROL[rol])}
    const nombreDe = (el) => (el.getAttribute('aria-label') || el.textContent || el.value || el.title || '').trim().toLowerCase()
    const el = await esperarHasta(() =>
      [...document.querySelectorAll(selector)].find((e) => visible(e) && accesible(e) && !e.disabled && nombreDe(e).includes(nombre)),
    )
    if (!el) return 'No encontré ' + ${JSON.stringify(rol)} + ' "' + ${JSON.stringify(nombre)} + '" (visible y habilitado).'
    el.scrollIntoView({ block: 'center' })
    el.click()
    return null
  })()`
}

const NAVEGADORES = [
  process.env.NAVEGADOR,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)

const ejecutable = NAVEGADORES.find((ruta) => existsSync(ruta))
if (!ejecutable) {
  console.error('No encontré Chrome ni Edge. Pasá la ruta en NAVEGADOR=…')
  process.exit(1)
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const nombreDe = (ruta) => (ruta === '/' ? 'raiz' : ruta.replace(/^\//, '').replace(/[^a-zA-Z0-9]+/g, '-'))

const perfil = await mkdtemp(join(tmpdir(), 'capturas-'))
const navegador = spawn(
  ejecutable,
  [
    '--headless=new',
    `--remote-debugging-port=${PUERTO}`,
    `--user-data-dir=${perfil}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--disable-extensions',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

try {
  // El puerto de DevTools tarda un instante en abrir.
  let destino
  for (let intento = 0; intento < 50 && !destino; intento++) {
    await esperar(200)
    try {
      const paginas = await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json()
      destino = paginas.find((pagina) => pagina.type === 'page')
    } catch {
      // Todavía no levantó.
    }
  }
  if (!destino) throw new Error('El navegador no abrió el puerto de DevTools.')

  const ws = new WebSocket(destino.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })

  let id = 0
  const pendientes = new Map()
  const alCargar = new Set()
  ws.addEventListener('message', (evento) => {
    const mensaje = JSON.parse(evento.data)
    if (mensaje.id && pendientes.has(mensaje.id)) {
      const { resolve, reject } = pendientes.get(mensaje.id)
      pendientes.delete(mensaje.id)
      if (mensaje.error) reject(new Error(mensaje.error.message))
      else resolve(mensaje.result)
    } else if (mensaje.method === 'Page.loadEventFired') {
      for (const avisar of alCargar) avisar()
      alCargar.clear()
    }
  })
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pendientes.set(++id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  // El botón «N» de las herramientas de desarrollo de Next no existe en producción: se oculta
  // antes de cada foto (CON_HERRAMIENTAS_NEXT=1 lo deja).
  const ocultarNext = async () => {
    if (process.env.CON_HERRAMIENTAS_NEXT) return
    await cdp('Runtime.evaluate', {
      expression: `(() => {
        if (document.getElementById('capturas-sin-next')) return
        const e = document.createElement('style')
        e.id = 'capturas-sin-next'
        e.textContent = 'nextjs-portal{display:none!important}'
        document.head.appendChild(e)
      })()`,
    })
  }
  const navegar = async (url) => {
    const cargada = new Promise((resolve) => alCargar.add(resolve))
    await cdp('Page.navigate', { url })
    await Promise.race([cargada, esperar(30_000)])
  }

  await cdp('Page.enable')
  await cdp('Network.enable')
  if (process.env.MOVIMIENTO === 'reducido' || process.env.MEDIO) {
    await cdp('Emulation.setEmulatedMedia', {
      ...(process.env.MEDIO ? { media: process.env.MEDIO } : {}),
      features: process.env.MOVIMIENTO === 'reducido' ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [],
    })
  }
  if (process.env.COOKIE) {
    const [name, ...resto] = process.env.COOKIE.split('=')
    await cdp('Network.setCookie', { name, value: resto.join('='), url: BASE })
  }

  if (process.env.ENTRAR_COMO) {
    await navegar(`${BASE}/sign-in/dev`)
    await esperar(1500)
    const { result } = await cdp('Runtime.evaluate', {
      expression: `(() => {
        const boton = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(process.env.ENTRAR_COMO)}))
        if (!boton) return false
        boton.click()
        return true
      })()`,
      returnByValue: true,
    })
    if (!result.value) throw new Error(`No encontré a "${process.env.ENTRAR_COMO}" en /sign-in/dev.`)
    // El ingreso redirige a la raíz y de ahí al inicio del rol.
    await esperar(6000)
  }

  await mkdir(salida, { recursive: true })

  for (const modo of MODOS) {
    // El modo se guarda en localStorage (lib/tema.ts): se escribe una vez por
    // modo, estando ya en el origen, y vale para todas las rutas siguientes.
    await navegar(BASE)
    await cdp('Runtime.evaluate', { expression: `localStorage.setItem('maestria-tema', '${modo}')` })

    for (const ancho of ANCHOS) {
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: ancho,
        height: ALTO[ancho] ?? 900,
        deviceScaleFactor: 1,
        mobile: ancho < 768,
      })

      for (const ruta of rutas) {
        await navegar(BASE + ruta)
        // Datos que llegan por fetch y animaciones de entrada.
        await esperar(Number(process.env.ESPERA ?? 3000))
        for (const paso of ANTES) {
          const { exceptionDetails } = await cdp('Runtime.evaluate', {
            expression: paso,
            awaitPromise: true,
          })
          // Una foto de la pantalla equivocada es peor que ninguna foto.
          if (exceptionDetails) {
            throw new Error(`ANTES falló en ${ruta}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`)
          }
          await esperar(800)
        }
        await ocultarNext()
        // ABRIR: los clics que dejan el diálogo (o el paso del flujo) a la vista.
        if (ABRIR.length > 0) {
          for (const paso of ABRIR) {
            const { result, exceptionDetails } = await cdp('Runtime.evaluate', {
              expression: expresionDePaso(paso),
              awaitPromise: true,
              returnByValue: true,
            })
            const motivo = exceptionDetails ? (exceptionDetails.exception?.description ?? exceptionDetails.text) : result.value
            if (motivo) throw new Error(`ABRIR falló en ${ruta} (${paso.rol}:${paso.nombre}): ${motivo}`)
            await esperar(400)
          }
          // Si lo último que se hizo abrió un diálogo, se espera a que termine de entrar.
          await cdp('Runtime.evaluate', {
            expression: `(async () => {${ESPERAR_EN_PAGINA}
              if (await esperarHasta(dialogoAbierto, 1500)) await asentar()
            })()`,
            awaitPromise: true,
          })
          await esperar(Number(process.env.ESPERA_DIALOGO ?? 800))
        }
        // Una navegación hecha por ABRIR trae un documento nuevo.
        await ocultarNext()
        // RECORTE=dialogo: sólo el diálogo, entero aunque tenga scroll interno.
        let recorteDialogo = null
        if (process.env.RECORTE === 'dialogo') {
          const { result } = await cdp('Runtime.evaluate', {
            expression: `(() => {
              const d = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].find((e) => e.getClientRects().length > 0)
              if (!d) return null
              const r = d.getBoundingClientRect()
              // cabe: el diálogo entra en la pantalla, y entonces el clip va en coordenadas de la
              // pantalla. Si no entra, se pide fuera de la pantalla (con el scroll sumado; con
              // elementos fijos puede salir desfasado: ahí conviene sacar la foto entera).
              const cabe = r.height <= innerHeight
              return { cabe, x: Math.max(0, r.x) + scrollX, y: Math.max(0, r.y) + scrollY, width: r.width, height: Math.max(r.height, d.scrollHeight) }
            })()`,
            returnByValue: true,
          })
          if (!result.value) throw new Error(`RECORTE=dialogo: no hay ningún diálogo abierto en ${ruta}.`)
          recorteDialogo = result.value
        }
        // COMPLETA=1: la página entera, no sólo lo que entra en la pantalla.
        let recorte = {}
        if (process.env.COMPLETA) {
          const { cssContentSize } = await cdp('Page.getLayoutMetrics')
          recorte = {
            captureBeyondViewport: true,
            clip: { x: 0, y: 0, width: ancho, height: Math.ceil(cssContentSize.height), scale: 1 },
          }
        }
        if (recorteDialogo) {
          const { cabe, ...zona } = recorteDialogo
          recorte = { captureBeyondViewport: !cabe, clip: { ...zona, scale: 1 } }
        }
        const { data } = await cdp('Page.captureScreenshot', { format: 'png', ...recorte })
        const archivo = join(salida, `${process.env.NOMBRE ?? nombreDe(ruta)}-${ancho}-${modo}.png`)
        await writeFile(archivo, Buffer.from(data, 'base64'))
        console.log(archivo)
      }
    }
  }

  ws.close()
} finally {
  navegador.kill()
  await esperar(300)
  await rm(perfil, { recursive: true, force: true }).catch(() => {})
}
