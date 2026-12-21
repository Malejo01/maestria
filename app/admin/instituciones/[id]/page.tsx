import Link from 'next/link'
import { headers } from 'next/headers'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { EditorDeInstitucion } from '@/components/admin/instituciones/editor-de-institucion'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DocentesDelInstituto } from '@/components/admin/instituciones/docentes-del-instituto'
import { ComoVaElInstituto } from '@/components/admin/instituciones/como-va-el-instituto'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { comoVaElInstituto, type FilaDelInstituto } from '@/lib/como-va-el-instituto-server'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { institucionesActivas } from '@/lib/instituciones'
import { cursosDeLasDocentes, docentesDelInstituto, invitacionesDelInstituto, type CursosDeUnaDocente } from '@/lib/instituciones-admin-server'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { institutoDeLosProgramas, obtenerInstitucion } from '@/lib/portal-institucion-server'
import { listarProgramas } from '@/lib/programas-compartidos-server'
import { urlDelPedido } from '@/lib/sitio'
import { ADMIN_INSTITUCIONES as T, TITULOS } from '@/lib/textos'
import { tituloDeAdmin } from '@/lib/titulos'

export const metadata = { title: tituloDeAdmin(TITULOS.adminInstitucion) }

export const dynamic = 'force-dynamic'

/** BV2 · Un instituto: datos, carreras, programas, llave y link. Quien no es admin recibe 404 sin leer nada. */
export default async function InstitucionAdminPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminViewer())) notFound()
  const { id } = await params
  if (!/^\d{1,10}$/.test(id)) notFound()
  const inst = await obtenerInstitucion(Number(id))
  if (inst === null) notFound()

  // El link se arma con el origen de esta misma página (en staging abre en staging, no en producción).
  const base = urlDelPedido(new Request('http://localhost/', { headers: await headers() }))
  const programas = inst === 'sin_migracion' ? 'sin_migracion' : await listarProgramas()
  const duenos = inst === 'sin_migracion' || programas === 'sin_migracion' ? {} : await institutoDeLosProgramas()

  // CW1 · Las docentes del instituto: solo con la variable de instituciones y un instituto del portal (con slug). Se lee acá, sin fetch al montar.
  // Si la lectura falla, la sección no se dibuja (null) y el resto de la página sigue andando.
  let cursosPorDocente: CursosDeUnaDocente[] | null = null
  let docentesDelInst: { invitaciones: Awaited<ReturnType<typeof invitacionesDelInstituto>>; docentes: Awaited<ReturnType<typeof docentesDelInstituto>> } | null = null
  if (inst !== 'sin_migracion' && inst.slug && institucionesActivas()) {
    try {
      docentesDelInst = { invitaciones: await invitacionesDelInstituto(inst.id), docentes: await docentesDelInstituto(inst.id) }
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/admin/instituciones/[id]', operation: 'GET' })
    }
    // CY2 · Los cursos de cada docente (solo conteos). Su propio try/catch: si falla (o las llaves están apagadas), las docentes se dibujan
    // como hoy, sin la línea de cursos. El `userId` se usa acá para unir y no viaja al cliente.
    if (docentesDelInst?.docentes) {
      try {
        const c = await cursosDeLasDocentes(inst.id)
        if (c !== null && c !== 'sin_migracion') cursosPorDocente = c
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/admin/instituciones/[id]', operation: 'GET' })
      }
    }
  }

  // CX3 · Cómo les va a los alumnos: los conteos sin nombre de BR3, juntos. Mismo criterio: si falla, la sección no se dibuja.
  let comoVa: FilaDelInstituto[] | null = null
  if (inst !== 'sin_migracion' && inst.slug) {
    try {
      const filas = await comoVaElInstituto(inst.id)
      if (filas !== 'sin_migracion' && filas.length > 0) comoVa = filas
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/admin/instituciones/[id]', operation: 'GET' })
    }
  }

  const faltaLa074 = inst === 'sin_migracion' || programas === 'sin_migracion'

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:py-10">
      <Link href="/admin/instituciones" className="nota inline-flex min-h-11 items-center gap-1 font-semibold text-accion hover:underline">
        <ArrowLeft aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
        {T.volver}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{faltaLa074 ? T.titulo : inst.nombre}</h1>
        {!faltaLa074 && inst.slug && (
          <Link href={`/teacher/institucion/seguimiento?i=${encodeURIComponent(inst.slug)}`} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion hover:underline">
            {T.vistaDocente}
          </Link>
        )}
      </header>
      {faltaLa074 ? (
        <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>
      ) : (
        <>
          {!portalGlobalActivo() && (
            <p className="cuerpo-s font-semibold text-texto" data-portal-global-apagado>
              {T.variableApagada}
            </p>
          )}
          <EditorDeInstitucion
            institucion={inst}
            base={base}
            antesDeProgramas={comoVa ? <ComoVaElInstituto filas={comoVa} /> : null}
            programas={programas.map((p) => ({ id: p.id, nombre: p.nombre, carrera: p.carrera, nivel: p.nivel, estado: p.estado, enOtro: duenos[p.id] && duenos[p.id].institucionId !== inst.id ? duenos[p.id].nombre : null }))}
          />
          {docentesDelInst && docentesDelInst.invitaciones && docentesDelInst.docentes && !faltaLa074 && (
            <DocentesDelInstituto
              institucionId={inst.id}
              invitaciones={docentesDelInst.invitaciones.map((i) => ({ id: i.id, creada: fechaLargaAR(i.creadaEl), vence: fechaLargaAR(i.venceEl), vencida: i.estado === 'vencida' }))}
              docentes={docentesDelInst.docentes.map((d) => {
                const esCoordinacion = d.rol === 'coordinacion'
                const c = cursosPorDocente?.find((x) => x.userId === d.userId)
                return {
                  nombre: d.nombre,
                  esCoordinacion,
                  // La coordinación no arma cursos: sin línea. Sin lectura de cursos, tampoco.
                  ...(cursosPorDocente && !esCoordinacion
                    ? { cursos: { abiertos: c?.abiertos ?? 0, conLinkVigente: c?.conLinkVigente ?? 0, seSumaron: c?.seSumaron ?? 0, comparten: c?.comparten ?? 0 } }
                    : {}),
                }
              })}
            />
          )}
        </>
      )}
    </div>
  )
}
