'use client'

import { Cargando } from '@/components/sistema/cargando'


import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { ArrowLeftRight, CircleHelp, Search, ExternalLink, GraduationCap, ListChecks, LogOut, Mail, Megaphone, ShieldCheck, Undo2, Wallet } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Boton } from '@/components/sistema/boton'
import { Recorrido } from '@/components/sistema/recorrido'
import { ComoHagoDialogo } from '@/components/ayuda/como-hago'
import { ItemVerLaDemo } from '@/components/docente/demo-guiada'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { inicioDe } from '@/lib/navegacion'
import { ADMIN, BUZON, COMO_HAGO, CUENTA, DISTINTIVO_DEL_PLAN, MI_INICIO, MODALIDAD, PRIMEROS_PASOS } from '@/lib/textos'
import { guardarPerfil, normalizarPerfil, perfilEfectivo, type PerfilDeInicio } from '@/lib/perfil-de-inicio'
import type { Modalidad } from '@/lib/modalidad'
import { almacenLocal, EVENTO_PRIMEROS_PASOS, guardarMarcas, leerMarcas } from '@/lib/onboarding-docente'
import { RUTA_COMO_DAS_CLASES } from '@/components/docente/como-das-clases'
import { DistintivoPlan } from '@/components/sistema/distintivo-plan'
import { estadoEnElAvatar, etiquetaDelAvatar, huellaDelPlan, seAcreditoUnPlan } from '@/lib/distintivo-del-plan'
import type { ResumenDelPlan } from '@/lib/planes'
import type { UserRole } from '@/lib/types'

const ITEM = 'min-h-11 cursor-pointer gap-3 rounded-sm px-3 cuerpo-s text-texto focus:bg-superficie-suave focus:text-texto'

/**
 * El menú de la cuenta: quién sos, cómo estás entrando, y las dos únicas cosas
 * que se hacen con la cuenta (cambiar de vista y salir).
 *
 * El cambio de rol vive ACÁ y no en la barra. Antes era un desplegable a un
 * clic del logo que cambiaba el rol en caliente, y una persona podía pasar a
 * ver otra aplicación sin querer. Ahora hay dos caminos, y ninguno es
 * accidental:
 *
 *  - "Ver la vista de alumno" (docente): abre las pantallas de alumno en otra
 *    pestaña, con un aviso arriba. El rol NO cambia, así que el panel del
 *    docente sigue funcionando en la pestaña original.
 *  - "Cambiar mi cuenta a…": cambia el rol de verdad, con confirmación
 *    explícita y un texto que dice qué va a pasar.
 */
export function MenuUsuario({
  nombre,
  email,
  rol,
  vistaPrevia,
  esAdmin = false,
  modalidad = null,
  inicio = null,
}: {
  nombre: string
  email: string | null
  rol: UserRole
  /** Un docente mirando las pantallas de alumno. */
  vistaPrevia: boolean
  /**
   * H4/P1: la lista de admin (`isAdminEmail`). Suma un solo link, al panel de
   * administrador (/admin), que lleva a todas sus secciones. Para cualquier
   * otra cuenta el menú no cambia.
   */
  esAdmin?: boolean
  /** AN1 · Cómo da clases y qué inicio eligió: de ahí sale el perfil marcado en «Mi inicio». */
  modalidad?: Modalidad | null
  inicio?: PerfilDeInicio | null
}) {
  const actualizarSesion = useRefrescarSesion()
  const avatarRef = useRef<HTMLButtonElement>(null)
  const nuevos = useReportesNuevos(esAdmin)
  // B2: el estado del plan del docente, en el avatar y en el menú (no para el admin).
  const { plan, caer } = usePlanEnElAvatar(rol === 'DOCENTE' && !esAdmin && !vistaPrevia)
  const enElAvatar = estadoEnElAvatar(plan)
  const [confirmando, setConfirmando] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const [comoHago, setComoHago] = useState(false)

  const destino: UserRole = rol === 'DOCENTE' ? 'ALUMNO' : 'DOCENTE'
  const textos = destino === 'ALUMNO' ? CUENTA.cambiar.aAlumno : CUENTA.cambiar.aDocente
  const inicial = (nombre.trim()[0] ?? '?').toUpperCase()

  // AN1: el perfil se guarda (localStorage + cookie) y la página se vuelve a cargar: la barra se dibuja en el servidor.
  function elegirInicio(valor: string) {
    const perfil = normalizarPerfil(valor)
    if (!perfil) return
    guardarPerfil(perfil)
    const url = new URL(window.location.href)
    if (perfil !== 'ambos' && url.pathname === '/teacher' && url.searchParams.get('seccion') === 'alumnos') {
      url.searchParams.set('vista', perfil === 'alumnos' ? 'alumnos' : 'grupos')
      window.location.assign(url.pathname + url.search)
    } else {
      window.location.reload()
    }
  }

  async function cambiarDeRol() {
    setCambiando(true)
    setFallo(false)
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: destino }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      // El rol viaja cacheado en el JWT: sin esto el proxy sigue viendo el viejo.
      await actualizarSesion()
      // Carga completa a propósito: cambia el caparazón entero y el store.
      window.location.assign(inicioDe({ rol: destino, esInvitado: false }) ?? '/')
    } catch {
      setFallo(true)
      setCambiando(false)
    }
  }

  return (
    <>
      {/* AM7: el globo del recorrido guiado vive acá porque el menú está en toda pantalla del docente. */}
      {rol === 'DOCENTE' && !vistaPrevia && <Recorrido />}
      {rol === 'DOCENTE' && !vistaPrevia && <ComoHagoDialogo abierto={comoHago} alCambiar={setComoHago} />}
      {/* AR2: no modal, así Radix no oculta (aria-hidden) la barra dejando foco adentro: axe «aria-hidden-focus». */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            ref={avatarRef}
            type="button"
            aria-label={enElAvatar.estado || enElAvatar.fundadora ? etiquetaDelAvatar(nombre, enElAvatar, CUENTA.abrirMenu) : CUENTA.abrirMenu}
            data-plan={plan?.estado}
            className="relative flex size-11 shrink-0 items-center justify-center rounded-md border border-borde bg-superficie-suave font-titulo text-[15px] font-extrabold text-accion hover:border-borde-fuerte"
          >
            <span aria-hidden="true">{inicial}</span>
            <DistintivoPlan distintivo={enElAvatar.distintivo} punto={enElAvatar.punto} caer={caer} />
            {nuevos > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-accion px-1 text-[11px] font-bold leading-5 text-texto-sobre-accion">
                {nuevos}
                <span className="sr-only">{BUZON.menuNuevos(nuevos)}</span>
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[min(var(--radix-dropdown-menu-content-available-height),calc(100dvh-5rem))] w-72 overflow-y-auto rounded-lg border-borde-fuerte p-2">
          <DropdownMenuLabel className="px-3 pb-3 font-normal">
            <span className="cuerpo-s block truncate font-bold text-texto">{nombre}</span>
            {email && <span className="nota block truncate text-texto-suave">{email}</span>}
            <span className="nota mt-1 block text-texto-suave">{CUENTA.estasComo[rol]}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="bg-borde" />

          {/* AG2: el plan en un solo lugar, siempre en el mismo sitio del menú (no para el admin, que no tiene plan). */}
          {rol === 'DOCENTE' && !vistaPrevia && !esAdmin && <PlanEnElMenu estado={enElAvatar} />}

          {rol === 'DOCENTE' && !vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <a href="/aulas" target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                <span>
                  {CUENTA.verComoAlumno}
                  <span className="nota block text-texto-suave">{CUENTA.verComoAlumnoDetalle}</span>
                </span>
              </a>
            </DropdownMenuItem>
          )}

          {/* AN1: qué lista ve primero (preferencia de vista; el cupo y el plan siguen con «Cómo das clases»). */}
          {rol === 'DOCENTE' && !vistaPrevia && (
            <>
              <DropdownMenuLabel className="px-3 pb-0 pt-2 font-normal">
                <span className="cuerpo-s block font-bold text-texto">{MI_INICIO.titulo}</span>
                <span className="nota block text-texto-suave">{MI_INICIO.detalle}</span>
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                aria-label={MI_INICIO.titulo}
                data-menu-mi-inicio
                value={perfilEfectivo(modalidad, inicio)}
                onValueChange={elegirInicio}
              >
                {(['alumnos', 'cursos', 'ambos'] as const).map((perfil) => (
                  <DropdownMenuRadioItem key={perfil} value={perfil} className={`${ITEM} pl-8`}>
                    {/* El círculo vacío dice que es una opción para elegir; el lleno (del ítem) marca la elegida. */}
                    <span
                      aria-hidden="true"
                      data-circulo-de-opcion
                      className="pointer-events-none absolute left-2 size-3.5 rounded-full border border-borde-fuerte"
                    />
                    {MI_INICIO.opciones[perfil]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator className="bg-borde" />
            </>
          )}

          {/* AM7: retomar la guía de los primeros pasos (la que se cerró, o la que falta). */}
          {rol === 'DOCENTE' && !vistaPrevia && <ItemPrimerosPasos />}
          {/* AN2: la demo guiada con datos de ejemplo. */}
          {rol === 'DOCENTE' && !vistaPrevia && <ItemVerLaDemo className={ITEM} />}

          {/* AC1: cómo da clases (cambia cómo cuentan los alumnos en el gratis). */}
          {rol === 'DOCENTE' && !vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href={RUTA_COMO_DAS_CLASES} data-menu-como-das-clases>
                <GraduationCap aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                <span>
                  {MODALIDAD.menu}
                  {plan && (
                    <span className="nota block text-texto-suave">
                      {MODALIDAD.menuDetalle[plan.modalidad ?? 'sinDato']}
                    </span>
                  )}
                </span>
              </Link>
            </DropdownMenuItem>
          )}

          {/* AI1: qué mails le llegan (bienvenida, resumen de los lunes, «tu alumno practicó»). */}
          {rol === 'DOCENTE' && !vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href="/cuenta/avisos" data-menu-avisos>
                <Mail aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                <span>
                  {CUENTA.avisos}
                  <span className="nota block text-texto-suave">{CUENTA.avisosDetalle}</span>
                </span>
              </Link>
            </DropdownMenuItem>
          )}

          {/* AG2: la ayuda y lo nuevo, a un clic del menú (antes sólo se llegaba por URL o por la campanita). */}
          <DropdownMenuItem asChild className={ITEM}>
            <Link href="/ayuda" data-menu-ayuda>
              <CircleHelp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              <span>{CUENTA.ayuda}</span>
            </Link>
          </DropdownMenuItem>
          {/* AN5: «¿Cómo hago…?», el buscador de la ayuda con IA (sólo docentes). */}
          {rol === 'DOCENTE' && !vistaPrevia && (
            <DropdownMenuItem className={ITEM} onSelect={() => setComoHago(true)} data-menu-como-hago>
              <Search aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              <span>
                {COMO_HAGO.menu}
                <span className="nota block text-texto-suave">{COMO_HAGO.menuDetalle}</span>
              </span>
            </DropdownMenuItem>
          )}
          {rol === 'DOCENTE' && !vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href="/novedades" data-menu-novedades>
                <Megaphone aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                <span>{CUENTA.novedades}</span>
              </Link>
            </DropdownMenuItem>
          )}

          {vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href="/teacher">
                <Undo2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {CUENTA.vistaAlumno.volver}
              </Link>
            </DropdownMenuItem>
          )}

          {esAdmin && (
            <>
              <DropdownMenuSeparator className="bg-borde" />
              <DropdownMenuLabel className="etiqueta px-3 pt-2 pb-1 text-texto-suave">{CUENTA.admin.titulo}</DropdownMenuLabel>
              <DropdownMenuItem asChild className={ITEM}>
                <Link href="/admin">
                  <ShieldCheck aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  <span className="flex flex-1 items-center justify-between gap-2">
                    {ADMIN.menu}
                    {nuevos > 0 && (
                      <span className="nota rounded-full bg-accion px-2 font-bold text-texto-sobre-accion">{BUZON.menuNuevos(nuevos)}</span>
                    )}
                  </span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-borde" />
            </>
          )}

          {/* El cambio real de rol es secundario: la vista previa de arriba es lo que casi todos buscan. */}
          <DropdownMenuItem
            className={`${ITEM} min-h-11 text-texto-suave focus:text-texto`}
            onSelect={() => setConfirmando(true)}
            data-menu-cambiar-rol
          >
            <ArrowLeftRight aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {textos.item}
          </DropdownMenuItem>

          <DropdownMenuItem className={ITEM} onSelect={() => signOut({ callbackUrl: '/' })}>
            <LogOut aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {CUENTA.cerrarSesion}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmando} onOpenChange={(abierto) => !cambiando && setConfirmando(abierto)}>
        <AlertDialogContent
          className="rounded-lg border-borde"
          // El ítem del menú que abrió este diálogo ya no existe: el foco vuelve al avatar, no a `body`.
          onCloseAutoFocus={(evento) => {
            evento.preventDefault()
            avatarRef.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="titulo-m text-texto">{textos.titulo}</AlertDialogTitle>
            <AlertDialogDescription className="cuerpo-s text-texto-suave">{textos.detalle}</AlertDialogDescription>
          </AlertDialogHeader>
          {fallo && (
            <p className="nota text-flojo" role="alert">
              {CUENTA.cambiar.fallo}
            </p>
          )}
          <AlertDialogFooter>
            <Boton variante="secundario" disabled={cambiando} onClick={() => setConfirmando(false)}>
              {CUENTA.cambiar.cancelar}
            </Boton>
            <Boton disabled={cambiando} onClick={cambiarDeRol}>
              {cambiando && <Cargando />}
              {cambiando ? CUENTA.cambiar.cambiando : CUENTA.cambiar.confirmar}
            </Boton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/**
 * AM7 · «Tus primeros pasos»: lleva al inicio y vuelve a abrir la lista si se
 * había cerrado. Desaparece cuando ya se la felicitó por terminar los cinco.
 * El menú se arma recién al abrirse (en el navegador), así que leer las marcas
 * acá no choca con la hidratación.
 */
function ItemPrimerosPasos() {
  const [terminada] = useState(() => leerMarcas(almacenLocal()).felicitado)
  if (terminada) return null
  return (
    <DropdownMenuItem asChild className={ITEM}>
      <Link
        href="/teacher"
        data-menu-primeros-pasos
        onClick={() => {
          guardarMarcas(almacenLocal(), { cerrado: false })
          window.dispatchEvent(new Event(EVENTO_PRIMEROS_PASOS))
        }}
      >
        <ListChecks aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        <span>
          {PRIMEROS_PASOS.menu}
          <span className="nota block text-texto-suave">{PRIMEROS_PASOS.menuDetalle}</span>
        </span>
      </Link>
    </DropdownMenuItem>
  )
}

/**
 * AG2 · «Mi plan»: el único lugar del menú donde está el plan. Todo el renglón
 * es un link a /precios: el estado (fundadora, plan, prueba), la barra de cupo,
 * lo que viene y qué hacer («Pasate a un plan», «Renovar»). Mientras el plan no
 * llega, o si está al día, igual está el renglón con «Ver planes y precios».
 */
function PlanEnElMenu({ estado }: { estado: ReturnType<typeof estadoEnElAvatar> }) {
  const porcentaje = estado.cupo && estado.cupo.total > 0 ? Math.min(100, Math.round((estado.cupo.usados / estado.cupo.total) * 100)) : 0
  return (
    <DropdownMenuItem asChild className={`${ITEM} items-start py-2`}>
      <Link href="/precios" data-plan-en-el-menu="">
        <Wallet aria-hidden="true" strokeWidth={TRAZO_ICONO} className="mt-0.5" />
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="cuerpo-s block font-semibold text-texto">{CUENTA.miPlan}</span>
          {estado.fundadora && <span className="etiqueta block text-accion">{DISTINTIVO_DEL_PLAN.fundadora}</span>}
          {estado.titulo && <span className="cuerpo-s block text-texto">{estado.titulo}</span>}
          {estado.cupo && (
            <span className="block space-y-1">
              {/* Sin role="progressbar": dentro de un renglón de menú no se anuncia; el texto del cupo lo dice. */}
              <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-superficie-suave">
                <span className={`block h-full rounded-full ${porcentaje >= 100 ? 'bg-flojo' : 'bg-accion'}`} style={{ width: `${porcentaje}%` }} />
              </span>
              <span className="nota block text-texto-suave">{estado.cupo.texto}</span>
            </span>
          )}
          {estado.detalle && <span className={`nota block ${estado.punto ? 'text-flojo' : 'text-texto-suave'}`}>{estado.detalle}</span>}
          <span className="nota block font-semibold text-accion">{estado.accion?.texto ?? CUENTA.miPlanVer}</span>
        </span>
      </Link>
    </DropdownMenuItem>
  )
}

/**
 * B2 · El plan del docente para el avatar (GET /api/teacher/plan). `caer`: el
 * birrete cae una sola vez cuando se acredita un plan (la huella de lo visto
 * queda en el navegador). Si la lectura falla, sin distintivo: nada se rompe.
 */
const HUELLA = 'maestria:plan-visto'

function usePlanEnElAvatar(activo: boolean): { plan: ResumenDelPlan | null; caer: boolean } {
  const [plan, setPlan] = useState<ResumenDelPlan | null>(null)
  const [caer, setCaer] = useState(false)
  useEffect(() => {
    if (!activo) return
    let vigente = true
    Promise.resolve()
      .then(() => fetch('/api/teacher/plan'))
      .then((r) => (r?.ok ? r.json() : null))
      .then((datos: { plan?: ResumenDelPlan } | null) => {
        if (!vigente || !datos?.plan) return
        setPlan(datos.plan)
        const actual = huellaDelPlan(datos.plan)
        try {
          const anterior = window.localStorage.getItem(HUELLA)
          if (seAcreditoUnPlan(anterior, actual)) setCaer(true)
          if (actual) window.localStorage.setItem(HUELLA, actual)
        } catch {
          // Sin almacenamiento, sin animación: el distintivo igual se ve.
        }
      })
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [activo])
  return { plan: activo ? plan : null, caer }
}

/**
 * M6: cuántos reportes hay en 'nuevo', para la marca del menú del admin. Se
 * pide al montar y cuando el buzón cambia un estado. Para otra cuenta, 0 y
 * ningún pedido.
 */
function useReportesNuevos(esAdmin: boolean): number {
  const [nuevos, setNuevos] = useState(0)
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    if (!esAdmin) return
    const alCambiar = () => setVuelta((n) => n + 1)
    window.addEventListener('maestria:reportes-cambiaron', alCambiar)
    return () => window.removeEventListener('maestria:reportes-cambiaron', alCambiar)
  }, [esAdmin])
  useEffect(() => {
    if (!esAdmin) return
    let vigente = true
    Promise.resolve()
      .then(() => fetch('/api/admin/reportes?resumen=1'))
      .then((r) => (r?.ok ? r.json() : null))
      .then((datos: { nuevos?: number } | null) => {
        if (vigente) setNuevos(Number(datos?.nuevos ?? 0))
      })
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [esAdmin, vuelta])
  return esAdmin ? nuevos : 0
}
