'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { borrarBorradoresDelNavegador } from '@/lib/borrador-tp'
import { borrarTodosDe } from '@/lib/borrador-local'
import { descartarPendientesDe } from '@/lib/guardado-pendiente'
import { obtenerViewerId, viewerIdConocido } from '@/lib/viewer-cliente'

/** LS479c · Lo que se espera al id de la persona antes de cerrar la sesión. */
const ESPERA_DEL_ID_MS = 1000

/**
 * LS479b/c · Cerrar sesión a propósito: lo que esta persona dejó pendiente en el dispositivo no queda para la próxima. Si el id no
 * se conoce todavía, se espera un segundo a que llegue. Si igual no hay id, NO se borra nada: sin saber de quién es cada pendiente
 * se podrían borrar los de otra persona en una compu compartida. Se cierra la sesión igual (los pendientes quedan para su dueño).
 */
async function cerrarSesion() {
  let id = viewerIdConocido()
  if (!id) {
    id = await Promise.race([obtenerViewerId(), new Promise<null>((resolver) => setTimeout(() => resolver(null), ESPERA_DEL_ID_MS))]).catch(() => null)
  }
  try {
    if (id) {
      descartarPendientesDe(window.localStorage, id)
      // EQB7.5: los borradores de formularios del docente también se van con quien cierra sesión (con la sesión vencida, no).
      borrarTodosDe(window.localStorage, id)
    }
  } catch {
    // Sin almacén no hay nada que descartar.
  }
  borrarBorradoresDelNavegador() // DA2: el borrador del TP no lleva id de persona
  await signOut({ callbackUrl: '/' })
}
import { ArrowLeftRight, ChevronRight, CircleHelp, ExternalLink, ListChecks, LogOut, Undo2, Wallet } from 'lucide-react'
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
import { Recorrido } from '@/components/caparazon/recorrido-perezoso'
import { DialogoCambiarDeVista, textosDelCambio } from '@/components/cuenta/dialogo-cambiar-de-vista'
import { ItemVerLaDemo } from '@/components/docente/item-ver-la-demo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BUZON, CUENTA, DISTINTIVO_DEL_PLAN, MI_CUENTA, MI_INICIO, PRIMEROS_PASOS } from '@/lib/textos'
import { guardarPerfil, normalizarPerfil, perfilEfectivo, type PerfilDeInicio } from '@/lib/perfil-de-inicio'
import type { Modalidad } from '@/lib/modalidad'
import { almacenDelNavegador } from '@/lib/almacen-local'
import { EVENTO_PRIMEROS_PASOS, guardarMarcas, leerMarcas } from '@/lib/onboarding-docente'
import { DistintivoPlan } from '@/components/sistema/distintivo-plan'
import { estadoEnElAvatar, etiquetaDelAvatar, huellaDelPlan, seAcreditoUnPlan } from '@/lib/distintivo-del-plan'
import type { ResumenDelPlan } from '@/lib/planes'
import type { UserRole } from '@/lib/types'
import { esperarLectura, fetchCompartido } from '@/lib/pedir-json'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

const ITEM = 'min-h-11 cursor-pointer gap-3 rounded-sm px-3 cuerpo-s text-texto focus:bg-superficie-suave focus:text-texto focus:[&_.text-texto-suave]:text-texto'

/**
 * El menú de la cuenta: quién sos, cómo estás entrando y lo que se usa a diario.
 *
 * AT1: el del docente baja a siete cosas (Mi plan, Mi inicio, Tus primeros pasos, Ver la demo, Ayuda,
 * Ver como alumno y Cerrar sesión). Lo que se toca pocas veces (Cómo das clases, Mails que recibís,
 * Novedades, Administración y el cambio real de rol) está en «Mi cuenta» (/cuenta), a la que lleva el
 * renglón de arriba, el de tu nombre. «¿Cómo hago…?» vive en el buscador de la barra.
 *
 * El cambio de rol nunca es accidental, y hay dos caminos:
 *
 *  - "Ver como alumno" (docente): abre las pantallas de alumno en otra pestaña, con un aviso arriba. El
 *    rol NO cambia, así que el panel del docente sigue funcionando en la pestaña original.
 *  - "Cambiar mi cuenta a…": cambia el rol de verdad, con confirmación explícita y un texto que dice qué
 *    va a pasar. El alumno lo tiene acá; el docente, en «Mi cuenta».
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
  const avatarRef = useRef<HTMLButtonElement>(null)
  const nuevos = useReportesNuevos(esAdmin)
  // B2: el estado del plan del docente, en el avatar y en el menú (no para el admin).
  const { plan, caer } = usePlanEnElAvatar(rol === 'DOCENTE' && !esAdmin && !vistaPrevia)
  const enElAvatar = estadoEnElAvatar(plan)
  const [confirmando, setConfirmando] = useState(false)

  const textos = textosDelCambio(rol)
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

  return (
    <>
      {/* AM7: el globo del recorrido guiado vive acá porque el menú está en toda pantalla del docente. */}
      {rol === 'DOCENTE' && !vistaPrevia && <Recorrido />}
      {/* AR2: no modal, así Radix no oculta (aria-hidden) la barra dejando foco adentro: axe «aria-hidden-focus». */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            ref={avatarRef}
            type="button"
            aria-label={enElAvatar.estado || enElAvatar.fundadora ? etiquetaDelAvatar(nombre, enElAvatar, CUENTA.abrirMenu) : CUENTA.abrirMenu}
            data-plan={plan?.estado}
            data-recorrido="menu-cuenta"
            className="relative flex size-11 shrink-0 items-center justify-center rounded-md border border-borde bg-superficie-suave font-titulo text-[0.9375rem] font-extrabold text-accion-hover hover:border-borde-fuerte"
          >
            <span aria-hidden="true">{inicial}</span>
            <DistintivoPlan distintivo={enElAvatar.distintivo} punto={enElAvatar.punto} caer={caer} />
            {nuevos > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-accion px-1 text-[0.6875rem] font-bold leading-5 text-texto-sobre-accion">
                {nuevos}
                <span className="sr-only">{BUZON.menuNuevos(nuevos)}</span>
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[min(var(--radix-dropdown-menu-content-available-height),calc(100dvh-5rem))] w-72 overflow-y-auto rounded-lg border-borde-fuerte p-2">
          {/* AT1: el renglón de arriba es tu nombre y lleva a «Mi cuenta» (docente); para el alumno es sólo el rótulo. */}
          {rol === 'DOCENTE' ? (
            <DropdownMenuItem asChild className={`${ITEM} mb-1 items-start py-2`}>
              <Link href="/cuenta" data-menu-mi-cuenta>
                <span className="min-w-0 flex-1">
                  <span title={nombre} className="cuerpo-s block break-words font-bold text-texto">{nombre}</span>
                  {email && <span title={email} className="nota block break-all text-texto-suave">{email}</span>}
                  <span className="nota mt-1 block text-texto-suave">{CUENTA.estasComo[rol]}</span>
                  <span className="nota mt-1 block font-semibold text-accion">{MI_CUENTA.enMenu}: {MI_CUENTA.enMenuDetalle}</span>
                </span>
                <ChevronRight aria-hidden="true" strokeWidth={TRAZO_ICONO} className="mt-1 shrink-0 text-texto-suave" />
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuLabel className="px-3 pb-3 font-normal">
              <span title={nombre} className="cuerpo-s block break-words font-bold text-texto">{nombre}</span>
              {email && <span title={email} className="nota block break-all text-texto-suave">{email}</span>}
              <span className="nota mt-1 block text-texto-suave">{CUENTA.estasComo[rol]}</span>
            </DropdownMenuLabel>
          )}
          <DropdownMenuSeparator className="bg-borde" />

          {/* AG2: el plan en un solo lugar, siempre en el mismo sitio del menú (no para el admin, que no tiene plan). */}
          {rol === 'DOCENTE' && !vistaPrevia && !esAdmin && <PlanEnElMenu estado={enElAvatar} />}

          {rol === 'DOCENTE' && !vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <EnlaceExterno href="/aulas" conIcono={false} sinAviso>
                <ExternalLink aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                <span>
                  {CUENTA.verComoAlumno}
                  <span className="nota block text-texto-suave">{CUENTA.verComoAlumnoDetalle}</span>
                </span>
              </EnlaceExterno>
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

          {/* AG2: la ayuda, a un clic del menú (las novedades, los mails y «Cómo das clases» están en «Mi cuenta»). */}
          <DropdownMenuItem asChild className={ITEM}>
            <Link href="/ayuda" data-menu-ayuda>
              <CircleHelp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              <span>{CUENTA.ayuda}</span>
            </Link>
          </DropdownMenuItem>
          {vistaPrevia && (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href="/teacher">
                <Undo2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {CUENTA.vistaAlumno.volver}
              </Link>
            </DropdownMenuItem>
          )}

          {/* El cambio real de rol es secundario. Al docente se lo ofrece «Mi cuenta» (AT1); al alumno, acá. */}
          {rol !== 'DOCENTE' && (
            <DropdownMenuItem
              className={`${ITEM} min-h-11 text-texto-suave focus:text-texto`}
              onSelect={() => setConfirmando(true)}
              data-menu-cambiar-rol
            >
              <ArrowLeftRight aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {textos.item}
            </DropdownMenuItem>
          )}

          <DropdownMenuItem className={ITEM} onSelect={() => void cerrarSesion()}>
            <LogOut aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {CUENTA.cerrarSesion}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DialogoCambiarDeVista rol={rol} abierto={confirmando} alCambiar={setConfirmando} alVolverElFoco={() => avatarRef.current?.focus()} />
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
  const [terminada] = useState(() => leerMarcas(almacenDelNavegador()).felicitado)
  if (terminada) return null
  return (
    <DropdownMenuItem asChild className={ITEM}>
      <Link
        href="/teacher"
        data-menu-primeros-pasos
        onClick={() => {
          guardarMarcas(almacenDelNavegador(), { cerrado: false })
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
/** EQB16.3 · Cuánto espera el avatar, en el panel, a que la página traiga el plan antes de pedirlo él (una hidratación lenta tarda varios segundos). */
const ESPERA_DEL_PANEL_MS = 30_000

function usePlanEnElAvatar(activo: boolean): { plan: ResumenDelPlan | null; caer: boolean } {
  const [plan, setPlan] = useState<ResumenDelPlan | null>(null)
  const [caer, setCaer] = useState(false)
  useEffect(() => {
    if (!activo) return
    let vigente = true
    // EQB16.3 · En /teacher el panel hidrata después que el menú y siembra (o pide) el plan: se espera eso en vez de pedirlo por adelantado.
    const antes = window.location.pathname === '/teacher' ? esperarLectura('/api/teacher/plan', ESPERA_DEL_PANEL_MS) : Promise.resolve()
    antes
      .then(() => (vigente ? fetchCompartido('/api/teacher/plan') : null))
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
