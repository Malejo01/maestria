'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { CargaFallida } from '@/components/carga-fallida'
import { RepasarHoy } from '@/components/alumno/repasar-hoy'
import { TarjetaDeMateria } from '@/components/autodidacta/tarjeta-de-materia'
import { type DatosDeLaTarjeta } from '@/lib/autodidacta-lista'
import { LoLeido } from '@/components/autodidacta/lo-leido'
import { ArchivoDelPrograma } from '@/components/autodidacta/archivo-del-programa'
import { cuenta, elegido, esNombreGenericoDePrograma, primeraQueFalta, seleccionInicial, type Seleccion } from '@/lib/temario-elegido'
import { LARGO_MAXIMO_DE_TEMAS_ESCRITOS, TOPES_DEL_TEMARIO_ESCRITO, temarioEscrito, type TopeSuperado } from '@/lib/temario-escrito'
import { pedirJson } from '@/lib/pedir-json'
import { fechaDeExamenValida, limitesDeLaFechaDeExamen, nombrePropuestoDeMateria } from '@/lib/autodidacta'
import type { Question } from '@/lib/types'
import type { EstadoAutodidacta } from '@/lib/autodidacta-server'
import type { ResumenDeMateria, ResumenDeMaterias } from '@/lib/resumen-de-materias-server'
import { AUTODIDACTA as T } from '@/lib/textos'
import { textoDelError } from '@/lib/mensaje-de-error'
import { almacenLocal, almacenSesion, recordarCodigo } from '@/lib/codigo-del-link'
import { ENLACE_PARA_ESCRIBIR_EL_CODIGO } from '@/lib/contexto-alumno'
import { PracticarSinPrograma } from '@/components/autodidacta/practicar-sin-programa'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { useAlVolverDelCache } from '@/hooks/use-al-volver-del-cache'
import { useEnvioUnico } from '@/hooks/use-envio-unico'
import { useViewerId } from '@/hooks/use-viewer-id'
import { almacenDelNavegador } from '@/lib/borrador-cuestionario'
import { empezadoDeLaMateria, type EmpezadoDeLaMateria } from '@/lib/empezado-de-la-materia'
import { TOPE_DE_MATERIAS } from '@/lib/tope-de-materias'

const sinSuscripcion = () => () => {}

/** CH7b: lo que el servidor ya leyó. Sin `estado` la pantalla pide todo desde el navegador; sin `resumen`, pide solo el resumen. */
export interface AutodidactaInicial {
  estado?: EstadoAutodidacta
  resumen?: ResumenDeMateria[]
  /** CI5: lo que toca repasar hoy, leído en el servidor: «Repasar hoy» nace dibujada y no empuja la lista. Sin esto la tarjeta lo pide sola. */
  repaso?: Question[]
  /** CQ2 · Cuántas materias lleva contra el tope de 5, ya resuelto en el servidor. Sin esto se deja agregar (el servidor valida igual). */
  puedeAgregar?: boolean
}

const CAMPO = 'h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto'

/**
 * Ronda T · E1 — "Me preparo solo para un examen". BO2: se entra sin declarar la edad
 * (la declaración de mayor de 18 se pide al pagar el pase). Muestra sus
 * materias personales y una nueva: sube el programa (se lee con la misma lectura del alumno, y el área
 * se detecta igual, A2), pone la fecha del examen, y se crea la materia.
 */
export function AutodidactaCliente({ inicial }: { inicial?: AutodidactaInicial }) {
  const { data: session } = useSession()
  const [estado, setEstado] = useState<EstadoAutodidacta | null>(inicial?.estado ?? null)
  // BX5: cómo va cada materia; CD3: y qué toca hoy (línea de hoy, última práctica). Si no llega, la lista queda como antes.
  const [resumen, setResumen] = useState<Map<number, DatosDeLaTarjeta>>(() => new Map((inicial?.resumen ?? []).map((m) => [m.id, m])))
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)
  const [aprobada, setAprobada] = useState(false)
  // CP1: lo empezado en este dispositivo, leído una vez al saber quién mira. Un docente en vista previa no lo ve. Antes de saberlo, la lista queda como hoy.
  const viewerId = useViewerId()
  // Solo el alumno con sesión (la misma guarda de «Repasar hoy») y recién montado: el HTML del servidor y el primer render del cliente coinciden.
  const esAlumno = !!session?.user && session.user.role !== 'DOCENTE'
  // false en el servidor y en la hidratación, true después: lo guardado en el navegador se lee recién entonces.
  const montado = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  const empezados = useMemo(() => {
    const mapa = new Map<number, EmpezadoDeLaMateria>()
    if (!montado || !viewerId || !esAlumno || !estado) return mapa
    const almacen = almacenDelNavegador()
    const ahora = new Date()
    for (const m of estado.materias) {
      const e = empezadoDeLaMateria(almacen, viewerId, m.id, ahora)
      if (e) mapa.set(m.id, e)
    }
    return mapa
  }, [montado, viewerId, esAlumno, estado])

  // BK3: tras «Aprobé» se llega con ?aprobada=1; se muestra la felicitación y se limpia la URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('aprobada') === '1') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- la URL solo se lee en el cliente, después de hidratar
      setAprobada(true)
      params.delete('aprobada')
      const resto = params.toString()
      window.history.replaceState(null, '', window.location.pathname + (resto ? `?${resto}` : ''))
    }
  }, [])

  // BI4: el código del link de /preparar queda en esta pestaña hasta que se vea el pase de la materia.
  useEffect(() => {
    recordarCodigo(almacenSesion(), almacenLocal(), new URLSearchParams(window.location.search).get('codigo'))
  }, [])

  useEffect(() => {
    // CH7b: con la lectura del servidor no se vuelve a pedir lo que ya llegó; después de una acción (vuelta > 0) sí.
    if (inicial?.estado && vuelta === 0) return
    let vigente = true
    void pedirJson<EstadoAutodidacta>('/api/autodidacta').then((res) => {
      if (!vigente) return
      if ('error' in res) setError(res.error)
      else setEstado(res.data)
    })
    return () => {
      vigente = false
    }
  }, [vuelta, inicial])

  useEffect(() => {
    if (inicial?.resumen && vuelta === 0) return
    let vigente = true
    void pedirJson<ResumenDeMaterias>('/api/student/materias-progreso?detalle=0&cupo=1').then((res) => {
      if (!vigente || 'error' in res || !Array.isArray(res.data?.materias)) return
      setResumen(new Map(res.data.materias.map((m) => [m.id, m])))
    })
    return () => {
      vigente = false
    }
  }, [vuelta, inicial])

  // L70-4: se dice que no cargó y se puede reintentar. El h1 queda para el lector de pantalla (CargaFallida no trae uno).
  if (error)
    return (
      <>
        <h1 className="sr-only">{T.titulo}</h1>
        <CargaFallida
          delAlumno
          que={T.queCargamosLaLista}
          detalle={error}
          onReintentar={() => {
            setError(null)
            setVuelta((n) => n + 1)
          }}
        />
      </>
    )
  if (!estado)
    return (
      <p role="status" className="cuerpo-s flex items-center gap-2 text-texto-suave">
        <Cargando /> {T.armandoTuEspacio}
      </p>
    )

  const cantidadTotal = estado.materias.length + (estado.archivadas?.length ?? 0)
  const sinNinguna = estado.disponible && estado.materias.length === 0 && !(estado.archivadas?.length > 0)
  // BK7: el alumno sin grupo ya no pasa por «Mis tareas»; el camino al código de su profe queda acá, chico. Un docente en vista previa no lo ve.
  const accesoConCodigo = session?.user?.role !== 'DOCENTE' && (
    <p className="nota">
      <Link href={ENLACE_PARA_ESCRIBIR_EL_CODIGO} className="inline-flex min-h-11 items-center text-accion underline underline-offset-2 hover:text-accion-hover">
        {T.tengoCodigo}
      </Link>
    </p>
  )
  return (
    // BK5c: padding de abajo para que «Crear mi materia» no quede tapado por la barra de navegación.
    <div className="mx-auto max-w-xl space-y-6 pb-28 pt-6 sm:pb-6">
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        {/* C695: con materias se invita a seguir; la frase de subir va en «Agregar otra materia». C478: con el tope lleno no se pide subir otro. */}
        {estado.materias.length > 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.entradaConMaterias}</p>
        ) : (
          (sinNinguna || inicial?.puedeAgregar !== false) && <p className="cuerpo-s text-texto-suave">{T.entradaDetalle}</p>
        )}
      </header>
      {aprobada && (
        <p role="status" className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-3 text-texto">
          {T.comoTeFue.felicitacion}
        </p>
      )}
      {!estado.disponible ? (
        <p className="cuerpo-s text-texto-suave">{T.noSePudo}</p>
      ) : (
        <>
          {/* BY3: el aviso del repaso (campanita) lleva a /aulas, que para quien solo tiene materias redirige acá: el repaso tiene que estar acá. Solo cuentas: ni invitados ni docentes en vista previa. La tarjeta se oculta sola sin preguntas. */}
          {session?.user && session.user.role !== 'DOCENTE' && <RepasarHoy inicial={inicial?.repaso} />}

          {/* L6 · Sin ninguna materia no hay lista: el vacío es el formulario (un solo camino, no dos pidiendo lo mismo). */}
          {!sinNinguna && (
            <section className="space-y-3" aria-labelledby="mis-materias">
              <h2 id="mis-materias" className="titulo-m text-texto">
                {T.misMaterias}
              </h2>
              {/* CQ7c · Desde la 4.ª, cuántas lleva contra el tope; las archivadas cuentan. */}
              {cantidadTotal >= TOPE_DE_MATERIAS - 1 && (
                <p className="cuerpo-s text-texto-suave" data-contador-de-materias="">
                  {T.contadorDeMaterias(cantidadTotal)}
                </p>
              )}
              {estado.materias.length === 0 ? (
                // BK5c: ya aprobó todas: no se dice «todavía no subiste ninguna».
                <p className="cuerpo-s text-texto-suave">{T.aprobadasMasAbajo}</p>
              ) : (
                <ul role="list" className="space-y-2">
                  {estado.materias.map((m) => (
                    <li key={m.id}>
                      <TarjetaDeMateria materia={m} datos={resumen.get(m.id)} empezado={empezados.get(m.id) ?? null} esAlumno={esAlumno} />
                    </li>
                  ))}
                </ul>
              )}
              {accesoConCodigo}
            </section>
          )}
          <NuevaMateria vacia={sinNinguna} puedeAgregar={inicial?.puedeAgregar !== false} conDetalle={estado.materias.length > 0} />
          {/* C463: en la lista vacía el código va después del formulario, no entre el título y él. */}
          {sinNinguna && accesoConCodigo}
          {estado.archivadas?.length > 0 && <Archivadas materias={estado.archivadas} alCambiar={() => setVuelta((n) => n + 1)} />}
          {/* C687: con materias, la barra ya no lleva a /practicar. */}
          {session?.user && cantidadTotal > 0 && <PracticarSinPrograma />}
        </>
      )}
    </div>
  )
}

/** BK3 · Las materias aprobadas: fuera de la lista principal, con el camino de vuelta. */
function Archivadas({ materias, alCambiar }: { materias: { id: number; nombre: string }[]; alCambiar: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const { enviar, ocupado } = useEnvioUnico()
  function volver(id: number) {
    // LS454: un solo PATCH a la vez, aunque el segundo clic llegue antes de que el botón se apague.
    return enviar(async () => {
      setError(null)
      const res = await pedirJson(`/api/autodidacta/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archivar: false }),
      })
      if ('error' in res) setError(T.archivadas.noSePudo)
      else alCambiar()
    })
  }
  return (
    <section className="space-y-2" aria-labelledby="archivadas" data-archivadas>
      <h2 id="archivadas" className="titulo-m text-texto">
        {T.archivadas.titulo}
      </h2>
      <p className="cuerpo-s text-texto-suave">{T.archivadas.detalle}</p>
      <ul role="list" className="space-y-2">
        {materias.map((m) => (
          <li key={m.id} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-3">
            <span className="cuerpo-s min-w-0 break-words text-texto">{m.nombre}</span>
            <Boton variante="secundario" onClick={() => void volver(m.id)} disabled={ocupado} aria-busy={ocupado}>
              {T.archivadas.volverALaLista}
            </Boton>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="cuerpo-s text-flojo">
          {error}
        </p>
      )}
    </section>
  )
}

interface Leido {
  units: { name: string; topics: { name: string }[] }[]
  area?: string
  areaConfianza?: number
  /** CG2: cómo se leyó; con 'heuristic' se avisa que puede haber renglones que no son temas. */
  extractionMethod?: 'ai' | 'heuristic' | 'manual'
  /** Si la lectura trae un título o nombre de materia (hoy la ruta no lo manda). */
  titulo?: string
  materia?: string
}

/** L6 · `vacia`: sin materias, el formulario es el estado vacío y lleva su título («Contanos qué rendís») y el para qué. */
function NuevaMateria({ vacia = false, puedeAgregar = true, conDetalle = false }: { vacia?: boolean; puedeAgregar?: boolean; conDetalle?: boolean }) {
  // CD3: con al menos una materia, el formulario se pliega a un botón: la lista es lo primero que se ve.
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState('')
  const [leido, setLeido] = useState<Leido | null>(null)
  const [seleccion, setSeleccion] = useState<Seleccion | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [creando, setCreando] = useState(false)
  // LS412 · Crear con el nombre vacío ya no es un clic que no hace nada: lo dice junto al campo y le da el foco.
  const [errorDeNombre, setErrorDeNombre] = useState('')
  const campoNombre = useRef<HTMLInputElement>(null)
  const idNombre = useId()
  const yaCreo = useRef(false)
  // LS377 · Con «atrás» desde la materia recién creada el navegador puede devolver este formulario tal como quedó (lleno y con «creando»):
  // se recarga para que muestre la lista al día y un formulario vacío, no uno listo para crear la misma materia otra vez.
  useAlVolverDelCache(() => {
    if (yaCreo.current) window.location.reload()
  })
  // CN1: sin el archivo, la alumna escribe los temas; se leen acá mismo (sin IA ni red).
  const [escribiendo, setEscribiendo] = useState(false)
  const [textoDeTemas, setTextoDeTemas] = useState('')
  const [errorDeTemas, setErrorDeTemas] = useState('')
  const [recortadoPor, setRecortadoPor] = useState<TopeSuperado[]>([])
  const [descartados, setDescartados] = useState(0)
  // Región viva siempre montada: dice que el texto cambió o que se usó el archivo.
  const [avisoDeTemas, setAvisoDeTemas] = useState('')
  const [vueltaDelArchivo, setVueltaDelArchivo] = useState(0)
  const campoTemas = useRef<HTMLTextAreaElement>(null)
  const idTemas = useId()
  const [error, setError] = useState<string | null>(null)
  // ux67: el aviso de la lectura va junto a «Elegir el programa»; abajo de «Crear» a 390 queda fuera de la pantalla.
  const [errorDeLectura, setErrorDeLectura] = useState<string | null>(null)
  // LS270b: el error de la fecha va junto al campo, con foco (patrón de LS154), no perdido abajo del formulario.
  const [errorDeFecha, setErrorDeFecha] = useState('')
  const campoFecha = useRef<HTMLInputElement>(null)
  const idFecha = useId()
  const idErrorFecha = `${idFecha}-error`
  const [limites] = useState(() => limitesDeLaFechaDeExamen())

  function avisarFecha(texto: string) {
    setErrorDeFecha(texto)
    campoFecha.current?.focus()
  }

  async function leer(archivo: File) {
    setLeyendo(true)
    setError(null)
    setErrorDeLectura(null)
    const datos = new FormData()
    datos.append('file', archivo)
    try {
      const res = await fetch('/api/curriculum/parse-program', { method: 'POST', body: datos })
      const cuerpo = (await res.json().catch(() => null)) as (Leido & { error?: string }) | null
      if (!res.ok || !cuerpo?.units?.length) throw new Error(cuerpo?.error || T.noSePudoLeer)
      setLeido(cuerpo)
      setSeleccion(seleccionInicial(cuerpo.units))
      // CN1: elegir un archivo reemplaza lo escrito: el campo se esconde y se avisa.
      setAvisoDeTemas(textoDeTemas.trim() ? T.escribirTemas.usamosElArchivo : '')
      setEscribiendo(false)
      setTextoDeTemas('')
      setErrorDeTemas('')
      setRecortadoPor([])
      setDescartados(0)
      // CG7b: un archivo que se llama «programa…» no dice de qué materia es: el campo queda vacío, con un ejemplo.
      const titulo = (cuerpo.titulo ?? cuerpo.materia ?? '').trim()
      setNombre((previo) => previo || (!titulo && esNombreGenericoDePrograma(archivo.name) ? '' : nombrePropuestoDeMateria(archivo.name, titulo)))
    } catch (e) {
      setErrorDeLectura(textoDelError(e, T.noSePudoLeer))
    } finally {
      setLeyendo(false)
    }
  }

  /** L18-b · `alSalir`: la lectura que se dispara al salir del campo no le roba el foco a donde la persona ya fue. */
  function usarTemas(alSalir = false) {
    const { unidades, recortadoPor: pasados, descartados: sobran, todoEnUnRenglon, unSoloTemaLargo, soloUnidades } = temarioEscrito(textoDeTemas)
    setAvisoDeTemas('')
    if (unidades.length === 0) {
      // Sin temas válidos no queda una lectura vieja: lo escrito antes ya no vale.
      if (leido?.extractionMethod === 'manual') {
        setLeido(null)
        setSeleccion(null)
      }
      setRecortadoPor([])
      setDescartados(0)
      setErrorDeTemas(
        todoEnUnRenglon
          ? T.escribirTemas.todoEnUnRenglon
          : soloUnidades
            ? T.escribirTemas.sinTemasEnUnidades
            : textoDeTemas.trim()
              ? T.escribirTemas.sinTemasConLetras
              : T.escribirTemas.sinTemas,
      )
      if (!alSalir) campoTemas.current?.focus()
      return
    }
    setErrorDeTemas('')
    setError(null)
    setErrorDeLectura(null)
    setRecortadoPor(pasados)
    setDescartados(sobran)
    if (unSoloTemaLargo) setAvisoDeTemas(T.escribirTemas.unSoloTema)
    const escrito: Leido = { units: unidades, extractionMethod: 'manual' }
    // Escribir reemplaza lo leído: el selector de archivo vuelve a «Todavía no elegiste ningún archivo».
    setLeido(escrito)
    setSeleccion(seleccionInicial(escrito.units))
    // Al salir del campo no: el blur llega con el `mousedown` en «Elegir archivo» y remontar el selector se comería el click.
    if (!alSalir) setVueltaDelArchivo((v) => v + 1)
  }

  /** L18-b · Los temas escritos se leen solos al salir del campo. */
  function alSalirDeLosTemas(campo: HTMLTextAreaElement) {
    // Cambiar de pestaña o de aplicación (para copiar más temas) no es salir del campo: sigue siendo el elemento activo.
    // Con una lectura en pantalla (de un archivo o de este texto) no se lee: se pisaría, con lo que desmarcó.
    if (document.activeElement === campo || !textoDeTemas.trim() || leido) return
    usarTemas(true)
  }

  async function crear(e: FormEvent) {
    e.preventDefault()
    if (!leido || !seleccion || !fecha) return
    const marcado = elegido(leido.units, seleccion)
    if (marcado.length === 0) return
    if (!nombre.trim()) {
      setErrorDeNombre(T.faltaNombre)
      campoNombre.current?.focus()
      return
    }
    // La misma regla que el servidor: un valor escrito a mano fuera del rango no viaja.
    if (!fechaDeExamenValida(fecha, new Date())) return avisarFecha(T.fechaInvalida)
    setCreando(true)
    setError(null)
    setErrorDeFecha('')
    const res = await pedirJson<{ id: number }>('/api/autodidacta/materias', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: nombre.trim(), fechaExamen: fecha, unidades: marcado, area: leido.area, areaConfianza: leido.areaConfianza }),
    })
    if ('error' in res) {
      setCreando(false)
      // El servidor rechazó la fecha (por ejemplo, el reloj del aparato estaba mal): se dice junto al campo.
      if (res.error === T.fechaInvalida) return avisarFecha(T.fechaInvalida)
      setError(errorParaMostrar(res))
      return
    }
    yaCreo.current = true
    // Recarga completa a propósito: la pantalla de la materia recién creada tiene que leerla fresca del servidor.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa a propósito: la pantalla siguiente se arma en el servidor y tiene que leerse fresca
    window.location.assign(`/autodidacta/${res.data.id}`)
  }

  // CD3: al abrir, el botón se desmonta: el foco pasa al campo del nombre (si no, quedaría en el body).
  useEffect(() => {
    if (abierto) campoNombre.current?.focus()
  }, [abierto])
  useEffect(() => {
    if (escribiendo) campoTemas.current?.focus()
  }, [escribiendo])
  const temas = leido?.units.reduce((s, u) => s + u.topics.length, 0) ?? 0
  const sinTemas = !!leido && !!seleccion && cuenta(leido.units, seleccion).temas === 0
  // CG7b: una sola explicación, la primera que falta (programa, temas, fecha).
  const falta = primeraQueFalta({ leido: !!leido, sinTemas, conFecha: !!fecha })
  // CQ2 · Con el tope lleno, el enlace se cambia por el texto, en un bloque de la misma altura (sin salto).
  // L63-3: sin materias, un solo principal y es el próximo paso (elegir el programa, usar los temas escritos o crear).
  const primerPaso = vacia && !leido
  if (!vacia && !abierto && !puedeAgregar)
    return (
      <p role="note" className="cuerpo-s flex min-h-11 items-center text-texto-suave" data-tope-de-materias="">
        {T.topeDeMaterias}
      </p>
    )
  if (!vacia && !abierto)
    return (
      <Boton variante="secundario" ancho className="sm:w-auto" aria-expanded={false} onClick={() => setAbierto(true)} data-agregar-otra="">
        {T.lista.agregarOtra}
      </Boton>
    )
  return (
    <form onSubmit={crear} noValidate className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" aria-labelledby="nueva-materia">
      <h2 id="nueva-materia" className="titulo-m text-texto">
        {vacia ? T.ninguna : T.nueva}
      </h2>
      {conDetalle && <p className="cuerpo-s text-texto-suave">{T.entradaDetalle}</p>}
      <div className="space-y-1">
        <span id="programa-titulo" className="cuerpo-s block font-semibold text-texto">
          {T.programa}
        </span>
        <ArchivoDelPrograma key={vueltaDelArchivo} onElegido={leer} onAviso={setErrorDeLectura} describedBy="programa-titulo" deshabilitado={leyendo || creando} principal={primerPaso && !escribiendo} />
        {errorDeLectura && (
          <p role="alert" className="cuerpo-s text-flojo">
            {errorDeLectura}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Boton type="button" variante="secundario" aria-expanded={escribiendo} aria-controls={`${idTemas}-zona`} disabled={leyendo || creando} onClick={() => {
            if (!escribiendo) setAvisoDeTemas('')
            setEscribiendo((v) => !v)
          }}>
          {T.escribirTemas.boton}
        </Boton>
        <p role="status" className="nota text-texto-suave empty:sr-only">
          {avisoDeTemas}
        </p>
        {escribiendo && (
          <div id={`${idTemas}-zona`} className="space-y-2">
            <label htmlFor={idTemas} className="cuerpo-s block font-semibold text-texto">
              {T.escribirTemas.etiqueta}
            </label>
            <p id={`${idTemas}-ayuda`} className="nota text-texto-suave">
              {T.escribirTemas.ayuda}
            </p>
            <textarea
              ref={campoTemas}
              id={idTemas}
              autoComplete="off"
              rows={7}
              className="cuerpo-s w-full rounded-md border border-borde-control bg-superficie-tarjeta p-3 text-texto"
              value={textoDeTemas}
              maxLength={LARGO_MAXIMO_DE_TEMAS_ESCRITOS}
              disabled={leyendo}
              aria-required="true"
              placeholder={T.escribirTemas.ejemplo}
              onChange={(e) => {
                setTextoDeTemas(e.target.value)
                setErrorDeTemas('')
                // La revisión que venía de este texto ya no lo refleja: se invalida hasta volver a tocar «Usar estos temas».
                if (leido?.extractionMethod === 'manual') {
                  setLeido(null)
                  setSeleccion(null)
                  setRecortadoPor([])
                  setDescartados(0)
                  setAvisoDeTemas(T.escribirTemas.cambiaste)
                }
              }}
              onBlur={(e) => alSalirDeLosTemas(e.currentTarget)}
              {...propsDeError(idTemas, errorDeTemas, `${idTemas}-ayuda`)}
            />
            {errorDeTemas && (
              <p id={idDelError(idTemas)} role="alert" className="nota text-flojo">
                {errorDeTemas}
              </p>
            )}
            <Boton type="button" variante={primerPaso ? 'principal' : 'secundario'} disabled={creando || leyendo} onClick={() => usarTemas()}>
              {T.escribirTemas.usar}
            </Boton>
          </div>
        )}
      </div>
      {/* L70-3: la región está siempre montada; si apareciera junto con su texto, no se anunciaría. */}
      <div role="status" className="empty:sr-only" data-estado-de-lectura="">
        {leyendo && (
          <p className="cuerpo-s flex items-center gap-2 text-texto-suave">
            <Cargando /> {T.leyendo}
          </p>
        )}
        {leido && (
          <p className="nota text-logrado">{leido.extractionMethod === 'manual' ? T.escribirTemas.anotamos(leido.units.length, temas) : T.temasLeidos(leido.units.length, temas)}</p>
        )}
      </div>
      {leido?.extractionMethod === 'manual' && recortadoPor.length > 0 && (
        <p role="note" className="nota text-texto-suave">
          {T.escribirTemas.recortado(Object.fromEntries(recortadoPor.map((t) => [t, TOPES_DEL_TEMARIO_ESCRITO[t]])))}
        </p>
      )}
      {leido?.extractionMethod === 'manual' && descartados > 0 && (
        <p role="note" className="nota text-texto-suave">
          {T.escribirTemas.descartados(descartados)}
        </p>
      )}
      {leido && seleccion && <LoLeido key={`${vueltaDelArchivo}-${leido.units.length}-${leido.extractionMethod ?? ''}`} unidades={leido.units} seleccion={seleccion} alCambiar={setSeleccion} simple={leido.extractionMethod === 'heuristic'} />}
      <label className="block space-y-1">
        <span className="cuerpo-s font-semibold text-texto">{T.nombre}</span>
        <input autoComplete="off"
          ref={campoNombre}
          id={idNombre}
          className={CAMPO}
          value={nombre}
          placeholder={T.nombreEjemplo}
          maxLength={120}
          onChange={(e) => {
            setNombre(e.target.value)
            setErrorDeNombre('')
          }}
          required
          aria-required="true"
          {...propsDeError(idNombre, errorDeNombre)}
        />
      </label>
      {errorDeNombre && (
        <p id={idDelError(idNombre)} role="alert" className="nota text-flojo">
          {errorDeNombre}
        </p>
      )}
      <div className="space-y-1">
        <label htmlFor={idFecha} className="cuerpo-s block font-semibold text-texto">
          {T.fechaExamen}
        </label>
        <input
          ref={campoFecha}
          id={idFecha}
          type="date"
          className={CAMPO}
          value={fecha}
          min={limites.min}
          max={limites.max}
          onChange={(e) => {
            setFecha(e.target.value)
            setErrorDeFecha('')
          }}
          required
          aria-invalid={errorDeFecha ? true : undefined}
          aria-describedby={errorDeFecha ? idErrorFecha : undefined}
        />
        {/* Como los errores de campo de LS154: aparece con el foco ya puesto en el campo, que lo lee por aria-describedby. */}
        {errorDeFecha && (
          <p id={idErrorFecha} role="alert" className="nota text-flojo">
            {errorDeFecha}
          </p>
        )}
      </div>
      {/* BX4: con el botón deshabilitado, qué falta (también para quien lee con lector de pantalla). */}
      {falta === 'programa' || falta === 'fecha' ? (
        !creando && (
          <p id="crear-materia-falta" className="nota text-texto-suave">
            {falta === 'programa' && escribiendo && textoDeTemas.trim() && !errorDeTemas ? T.escribirTemas.tocaUsar : T.faltaParaCrear(falta === 'programa', !fecha)}
          </p>
        )
      ) : null}
      {falta === 'temas' && (
        <p id="crear-materia-sin-temas" className="nota text-flojo">
          {T.loLeido.sinTemas}
        </p>
      )}
      <Boton
        type="submit"
        variante={primerPaso ? 'secundario' : 'principal'}
        disabled={!leido || !fecha || creando || sinTemas}
        aria-describedby={falta === 'temas' ? 'crear-materia-sin-temas' : (falta === 'programa' || falta === 'fecha') && !creando ? 'crear-materia-falta' : undefined}
      >
        {creando ? T.creando : T.crear}
      </Boton>
      {error && (
        <p role="alert" className="cuerpo-s text-flojo">
          {error}
        </p>
      )}
    </form>
  )
}
