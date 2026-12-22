import { notFound } from 'next/navigation'
import { InformeDelPiloto } from '@/components/admin/instituciones/informe-del-piloto'
import { getAdminViewer } from '@/lib/auth-session'
import { fechaDeDiaAR } from '@/lib/fecha-ar'
import { hoyDelInforme, leerInformeDelInstituto, turnoDeLaUrl, ventanaDelInforme } from '@/lib/informe-del-instituto-server'
import { obtenerInstitucion } from '@/lib/portal-institucion-server'
import { ADMIN_INSTITUCIONES, INFORME_DEL_PILOTO as T, TITULOS } from '@/lib/textos'
import { tituloDeAdmin } from '@/lib/titulos'

export const metadata = { title: tituloDeAdmin(TITULOS.adminInformeDelPiloto) }

export const dynamic = 'force-dynamic'

/**
 * COM7 · El informe del piloto de un instituto: solo números, sin nombres, imprimible. Solo admin: quien no lo es recibe 404 sin leer nada.
 * No escribe nada. `?turno=<posición>` elige un turno del calendario; sin eso, el piloto entero.
 */
export default async function InformeDelPilotoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ turno?: string | string[] }> }) {
  if (!(await getAdminViewer())) notFound()
  const { id } = await params
  if (!/^\d{1,10}$/.test(id)) notFound()
  const inst = await obtenerInstitucion(Number(id))
  if (inst === null) notFound()
  if (inst === 'sin_migracion') {
    return <p className="cuerpo-s mx-auto max-w-3xl px-4 py-8 text-flojo">{ADMIN_INSTITUCIONES.faltaMigracion}</p>
  }

  const calendario = inst.calendario ?? []
  const { turno } = await searchParams
  const hoy = hoyDelInforme()
  const ventana = ventanaDelInforme(calendario, turnoDeLaUrl(turno), hoy)
  const informe = await leerInformeDelInstituto(inst.id, ventana)
  if (informe === 'sin_migracion') {
    return <p className="cuerpo-s mx-auto max-w-3xl px-4 py-8 text-flojo">{T.faltaMigracion}</p>
  }

  const base = `/admin/instituciones/${inst.id}/informe`
  const desde = fechaDeDiaAR(ventana.desde)
  const hasta = fechaDeDiaAR(ventana.hasta)
  const periodo =
    ventana.origen === 'turno' && ventana.turno
      ? T.periodo.turno(ventana.turno, desde, hasta)
      : ventana.origen === 'piloto'
        ? T.periodo.piloto(desde, hasta)
        : T.periodo.ultimosDias(desde, hasta)

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:py-10 print:max-w-none print:p-0">
      <InformeDelPiloto
        instituto={inst.nombre}
        periodo={periodo}
        generado={fechaDeDiaAR(hoy)}
        turnos={calendario.map((t, i) => ({ nombre: t.nombre, href: `${base}?turno=${i}`, activo: ventana.origen === 'turno' && ventana.turno === t.nombre }))}
        hrefTodo={base}
        hrefVolver={`/admin/instituciones/${inst.id}`}
        turnoElegido={ventana.origen === 'turno'}
        informe={informe}
      />
    </div>
  )
}
