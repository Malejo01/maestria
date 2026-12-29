import Link from 'next/link'
import { DISTINTIVO_DEL_PLAN } from '@/lib/textos'
import { notFound } from 'next/navigation'
import { getAdminViewer } from '@/lib/auth-session'
import { listarDocentes } from '@/lib/admin/docentes-server'
import { BuscadorDeDocentes } from '@/app/admin/planes/buscador-de-docentes'
import { ADMIN, ORIGEN } from '@/lib/textos'
import { NOMBRE_DEL_CANAL } from '@/lib/origen'
import { cn } from '@/lib/utils'
import { CLASE_DEL_PLAN } from '@/lib/admin/portada'
import { fechaCompletaAR } from '@/lib/fecha-ar'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

/**
 * P1 · /admin/docentes: todos los docentes, con plan, cuánto armaron y su
 * última actividad. De los alumnos, sólo cantidades. Sólo lectura.
 */
export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.docentes) }

export const dynamic = 'force-dynamic'

const T = ADMIN.docentes
const fecha = (iso: string | null) => (iso ? fechaCompletaAR(iso) : T.nunca)

export default async function DocentesAdminPage() {
  const admin = await getAdminViewer()
  if (!admin) notFound()

  const docentes = await listarDocentes()
  const porPlan = { exento: 0, prueba: 0, activo: 0, gratis: 0, vencido: 0 }
  for (const d of docentes) porPlan[d.plan] += 1

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        {/* C549: lo que hay que atender. */}
        {docentes.length > 0 && (
          <p className="cuerpo-s font-semibold text-texto">{T.porAtender(porPlan.vencido, porPlan.prueba)}</p>
        )}
      </header>

      {docentes.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      ) : (
        <BuscadorDeDocentes
          filas={docentes.map((d) => ({
            id: d.id,
            buscable: `${d.nombre ?? ''} ${d.email ?? ''}`,
            contenido: (
              <Link href={`/admin/docentes/${encodeURIComponent(d.id)}`} className="-m-4 block rounded-lg p-4 hover:bg-superficie-suave">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="cuerpo-s font-semibold text-texto">
                      {d.fundadora && (
                        <span className="mr-1 text-accion" aria-label={DISTINTIVO_DEL_PLAN.fundadora} title={DISTINTIVO_DEL_PLAN.fundadora}>
                          ★
                        </span>
                      )}
                      {d.nombre || T.sinNombre}
                    </p>
                    {d.email && <p className="nota break-all text-texto-suave">{d.email}</p>}
                  </div>
                  <p className={cn('nota shrink-0 font-semibold', CLASE_DEL_PLAN[d.plan])}>{T.estado[d.plan]}</p>
                </div>
                <dl className="nota mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-texto-suave sm:grid-cols-6">
                  <div>
                    <dt className="inline">{T.columnas.alta}: </dt>
                    <dd className="inline text-texto">{fecha(d.altaEl)}</dd>
                  </div>
                  <div>
                    <dt className="inline">{T.columnas.materias}: </dt>
                    <dd className="inline tabular-nums text-texto">{d.materias}</dd>
                  </div>
                  <div>
                    <dt className="inline">{T.columnas.grupos}: </dt>
                    <dd className="inline tabular-nums text-texto">{d.grupos}</dd>
                  </div>
                  <div>
                    <dt className="inline">{T.columnas.alumnos}: </dt>
                    <dd className="inline tabular-nums text-texto">{d.alumnos}</dd>
                  </div>
                  <div>
                    <dt className="inline">{ORIGEN.canal}: </dt>
                    <dd className="inline text-texto">{d.origen ? NOMBRE_DEL_CANAL[d.origen] : ORIGEN.sinDato}</dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="inline">{T.columnas.ultima}: </dt>
                    <dd className="inline text-texto">{fecha(d.ultimaActividad)}</dd>
                  </div>
                </dl>
              </Link>
            ),
          }))}
        />
      )}
    </div>
  )
}
