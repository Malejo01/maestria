'use client'

import { MandarElLinkDelCurso, useEsGrupoDelCurso, useGruposDelCurso } from '@/components/docente/grupo-del-curso'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, Copy } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { AGREGAR_ALUMNO as T, FICHA_PREPARACION, ONBOARDING_DOCENTE } from '@/lib/textos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { SubirPrograma, precargarSubirPrograma, useSubirPrograma } from '@/components/docente/subir-programa-diferido'
import type { PlanVencido } from '@/components/docente/use-plan-vencido'
import { PantallaDeLimite } from '@/components/docente/pantalla-de-limite'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import { etiquetaDeMateria } from '@/lib/etiqueta-materia'
import { GRADOS_POR_NIVEL } from '@/lib/grado'
import { NIVELES_DE_MATERIA } from '@/lib/materia-pendiente'
import {
  LARGO_MAXIMO_OTRO,
  PREPARACIONES,
  diasHasta,
  PREPARACION_VACIA,
  type Preparacion,
  type TipoDePreparacion,
} from '@/lib/preparacion'
import {
  etiquetaDeGrado,
  materiaInicial,
  ordenarMaterias,
  revisarCurso,
  validarAlta,
  type CampoDelAlta,
  type CursoAbierto,
  type EleccionDeMateria,
  type MateriaDelDocente,
} from '@/lib/agregar-alumno'
import type { Nivel } from '@/lib/types'
import { textoDelError } from '@/lib/mensaje-de-error'
import { ErrorDeCampo } from '@/components/docente/error-de-campo'

const L = ONBOARDING_DOCENTE.link
const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre.trim()
const CAMPO =
  'h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave'
const ETIQUETA = 'nota mb-2 block font-semibold text-texto-suave'
const SIN_CURSOS: CursoAbierto[] = []

/**
 * Agregar a un alumno: alcanza con su nombre y la materia. Qué prepara y para
 * cuándo van plegados en «Más datos (opcional)»; nivel y año sólo se piden para
 * una materia nueva (con una existente salen de ella).
 *
 * El docente NO crea un grupo. Elige la materia (o «Otra materia», que la deja
 * creada sin programa) y el grupo aparece detrás (POST /api/teacher/alumnos lo
 * crea si hace falta). Al terminar ve el link para pasarle; el alumno queda en
 * el listado como "Todavía no entró" hasta que lo usa.
 *
 * Con más de una materia no hay nada preseleccionado. Sin la 051 (`hayLa051`),
 * no hay «Otra materia» ni «Qué prepara».
 */
export function AgregarAlumno({
  abierto,
  onCambiar,
  materias,
  alAgregar,
  alCerrarFoco,
  hayLa051 = false,
  cursos = SIN_CURSOS,
  vencido = null,
}: {
  abierto: boolean
  onCambiar: (abierto: boolean) => void
  /** Con nivel y año: si dos se llaman igual, el selector los distingue (H6). */
  materias: { id: number; nombre: string; nivel?: string | null; grado?: string | null }[]
  /** Se llama cuando el alumno quedó agregado, para releer el listado. */
  alAgregar: () => void
  /** C554 · A dónde va el foco al cerrar: el diálogo se abre controlado (a veces por la URL) y Radix lo dejaría en `body`. */
  alCerrarFoco?: (evento: Event) => void
  /** La válvula de la 051: sin ella no hay «Otra materia» ni «Qué prepara». */
  hayLa051?: boolean
  /** EQB28.1: los cursos abiertos (vacío para la particular). Con dos o más en la materia elegida, hay que elegir uno. */
  cursos?: CursoAbierto[]
  /** L52 (C624): el plan vencido, si lo está. Lo lee quien abre el diálogo. */
  vencido?: PlanVencido | null
}) {
  const id = useId()
  const lista: MateriaDelDocente[] = useMemo(
    () =>
      materias.map((m) => ({
        id: m.id,
        nombre: m.nombre,
        nivel: (NIVELES_DE_MATERIA as readonly string[]).includes(m.nivel ?? '') ? (m.nivel as Nivel) : null,
        grado: m.grado ?? null,
      })),
    [materias],
  )
  const [nombre, setNombre] = useState('')
  const [nivel, setNivel] = useState<Nivel | null>(null)
  const [grado, setGrado] = useState<string | null>(null)
  // 'nueva', el id de una materia, o null (nada elegido). undefined: todavía no
  // tocó nada, y vale la preselección de abrir (una sola materia, o ninguna con la 051).
  const [eleccion, setEleccion] = useState<'nueva' | number | null | undefined>(undefined)
  const reducirMovimiento = useReducedMotion()
  const [nombreNueva, setNombreNueva] = useState('')
  const [cursoElegido, setCursoElegido] = useState<number | null>(null)
  const [masDatos, setMasDatos] = useState(false)
  const [preparacion, setPreparacion] = useState<Preparacion>(PREPARACION_VACIA)
  const [errores, setErrores] = useState<Partial<Record<CampoDelAlta, string>>>({})
  const fechaPasada = Boolean(preparacion.fecha) && diasHasta(preparacion.fecha as string) < 0 && !errores.fecha
  // LS2: lo opcional va plegado; si un error cae ahí adentro, se abre solo.
  const masDatosAbierto = masDatos || Boolean(errores.preparacion || errores.fecha)
  // Plegado también se envía lo cargado: el botón avisa cuántos datos hay.
  const completados = (preparacion.tipo ? 1 : 0) + (preparacion.fecha ? 1 : 0)
  // EQD5.1 · Ya hay uno con ese nombre en el curso: la respuesta vale mientras no cambie lo que se manda.
  const [repetido, setRepetido] = useState<{ para: string; codigo: string; vistos: number[]; materiaNueva: { id: number; nombre: string } | null } | null>(null)
  const loQueSeManda = JSON.stringify([nombre.trim(), eleccion ?? null, nombreNueva.trim(), cursoElegido])
  const preguntaRepetido = repetido?.para === loQueSeManda ? repetido : null
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState<{
    nombre: string
    codigo: string
    /** AE3: «Otra materia» — la materia quedó creada sin programa. */
    materiaNueva: { id: number; nombre: string } | null
  } | null>(null)
  // AE3: subir el programa vive fuera del diálogo: el diálogo se cierra y el armado de temario se abre.
  const subirPrograma = useSubirPrograma()
  const [copiado, setCopiado] = useState<'no' | 'si' | 'fallo'>('no')
  // G3: el alta se frenó por el plan (402). Se muestra la pantalla de límite.
  const [bloqueo, setBloqueo] = useState<CuerpoDeBloqueo | null>(null)

  // C624: vencida, se muestra antes de llenar nada (salvo que haya una materia de un curso del instituto, que no cuenta).
  const vencidoDeEntrada = vencido && !materias.some((m) => vencido.sinPlan.materias.includes(m.id)) && !listo ? vencido.bloqueo : null
  const limite = bloqueo ?? vencidoDeEntrada

  const materiaElegida: 'nueva' | number | null =
    eleccion !== undefined ? eleccion : lista.length === 0 && hayLa051 ? 'nueva' : materiaInicial(lista)
  const existente = typeof materiaElegida === 'number' ? (lista.find((m) => m.id === materiaElegida) ?? null) : null
  const esNueva = materiaElegida === 'nueva' && hayLa051
  // Con una materia existente, nivel y año salen de ella.
  const nivelMostrado = existente?.nivel ?? nivel
  const gradoMostrado = existente?.nivel ? existente.grado : grado
  const ordenadas = ordenarMaterias(lista, null, null)
  const cursosDeLaMateria = existente ? cursos.filter((c) => c.materiaId === existente.id) : []
  const pideCurso = cursosDeLaMateria.length >= 2
  // Uno de otra materia (cambió después de elegirlo) no cuenta.
  const curso = pideCurso && cursosDeLaMateria.some((c) => c.id === cursoElegido) ? cursoElegido : null
  // EQB28.1b · El 400 del curso llega después de un `await`: el foco va en un efecto, y si el campo todavía no está (se está
  // releyendo la lista de cursos) va cuando aparece. El ref hace que se lleve una sola vez.
  const focoAlCurso = useRef(false)
  const [pedidoDeFoco, setPedidoDeFoco] = useState(0)
  useEffect(() => {
    if (!focoAlCurso.current) return
    const campo = document.getElementById(`${id}-curso`)
    if (!campo) return
    focoAlCurso.current = false
    campo.focus()
    campo.scrollIntoView({ block: 'center', behavior: reducirMovimiento ? 'auto' : 'smooth' })
  }, [pedidoDeFoco, pideCurso, id, reducirMovimiento])

  function cerrar(siguiente: boolean) {
    // Con el pedido en vuelo no se cierra: al reabrir quedaría el «listo» de otro alumno.
    if (enviando && !siguiente) return
    onCambiar(siguiente)
    if (!siguiente) {
      setNombre('')
      setNivel(null)
      setGrado(null)
      setEleccion(undefined)
      setNombreNueva('')
      setCursoElegido(null)
      focoAlCurso.current = false
      setMasDatos(false)
      setPreparacion(PREPARACION_VACIA)
      setErrores({})
      setError(null)
      setListo(null)
      setRepetido(null)
      setCopiado('no')
      setBloqueo(null)
    }
  }

  function limpiarError(campo: CampoDelAlta) {
    setErrores((previos) => {
      if (!previos[campo]) return previos
      const resto = { ...previos }
      delete resto[campo]
      return resto
    })
  }

  function elegirNivel(siguiente: Nivel) {
    limpiarError('nivel')
    setNivel(siguiente)
    setGrado(null)
    // La materia elegida que ya no es de este nivel se suelta: nada a medias.
    if (existente && existente.nivel !== siguiente) setEleccion(null)
  }

  function elegirGrado(siguiente: string) {
    limpiarError('grado')
    setGrado(siguiente || null)
    if (existente && existente.grado !== siguiente) setEleccion(null)
  }

  function elegirMateria(valor: string) {
    limpiarError('materia')
    limpiarError('curso')
    focoAlCurso.current = false
    if (valor === '') return setEleccion(null)
    if (valor === 'nueva') {
      // Nivel y año arrancan vacíos: no se heredan de la materia anterior.
      setNivel(null)
      setGrado(null)
      limpiarError('nivel')
      limpiarError('grado')
      return setEleccion('nueva')
    }
    // Con una materia existente, nivel y año salen de ella (nivelMostrado).
    setEleccion(Number(valor))
  }

  /** Plegar con un error adentro lo limpia: el botón nunca queda trabado y `aria-expanded` dice lo que se ve. */
  function alternarMasDatos() {
    if (masDatosAbierto) {
      limpiarError('preparacion')
      limpiarError('fecha')
    }
    setMasDatos(!masDatosAbierto)
  }

  /** Foco y desplazamiento al primer campo con error, en el orden del formulario. */
  function irAlPrimerError(e: Partial<Record<CampoDelAlta, string>>) {
    const destino: Record<CampoDelAlta, string> = {
      nombre: `${id}-nombre`,
      nivel: `${id}-nivel-0`,
      grado: `${id}-grado`,
      materia: esNueva ? `${id}-materia-nueva` : `${id}-materia`,
      curso: `${id}-curso`,
      preparacion: `${id}-otro`,
      fecha: `${id}-fecha`,
    }
    // Orden visual del formulario: nombre, materia (o su nombre si es nueva), nivel, año, preparación, fecha.
    const primero = (['nombre', 'materia', 'curso', 'nivel', 'grado', 'preparacion', 'fecha'] as const).find((c) => e[c])
    if (!primero) return
    requestAnimationFrame(() => {
      const campo = document.getElementById(destino[primero])
      campo?.focus()
      campo?.scrollIntoView({ block: 'center', behavior: reducirMovimiento ? 'auto' : 'smooth' })
    })
  }

  function esElMismo() {
    if (!preguntaRepetido) return
    setListo({ nombre: nombre.trim(), codigo: preguntaRepetido.codigo, materiaNueva: preguntaRepetido.materiaNueva })
    setRepetido(null)
    alAgregar()
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    // Con la pregunta a la vista, Enter no decide por ella.
    if (preguntaRepetido) return
    await mandar(false)
  }

  async function mandar(igual: boolean) {
    if (enviando) return
    const materia: EleccionDeMateria = esNueva
      ? { tipo: 'nueva', nombre: nombreNueva }
      : typeof materiaElegida === 'number'
        ? { tipo: 'existente', id: materiaElegida }
        : null
    const revisado = validarAlta(
      { nombre, nivel: nivelMostrado, grado: gradoMostrado, materia, preparacion },
      { materias: lista, hayLa051 },
    )
    const delCurso = revisarCurso(cursosDeLaMateria, curso)
    if (!revisado.ok || !delCurso.ok) {
      const todos = { ...(revisado.ok ? {} : revisado.errores), ...(delCurso.ok ? {} : { curso: delCurso.error }) }
      setErrores(todos)
      setError(null)
      irAlPrimerError(todos)
      return
    }
    setErrores({})

    setEnviando(true)
    setError(null)
    try {
      const { datos } = revisado
      const nueva = datos.materia.tipo === 'nueva' ? datos.materia : null
      const res = await fetch('/api/teacher/alumnos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: datos.nombre,
          nivel: nueva?.nivel,
          grado: nueva?.grado,
          materia: nueva ? { tipo: 'nueva', nombre: nueva.nombre } : datos.materia,
          preparacion: datos.preparacion ?? undefined,
          grupoId: delCurso.id ?? undefined,
          igual: igual || undefined,
          // EQD5.1: los que vio al contestar. Si mientras tanto hay otro (un envío sin respuesta), se pregunta de nuevo.
          conocidas: igual ? preguntaRepetido?.vistos : undefined,
        }),
      })
      const data = await res.json().catch(() => null)
      const frenado = res.status === 402 ? leerBloqueo(data) : null
      if (frenado) {
        setBloqueo(frenado)
        return
      }
      // EQB28.1: los cursos cambiaron desde que se leyó la lista (otra pestaña): se releen y el campo se pone al día.
      if (res.status === 400 && data?.errores?.curso) {
        setCursoElegido(null)
        setErrores({ curso: String(data.errores.curso) })
        focoAlCurso.current = true
        setPedidoDeFoco((n) => n + 1)
        alAgregar()
        return
      }
      if (res.status === 409 && data?.codigo === 'yaEsta') {
        setRepetido({
          para: loQueSeManda,
          codigo: String(data.grupo.codigo),
          vistos: Array.isArray(data.vistos) ? data.vistos.map(Number) : [],
          materiaNueva: datos.materia.tipo === 'nueva' && Number.isInteger(data.materiaId) ? { id: Number(data.materiaId), nombre: datos.materia.nombre } : null,
        })
        return
      }
      if (!res.ok) throw new Error(data?.error || T.fallo)

      setListo({
        nombre: datos.nombre,
        codigo: data.grupo.codigo,
        materiaNueva:
          datos.materia.tipo === 'nueva' && Number.isInteger(data.materiaId)
            ? { id: Number(data.materiaId), nombre: datos.materia.nombre }
            : null,
      })
      alAgregar()
    } catch (causa) {
      setError(textoDelError(causa, T.fallo))
    } finally {
      setEnviando(false)
    }
  }

  const link = listo ? `${window.location.origin}/aula/${listo.codigo}` : ''
  // L59 (K9): en una materia de un curso del instituto el alta por nombre casi no sirve (la invitación no abre sin el link del curso).
  const soloPorElCurso = Boolean(useGruposDelCurso(abierto)?.materias.includes(existente?.id ?? 0))
  const delCurso = useEsGrupoDelCurso(listo?.codigo)

  const opcionDeMateria = (materia: MateriaDelDocente) => (
    <option key={materia.id} value={materia.id}>
      {etiquetaDeMateria(materia, lista)}
    </option>
  )

  const selectorDeMateria = (
    <div>
      <label htmlFor={`${id}-materia`} className={ETIQUETA}>
        {T.materia.etiqueta}
      </label>
      <select
        id={`${id}-materia`}
        value={esNueva ? 'nueva' : typeof materiaElegida === 'number' ? materiaElegida : ''}
        onChange={(evento) => elegirMateria(evento.target.value)}
        aria-required="true"
        aria-invalid={!esNueva && Boolean(errores.materia)}
        aria-describedby={!esNueva && errores.materia ? `${id}-materia-error` : undefined}
        className={CAMPO}
      >
        {materiaElegida === null && <option value="">{T.materia.elegir}</option>}
        {ordenadas.map(opcionDeMateria)}
        {hayLa051 && <option value="nueva">{T.materia.otra}</option>}
      </select>
      {!esNueva && <ErrorDeCampo id={`${id}-materia-error`} texto={errores.materia} />}
    </div>
  )

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado('si')
    } catch {
      setCopiado('fallo')
    }
  }

  return (
    <>
    <SubirPrograma {...subirPrograma.dialogoProps} alSubir={alAgregar} />
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent
        onCloseAutoFocus={alCerrarFoco}
        className={`max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-lg border-borde ${limite ? 'sm:max-w-[560px]' : 'sm:max-w-[480px]'}`}
      >
        {limite ? (
          <PantallaDeLimite
            bloqueo={limite}
            // EQB29.1 · El curso elegido o, sin campo, el único abierto de la materia.
            destino={curso ?? (cursosDeLaMateria.length === 1 ? cursosDeLaMateria[0].id : null)}
            materiaDelAlta={existente?.id}
            alIr={() => cerrar(false)}
            // El muro sale antes de escribir: quien venía por uno que ya tiene (el 409 «ya está») lo busca en la lista.
            bajoSeguirGratis={
              !bloqueo && limite.plan.motivo === 'sin_cupo' ? (
                <button
                  type="button"
                  onClick={() => cerrar(false)}
                  className="cuerpo-s min-h-11 self-start rounded-sm text-left font-semibold text-accion hover:text-accion-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                >
                  {T.volverAInvitar}
                </button>
              ) : null
            }
            onVolver={() => (bloqueo ? setBloqueo(null) : cerrar(false))}
          />
        ) : listo ? (
          <>
            <DialogTitle className="text-texto">{T.listo.titulo(listo.nombre.split(' ')[0])}</DialogTitle>
            <DialogDescription className="text-texto-suave">{T.listo.detalle}</DialogDescription>

            <div className="flex flex-col gap-3">
              {delCurso === undefined ? null : delCurso ? (
                <MandarElLinkDelCurso />
              ) : (
                <>
                <div>
                  <label htmlFor={`${id}-link`} className={ETIQUETA}>
                    {L.etiquetaLinkDe(primerNombre(listo.nombre))}
                  </label>
                  <input
                    id={`${id}-link`}
                    readOnly
                    value={link}
                    onFocus={(evento) => evento.currentTarget.select()}
                    className={`${CAMPO} bg-superficie-base`}
                  />
                </div>
                <Boton ancho variante={listo.materiaNueva ? 'secundario' : 'principal'} onClick={copiar}>
                  {copiado === 'si' ? (
                    <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  ) : (
                    <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  )}
                  <span aria-live="polite">{copiado === 'si' ? L.copiado : L.copiar}</span>
                </Boton>
                <BotonWhatsApp mensaje={L.mensajeWhatsApp(primerNombre(listo.nombre), link)} etiqueta={L.whatsApp} para={listo.nombre} />
                {copiado === 'fallo' && (
                  <p className="nota text-flojo" role="alert">
                    {L.noSeCopio}
                  </p>
                )}
                <p className="nota text-texto-suave">
                  {L.recordatorio} {L.codigo(listo.codigo)}
                </p>
                </>
              )}
              {listo.materiaNueva ? (
                <div className="flex flex-col gap-2 border-t border-borde pt-3">
                  <p className="nota text-texto-suave">{T.listo.programa.detalle}</p>
                  <Boton
                    ancho
                    className="h-auto whitespace-normal text-center"
                    onPointerEnter={precargarSubirPrograma}
                    onFocus={precargarSubirPrograma}
                    onClick={() => {
                      subirPrograma.abrir(listo.materiaNueva?.id ?? null)
                      cerrar(false)
                    }}
                  >
                    {T.listo.programa.subir(listo.materiaNueva.nombre)}
                  </Boton>
                  <Boton variante="secundario" ancho onClick={() => cerrar(false)}>
                    {T.listo.programa.masTarde}
                  </Boton>
                </div>
              ) : (
                <Boton variante="secundario" onClick={() => cerrar(false)}>
                  {T.listo.cerrar}
                </Boton>
              )}
            </div>
          </>
        ) : soloPorElCurso ? (
          <>
            <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
            <DialogDescription asChild>
              <div>
                <MandarElLinkDelCurso />
              </div>
            </DialogDescription>
            {/* Con otra materia posible, se puede cambiar y vuelve el formulario. */}
            {(lista.length > 1 || hayLa051) && selectorDeMateria}
            <Boton variante="secundario" onClick={() => cerrar(false)}>
              {T.listo.cerrar}
            </Boton>
          </>
        ) : (
          <>
            <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
            <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>

            <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
              <div>
                <label htmlFor={`${id}-nombre`} className={ETIQUETA}>
                  {T.nombre.etiqueta}
                </label>
                <input
                  id={`${id}-nombre`}
                  value={nombre}
                  onChange={(evento) => {
                    limpiarError('nombre')
                    setNombre(evento.target.value)
                  }}
                  placeholder={T.nombre.ejemplo}
                  autoComplete="off"
                  autoCapitalize="words"
                  maxLength={80}
                  required
                  aria-invalid={Boolean(errores.nombre)}
                  aria-describedby={errores.nombre ? `${id}-nombre-error` : undefined}
                  className={CAMPO}
                />
                <ErrorDeCampo id={`${id}-nombre-error`} texto={errores.nombre} />
              </div>

              {selectorDeMateria}

              {pideCurso && (
                <div>
                  <label htmlFor={`${id}-curso`} className={ETIQUETA}>
                    {T.curso.etiqueta}
                  </label>
                  <select
                    id={`${id}-curso`}
                    value={curso ?? ''}
                    onChange={(evento) => {
                      limpiarError('curso')
                      setCursoElegido(Number(evento.target.value) || null)
                    }}
                    aria-required="true"
                    aria-invalid={Boolean(errores.curso)}
                    aria-describedby={errores.curso ? `${id}-curso-error` : undefined}
                    className={CAMPO}
                  >
                    {curso === null && <option value="">{T.curso.elegir}</option>}
                    {cursosDeLaMateria.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                  <ErrorDeCampo id={`${id}-curso-error`} texto={errores.curso} />
                </div>
              )}

              {esNueva && (
                <div>
                  <label htmlFor={`${id}-materia-nueva`} className={ETIQUETA}>
                    {T.materia.otraNombre.etiqueta}
                  </label>
                  <input
                    id={`${id}-materia-nueva`}
                    value={nombreNueva}
                    onChange={(evento) => {
                      limpiarError('materia')
                      setNombreNueva(evento.target.value)
                    }}
                    placeholder={T.materia.otraNombre.ejemplo}
                    autoComplete="off"
                    maxLength={80}
                    aria-required="true"
                    aria-invalid={Boolean(errores.materia)}
                    aria-describedby={`${id}-materia-nueva-ayuda${errores.materia ? ` ${id}-materia-nueva-error` : ''}`}
                    className={CAMPO}
                  />
                  <p id={`${id}-materia-nueva-ayuda`} className="nota mt-2 text-texto-suave">
                    {T.materia.otraAyuda}
                  </p>
                  <ErrorDeCampo id={`${id}-materia-nueva-error`} texto={errores.materia} />
                </div>
              )}

              {esNueva && (
                <>
                  <div role="group" aria-labelledby={`${id}-nivel`} aria-describedby={errores.nivel ? `${id}-nivel-error` : undefined}>
                    <span id={`${id}-nivel`} className={ETIQUETA}>
                      {T.nivel.etiqueta}
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {NIVELES_DE_MATERIA.map((opcion, i) => (
                        <Chip key={opcion} id={`${id}-nivel-${i}`} activo={nivelMostrado === opcion} onClick={() => elegirNivel(opcion)}>
                          {opcion}
                        </Chip>
                      ))}
                    </div>
                    <ErrorDeCampo id={`${id}-nivel-error`} texto={errores.nivel} />
                  </div>

                  <div>
                    <label htmlFor={`${id}-grado`} className={ETIQUETA}>
                      {T.grado.etiqueta}
                    </label>
                    <select
                      id={`${id}-grado`}
                      value={gradoMostrado ?? ''}
                      disabled={!nivelMostrado}
                      onChange={(evento) => elegirGrado(evento.target.value)}
                      aria-required="true"
                      aria-invalid={Boolean(errores.grado)}
                      aria-describedby={errores.grado ? `${id}-grado-error` : undefined}
                      className={CAMPO}
                    >
                      <option value="">{T.grado.elegir}</option>
                      {nivelMostrado &&
                        GRADOS_POR_NIVEL[nivelMostrado].map((opcion) => (
                          <option key={opcion} value={opcion}>
                            {etiquetaDeGrado(opcion)}
                          </option>
                        ))}
                    </select>
                    <ErrorDeCampo id={`${id}-grado-error`} texto={errores.grado} />
                  </div>
                </>
              )}

              {hayLa051 && (
                <div className="flex flex-col gap-4">
                  <button
                    type="button"
                    aria-expanded={masDatosAbierto}
                    aria-controls={`${id}-mas-datos`}
                    onClick={alternarMasDatos}
                    className="cuerpo-s flex min-h-11 items-center gap-2 self-start font-semibold text-texto underline underline-offset-4"
                  >
                    <ChevronDown aria-hidden="true" strokeWidth={TRAZO_ICONO} className={`size-5 ${masDatosAbierto ? 'rotate-180' : ''}`} />
                    {completados > 0 ? T.masDatosCompletados(completados) : T.masDatos}
                  </button>
                  <div id={`${id}-mas-datos`} hidden={!masDatosAbierto} className="flex flex-col gap-4">
                    <div>
                      <label htmlFor={`${id}-prepara`} className={ETIQUETA}>
                        {T.preparacion.etiqueta}
                      </label>
                      <select
                        id={`${id}-prepara`}
                        value={preparacion.tipo ?? ''}
                        onChange={(evento) => {
                          limpiarError('preparacion')
                          setPreparacion({ ...preparacion, tipo: (evento.target.value || null) as TipoDePreparacion | null })
                        }}
                        className={CAMPO}
                      >
                        <option value="">{T.preparacion.elegir}</option>
                        {PREPARACIONES.map((opcion) => (
                          <option key={opcion} value={opcion}>
                            {T.preparacion.opciones[opcion]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {preparacion.tipo === 'otro' && (
                      <div>
                        <label htmlFor={`${id}-otro`} className={ETIQUETA}>
                          {T.preparacion.otro.etiqueta}
                        </label>
                        <input
                          id={`${id}-otro`}
                          value={preparacion.otro}
                          onChange={(evento) => {
                            limpiarError('preparacion')
                            setPreparacion({ ...preparacion, otro: evento.target.value })
                          }}
                          placeholder={T.preparacion.otro.ejemplo}
                          autoComplete="off"
                          maxLength={LARGO_MAXIMO_OTRO}
                          aria-invalid={Boolean(errores.preparacion)}
                          aria-describedby={errores.preparacion ? `${id}-otro-error` : undefined}
                          className={CAMPO}
                        />
                        <ErrorDeCampo id={`${id}-otro-error`} texto={errores.preparacion} />
                      </div>
                    )}

                    <div>
                      <label htmlFor={`${id}-fecha`} className={ETIQUETA}>
                        {T.fecha.etiqueta}
                      </label>
                      <input
                        id={`${id}-fecha`}
                        type="date"
                        value={preparacion.fecha ?? ''}
                        onChange={(evento) => {
                          limpiarError('fecha')
                          setPreparacion({ ...preparacion, fecha: evento.target.value || null })
                        }}
                        aria-invalid={Boolean(errores.fecha)}
                        aria-describedby={`${id}-fecha-ayuda${errores.fecha ? ` ${id}-fecha-error` : ''}${fechaPasada ? ` ${id}-fecha-aviso` : ''}`}
                        className={CAMPO}
                      />
                      <p id={`${id}-fecha-ayuda`} className="nota mt-2 text-texto-suave">
                        {T.fecha.ayuda}
                      </p>
                      <ErrorDeCampo id={`${id}-fecha-error`} texto={errores.fecha} />
                      {/* LS152 · Aviso con peso (borde y fondo del sistema, sin rojo) dentro de una región viva siempre montada:
                          `empty:sr-only` la saca del flujo mientras no tiene texto. No bloquea el envío. */}
                      <div role="status" className="empty:sr-only" data-aviso-fecha-pasada>
                        {fechaPasada && (
                          <p id={`${id}-fecha-aviso`} className="nota mt-2 rounded-md border border-flojo bg-flojo-fondo px-3 py-2 font-semibold text-texto">
                            {FICHA_PREPARACION.avisos.fechaPasada}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Sin el campo a la vista (la lista de cursos cambió), el error del curso se dice acá. */}
              {(error || (!pideCurso && errores.curso)) && (
                <p className="nota text-flojo" role="alert">
                  {error ?? errores.curso}
                </p>
              )}

              <div className="sticky bottom-0 -mx-6 -mb-6 border-t border-borde bg-superficie-tarjeta px-6 pb-6 pt-3">
                {preguntaRepetido ? (
                  <div className="flex flex-col gap-2">
                    <div role="alert">
                      <p className="cuerpo-s break-words font-semibold text-texto">{T.repetido.pregunta(nombre.trim())}</p>
                      <p className="nota text-texto-suave">{T.repetido.ayuda}</p>
                    </div>
                    <Boton type="button" ancho onClick={esElMismo} disabled={enviando}>
                      {T.repetido.esElMismo}
                    </Boton>
                    <Boton type="button" variante="secundario" ancho onClick={() => void mandar(true)} disabled={enviando}>
                      {enviando && <Cargando />}
                      {enviando ? T.agregando : T.repetido.esOtro}
                    </Boton>
                  </div>
                ) : (
                  <Boton type="submit" ancho disabled={enviando}>
                    {enviando && <Cargando />}
                    {enviando ? T.agregando : T.boton}
                  </Boton>
                )}
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
    </>
  )
}

function Chip({ id, activo, onClick, children }: { id: string; activo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      id={id}
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`cuerpo-s min-h-11 min-w-0 rounded-md border px-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${
        activo
          ? 'border-accion bg-accion-tenue text-texto'
          : 'border-borde-control bg-superficie-tarjeta text-texto hover:border-texto'
      }`}
    >
      {children}
    </button>
  )
}
