'use client'

import { urlDeMateriasDelDocente } from '@/lib/url-de-materias-del-docente'
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { usePathname, useSearchParams } from 'next/navigation'
import { FocoAlNavegar } from './foco-al-navegar'
import { SaltarAlContenido } from '@/components/sistema/saltar-al-contenido'
import { AvisoDeCambiosSinGuardar } from '@/components/sistema/aviso-de-cambios-sin-guardar'
import { signIn } from 'next-auth/react'
import { motion, useReducedMotion } from 'framer-motion'
import { EnlacesLegales } from '@/components/legal-notice'
import { PageContainer } from '@/components/layout/page-container'
import { AvisoDeReporte } from '@/components/caparazon/aviso-de-reporte'
import { BotonAdmin } from '@/components/caparazon/boton-admin'
import { MenuUsuario } from '@/components/caparazon/menu-usuario'
import { SesionAlDia } from '@/components/caparazon/sesion-al-dia'
import { Boton } from '@/components/sistema/boton'
import { BotonModo } from '@/components/sistema/boton-modo'
import { ICONO_NAV, TRAZO_ICONO } from '@/components/sistema/iconos'
import { Logo } from '@/components/sistema/logo'
import { entradaActiva, esPantallaDeInstitucion, muestraAvisoDeInvitado, resolverCaparazon, type EntradaNav } from '@/lib/navegacion'
import { perfilEfectivo } from '@/lib/perfil-de-inicio'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { ETIQUETAS_ACCESIBLES, CUENTA, INVITADO, MIS_ALUMNOS, MIS_GRUPOS, NAVEGACION, vocabularioDe } from '@/lib/textos'
import type { QuienEntro } from '@/lib/quien-entro'
import { cn } from '@/lib/utils'
import { RESERVA_DEL_REPORTE } from '@/lib/reserva-del-reporte'
import { useAppStore } from '@/lib/store'
import { pedirJson } from '@/lib/pedir-json'
import { accionDeLaBarraDocente } from '@/lib/primer-uso-docente'
import { esAtajoDeBusqueda, escribiendoEnUnCampo, EVENTO_ABRIR_BUSCADOR } from '@/lib/buscador-de-la-barra'
import { RESERVA_DE_LA_BARRA } from '@/components/caparazon/reservas-de-la-barra'

// CS5 · Cada pieza la usa un solo contexto: el buscador y su lupa, el docente con cuenta; cada campanita, el suyo.
// Se bajan a pedido y, mientras llegan, reservan el mismo lugar (reservas-de-la-barra.ts) para que nada se mueva.
// Buscador y lupa viven en el mismo módulo: la primera carga sirve a los dos.
const cargarElBuscador = () => import('@/components/caparazon/buscador-de-la-barra')
const BuscadorEnLaBarra = dynamic(() => cargarElBuscador().then((m) => m.BuscadorEnLaBarra), {
  loading: () => (
    <div className={RESERVA_DE_LA_BARRA.buscador} data-buscador-reserva="">
      <div className={RESERVA_DE_LA_BARRA.altoDelCampo} />
    </div>
  ),
})
const LupaDelBuscador = dynamic(() => cargarElBuscador().then((m) => m.LupaDelBuscador), {
  loading: () => <span aria-hidden="true" className={cn('inline-block', RESERVA_DE_LA_BARRA.lupa)} data-lupa-reserva="" />,
})
const CampanitaDocente = dynamic(() => import('@/components/caparazon/campanita-docente').then((m) => m.CampanitaDocente), {
  loading: () => <span aria-hidden="true" className={cn('inline-block', RESERVA_DE_LA_BARRA.campanita)} data-campanita-reserva="" />,
})
const CampanitaAlumno = dynamic(() => import('@/components/caparazon/campanita-alumno').then((m) => m.CampanitaAlumno), {
  loading: () => <span aria-hidden="true" className={cn('inline-block', RESERVA_DE_LA_BARRA.campanita)} data-campanita-reserva="" />,
})

/**
 * El atajo «/» del docente, siempre vivo: el buscador se baja a pedido y su propio oyente recién existe cuando llega.
 * Este oyente (en la barra, estático) atiende el atajo desde el primer momento: pide el módulo, espera a que el campo
 * (o la lupa) esté dibujado y recién ahí enfoca el campo o abre la pantalla completa, igual que hace el buscador.
 */
function useAtajoDelBuscador(activo: boolean, barra: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!activo) return
    let vigente = true
    function alTeclear(evento: globalThis.KeyboardEvent) {
      if (evento.defaultPrevented || !esAtajoDeBusqueda(evento, escribiendoEnUnCampo(evento.target))) return
      if (barra.current?.closest('[inert]') || document.querySelector('[role="dialog"][data-state="open"]')) return
      evento.preventDefault()
      void cargarElBuscador().then(() => {
        let intentos = 0
        const probar = () => {
          if (!vigente) return
          const campo = document.querySelector<HTMLInputElement>('[data-buscador-barra] input')
          if (campo && campo.offsetParent !== null) return void campo.focus()
          if (document.querySelector('[data-lupa-del-buscador]')) {
            // Un cuadro más: el efecto de la lupa (su oyente) corre después de dibujarla.
            return void requestAnimationFrame(() => window.dispatchEvent(new Event(EVENTO_ABRIR_BUSCADOR)))
          }
          if (++intentos < 60) requestAnimationFrame(probar)
        }
        probar()
      })
    }
    document.addEventListener('keydown', alTeclear)
    return () => {
      vigente = false
      document.removeEventListener('keydown', alTeclear)
    }
  }, [activo, barra])
}

export type { QuienEntro }

/** Nombre de la variable CSS con el alto real de la barra (la usa la franja urgente de `Aviso`). */
export const VARIABLE_ALTO_BARRA = '--alto-barra'

/** Publica el alto real de la barra en `--alto-barra` (en <html>) y lo mantiene al día si cambia. */
function usePublicarAltoDeLaBarra(barra: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = barra.current
    if (!el) return
    const raiz = document.documentElement
    const medir = () => raiz.style.setProperty(VARIABLE_ALTO_BARRA, `${el.getBoundingClientRect().height}px`)
    medir()
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(el)
    return () => {
      observador?.disconnect()
      raiz.style.removeProperty(VARIABLE_ALTO_BARRA)
    }
  }, [barra])
}

/**
 * El caparazón de la app: la barra, los avisos y el marco de cada pantalla.
 *
 * Hay cuatro contextos (visitante, invitado, alumno, docente) y cada uno tiene
 * su navegación; cuál toca lo decide lib/navegacion.ts, no este archivo.
 *
 * En escritorio las entradas son pestañas en la barra, como en la referencia.
 * En celular van en una barra inferior con las tres siempre a la vista: con
 * sólo tres entradas, esconderlas detrás de un menú le saca a la persona justo
 * lo que necesita para saber dónde está parada.
 */
export function Caparazon({ quien, children }: { quien: QuienEntro | null; children: ReactNode }) {
  return (
    // useSearchParams (la sección activa del panel docente) pide un límite de
    // Suspense. El fallback dibuja el mismo marco sin marcar ninguna entrada.
    <Suspense fallback={<Marco quien={quien} seccion={null}>{children}</Marco>}>
      <MarcoConUrl quien={quien}>{children}</MarcoConUrl>
    </Suspense>
  )
}

function MarcoConUrl({ quien, children }: { quien: QuienEntro | null; children: ReactNode }) {
  const parametros = useSearchParams()
  const seccion = parametros.get('seccion')
  const pistas = { vista: parametros.get('vista'), agregar: parametros.get('agregar') === '1' }
  return (
    <Marco quien={quien} seccion={seccion} pistas={pistas}>
      {children}
    </Marco>
  )
}

function Marco({
  quien,
  seccion,
  pistas,
  children,
}: {
  quien: QuienEntro | null
  seccion: string | null
  pistas?: { vista?: string | null; agregar?: boolean }
  children: ReactNode
}) {
  const pathname = usePathname()
  const { contexto, entradas, vistaPrevia, campanita } = resolverCaparazon(
    quien ? { rol: quien.rol, esInvitado: quien.esInvitado, modalidad: quien.modalidad ?? null, inicio: quien.inicio ?? null, contextoAlumno: quien.contextoAlumno ?? null } : null,
    pathname,
  )
  const ambos = contexto === 'docente' && perfilEfectivo(quien?.modalidad, quien?.inicio) === 'ambos'
  const activa = entradaActiva(contexto, pathname, seccion, { ...pistas, ambos: ambos ? { modalidad: quien?.modalidad } : undefined, contextoAlumno: quien?.contextoAlumno ?? null })
  const tieneBarraInferior = entradas.length > 0
  // AT1: el buscador es del docente (la ayuda con IA es sólo para docentes); en la vista previa de alumno no va.
  const conBuscador = contexto === 'docente' && !!quien && !quien.esInvitado && quien.rol === 'DOCENTE'
  // P8: con el cuestionario a pantalla completa (QuizOverlay, encima), la app
  // de atrás queda inerte: ni el foco ni el lector de pantalla llegan a una
  // barra y un <main> que no se ven (axe: landmarks duplicados).
  const cuestionarioAbierto = useAppStore((s) => s.activeView === 'quiz' || s.activeView === 'results' || s.activeView === 'loading')
  // LS5: con el cuestionario encima, el único landmark `main` es el suyo (quiz-engine / results-screen): el del caparazón
  // pierde su rol (`role="presentation"`) pero SIGUE SIENDO el mismo <main>. Cambiar de elemento (main ↔ div) desmontaba todo
  // `{children}` al abrir o cerrar un cuestionario y se perdía el estado de la pantalla de atrás.
  const barra = useRef<HTMLElement>(null)
  usePublicarAltoDeLaBarra(barra)
  useAtajoDelBuscador(conBuscador, barra)

  return (
    <div className="flex min-h-dvh flex-col bg-superficie-base" inert={cuestionarioAbierto}>
      {/* AG · «Saltar al contenido»: el primer foco de la página, visible solo al enfocarlo. */}
      <SaltarAlContenido />
      {quien && !quien.esInvitado && <SesionAlDia />}
      <FocoAlNavegar />
      <AvisoDeCambiosSinGuardar />

      {/* z-30: sobre el contenido, debajo del cuestionario a pantalla completa
          (z-40) y de toda capa de Radix (z-50). Ver components/quiz-overlay.tsx. */}
      <header ref={barra} className="sticky top-0 z-30 border-b border-borde bg-superficie-tarjeta print:hidden">
        {/* O16: a 360 px el docente tiene modo, campanita, "+ Alumno" y su menú: en el
            celular la separación es más chica para que nada se salga de la pantalla. */}
        {/* AT1: con la lupa del buscador, el docente suma un botón de 44 px: en el celular el logo queda en el isotipo (como ya pasaba con el botón de admin) para que todo entre en 360 px. */}
        <div className="mx-auto flex min-h-[60px] w-full max-w-7xl items-center gap-3 px-3 min-[400px]:px-4 sm:px-6 md:min-h-[68px] md:gap-6 lg:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-sm" aria-label={ETIQUETAS_ACCESIBLES.irAlInicio}>
            <Logo variante="barra" soloIsotipoEnCelular={contexto === 'docente'} />
          </Link>

          {entradas.length > 0 && (
            <nav aria-label={NAVEGACION.etiquetaNav} className="hidden self-stretch md:flex md:gap-6">
              {entradas.map((entrada) => (
                <Pestana key={entrada.id} entrada={entrada} activa={entrada.id === activa} />
              ))}
            </nav>
          )}

          {/* AT1: «¿Qué querés hacer?», el buscador del docente (en lg y más, el campo; antes, la lupa de abajo). */}
          {conBuscador && <BuscadorEnLaBarra />}

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {conBuscador && <LupaDelBuscador />}
            <BotonModo />
            {!quien && (
              <Boton variante="secundario" asChild>
                <Link href="/">{NAVEGACION.ingresar}</Link>
              </Boton>
            )}
            {/* O10/P3: la campanita de cada uno; cuál, lo decide lib/navegacion.ts. */}
            {campanita === 'docente' && <CampanitaDocente />}
            {campanita === 'alumno' && <CampanitaAlumno />}
            {/* P1: el panel de administrador, sólo para ADMIN_EMAILS. */}
            {quien && <BotonAdmin esAdmin={quien.esAdmin} />}
            {/* La acción del panel docente, como en la referencia: siempre a mano. */}
            {contexto === 'docente' && !esPantallaDeInstitucion(pathname) && <AccionDelDocente modalidad={quien?.modalidad ?? null} enHoy={pathname === '/teacher' && (!seccion || seccion === 'hoy')} />}
            {quien && !quien.esInvitado && quien.rol && (
              <MenuUsuario
                nombre={quien.nombre}
                email={quien.email}
                rol={quien.rol}
                vistaPrevia={vistaPrevia}
                esAdmin={quien.esAdmin}
                modalidad={quien.modalidad ?? null}
                inicio={quien.inicio ?? null}
              />
            )}
          </div>
        </div>
      </header>

      {contexto === 'invitado' && muestraAvisoDeInvitado(pathname) && <AvisoInvitado />}
      {vistaPrevia && <AvisoVistaPrevia />}
      {/* N1: a quien reportó algo que ya se corrigió (cuenta o invitado). */}
      {quien && <AvisoDeReporte quien={quien.email ?? `invitado:${quien.nombre}`} />}

      <main
        id="contenido"
        role={cuestionarioAbierto ? 'presentation' : undefined}
        tabIndex={-1}
        // AT5: el pie fijo de una pantalla (`--alto-barra-de-accion`, hooks/use-barra-de-accion.ts) suma su alto medido al relleno: en 1280 × 600 ya no tapa el final del contenido.
        // CJ5: `min-h-dvh` (no sólo `flex-1`): con contenido corto el pie «Términos y condiciones» entraba en la pantalla y bajaba (CLS) cuando
        // llegaba el resto; con el alto de la pantalla en `main`, el pie siempre empieza bajo el borde y no se ve nunca antes de tiempo.
        className={cn('min-h-dvh flex-1 outline-none print:min-h-0', RESERVA_DEL_REPORTE.celular, RESERVA_DEL_REPORTE.escritorio)}
      >
        {/* AQ2: el final de cada pantalla queda libre del botón flotante «¿Algo no anduvo?» (círculo de 48 px abajo a la derecha). */}
        <PageContainer>
          {children}
        </PageContainer>
      </main>

      <footer className={cn('border-t border-borde', tieneBarraInferior && 'mb-16 md:mb-0')}>
        <div className="mx-auto flex w-full max-w-7xl justify-center py-2 pl-4 pr-20 sm:pl-6 lg:pl-8">
          <EnlacesLegales />
        </div>
      </footer>

      {tieneBarraInferior && <BarraInferior entradas={entradas} activa={activa} />}
    </div>
  )
}

/** Pestaña de escritorio. La raya de la activa se desliza de una a otra. */
function Pestana({ entrada, activa }: { entrada: EntradaNav; activa: boolean }) {
  const sinMovimiento = useReducedMotion()
  return (
    <Link
      href={entrada.href}
      aria-current={activa ? 'page' : undefined}
      className={cn(
        'cuerpo-s relative inline-flex items-center rounded-sm font-semibold transition-colors',
        activa ? 'text-texto' : 'text-texto-suave hover:text-texto',
      )}
    >
      {entrada.etiqueta}
      {activa && (
        <motion.span
          layoutId="pestana-activa"
          className="absolute inset-x-0 bottom-0 h-0.5 bg-accion"
          transition={sinMovimiento ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
        />
      )}
    </Link>
  )
}

function BarraInferior({ entradas, activa }: { entradas: EntradaNav[]; activa: string | null }) {
  const sinMovimiento = useReducedMotion()
  return (
    <nav
      aria-label={NAVEGACION.etiquetaNavInferior}
      data-barra-inferior
      style={{ gridTemplateColumns: `repeat(${entradas.length}, minmax(0, 1fr))` }}
      className="fixed inset-x-0 bottom-0 z-30 grid border-t border-borde bg-superficie-tarjeta pb-[env(safe-area-inset-bottom)] print:hidden md:hidden"
    >
      {entradas.map((entrada) => {
        const Icono = ICONO_NAV[entrada.icono]
        const esActiva = entrada.id === activa
        return (
          <Link
            key={entrada.id}
            href={entrada.href}
            aria-current={esActiva ? 'page' : undefined}
            className={cn(
              'relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold leading-[1.2727]',
              esActiva ? 'text-texto' : 'text-texto-suave',
            )}
          >
            {esActiva && (
              <motion.span
                layoutId="entrada-activa"
                className="absolute inset-x-0 top-0 h-0.5 bg-accion"
                transition={sinMovimiento ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <Icono aria-hidden="true" className="size-[22px]" strokeWidth={TRAZO_ICONO} />
            {entrada.etiqueta}
          </Link>
        )
      })}
    </nav>
  )
}

/** Franja de aviso bajo la barra: persistente, discreta, nunca modal. */
function Franja({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  return (
    <section aria-label={etiqueta} className="border-b border-accion-tenue-borde bg-accion-tenue">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
        {children}
      </div>
    </section>
  )
}

function AvisoInvitado() {
  return (
    <Franja etiqueta={INVITADO.regionAria}>
      <p className="cuerpo-s flex-1 text-texto">
        {INVITADO.aviso}
        {/* Lo demás queda para lectores de pantalla: el cartel en el celular es de dos líneas. */}
        <span className="sr-only"> {INVITADO.conCuenta}</span>
      </p>
      <Boton
        variante="secundario"
        className="shrink-0"
        onClick={() => {
          // Ya es alumno: la bienvenida no le pregunta el rol. Lo que hizo como
          // invitado se le suma a la cuenta al volver (/api/student/guest/claim).
          guardarRolElegido('alumno')
          void signIn('google', { callbackUrl: '/aulas' })
        }}
      >
        {INVITADO.crearCuenta}
      </Boton>
    </Franja>
  )
}

function AvisoVistaPrevia() {
  return (
    <Franja etiqueta={CUENTA.vistaAlumno.regionAria}>
      <p className="cuerpo-s flex-1 text-texto">{CUENTA.vistaAlumno.aviso}</p>
      <Boton variante="secundario" className="shrink-0" asChild>
        <Link href="/teacher">{CUENTA.vistaAlumno.volver}</Link>
      </Boton>
    </Franja>
  )
}

/**
 * La acción del panel docente, siempre a mano: "+ Alumno". P5 (O13, propuesta
 * 2): mientras no tenga una materia, "+ Alumno" llevaba a "Primero armá tu
 * materia"; ahora la barra ofrece directamente crearla.
 */
function AccionDelDocente({ modalidad, enHoy }: { modalidad: QuienEntro['modalidad']; enHoy: boolean }) {
  const materias = useAppStore((s) => s.materiasDelDocente)
  const hayLa051 = useAppStore((s) => s.hayLa051DelDocente)
  // Sin saber cuántas materias tiene, la etiqueta cambiaba sola («+ Grupo» → «+ Materia»):
  // se pide la cuenta una vez y, mientras llega, el botón ocupa su lugar sin mostrarse.
  const [sinRespuesta, setSinRespuesta] = useState(false)
  useEffect(() => {
    if (useAppStore.getState().materiasDelDocente !== null) return
    let vigente = true
    void (async () => {
      try {
        // Lectura compartida: la misma URL que arma el panel sin filtros (urlDeMateriasDelDocente), así `fetchCompartido` los junta en un solo pedido.
        const res = await pedirJson<{ programs?: unknown }>(urlDeMateriasDelDocente())
        if (!vigente) return
        if ('error' in res || !Array.isArray(res.data.programs)) setSinRespuesta(true)
        else if (useAppStore.getState().materiasDelDocente === null) useAppStore.getState().setMateriasDelDocente(res.data.programs.length)
      } catch {
        if (vigente) setSinRespuesta(true)
      }
    })()
    return () => {
      vigente = false
    }
  }, [])
  const esperando = materias === null && !sinRespuesta
  const oculto = esperando ? 'invisible' : ''
  if (accionDeLaBarraDocente(materias, hayLa051) === 'crearMateria') {
    return (
      <Boton asChild className="px-3 sm:px-4">
        <Link href="/teacher?seccion=materias&crear=materia">
          {/* En el celular, del ancho de "+ Alumno": la barra entra en 360 px (O16).
              Sin aria-label: el nombre accesible es lo que se ve (O17). */}
          <span className="sm:hidden">{MIS_ALUMNOS.crearMateriaCorto}</span>
          <span className="hidden sm:inline">{MIS_ALUMNOS.crearMateriaPrimero}</span>
        </Link>
      </Boton>
    )
  }
  // AG2: en un curso la unidad es el grupo, así que la acción primaria es «+ Grupo».
  if (modalidad === 'curso') {
    return (
      <Boton asChild className={cn('px-3 sm:px-4', oculto)}>
        <Link href="/teacher?seccion=alumnos&crear=grupo" aria-hidden={esperando || undefined} tabIndex={esperando ? -1 : undefined}>
          {vocabularioDe(modalidad)(MIS_GRUPOS.agregarCorto)}
        </Link>
      </Boton>
    )
  }
  return (
    // AQ2 · BD13: en «Hoy» ya está el acceso grande «Agregar alumno» (AN3), en cualquier ancho: uno solo por pantalla.
    <Boton asChild className={cn('px-3 sm:px-4', enHoy && 'hidden', oculto)}>
      <Link href="/teacher?seccion=alumnos&agregar=1" data-recorrido="alumno" aria-hidden={esperando || undefined} tabIndex={esperando ? -1 : undefined}>{MIS_ALUMNOS.agregarCorto}</Link>
    </Boton>
  )
}
