import Link from 'next/link'
import { headers } from 'next/headers'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { CalendarioDelInstituto } from '@/components/admin/instituciones/calendario-del-instituto'
import { EditorDeInstitucion } from '@/components/admin/instituciones/editor-de-institucion'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DocentesDelInstituto } from '@/components/admin/instituciones/docentes-del-instituto'
import { ComoVaElInstituto } from '@/components/admin/instituciones/como-va-el-instituto'
import { getAdminViewer } from '@/lib/auth-session'
import { cursosAbiertosPorPrograma } from '@/lib/cerrar-cursos-server'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { captureRouteFailure } from '@/lib/observability'
import { comoVaElInstituto, type FilaDelInstituto } from '@/lib/como-va-el-instituto-server'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { institucionesActivas } from '@/lib/instituciones'
import { cursosDeLasDocentes, docentesDelInstituto, invitacionesDelInstituto, type CursosDeUnaDocente } from '@/lib/instituciones-admin-server'
import { hayInvitacionDeCoordinacion, idsDeInvitacionesDeCoordinacion } from '@/lib/invitacion-de-coordinacion-server'
import { rotulosDeInvitaciones } from '@/lib/rotulo-de-invitacion-server'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { institutoDeLosProgramas, obtenerInstitucion } from '@/lib/portal-institucion-server'
import { listarProgramas } from '@/lib/programas-compartidos-server'
import { urlDelPedido } from '@/lib/sitio'
import { ADMIN_INSTITUCIONES as T, INFORME_DEL_PILOTO, TITULOS } from '@/lib/textos'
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
  const falla = (error: unknown) => captureRouteFailure(error, { endpoint: '/admin/instituciones/[id]', operation: 'GET' })
  const conSlug = inst !== 'sin_migracion' && !!inst.slug
  const conDocentes = conSlug && institucionesActivas()
  const id_ = inst === 'sin_migracion' ? 0 : inst.id

  // DB5 · Las lecturas salen juntas, cada una con su degradación de siempre. El admin ya se pidió arriba.
  type Fallo = { fallo: unknown }
  const esFallo = (v: unknown): v is Fallo => typeof v === 'object' && v !== null && !Array.isArray(v) && 'fallo' in v
  const [programasR, duenosR, invitacionesR, docentesR, cursosR, comoVaR, abiertos] = await Promise.all([
    inst === 'sin_migracion' ? Promise.resolve('sin_migracion' as const) : listarProgramas(),
    // Si `programas` resulta 'sin_migracion', esta lectura se descarta (y su error también).
    inst === 'sin_migracion' ? Promise.resolve({} as Awaited<ReturnType<typeof institutoDeLosProgramas>>) : institutoDeLosProgramas().catch((fallo): Fallo => ({ fallo })),
    conDocentes ? invitacionesDelInstituto(id_).catch((fallo): Fallo => ({ fallo })) : Promise.resolve(null),
    conDocentes ? docentesDelInstituto(id_).catch((fallo): Fallo => ({ fallo })) : Promise.resolve(null),
    // Se descarta si no hay docentes.
    conDocentes ? cursosDeLasDocentes(id_).catch((fallo): Fallo => ({ fallo })) : Promise.resolve(null),
    conSlug ? comoVaElInstituto(id_).catch((fallo): Fallo => ({ fallo })) : Promise.resolve(null),
    // L37-a (C509): todos los programas, porque traer uno de otro instituto también cierra sus cursos.
    inst === 'sin_migracion'
      ? Promise.resolve({} as Record<number, number>)
      : cursosAbiertosPorPrograma().catch((error: unknown) => {
          falla(error)
          // L37-d (C519): sin la cuenta el diálogo avisa igual, sin número.
          return null
        }),
  ])
  const programas = programasR
  let duenos: Awaited<ReturnType<typeof institutoDeLosProgramas>> = {}
  if (programas !== 'sin_migracion' && duenosR) {
    if (esFallo(duenosR)) throw duenosR.fallo
    duenos = duenosR as typeof duenos
  }

  // CW1 · Las docentes del instituto: solo con la variable de instituciones y un instituto del portal (con slug).
  // Si la lectura falla, la sección no se dibuja (null) y el resto de la página sigue andando.
  let cursosPorDocente: CursosDeUnaDocente[] | null = null
  let docentesDelInst: { invitaciones: Awaited<ReturnType<typeof invitacionesDelInstituto>>; docentes: Awaited<ReturnType<typeof docentesDelInstituto>> } | null = null
  if (conDocentes) {
    const fallo = [invitacionesR, docentesR].find(esFallo)
    if (fallo) falla(fallo.fallo)
    else if (invitacionesR && docentesR) docentesDelInst = { invitaciones: invitacionesR as never, docentes: docentesR as never }
    // CY2 · Los cursos de cada docente (solo conteos). Si falla (o las llaves están apagadas), las docentes se dibujan sin la línea de cursos.
    // El `userId` sirve para unir y, desde L57 (C686), viaja a la pantalla de admin como `id` para enlazar a la ficha.
    if (docentesDelInst?.docentes) {
      if (esFallo(cursosR)) falla(cursosR.fallo)
      else if (cursosR !== null && cursosR !== 'sin_migracion') cursosPorDocente = cursosR as CursosDeUnaDocente[]
    }
  }

  // CX3 · Cómo les va a los alumnos. Mismo criterio: si falla, la sección no se dibuja.
  let comoVa: FilaDelInstituto[] | null = null
  if (conSlug) {
    if (esFallo(comoVaR)) falla(comoVaR.fallo)
    else if (comoVaR && comoVaR !== 'sin_migracion' && comoVaR.length > 0) comoVa = comoVaR as FilaDelInstituto[]
  }

  const faltaLa074 = inst === 'sin_migracion' || programas === 'sin_migracion'

  // L57 (C681) · Sin la 093 las dos lecturas dicen que no hay nada.
  const deCoordinacion = docentesDelInst?.invitaciones ? await idsDeInvitacionesDeCoordinacion(id_) : []
  // L62-6 · null sin la 094: no se pide ni se muestra el rótulo.
  const rotulos = docentesDelInst?.invitaciones ? await rotulosDeInvitaciones(id_) : null
  const puedeInvitarCoordinacion = Boolean(docentesDelInst?.docentes && !docentesDelInst.docentes.some((d) => d.rol === 'coordinacion') && (await hayInvitacionDeCoordinacion()))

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
        {/* COM7 · El informe del piloto, imprimible, solo números. */}
        {!faltaLa074 && (
          <Link href={`/admin/instituciones/${inst.id}/informe`} className="cuerpo-s flex min-h-11 w-fit items-center font-semibold text-accion hover:underline" data-enlace-informe>
            {INFORME_DEL_PILOTO.enlace}
          </Link>
        )}
        {/* L59 (K7) · A 390 «Quitar» queda muy abajo. */}
        {!faltaLa074 && docentesDelInst?.invitaciones && docentesDelInst.docentes && (
          <a href="#docentes" className="cuerpo-s flex min-h-11 w-fit items-center font-semibold text-accion hover:underline">
            {T.irADocentes}
          </a>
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
            portalGlobal={portalGlobalActivo()}
            cursosAbiertos={abiertos}
            antesDeProgramas={comoVa ? <ComoVaElInstituto filas={comoVa} /> : null}
            programas={programas.map((p) => ({ id: p.id, clave: p.slug ?? String(p.id), nombre: p.nombre, carrera: p.carrera, anio: p.anio, nivel: p.nivel, estado: p.estado, enOtro: duenos[p.id] && duenos[p.id].institucionId !== inst.id ? duenos[p.id].nombre : null }))}
          />
          {/* COM4b · Las mesas y los cuatrimestres. Sin la 081 la sección avisa que falta; el calendario ficticio de un test llega por `inst`. */}
          <CalendarioDelInstituto institucionId={inst.id} calendario={inst.calendario ?? []} conCalendario={inst.conCalendario !== false} />
          {docentesDelInst && docentesDelInst.invitaciones && docentesDelInst.docentes && !faltaLa074 && (
            <div id="docentes" className="scroll-mt-20">
              <DocentesDelInstituto
                conRotulo={rotulos !== null}
                institucionId={inst.id}
                origen={base}
                puedeInvitarCoordinacion={puedeInvitarCoordinacion}
                conTotales={totalesDeLinkActivos()}
                invitaciones={docentesDelInst.invitaciones.map((i) => ({ coordinacion: deCoordinacion.includes(i.id), paraQuien: rotulos?.[i.id], id: i.id, creada: fechaLargaAR(i.creadaEl), vence: fechaLargaAR(i.venceEl), vencida: i.estado === 'vencida' }))}
                docentes={docentesDelInst.docentes.map((d) => {
                  const esCoordinacion = d.rol === 'coordinacion'
                  const c = cursosPorDocente?.find((x) => x.userId === d.userId)
                  return {
                    id: d.userId,
                    nombre: d.nombre,
                    esCoordinacion,
                    // E11: la coordinación lleva la línea solo si da clases (tiene cursos). Sin lectura de cursos, sin línea.
                    ...(cursosPorDocente && (!esCoordinacion || c)
                      ? { cursos: { abiertos: c?.abiertos ?? 0, conLinkVigente: c?.conLinkVigente ?? 0, seSumaron: c?.seSumaron ?? 0, comparten: c?.comparten ?? 0 } }
                      : {}),
                  }
                })}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}
