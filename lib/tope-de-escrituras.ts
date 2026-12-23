/**
 * BL3 · Un tope de ESCRITURAS para toda `/api` (POST, PATCH, PUT y DELETE), por usuario y, sin cuenta, por IP.
 *
 * Es la red de abajo de los topes que ya hay: los de IA (`lib/ai-guard.ts`, en la base) y los puntuales de cada
 * ruta (reportes por hora, códigos de ingreso por IP, latidos en vivo, invitados nuevos por grupo). Esos NO se
 * tocan. Éste cubre el resto con un solo mecanismo, en un solo lugar (`decidirProxy`), para que una ruta nueva
 * no quede sin tope por olvido.
 *
 * Mecanismo: ventana deslizante en memoria, como `latidoPermitido` (lib/en-vivo-server.ts). Sin base y sin
 * migración. Vale por instancia del servidor: frena un bucle de cliente o un abuso grueso, no un ataque
 * distribuido (eso lo frenan los topes de IA y el presupuesto diario, que sí van a la base).
 *
 * Los números son anchos a propósito: un alumno o una docente que trabajan normal no los ven nunca. Una IP
 * compartida (el wifi de una escuela con 35 chicos entrando como invitados) tiene que caber.
 */
import { NextResponse } from 'next/server'
import { ipDelPedido } from '@/lib/ip-del-pedido'
import { PORTAL, TOPES } from '@/lib/textos'

export const METODOS_DE_ESCRITURA = ['POST', 'PATCH', 'PUT', 'DELETE'] as const

const MINUTO = 60_000
const HORA = 60 * MINUTO

export interface ReglaDeTope {
  /** Nombre del tope; separa las cuentas de cada regla. */
  grupo: string
  max: number
  ventanaMs: number
  /** Siempre por IP (códigos de aula, bajas de mail), aunque haya cuenta. */
  soloPorIp?: boolean
  /** El texto que ve la persona. */
  mensaje: string
}

/** Rutas que NO llevan este tope: el webhook de pagos (muchos pedidos desde pocas IP), el cron y las que ya tienen el suyo. */
const EXENTAS = ['/api/auth', '/api/pagos/mercadopago', '/api/cron', '/api/admin', '/api/student/en-vivo', '/api/ingreso']

const esDe = (pathname: string, prefijo: string) => pathname === prefijo || pathname.startsWith(prefijo + '/')

/** Las altas del docente (cada una crea filas). `POST /api/teacher/alumnos` va de a un alumno por formulario: 600 por hora es ancho para quien carga una lista a mano. */
const ALTAS_DEL_DOCENTE = [/^\/api\/teacher\/(classrooms|programs|quizzes|alumnos)$/, /^\/api\/teacher\/banco\/(guardadas|importar)$/, /^\/api\/teacher\/grupos\/[^/]+\/importar$/]

/**
 * LS299 · La vista previa del código de grupo (la página `/aula/<código>` y el GET de la API) es la única LECTURA con
 * tope: sin él, probar códigos de a miles mostraría el docente y los nombres que sumó de cada grupo que se acierte.
 * Lleva su PROPIO contador (otra clave) con los mismos números que unirse (300 por hora por IP, mismo texto): así no le
 * resta cupo a unirse, y un wifi de escuela donde entran muchos alumnos no se traba por mirar la página.
 */
export function esVistaPreviaDeGrupo(metodo: string, pathname: string): boolean {
  return metodo.toUpperCase() === 'GET' && (pathname === '/api/classrooms/join' || /^\/aula\/[^/]+/.test(pathname))
}

/**
 * LS349 · El informe para la familia (`/informe/<token>`) es la otra lectura pública que arma una página pesada (la ficha entera
 * del alumno): quien tiene el link lo puede recargar a mano, pero no mil veces por minuto. Mismo número por IP que la vista previa
 * del grupo (300 por hora), contador propio y el texto de «vas muy rápido» (no hay códigos de por medio).
 */
export function esInformeDeFamilia(metodo: string, pathname: string): boolean {
  return metodo.toUpperCase() === 'GET' && /^\/informe\/[^/]+/.test(pathname)
}

/**
 * BS0b1 · El link personal de un alumno invitado (`/aula/p/<token>`): una lectura que FIRMA una cookie. 60 por hora por IP (un wifi
 * de escuela comparte IP y cada alumno lo abre una o dos veces), con su propio contador. Con 256 bits de token no hay nada que
 * adivinar; el tope es contra el martilleo de la base.
 */
export function esLinkPersonal(metodo: string, pathname: string): boolean {
  return metodo.toUpperCase() === 'GET' && /^\/aula\/p\/[^/]+/.test(pathname)
}

/**
 * BZ2 · El link de un curso del instituto (`/i/<slug>/c/<token>`): una lectura que consulta la base por el hash del token. COM1b: 200 por
 * hora por IP (un curso de 90 son 90 × 2 + 1 = 181 vistas; un instituto comparte wifi y cada alumno lo abre una o dos veces), contador propio. Con 256 bits no hay nada que
 * adivinar; el tope es contra el martilleo.
 */
export function esLinkDeCurso(metodo: string, pathname: string): boolean {
  return metodo.toUpperCase() === 'GET' && /^\/i\/[^/]+\/c\/[^/]+/.test(pathname)
}

const REGLA_UNIRSE: ReglaDeTope = { grupo: 'unirse', max: 300, ventanaMs: HORA, soloPorIp: true, mensaje: TOPES.codigos }
/** Misma regla, otro contador (el `grupo` separa las cuentas). */
const REGLA_VISTA_PREVIA: ReglaDeTope = { ...REGLA_UNIRSE, grupo: 'vista-previa' }
const REGLA_LINK_PERSONAL: ReglaDeTope = { ...REGLA_UNIRSE, grupo: 'link-personal', max: 60, mensaje: TOPES.vasMuyRapido }
const REGLA_LINK_DE_CURSO: ReglaDeTope = { ...REGLA_UNIRSE, grupo: 'link-de-curso', max: 200, mensaje: TOPES.vasMuyRapido }
const REGLA_INFORME: ReglaDeTope = { ...REGLA_UNIRSE, grupo: 'informe', mensaje: TOPES.vasMuyRapido }

/** Qué regla le toca a un pedido, o null si es una lectura (salvo la vista previa del grupo) o una ruta exenta. */
export function reglaDeTope(metodo: string, pathname: string, conCuenta: boolean): ReglaDeTope | null {
  if (esLinkPersonal(metodo, pathname)) return REGLA_LINK_PERSONAL
  if (esLinkDeCurso(metodo, pathname)) return REGLA_LINK_DE_CURSO
  if (esVistaPreviaDeGrupo(metodo, pathname)) return REGLA_VISTA_PREVIA
  if (esInformeDeFamilia(metodo, pathname)) return REGLA_INFORME
  if (!(METODOS_DE_ESCRITURA as readonly string[]).includes(metodo.toUpperCase())) return null
  if (!esDe(pathname, '/api')) return null
  if (EXENTAS.some((p) => esDe(pathname, p))) return null

  // Probar códigos de grupo a ciegas lo frena `classroom-guest-cap`; acá el tope es ancho para una escuela con varios cursos tras un mismo wifi.
  if (pathname === '/api/classrooms/join') return REGLA_UNIRSE
  // BV4: entrar con el nombre crea una fila en `users` por pedido: 150 por hora por IP (COM1a: un curso de 90 + los que vuelven + otro curso de 30 = 129, redondeado a 150; un wifi de instituto comparte IP). Sin el portal prendido la ruta da 404 y no escribe.
  if (/^\/api\/i\/[^/]+\/entrar$/.test(pathname)) return { grupo: 'portal-entrar', max: 150, ventanaMs: HORA, soloPorIp: true, mensaje: PORTAL.errores.tope }
  if (esDe(pathname, '/api/avisos-mail/baja')) return { grupo: 'baja', max: 30, ventanaMs: HORA, soloPorIp: true, mensaje: TOPES.vasMuyRapido }
  // Crear checkouts de pago: un puñado por hora alcanza.
  if (esDe(pathname, '/api/pagos')) return { grupo: 'pagos', max: 30, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }
  // Crear materias personales: 20 por hora, muy por encima de lo que se hace.
  if (pathname === '/api/autodidacta/materias' || pathname === '/api/autodidacta') return { grupo: 'materias', max: 20, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }
  // BY6: cada resultado alimenta el progreso, el repaso y la encuesta: 30 por hora por cuenta alcanza de sobra. Solo con
  // cuenta: el invitado del portal no tiene sesión de NextAuth y contaría por IP (un curso entero tras un wifi compartiría 30);
  // ése cae en `escrituras-sin-cuenta`.
  if (conCuenta && /^\/api\/autodidacta\/[^/]+\/resultados$/.test(pathname)) return { grupo: 'autodidacta-resultados', max: 30, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }
  // BZ2: sumarse a un curso (una fila por pedido): 30 por hora por cuenta; crear cursos y renovar links: 60 por hora por docente.
  if (/^\/api\/i\/[^/]+\/cursos$/.test(pathname)) return { grupo: 'curso-sumarse', max: 30, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }
  if (esDe(pathname, '/api/teacher/institucion/cursos')) return { grupo: 'cursos-docente', max: 60, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }
  // BS0b1: cada «Copiar link para…» crea una fila: 60 por hora por docente alcanza de sobra.
  if (pathname === '/api/teacher/links-personales') return { grupo: 'links-personales', max: 60, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }
  if (ALTAS_DEL_DOCENTE.some((r) => r.test(pathname))) return { grupo: 'altas-docente', max: 600, ventanaMs: HORA, mensaje: TOPES.vasMuyRapido }

  return conCuenta
    ? { grupo: 'escrituras', max: 120, ventanaMs: MINUTO, mensaje: TOPES.vasMuyRapido }
    : { grupo: 'escrituras-sin-cuenta', max: 300, ventanaMs: MINUTO, mensaje: TOPES.vasMuyRapido }
}

/**
 * Quién cuenta: la cuenta (id, o email) salvo que la regla sea por IP o no haya cuenta. `null` si hace falta la IP
 * y no hay: entonces ese pedido no lleva tope (los de cuenta sí).
 */
export function claveDelTope(regla: ReglaDeTope, quien: { id?: string | null; email?: string | null }, ip: string | null): string | null {
  const cuenta = quien.id || quien.email || null
  if (regla.soloPorIp || !cuenta) return ip ? `${regla.grupo}|ip:${ip}` : null
  return `${regla.grupo}|u:${cuenta}`
}

const recientes = new Map<string, number[]>()
let ultimoBarrido = 0

/** Que el mapa no crezca sin fin: como mucho una vez por minuto se borran las claves sin pedidos en la última hora (la ventana más larga). */
function barrer(ahora: number): void {
  if (ahora - ultimoBarrido < MINUTO) return
  ultimoBarrido = ahora
  for (const [k, tiempos] of recientes) {
    const vigentes = tiempos.filter((t) => ahora - t < HORA)
    if (vigentes.length === 0) recientes.delete(k)
    else if (vigentes.length !== tiempos.length) recientes.set(k, vigentes)
  }
}

export type DecisionDeTope = { ok: true } | { ok: false; reintentarEnSegundos: number }

/** ¿Pasa este pedido? Si pasa, lo cuenta. */
export function consumirTope(clave: string, regla: Pick<ReglaDeTope, 'max' | 'ventanaMs'>, ahora: number = Date.now()): DecisionDeTope {
  const lista = (recientes.get(clave) ?? []).filter((t) => ahora - t < regla.ventanaMs)
  if (lista.length >= regla.max) {
    recientes.set(clave, lista)
    return { ok: false, reintentarEnSegundos: Math.max(1, Math.ceil((lista[0] + regla.ventanaMs - ahora) / 1000)) }
  }
  lista.push(ahora)
  recientes.set(clave, lista)
  barrer(ahora)
  return { ok: true }
}

/** Para los tests. */
export function olvidarTopes(): void {
  recientes.clear()
  ultimoBarrido = 0
}

/**
 * Lo único que `decidirProxy` necesita: null si pasa, o el `NextResponse` 429 JSON con `error` (el texto que muestra
 * el cliente), un `codigo` estable y `Retry-After`.
 */
export function responderSiSePaso(
  pedido: { metodo: string; pathname: string; quien: { id?: string | null; email?: string | null } | null; forwardedFor?: string | null; realIp?: string | null },
  ahora: number = Date.now(),
): NextResponse | null {
  const quien = pedido.quien ?? {}
  const regla = reglaDeTope(pedido.metodo, pedido.pathname, Boolean(quien.id || quien.email))
  if (!regla) return null
  const clave = claveDelTope(regla, quien, ipDelPedido(pedido.forwardedFor, pedido.realIp))
  if (!clave) return null
  const decision = consumirTope(clave, regla, ahora)
  if (decision.ok) return null
  // LS299: una página (no una API) no se contesta con un JSON, que el navegador mostraría crudo: va el texto.
  if (!esDe(pedido.pathname, '/api')) {
    return new NextResponse(regla.mensaje, {
      status: 429,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': String(decision.reintentarEnSegundos) },
    })
  }
  // NextResponse (y no Response): el proxy le pone cookies (`?ref=`, `?origen=`) a lo que sea que devuelva.
  return NextResponse.json(
    { error: regla.mensaje, codigo: 'tope_de_escrituras', reintentarEnSegundos: decision.reintentarEnSegundos },
    { status: 429, headers: { 'retry-after': String(decision.reintentarEnSegundos) } },
  )
}
