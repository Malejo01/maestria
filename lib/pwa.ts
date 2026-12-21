/**
 * Ronda X · X4 — MaestrIA instalable (PWA). Puro: qué guarda el service
 * worker y cuándo se ofrece instalar.
 *
 * El service worker (public/sw.js) guarda SÓLO la cáscara y lo estático: los
 * archivos de `/_next/static/` (con hash, no cambian), los íconos y la página
 * "sin conexión". Nunca una respuesta de `/api/`, nunca una página (traen datos
 * del alumno) y nunca nada de otro origen. `debeGuardarse` es esa regla, con
 * tests; public/sw.js la repite tal cual porque no puede importar módulos.
 */
export const RUTA_SIN_CONEXION = '/sin-conexion'
export const VERSION_DEL_CACHE = 'maestria-cascara-v1'

export function debeGuardarse(url: { origin: string; pathname: string }, origen: string, metodo = 'GET'): boolean {
  if (metodo !== 'GET' || url.origin !== origen) return false
  const p = url.pathname
  if (p.startsWith('/api/') || p.startsWith('/monitoring')) return false
  if (p.startsWith('/_next/static/')) return true
  if (p.startsWith('/icono-pwa/') || p === '/icon.svg' || p === '/icon-32x32.png' || p === '/apple-icon.png' || p === '/favicon.ico') return true
  if (p === '/manifest.webmanifest' || p === RUTA_SIN_CONEXION) return true
  return false
}

/**
 * AZ3 · «Agregala a tu pantalla de inicio»: una sola vez, al terminar el primer cuestionario
 * (tarea o práctica), sólo en el celular y sólo si el navegador lo permite. Nunca en la compu.
 */
export const TERMINADOS_PARA_OFRECER = 1

/**
 * Un celular o una tablet Android, un iPhone o un iPad viejo. Una compu no. El iPad moderno
 * se presenta como un Mac: queda tratado como escritorio y no recibe el aviso (decisión
 * conservadora: mejor no ofrecer que ofrecer donde no se puede instalar igual).
 */
export function esCelular(userAgent: string | null | undefined): boolean {
  return /android|iphone|ipad|ipod|mobile/i.test(userAgent ?? '')
}

/**
 * DB3 · `perderiaLaSesion`: en el iPhone la app de la pantalla de inicio no comparte las cookies de Safari, así que la
 * invitada del portal que la agrega abre el ícono sin su sesión. Ahí no se ofrece (con cuenta o en Android, nada cambia).
 */
export function debeOfrecerInstalar(e: { terminados: number; yaOfrecido: boolean; instalable: boolean; instalada: boolean; celular: boolean; perderiaLaSesion?: boolean }): boolean {
  if (e.perderiaLaSesion) return false
  return e.celular && e.instalable && !e.instalada && !e.yaOfrecido && e.terminados >= TERMINADOS_PARA_OFRECER
}

/**
 * AZ3 · ¿La pantalla de resultados puede ofrecer instalar? Siempre que el cuestionario sea de
 * verdad del alumno: la vista previa del docente no. La práctica extra de una tarea (`practicaDeTarea`)
 * llega a esta pantalla recién al terminarla, así que cuenta como un cuestionario terminado.
 */
export function resultadosOfrecenInstalar(config: { previewOnly?: boolean } | null | undefined): boolean {
  return Boolean(config) && !config?.previewOnly
}
