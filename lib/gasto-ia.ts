/**
 * Tanda BA · BA1 y BA2 — El gasto de IA, puro. De filas de `ai_usage_log`
 * (ya sumadas por la base) a lo que se muestra y a la alerta diaria. El día es
 * el de Argentina. Nada acá bloquea a nadie: es observación.
 *
 *  BA1 · Si el gasto del día anterior pasa el umbral (US$ 2, o MAESTRIA_ALERTA_GASTO_USD),
 *        un mail a los admins con el total, por uso y los 5 docentes que más gastaron
 *        (sin datos de alumnos), una vez por día (clave del día).
 *  BA2 · Gasto por docente por día; se marca a quien pase US$ 0,50 por día.
 */
import { escaparHtml } from '@/lib/email/plantillas'
import { GASTO_IA as T } from '@/lib/textos'

type Env = Record<string, string | undefined>

export const UMBRAL_ALERTA_GASTO_USD = 2
export const TOPE_DOCENTE_POR_DIA_USD = 0.5
export const DIAS_DEL_PANEL = 14
export const DIAS_DE_LA_LISTA_DE_TOPES = 7
export const DOCENTES_EN_EL_MAIL = 5

function positivo(valor: string | undefined, porDefecto: number): number {
  const n = Number(valor)
  return Number.isFinite(n) && n > 0 ? n : porDefecto
}

/** El umbral de la alerta diaria: `MAESTRIA_ALERTA_GASTO_USD` o US$ 2. */
export const umbralDeAlerta = (env: Env = process.env): number => positivo(env.MAESTRIA_ALERTA_GASTO_USD, UMBRAL_ALERTA_GASTO_USD)

/** El tope por docente (sólo observación): `MAESTRIA_TOPE_OBSERVACION_USD` o US$ 0,50. */
export const topeDeObservacion = (env: Env = process.env): number => positivo(env.MAESTRIA_TOPE_OBSERVACION_USD, TOPE_DOCENTE_POR_DIA_USD)

/** La válvula del mail: MAESTRIA_MAILS_ACTIVOS y MAESTRIA_MAIL_ALERTA_GASTO en `1`. */
export const alertaDeGastoPrendida = (env: Env = process.env): boolean => env.MAESTRIA_MAILS_ACTIVOS === '1' && env.MAESTRIA_MAIL_ALERTA_GASTO === '1'

const redondear = (n: number) => Math.round(n * 1_000_000) / 1_000_000
export const sumar = (valores: readonly number[]): number => redondear(valores.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0))

export interface UsoDelDia {
  uso: string
  usd: number
  llamadas: number
}

export interface DocenteDelDia {
  id: string
  nombre: string | null
  usd: number
  llamadas: number
}

export interface GastoDelDia {
  /** AAAA-MM-DD (Argentina). */
  dia: string
  total: number
  porUso: UsoDelDia[]
  /** Todos los docentes que gastaron ese día (sin guests ni alumnos). */
  docentes: DocenteDelDia[]
}

/** ¿Pasó el umbral? Estrictamente mayor: justo en el umbral no avisa. */
export const superaElUmbral = (total: number, umbral: number): boolean => total > umbral

/** Los que más gastaron, de mayor a menor; los empates, por nombre; sólo los que gastaron algo. */
export function topDeDocentes(docentes: readonly DocenteDelDia[], n = DOCENTES_EN_EL_MAIL): DocenteDelDia[] {
  return docentes
    .filter((d) => d.usd > 0)
    .sort((a, b) => b.usd - a.usd || (a.nombre ?? '').localeCompare(b.nombre ?? '') || a.id.localeCompare(b.id))
    .slice(0, n)
}

/** «US$ 1.234,50»: coma decimal y punto de miles (LS362: la única forma de mostrar dólares; las pantallas de admin tenían cada una la suya). */
export const formatearUsd = (v: number, decimalesMaximos = 2): string =>
  // El espacio que pone Intl es un espacio duro; el texto de los mails y de WhatsApp lleva uno común.
  v.toLocaleString('es-AR', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: decimalesMaximos }).replace(/\u00a0/g, ' ')

/** El mail de la alerta (sólo conteos y docentes; ningún dato de alumnos). */
export function armarMailDeAlerta(g: GastoDelDia, umbral: number, urlDelBoton: string): { asunto: string; texto: string; html: string } {
  const M = T.mail
  const docentes = topDeDocentes(g.docentes)
  const deDocentes = sumar(g.docentes.map((d) => d.usd))
  const otros = Math.max(0, redondear(g.total - deDocentes))
  const porUso = [...g.porUso].sort((a, b) => b.usd - a.usd)
  const lineasUso = porUso.map((u) => `· ${u.uso}: ${formatearUsd(u.usd)} (${u.llamadas})`)
  const lineasDocentes = docentes.length > 0 ? docentes.map((d) => `· ${d.nombre?.trim().split(/\s+/)[0] || T.tope.sinNombre}: ${formatearUsd(d.usd)}`) : [M.sinDocentes]
  const intro = M.intro(formatearUsd(g.total), formatearUsd(umbral), g.dia)

  const texto = [intro, '', M.porUso, ...lineasUso, '', M.topDocentes, ...lineasDocentes, M.otros(formatearUsd(otros)), '', `${M.boton}: ${urlDelBoton}`, '', M.firma, '', '--', M.pie].join('\n')
  const p = (x: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#1f2933">${escaparHtml(x)}</p>`
  const html = `<!doctype html>
<html lang="es"><body style="margin:0;padding:24px;background:#ffffff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
<div style="max-width:520px;margin:0 auto">
${p(intro)}
${p(M.porUso)}
${lineasUso.map(p).join('\n')}
${p(M.topDocentes)}
${lineasDocentes.map(p).join('\n')}
${p(M.otros(formatearUsd(otros)))}
<p style="margin:22px 0"><a href="${escaparHtml(urlDelBoton)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1f2933;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none">${escaparHtml(M.boton)}</a></p>
<p style="margin:0 0 20px;font-size:16px;color:#1f2933">${escaparHtml(M.firma)}</p>
<hr style="border:0;border-top:1px solid #cbd2d9;margin:0 0 12px">
<p style="margin:0;font-size:13px;line-height:1.5;color:#52606d">${escaparHtml(M.pie)}</p>
</div></body></html>`
  return { asunto: M.asunto(formatearUsd(g.total), g.dia), texto, html }
}

// ─── El panel de /admin/embudo ─────────────────────────────────────────────

export interface FilaDeGastoPorDia {
  dia: string
  usd: number
  llamadas: number
  /** Gasto de los docentes y cuántos distintos usaron IA ese día. */
  usdDeDocentes: number
  docentesActivos: number
}

export interface FilaDelPanel extends FilaDeGastoPorDia {
  /** Lo que gastó cada docente activo en promedio; null si ninguno usó IA. */
  porDocente: number | null
  /** Lo de alumnos, invitados y otros. */
  deAlumnos: number
}

/** `n` días terminando en `hoy` (el más reciente primero), con 0 en los que no hubo gasto. */
export function diasHacia(hoy: string, n: number): string[] {
  const base = new Date(`${hoy}T12:00:00Z`).getTime()
  return Array.from({ length: n }, (_, i) => new Date(base - i * 86_400_000).toISOString().slice(0, 10))
}

export function armarPanelDeGasto(filas: readonly FilaDeGastoPorDia[], hoy: string, dias = DIAS_DEL_PANEL): FilaDelPanel[] {
  const porDia = new Map(filas.map((f) => [f.dia, f]))
  return diasHacia(hoy, dias).map((dia) => {
    const f = porDia.get(dia) ?? { dia, usd: 0, llamadas: 0, usdDeDocentes: 0, docentesActivos: 0 }
    return {
      ...f,
      porDocente: f.docentesActivos > 0 ? redondear(f.usdDeDocentes / f.docentesActivos) : null,
      deAlumnos: Math.max(0, redondear(f.usd - f.usdDeDocentes)),
    }
  })
}

// ─── BA2: el tope por docente ──────────────────────────────────────────────

export interface GastoDeUnDocenteEnUnDia {
  id: string
  nombre: string | null
  dia: string
  usd: number
  llamadas: number
  planNivel: number | null
}

/** Quienes pasaron el tope en algún día (estrictamente mayor), el que más gastó primero. No bloquea a nadie. */
export function docentesQuePasaronElTope(filas: readonly GastoDeUnDocenteEnUnDia[], tope: number): GastoDeUnDocenteEnUnDia[] {
  return filas.filter((f) => f.usd > tope).sort((a, b) => b.dia.localeCompare(a.dia) || b.usd - a.usd || a.id.localeCompare(b.id))
}
