import { captureRouteFailure } from '@/lib/observability'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Building2, ChevronRight, GraduationCap, Mail, Megaphone, ShieldCheck, Trash2 } from 'lucide-react'
import { CambiarDeVista } from '@/components/cuenta/cambiar-de-vista'
import { DatosDeLaCuenta } from '@/components/cuenta/datos-de-la-cuenta'
import { TuPlan } from '@/components/cuenta/tu-plan'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { puedeDarCursos, puedeVerLaCoordinacion } from '@/lib/instituciones'
import { miInstitucion } from '@/lib/instituciones-server'
import { RUTA_COMO_DAS_CLASES } from '@/lib/navegacion'
import { leerTuPlan } from '@/lib/tu-plan-server'
import { BAJA_DE_CUENTA, CURSOS_INSTITUTO, DATOS_DE_LA_CUENTA, INSTITUCION, MI_CUENTA as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: T.titulo }

/**
 * AT1 · /cuenta, «Mi cuenta»: lo que se toca pocas veces y salió del menú de la cuenta para dejarlo en siete
 * renglones: Cómo das clases, Mails que recibís, Novedades, Administración (sólo para la lista de admin) y el
 * cambio real de rol. «Mi inicio» sigue en el menú; el plan, en el menú y (K14) también acá.
 *
 * EQE2.2 (G3) · Arriba, el nombre y el email; abajo, borrar la cuenta. El alumno con cuenta ve solo eso (nada de avisos ni
 * planes de docente). El invitado no tiene cuenta y vuelve al inicio.
 */
export default async function MiCuentaPage() {
  const quien = await getViewer()
  if (!quien || quien.isGuest) redirect('/')
  // El nombre, de la base: el de la sesión puede estar atrasado.
  const [viewer, filas] = await Promise.all([getTeacherViewer(), sql`SELECT name, email FROM users WHERE id = ${quien.id} LIMIT 1`])
  const fila = (filas as { name: string | null; email: string | null }[])[0]
  if (!fila) redirect('/')
  const borrar = (
    <Link href="/cuenta/borrar" data-cuenta-borrar="" className="flex min-h-14 items-center gap-3 rounded-lg border border-borde bg-superficie-tarjeta px-4 py-3 hover:bg-superficie-suave">
      <Trash2 aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-5 shrink-0 text-texto-suave" />
      <span className="min-w-0 flex-1">
        <span className="cuerpo-s block font-semibold text-texto">{BAJA_DE_CUENTA.titulo}</span>
        <span className="nota block text-texto-suave">{BAJA_DE_CUENTA.renglon}</span>
      </span>
      <ChevronRight aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-5 shrink-0 text-texto-suave" />
    </Link>
  )

  // EQE7.1 (K14): opcional, como el renglón del instituto: si la lectura falla, la cuenta se ve igual.
  const plan = viewer
    ? await leerTuPlan(viewer.id, viewer.email).catch((error) => {
        captureRouteFailure(error, { endpoint: '/cuenta', operation: 'tu-plan' })
        return null
      })
    : null

  const esAdmin = !!viewer && isAdminEmail(viewer.email)
  // BC2: sin MAESTRIA_INSTITUCIONES=1 (o sin la 066) devuelve null sin consultar nada: el renglón no existe.
  // LS497: el renglón de coordinación es opcional: si la lectura falla, no aparece (nunca se muestra de más) y la cuenta se ve igual.
  const institucion = !viewer ? null : await miInstitucion(viewer.id).catch((error) => {
    captureRouteFailure(error, { endpoint: '/cuenta', operation: 'mi-institucion' })
    return null
  })

  // BZ2 y E11: la docente o la coordinación de un instituto, con los cursos disponibles (las dos variables y la 076), ve «Cursos del instituto». Opcional como el de arriba.
  const conCursos =
    puedeDarCursos(institucion?.rol) &&
    (await cursosDisponibles().catch((error) => {
      captureRouteFailure(error, { endpoint: '/cuenta', operation: 'cursos-disponibles' })
      return false
    }))

  const renglones = [
    { href: RUTA_COMO_DAS_CLASES, icono: GraduationCap, texto: T.comoDasClases, dato: 'data-cuenta-como-das-clases', recorrido: 'cuenta-como-das-clases' },
    { href: '/cuenta/avisos', icono: Mail, texto: T.mails, dato: 'data-cuenta-avisos', recorrido: 'cuenta-avisos' },
    { href: '/novedades', icono: Megaphone, texto: T.novedades, dato: 'data-cuenta-novedades', recorrido: 'cuenta-novedades' },
    ...(puedeVerLaCoordinacion(institucion?.rol)
      ? [{ href: '/teacher/institucion', icono: Building2, texto: INSTITUCION.enCuenta, dato: 'data-cuenta-institucion', recorrido: 'cuenta-institucion' }]
      : []),
    ...(conCursos ? [{ href: '/teacher/institucion/cursos', icono: Building2, texto: CURSOS_INSTITUTO.docente.enCuenta, dato: 'data-cuenta-cursos', recorrido: 'cuenta-cursos' }] : []),
    ...(esAdmin ? [{ href: '/admin', icono: ShieldCheck, texto: T.admin, dato: 'data-cuenta-admin', recorrido: 'cuenta-admin' }] : []),
  ]

  return (
    // El padding de abajo deja pasar la barra inferior del celular por encima del último renglón.
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-28 pt-8 sm:px-6 md:pb-8" data-mi-cuenta>
      <Link href={viewer ? '/teacher' : '/aulas'} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {viewer ? T.volver : DATOS_DE_LA_CUENTA.volverAlumno}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto" data-recorrido="cuenta-titulo">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{viewer ? T.detalle : DATOS_DE_LA_CUENTA.detalleAlumno}</p>
      </header>

      <DatosDeLaCuenta nombre={fila.name ?? ''} email={fila.email} esDocente={!!viewer} />

      {/* Lo del docente: el alumno solo tiene sus datos y la baja. */}
      {viewer && (
        <>
          {plan && <TuPlan {...plan} />}
          <ul role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
            {renglones.map(({ href, icono: Icono, texto, dato, recorrido }) => (
              <li key={href}>
                <Link
                  href={href}
                  {...{ [dato]: '' }}
                  data-recorrido={recorrido}
                  className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-superficie-suave"
                >
                  <Icono aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-5 shrink-0 text-texto-suave" />
                  <span className="min-w-0 flex-1">
                    <span className="cuerpo-s block font-semibold text-texto">{texto.titulo}</span>
                    <span className="nota block text-texto-suave">{texto.detalle}</span>
                  </span>
                  <ChevronRight aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-5 shrink-0 text-texto-suave" />
                </Link>
              </li>
            ))}
          </ul>

          <section aria-labelledby="mi-cuenta-vista" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <h2 id="mi-cuenta-vista" className="cuerpo-l text-texto">
              {T.vista.titulo}
            </h2>
            <p className="cuerpo-s text-texto-suave">{T.vista.detalle}</p>
            <CambiarDeVista rol="DOCENTE" />
          </section>
        </>
      )}

      {borrar}
    </div>
  )
}
