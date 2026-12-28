import { formatearPesos } from '@/lib/numeros'
import { fechaCompletaAR } from '@/lib/fecha-ar'
import { notFound } from 'next/navigation'
import { AcreditarPlan } from '@/components/admin/acreditar-plan'
import { MarcarFundadora } from '@/components/admin/marcar-fundadora'
import { pagosRecientes } from '@/lib/pagos-server'
import { candidatosALaGarantia } from '@/lib/garantia-server'
import { diasQueQuedan, type PagoParaLaGarantia } from '@/lib/garantia'
import { GARANTIA } from '@/lib/textos'
import { PAGAR } from '@/lib/textos'
import { DISTINTIVO_DEL_PLAN } from '@/lib/textos'
import { getAdminViewer } from '@/lib/auth-session'
import { listarDocentesConPlan, type DocenteEnPlanes } from '@/lib/planes-server'
import type { EstadoPlan } from '@/lib/planes'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

/**
 * G4: /admin/planes. La lista de docentes con sus alumnos, nivel, estado,
 * vencimiento y notas, y un formulario por fila para acreditar a mano lo que
 * pagaron por un link de MercadoPago.
 *
 * Como /admin/ai-usage: fuera del grupo (app), sólo para ADMIN_EMAILS (al
 * resto, 404), y con un link pelado para volver.
 */
export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.planes) }

export const dynamic = 'force-dynamic'

const ESTADO: Record<EstadoPlan, { texto: string; clase: string }> = {
  exento: { texto: 'Exento', clase: 'text-texto-suave' },
  prueba: { texto: 'Prueba', clase: 'text-accion' },
  activo: { texto: 'Activo', clase: 'text-logrado' },
  gratis: { texto: 'Gratis', clase: 'text-texto' },
  vencido: { texto: 'Vencido', clase: 'text-flojo' },
}

const fecha = (iso: string | null) => (iso ? fechaCompletaAR(iso) : '—')

export default async function PlanesAdminPage() {
  const admin = await getAdminViewer()
  if (!admin) notFound()
  // C2: los pagos desde la app, arriba (también los pendientes y rechazados).
  // AB8: los candidatos a la garantía de 14 días. Sin la 039, «sin dato».
  // LS489: después del chequeo de admin, las lecturas van juntas (cada una con su propio manejo de error).
  const [pagos, garantia] = await Promise.all([
    pagosRecientes().catch(() => []),
    candidatosALaGarantia().catch(() => null as PagoParaLaGarantia[] | null),
  ])

  let docentes: DocenteEnPlanes[] | null = null
  let error: string | null = null
  try {
    docentes = await listarDocentesConPlan()
  } catch (causa) {
    error =
      (causa as { code?: string })?.code === '42703'
        ? 'La migración 026 no corrió en esta base: todos los docentes están exentos y todavía no hay nada que acreditar.'
        : causa instanceof Error
          ? causa.message
          : String(causa)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">Planes</h1>
        <p className="cuerpo-s text-texto-suave">
          Acreditá a mano lo que pagó cada docente. Cada acreditación agrega una línea a sus notas con quién y cuándo.
        </p>
      </header>

      <section className="space-y-2" aria-labelledby="garantia" data-garantia>
        <h2 id="garantia" className="titulo-m text-texto">
          {GARANTIA.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{GARANTIA.detalle}</p>
        {garantia === null ? (
          <p className="cuerpo-s text-texto-suave">{GARANTIA.sinDato}</p>
        ) : garantia.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{GARANTIA.ninguno}</p>
        ) : (
          <ul role="list" className="divide-y divide-borde rounded-lg border border-borde bg-superficie-tarjeta">
            {garantia.map((p) => (
              <li key={p.pagoId} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2" data-candidato={p.pagoId}>
                <span className="cuerpo-s text-texto">
                  <span className="font-semibold">{p.docente || '—'}</span>
                  {p.email ? ` · ${p.email}` : ''}
                </span>
                <span className="nota text-texto-suave">
                  {formatearPesos(p.monto)} · {fecha(p.acreditadoEl)} · {GARANTIA.quedan(diasQueQuedan(p.acreditadoEl, new Date()))}
                  {p.mpPaymentId ? ` · ${GARANTIA.pagoMp(p.mpPaymentId)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2" aria-labelledby="pagos-recientes">
        <h2 id="pagos-recientes" className="titulo-m text-texto">
          {PAGAR.admin.titulo}
        </h2>
        {pagos.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{PAGAR.admin.ninguno}</p>
        ) : (
          <ul role="list" className="divide-y divide-borde rounded-lg border border-borde bg-superficie-tarjeta">
            {pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2" data-pago={p.id}>
                <span className="cuerpo-s text-texto">
                  <span className="font-semibold">{p.docente}</span> · {p.descripcion}
                  {p.codigo ? ` · ${p.codigo}` : ''}
                </span>
                <span className="nota text-texto-suave">
                  {formatearPesos(p.monto)} · <span className={p.devuelto ? 'text-texto-suave' : p.sinPersona ? 'text-flojo' : p.estado === 'aprobado' ? 'text-logrado' : p.estado === 'pendiente' ? 'text-texto' : 'text-flojo'}>{p.devuelto ? PAGAR.admin.devuelto : p.sinPersona ? PAGAR.admin.sinAcreditar : PAGAR.admin.estado[p.estado]}</span> · {fecha(p.creadoEl)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && (
        <p role="alert" className="cuerpo-s rounded-lg border border-flojo bg-flojo-fondo p-4 text-texto">
          {error}
        </p>
      )}

      {docentes && docentes.length === 0 && <p className="cuerpo-s text-texto-suave">Todavía no hay docentes.</p>}

      {docentes && docentes.length > 0 && (
        <ul role="list" className="space-y-3">
          {docentes.map((docente) => {
            const estado = ESTADO[docente.resumen.estado]
            return (
              <li key={docente.id} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="cuerpo font-bold text-texto">
                      {docente.resumen.fundadoraDesde && (
                        <span className="mr-1 text-accion" aria-label={DISTINTIVO_DEL_PLAN.fundadora} title={DISTINTIVO_DEL_PLAN.fundadora}>
                          ★
                        </span>
                      )}
                      {docente.nombre || 'Sin nombre'}
                    </p>
                    <p className="nota break-all text-texto-suave">{docente.email ?? 'sin email'}</p>
                  </div>
                  <dl className="flex flex-wrap gap-x-5 gap-y-1 cuerpo-s">
                    <div>
                      <dt className="nota inline text-texto-suave">Alumnos </dt>
                      <dd className="inline font-semibold text-texto">
                        {docente.alumnos}
                        {docente.resumen.cupo !== null ? ` de ${docente.resumen.cupo}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="nota inline text-texto-suave">Nivel </dt>
                      <dd className="inline font-semibold text-texto">{docente.resumen.nivel ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="nota inline text-texto-suave">Estado </dt>
                      <dd className={`inline font-semibold ${estado.clase}`}>
                        {estado.texto}
                        {docente.resumen.avisoDePruebaPendiente ? ' (sin arrancar)' : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="nota inline text-texto-suave">Vence </dt>
                      <dd className="inline font-semibold text-texto">{fecha(docente.resumen.venceEl)}</dd>
                    </div>
                  </dl>
                </div>
                {docente.notas && (
                  <pre className="nota whitespace-pre-wrap rounded-md bg-superficie-suave p-3 font-sans text-texto">
                    {docente.notas}
                  </pre>
                )}
                {docente.resumen.estado !== 'exento' && (
                  <MarcarFundadora docenteId={docente.id} fundadora={Boolean(docente.resumen.fundadoraDesde)} />
                )}
                {docente.resumen.estado !== 'exento' && (
                  <AcreditarPlan
                    docenteId={docente.id}
                    nivelActual={docente.resumen.nivel}
                    tipoActual={docente.resumen.tipo}
                    cursosActuales={docente.resumen.aulaCursos}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
