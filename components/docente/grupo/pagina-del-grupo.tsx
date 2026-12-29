'use client'

import { ComoFunciona } from '@/components/sistema/como-funciona'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ClipboardCheck, Copy, Eye, Lock, MoreHorizontal, Printer, RefreshCw, Send } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { NotaConEscala } from '@/components/nota-con-escala'
import { pendientesDelInforme } from '@/lib/nota-parcial'
import { Boton, BOTONES_QUE_PARTEN } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Desplazable } from '@/components/sistema/desplazable'
import { Migas } from '@/components/sistema/migas'
import { ConfirmarCerrarGrupo } from '@/components/docente/grupo/confirmar-cerrar-grupo'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PESTANAS_DEL_GRUPO, rutaDePestana, type PestanaDelGrupo } from '@/lib/grupo-del-docente'
import { pedirJson } from '@/lib/pedir-json'
import { CARGANDO, CONTADORES, CUENTA, INFORME_IMPRESO, MIGAS, MIS_GRUPOS, NOTA_PARCIAL, PAGINA_DEL_GRUPO as T, vocabularioDe } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { AvisoDeInvitados } from './aviso-de-invitados'
import { NotacionDeLaMateria } from '@/components/notacion-decimal'
import { tareaDeLaUrl } from '@/lib/quien-hizo'
import { cursoQueRecibe } from '@/lib/recibe-por-link'
import { AvisoSinLink } from '@/components/docente/aviso-sin-link'
import { EntroDeNuevo } from '@/components/docente/entro-de-nuevo'
import { useDiagnosticosDelGrupo } from './diagnosticos-del-grupo'
import { TextoSinAlumnosDelReparto, textoSinAlumnosDelReparto } from '@/components/docente/reparto/texto-sin-alumnos'
import { PracticaDeInvitados } from './practica-de-invitados'
import { TemasDePractica, hayTemasParaElegir, useTemasDePractica } from './temas-de-practica'
import type { OtroGrupo } from './planilla-del-grupo'
import { ReportesDelGrupo } from './reportes-del-grupo'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { useOrigen } from '@/hooks/use-origen'
import { informeConSueltas } from './informe-con-sueltas'
import { useInformeDelGrupo } from './use-informe-del-grupo'
import { botonesDelGrupo } from '@/lib/botones-del-grupo'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { errorParaMostrar } from '@/lib/sesion-vencida'

// EQB19.1c · El texto de la espera según la modalidad: `loading` de `dynamic` no recibe props, así que llega por contexto.
const TextoDeEspera = createContext<string>(CARGANDO.grupo)

/** EQB40.1 · La nota de tareas del encabezado; con algo sin corregir, lo dice debajo. */
function NotaDeTareas({ nota, faltan }: { nota: number; faltan: number }) {
  return (
    <>
      <NotaConEscala nota={nota} />
      {faltan > 0 && <span className="nota block font-normal text-texto">{NOTA_PARCIAL.porCorregir(faltan)}</span>}
    </>
  )
}

function EsperandoLaPestana() {
  const texto = useContext(TextoDeEspera)
  return (
    <div className="min-h-[24rem]">
      <p role="status" className="cuerpo-s text-texto-suave">
        {texto}
      </p>
    </div>
  )
}

const cargandoLaPestana = () => <EsperandoLaPestana />

// AL3: sólo se baja la pestaña que se mira (y los diálogos cuando se abren), no todas.
const PlanillaDelGrupo = dynamic(() => import('./planilla-del-grupo').then((m) => m.PlanillaDelGrupo), { ssr: false, loading: cargandoLaPestana })
const TareasDelGrupo = dynamic(() => import('./tareas-del-grupo').then((m) => m.TareasDelGrupo), { ssr: false, loading: cargandoLaPestana })
const TemasDelGrupo = dynamic(() => import('./temas-del-grupo').then((m) => m.TemasDelGrupo), { ssr: false, loading: cargandoLaPestana })
const DiagnosticosDelGrupo = dynamic(() => import('./diagnosticos-del-grupo').then((m) => m.DiagnosticosDelGrupo), { ssr: false, loading: cargandoLaPestana })
const MandarTareaAlGrupo = dynamic(() => import('./mandar-tarea-al-grupo').then((m) => m.MandarTareaAlGrupo), { ssr: false })
const ArmarDiagnostico = dynamic(() => import('@/components/docente/armar-diagnostico').then((m) => m.ArmarDiagnostico), { ssr: false })

export interface GrupoDeLaPagina {
  id: number
  nombre: string
  codigo: string
  estado: 'open' | 'closed'
  materiaId: number
  materia: string
  nivel: string | null
  grado: string | null
}

/** Una fila de GET /api/teacher/classrooms (lo que hace falta acá). */
interface FilaDeGrupo extends OtroGrupo {
  join_code: string
  status: 'open' | 'closed'
  new_guests_today: number
  guest_join_limit: number
  recibePorLink?: boolean
}

/**
 * M3: la página de un grupo. Arriba, lo que identifica al grupo y lo que se
 * hace con él (armar un diagnóstico o práctica, mandar una tarea, cerrar);
 * abajo, el seguimiento en pestañas que van en la URL. Reemplaza a la vista
 * vieja de un aula (components/teacher-classrooms.tsx) y a la gestión plegada
 * de *Mis grupos*: todo lo que tenían vive acá.
 */
const ITEM_DEL_MENU = 'min-h-11 cursor-pointer gap-3 rounded-sm px-3 cuerpo-s text-texto focus:bg-superficie-suave focus:text-texto'

export function PaginaDelGrupo({
  grupo: inicial,
  pestana,
  nuevo,
}: {
  grupo: GrupoDeLaPagina
  pestana: PestanaDelGrupo
  nuevo: boolean
}) {
  const router = useRouter()
  const consulta = useSearchParams()
  // O9: el informe impreso usa el orden y el filtro de la planilla (M4); la pestaña no va.
  const consultaDePlanilla = (() => {
    const p = new URLSearchParams(consulta?.toString() ?? '')
    p.delete('pestaña')
    p.delete('pestana')
    p.delete('nuevo')
    return p.toString()
  })()
  const [grupo, setGrupo] = useState(inicial)
  const [fila, setFila] = useState<FilaDeGrupo | null>(null)
  const [otros, setOtros] = useState<OtroGrupo[]>([])
  // EQB28.2 · null: el link de este grupo recibe (o no se sabe). Un texto: no recibe, y ése es el que sí.
  const [queRecibe, setQueRecibe] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [armando, setArmando] = useState(false)
  const [mandando, setMandando] = useState(false)
  // EQB17.1 (P0) · «Mandar tarea» cierra la lista y abre el diálogo de mandar, que vive DENTRO de MandarTareaAlGrupo:
  // si se desmonta al cerrar la lista, el diálogo no llega a abrirse. Se monta al primer uso y queda montado.
  const [mandarMontado, setMandarMontado] = useState(false)
  if (mandando && !mandarMontado) setMandarMontado(true)
  const [regenerando, setRegenerando] = useState(false)
  const origen = useOrigen()
  const [ocupado, setOcupado] = useState(false)
  // AG5 · Cerrar un grupo pregunta antes.
  const [cerrando, setCerrando] = useState(false)
  // Los diálogos que se abren desde «Más» devuelven el foco al disparador (el ítem del menú ya no existe).
  const masRef = useRef<HTMLButtonElement>(null)
  const pestanasRef = useRef<HTMLElement>(null)
  const devolverFoco = (evento: Event) => {
    evento.preventDefault()
    masRef.current?.focus()
  }
  // LS5: los textos del catálogo pasan por el vocabulario al guardarse; los errores del servidor se muestran tal cual.
  const [aviso, setAviso] = useState<string | null>(nuevo ? T.nuevo : null)

  const { informe: leido, error, leer: leerInforme } = useInformeDelGrupo(grupo.id)
  // AF1 (AC1): para el docente particular el grupo es «tu link para alumnos», no un curso.
  const { datos: plan, cargado: planCargado } = usePlanDocente()
  const particular = plan?.plan.modalidad === 'particular'
  // EQB34.1 · Sin la modalidad todavía no se sabe qué números mostrar: el informe espera, no cambia a la vista.
  const informe = useMemo(() => (!planCargado ? null : particular && leido ? informeConSueltas(leido) : leido), [planCargado, particular, leido])
  // LS5: quien tiene modalidad «curso» ve «curso» donde el resto ve «grupo».
  const v = vocabularioDe(plan?.plan.modalidad)
  const { datos: diagnosticos, leer: leerDiagnosticos } = useDiagnosticosDelGrupo(grupo.id)
  // AQ2: «Práctica» es una pestaña sólo si hay temas que elegir (sin la 056 o sin temario, no aparece).
  const temasDePractica = useTemasDePractica(grupo.id)
  const hayPractica = hayTemasParaElegir(temasDePractica.estado)
  // Un link a «Práctica» de un grupo que no la tiene (sin la 056 o sin temario) cae en Alumnos.
  const mostrada: PestanaDelGrupo = pestana === 'practica' && temasDePractica.estado && !hayPractica ? 'alumnos' : pestana

  const leerGrupo = useCallback(async (v?: Vigencia) => {
    const respuesta = await pedirJson<{ classrooms: FilaDeGrupo[] }>('/api/teacher/classrooms')
    if ('error' in respuesta || !sigueVigente(v)) return
    const todos = respuesta.data.classrooms ?? []
    const este = todos.find((g) => Number(g.id) === grupo.id) ?? null
    setFila(este)
    setQueRecibe(este?.recibePorLink === false ? cursoQueRecibe(todos) : null)
    if (este) setGrupo((g) => ({ ...g, codigo: este.join_code, estado: este.status, nombre: este.name }))
    setOtros(todos.filter((g) => Number(g.id) !== grupo.id))
  }, [grupo.id])

  // AR0: a 390 px la pestaña activa queda a la vista dentro de la fila que se desplaza (sin mover la página).
  useEffect(() => {
    const activa = pestanasRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
    // El que se desplaza es el contenedor de `Desplazable` (relative): el offsetLeft de la pestaña ya es relativo a él.
    const caja = activa?.closest<HTMLElement>('[data-desplazable]') ?? null
    if (!activa || !caja || caja.scrollWidth <= caja.clientWidth) return
    const izquierda = activa.offsetLeft
    if (izquierda < caja.scrollLeft || izquierda + activa.offsetWidth > caja.scrollLeft + caja.clientWidth) {
      caja.scrollLeft = Math.max(0, izquierda - (caja.clientWidth - activa.offsetWidth) / 2)
    }
  }, [mostrada, informe])

  useCargaInicial(leerGrupo)

  const releerTodo = useCallback(() => {
    void leerInforme()
    void leerGrupo()
    void leerDiagnosticos()
  }, [leerInforme, leerGrupo, leerDiagnosticos])

  const link = `${origen}/aula/${grupo.codigo}`
  const alumnos = informe?.students ?? []
  // AT3: los invitados que no entraron cuentan en el contador de la cabecera, como en el cupo.
  const invitados = informe?.summary?.invitedCount ?? 0
  const tareasDelGrupo = (informe?.assignments ?? []).filter((t) => !t.individual)
  const listaDeDiagnosticos = diagnosticos?.diagnosticos ?? []

  async function cambiarEstado(estado: 'open' | 'closed') {
    setOcupado(true)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: estado }),
    })
    setOcupado(false)
    if ('error' in respuesta) return setAviso(errorParaMostrar(respuesta))
    if (estado === 'closed') router.push('/teacher?seccion=alumnos&vista=grupos')
    else releerTodo()
  }

  async function regenerarCodigo() {
    setOcupado(true)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerateCode: true }),
    })
    setOcupado(false)
    setRegenerando(false)
    setAviso('error' in respuesta ? errorParaMostrar(respuesta) : v(T.codigoNuevo))
    setCopiado(false)
    void leerGrupo()
  }

  const cantidades: Record<PestanaDelGrupo, number> = {
    // AT6b · Mismo número que la cabecera, la barra y la tarjeta: los invitados que no entraron cuentan.
    alumnos: alumnos.length + invitados,
    tareas: tareasDelGrupo.length,
    temas: informe?.topics.length ?? 0,
    diagnosticos: listaDeDiagnosticos.length,
    practica: 0,
  }

  // EQB24.1 · Con una tarea pedida en la URL, «Quién hizo» va apenas después del título y lo demás, abajo.
  // Antes de tener el informe alcanza con el parámetro; después, la tarea tiene que existir.
  const quienHizoPrimero =
    mostrada === 'tareas' && (informe ? tareaDeLaUrl(informe.assignments, consulta) !== null : Boolean(consulta?.get('tarea') || consulta?.get('tareaDe')))
  const [hueco, setHueco] = useState<HTMLDivElement | null>(null)

  // EQB19.1b · El aviso de «recién creado» se guarda como clave y se dice según la modalidad.
  const avisoVisible = aviso === T.nuevo ? (!planCargado ? null : particular ? T.nuevoParticular : v(aviso)) : aviso

  // EQB27.2 · Sin nadie todavía, lo primero es pasar el link: es el primario y lo demás acompaña.
  const sinAlumnos = grupo.estado === 'open' && Boolean(informe) && alumnos.length + invitados === 0
  // EQB28.2 · Con un link que no recibe no se ofrece copiarlo. A los invitados por nombre sí los deja entrar.
  const sinLink = grupo.estado === 'open' ? queRecibe : null
  const ofrecerElLink = !(sinLink && alumnos.length + invitados === 0)

  // El link y los botones de copiar y regenerar: abajo del título para un curso, arriba de todo para el particular.
  // EQB22.2 · Sin el dominio todavía, ocupa su lugar pero no se ve ni se toca.
  const filaDelLink = (
    <div className={cn('flex flex-wrap items-center gap-2', !origen && 'invisible')}>
      <code className="nota min-w-0 break-all rounded-sm bg-superficie-base px-2 py-1 text-texto">{link}</code>
      <Boton
        variante={sinAlumnos && !sinLink ? 'principal' : 'secundario'}
        aria-label={copiado ? undefined : particular ? MIS_GRUPOS.particular.copiarLink(grupo.nombre) : plan?.plan.modalidad === 'curso' ? MIS_GRUPOS.copiarLinkCurso(grupo.nombre) : MIS_GRUPOS.copiarLink(grupo.nombre)}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            setCopiado(true)
          } catch {
            setCopiado(false)
          }
        }}
      >
        {copiado ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        <span aria-live="polite">{copiado ? MIS_GRUPOS.copiado : MIS_GRUPOS.copiar}</span>
      </Boton>
    </div>
  )

  // C555 · Primero el nombre y las acciones; con alumnos adentro, la tarjeta del link va debajo de las pestañas. Se mueve en
  // el DOM (no con CSS): lo que se ve y lo que lee el lector de pantalla van igual (LS453). Sin el informe todavía se supone
  // que hay alumnos (lo común), así el link no salta. Con «Quién hizo» primero el orden es el suyo (EQB24.1).
  const linkBajoLasPestanas = Boolean(planCargado && particular && !quienHizoPrimero && (informe ? alumnos.length + invitados > 0 : !error))

  const linkDelParticular = planCargado && particular && (
    <div data-link-del-grupo="" className={cn('flex flex-col gap-2', linkBajoLasPestanas && 'rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-6')}>
      <h2 className="titulo-m text-texto">{MIS_GRUPOS.particular.titulo}</h2>
      {filaDelLink}
      <p className="cuerpo-s max-w-prose text-texto-suave">{MIS_GRUPOS.particular.explicacion(grupo.codigo)}</p>
    </div>
  )

  const botonesDeLaCabecera = (
    <div className={cn('flex max-w-full shrink-0 flex-wrap gap-2', BOTONES_QUE_PARTEN)}>
      {/* AS6: el botón principal según el momento. Sin diagnósticos, «Armar diagnóstico»; con alguno, «Mandar tarea». */}
      {grupo.estado === 'open' && !(diagnosticos && (informe || error)) && <div aria-hidden="true" className="min-h-11 w-40" />}
      {botonesDelGrupo({
        abierto: grupo.estado === 'open',
        // C561: el principal depende también de las tareas; sin el informe (y sin error) todavía no se sabe.
        cargado: Boolean(diagnosticos && (informe || error)),
        puedeArmarDiagnostico: Boolean(diagnosticos?.disponible && diagnosticos.grupo),
        cantidadDeDiagnosticos: listaDeDiagnosticos.length,
        cantidadDeTareas: tareasDelGrupo.length,
      }).map(({ accion, principal }) =>
        accion === 'armar' ? (
          // EQB26.1 · Con «Quién hizo» primero, armar un diagnóstico no es la acción del momento.
          <Boton key="armar" variante={principal && !quienHizoPrimero && !sinAlumnos ? 'principal' : 'secundario'} onClick={() => setArmando(true)}>
            <ClipboardCheck aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {MIS_GRUPOS.armar}
          </Boton>
        ) : (
          <Boton key="mandar" variante={principal && !sinAlumnos ? 'principal' : 'secundario'} onClick={() => setMandando(true)}>
            <Send aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.mandarTarea}
          </Boton>
        ),
      )}
      {planCargado && grupo.estado === 'closed' && (
        <Boton variante="secundario" disabled={ocupado} onClick={() => void cambiarEstado('open')}>
          {particular ? T.reabrirParticular : v(T.reabrir)}
        </Boton>
      )}
      {/* AG: lo de uso poco frecuente va en «Más» para que Armar, Mandar tarea y Copiar link entren en 390 px. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Boton ref={masRef} variante="icono" aria-label={!planCargado ? T.sinModalidad.mas : particular ? T.masParticular : v(T.mas)} aria-disabled={ocupado || undefined} className="aria-disabled:opacity-60">
            <MoreHorizontal aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          </Boton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 rounded-lg border-borde-fuerte p-2">
          {/* O9: el informe para imprimir lleva el orden y el filtro de la planilla. */}
          <DropdownMenuItem asChild className={ITEM_DEL_MENU}>
            <Link href={`/teacher/grupos/${grupo.id}/imprimir${consultaDePlanilla ? `?${consultaDePlanilla}` : ''}`}>
              <Printer aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {INFORME_IMPRESO.boton}
            </Link>
          </DropdownMenuItem>
          {/* EQE6.3 · Sus tareas como las ve quien recién entra. */}
          {grupo.estado === 'open' && (
            <DropdownMenuItem asChild className={ITEM_DEL_MENU}>
              <Link href={`/aulas?curso=${grupo.id}`}>
                <Eye aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {CUENTA.verComoAlumno}
              </Link>
            </DropdownMenuItem>
          )}
          {planCargado && grupo.estado === 'open' && (
            <>
              <DropdownMenuItem className={ITEM_DEL_MENU} disabled={ocupado} onSelect={() => setRegenerando(true)}>
                <RefreshCw aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {T.regenerarCodigo}
              </DropdownMenuItem>
              <DropdownMenuItem className={ITEM_DEL_MENU} disabled={ocupado} onSelect={() => setCerrando(true)}>
                <Lock aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {particular ? MIS_GRUPOS.particular.cerrar : v(MIS_GRUPOS.cerrar)}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <TextoDeEspera.Provider value={particular ? CARGANDO.grupoParticular : v(CARGANDO.grupo)}>
    <TextoSinAlumnosDelReparto.Provider value={textoSinAlumnosDelReparto(particular, v)}>
    {/* EQE5.5: preguntas de la tarea y reportes, con la notación de la materia del grupo. */}
    <NotacionDeLaMateria materia={grupo.materia}>
    <div className="flex min-w-0 max-w-full flex-col gap-4 overflow-x-clip">
      {/* AG2: miga «Grupos > [Grupo]» (en particular, «Tu link para alumnos > [Grupo]»). */}
      <Migas
        migas={[
          {
            etiqueta: !planCargado ? MIGAS.sinModalidad : particular ? MIGAS.link : MIGAS.grupos,
            href: '/teacher?seccion=alumnos&vista=grupos',
          },
          { etiqueta: grupo.nombre, href: null },
        ]}
      />

      <header className="flex scroll-mt-24 flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-6">
        {/* Hasta saber la modalidad no se pinta ni el link de curso ni el del particular: sin parpadeo. */}
        {!planCargado && <div aria-hidden="true" className="min-h-11" />}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            {/* EQB24.1 · Con el panel primero, no se repite la materia si es el nombre del grupo. */}
            {!(quienHizoPrimero && grupo.materia === grupo.nombre) && <p className="nota text-texto-suave">{grupo.materia}</p>}
            <div className="flex items-center gap-1">
              <h1 className="titulo-l break-words text-texto">{grupo.nombre}</h1>
              <ComoFunciona guia="grupos-y-alumnos" soloIcono />
            </div>
            <p className="nota mt-1 text-texto-suave">
              {/* EQB28.2b · Sin recibir y sin nadie, el código tampoco sirve para entrar. */}
              {ofrecerElLink && `${T.codigo(grupo.codigo)}${error && !informe ? '' : ' · '}`}
              {/* EQB33.3 · Sin el informe todavía no se sabe cuántos son: no se dice «0». Si falló, no se dice nada. */}
              {informe ? T.alumnos(alumnos.length + invitados) : error ? null : T.alumnosSinDato}
              {/* AU6c · Si ninguno entró, la planilla ya dice «Todavía no entró ningún alumno»: no se repite al lado del total. */}
              {invitados > 0 && alumnos.length > 0 && ` (${CONTADORES.invitadosSinEntrar(invitados)})`}
            </p>
            {planCargado && grupo.estado === 'closed' && <p className="nota mt-1 font-semibold text-flojo">{particular ? T.cerradoParticular : v(T.cerrado)}</p>}
          </div>
          {!quienHizoPrimero && botonesDeLaCabecera}
        </div>

        {!quienHizoPrimero && !linkBajoLasPestanas && linkDelParticular}

        {quienHizoPrimero && (
          <>
            <div ref={setHueco} className="min-w-0" data-hueco-de-quien-hizo="" />
            {linkDelParticular}
            {botonesDeLaCabecera}
          </>
        )}

        {planCargado && !particular && ofrecerElLink && filaDelLink}
        {planCargado && !particular && sinLink && <AvisoSinLink cursoQueRecibe={sinLink} vocabulario={v} conInvitados={alumnos.length + invitados > 0} />}

        {/* LS118: el aviso (incluidos los errores, que siguen por `status`) entra en una región ya montada. */}
        <Anuncio texto={avisoVisible} />
        {avisoVisible && (
          <p className="cuerpo-s rounded-md border border-borde bg-superficie-suave p-3 text-texto" aria-hidden="true">
            {avisoVisible}
          </p>
        )}
        {planCargado && fila && <AvisoDeInvitados nuevos={fila.new_guests_today} tope={fila.guest_join_limit} particular={particular} vocabulario={v} />}
        {/* BS0b2: «{nombre} entró de nuevo: ¿es la misma persona?» (nada si no hay pares o falta la 075). */}
        <EntroDeNuevo classroomId={grupo.id} />
      </header>

      {/* M6: lo que reportaron los alumnos en las tareas de este grupo. */}
      {planCargado && <ReportesDelGrupo grupoId={grupo.id} particular={particular} vocabulario={v} />}

      {informe?.summary && (
        <Desplazable className="-mx-4 px-4 sm:mx-0 sm:px-0" etiqueta={particular ? T.resumen.regionAriaParticular : v(T.resumen.regionAria)}>
        <dl className={cn('flex gap-3 sm:grid', informe.summary.groupAverage === null ? 'sm:grid-cols-4' : 'sm:grid-cols-5')}>
          {([
            [String(informe.summary.studentCount + invitados), T.resumen.alumnos],
            // EQB24.1 · Sin nota todavía no hay tarjeta.
            ...(informe.summary.groupAverage === null ? [] : [[<NotaDeTareas key="nota" nota={informe.summary.groupAverage} faltan={pendientesDelInforme(informe.students, informe.assignments, particular)} />, particular ? T.resumen.promedioParticular : v(T.resumen.promedio)]]),
            [String(informe.summary.tareasEntregadas ?? 0), T.resumen.resueltos],
            [String(informe.summary.ejerciciosPractica ?? 0), T.resumen.practica],
            [String(informe.summary.inactiveCount), T.resumen.sinActividad],
          ] as [ReactNode, string][]).map(([valor, etiqueta]) => (
            <div
              key={etiqueta}
              className={cn(
                'min-w-28 shrink-0 rounded-lg border border-borde bg-superficie-tarjeta p-3 sm:min-w-0',
                etiqueta === T.resumen.sinActividad && informe.summary!.inactiveCount > 0 && 'border-flojo bg-flojo-fondo',
              )}
            >
              <dd className="titulo-m tabular-nums text-texto">{valor}</dd>
              {/* O17: sobre el fondo de "flojo" el gris suave no llega al contraste AA. */}
              <dt className={cn('nota', etiqueta === T.resumen.sinActividad && informe.summary!.inactiveCount > 0 ? 'text-texto' : 'text-texto-suave')}>
                {etiqueta}
              </dt>
            </div>
          ))}
        </dl>
        </Desplazable>
      )}

      <Desplazable className="-mx-4 border-b border-borde px-4 sm:mx-0 sm:px-0">
        <nav ref={pestanasRef} aria-label={!planCargado ? T.sinModalidad.pestanas : particular ? T.pestanas.etiquetaParticular : v(T.pestanas.etiqueta)} className="flex gap-1">
          {PESTANAS_DEL_GRUPO.filter((p) => p !== 'practica' || hayPractica).map((p) => (
            <Link
              key={p}
              href={rutaDePestana(grupo.id, p, new URLSearchParams(consulta?.toString() ?? ''))}
              scroll={false}
              data-recorrido={`grupo-${p}`}
              aria-current={mostrada === p ? 'page' : undefined}
              // CW5: contorno hacia adentro (el `overflow-x-auto` de `Desplazable` recorta el eje vertical); excepción a los +2 px de accesibilidad.md:30.
              className={cn(
                'cuerpo-s -mb-px flex min-h-11 shrink-0 items-center border-b-2 px-3 font-bold focus-visible:outline-offset-[-2px]',
                mostrada === p ? 'border-accion text-texto forced-colors:border-b-4 forced-colors:border-[Highlight]' : 'border-transparent text-texto-suave hover:text-texto forced-colors:border-[Canvas]',
              )}
            >
              {(p === 'diagnosticos' ? diagnosticos : informe) ? T.pestanas[p](cantidades[p]) : T.pestanasSinDato[p]}
            </Link>
          ))}
        </nav>
      </Desplazable>

      {linkBajoLasPestanas && linkDelParticular}

      {error && !informe ? (
        <div className="rounded-lg border border-borde bg-superficie-tarjeta">
          <CargaFallida que={!planCargado ? T.sinModalidad.queCargamos : particular ? T.queCargamosParticular : v(T.queCargamos)} detalle={error} onReintentar={leerInforme} />
        </div>
      ) : !informe ? (
        <div className="min-h-[24rem]" aria-busy="true">
          <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
            <Cargando /> {!planCargado ? T.sinModalidad.cargando : particular ? T.cargandoParticular : v(T.cargando)}
          </p>
        </div>
      ) : mostrada === 'alumnos' ? (
        <PlanillaDelGrupo
          grupoId={grupo.id}
          nombreDelGrupo={grupo.nombre}
          codigo={grupo.codigo}
          alumnos={alumnos}
          invitados={informe.invitados}
          tareas={informe.assignments}
          cerrado={grupo.estado === 'closed'}
          otrosGrupos={otros}
          alCambiar={releerTodo}
          particular={particular}
          vocabulario={v}
          permiteSueltos={planCargado ? plan?.sinPlan?.grupos.includes(grupo.id) || plan?.plan.permiteIndividual !== false : null}
          sinLink={!particular && Boolean(sinLink)}
        />
      ) : mostrada === 'tareas' ? (
        <TareasDelGrupo
          grupoId={grupo.id}
          codigo={grupo.codigo}
          materiaId={grupo.materiaId}
          particular={particular}
          vocabulario={v}
          hayAlumnos={alumnos.length + invitados > 0}
          tareas={informe.assignments}
          alCambiar={releerTodo}
          alMandarTarea={grupo.estado === 'open' ? () => setMandando(true) : undefined}
          cerrado={grupo.estado === 'closed'}
          mandarSecundario={sinAlumnos}
          huecoDeQuienHizo={quienHizoPrimero ? hueco : undefined}
        />
      ) : mostrada === 'practica' ? (
        temasDePractica.estado ? <TemasDePractica grupoId={grupo.id} lectura={temasDePractica} /> : cargandoLaPestana()
      ) : mostrada === 'temas' ? (
        <TemasDelGrupo
          temas={informe.topics}
          particular={particular}
          vocabulario={v}
          alMandarTarea={grupo.estado === 'open' ? () => setMandando(true) : undefined}
          cerrado={grupo.estado === 'closed'}
        />
      ) : (
        <DiagnosticosDelGrupo
          grupoId={grupo.id}
          particular={particular}
          vocabulario={v}
          diagnosticos={listaDeDiagnosticos}
          cargando={diagnosticos === null}
          alCambiar={() => void leerDiagnosticos()}
          alArmar={
            diagnosticos?.disponible && diagnosticos.grupo && grupo.estado === 'open'
              ? () => setArmando(true)
              : undefined
          }
          cerrado={grupo.estado === 'closed'}
        />
      )}

      <ConfirmarCerrarGrupo
        nombre={cerrando ? grupo.nombre : null}
        vocabulario={v}
        particular={particular}
        ocupado={ocupado}
        alCerrarFoco={devolverFoco}
        alCancelar={() => setCerrando(false)}
        alConfirmar={() => {
          setCerrando(false)
          void cambiarEstado('closed')
        }}
      />

      {/* AG8: opción secundaria, al pie. Sin la migración 055 no se dibuja. C561: en la pestaña «Práctica»; el grupo que no
          la tiene (sin temas para elegir) la conserva al pie de todas, o no habría dónde cambiarla. */}
      {planCargado && (mostrada === 'practica' || (temasDePractica.estado && !hayPractica)) && <PracticaDeInvitados grupoId={grupo.id} particular={particular} vocabulario={v} />}

      {diagnosticos?.grupo && armando && (
        <ArmarDiagnostico
          abierto={armando}
          onCambiar={(abre) => {
            setArmando(abre)
            if (!abre) releerTodo()
          }}
          destino={{ grupo: grupo.id }}
          materia={diagnosticos.grupo.materia}
          unidades={diagnosticos.grupo.unidades}
          temasDificiles={[]}
          alTerminar={leerDiagnosticos}
          particular={particular}
          vocabulario={v}
        />
      )}

      {mandarMontado && (
        <MandarTareaAlGrupo
          abierto={mandando}
          onCambiar={setMandando}
          grupoId={grupo.id}
          materiaId={grupo.materiaId}
          alMandar={releerTodo}
        />
      )}

      <Dialog open={regenerando} onOpenChange={setRegenerando}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[440px]" onCloseAutoFocus={devolverFoco}>
          <DialogTitle className="text-texto">{particular ? T.regenerarDialogo.tituloParticular : v(T.regenerarDialogo.titulo)}</DialogTitle>
          <DialogDescription className="text-texto-suave">{particular ? T.regenerarDialogo.detalleParticular : v(T.regenerarDialogo.detalle)}</DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" onClick={() => setRegenerando(false)}>
              {T.regenerarDialogo.cancelar}
            </Boton>
            <Boton disabled={ocupado} onClick={() => void regenerarCodigo()}>
              {ocupado ? <Cargando /> : null}
              {T.regenerarDialogo.confirmar}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
    </div>
    </NotacionDeLaMateria>
    </TextoSinAlumnosDelReparto.Provider>
    </TextoDeEspera.Provider>
  )
}
