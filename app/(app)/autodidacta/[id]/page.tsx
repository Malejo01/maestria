'use client'

import { formatearPesos } from '@/lib/numeros'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { AnclaASeccion } from '@/components/sistema/ancla-a-seccion'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { useAppStore } from '@/lib/store'
import { abrirStream, esRespuestaDeStream, type AperturaDeStream } from '@/lib/generacion-alumno'
import { TIPO_NDJSON } from '@/lib/stream-generacion'
import { PREGUNTAS_POR_DIA, SIMULACROS, avisoDeLaSemanaDelFinal, SIMULACRO_CORTO, temasDelDiagnostico, diasHastaElExamen, examenYaPaso, errorDeGeneracion, hayAlgoAbajoDe, hayPaseALaVenta, fechaDeFilaDelPlan, filasDelPlan, indiceDelSeparadorDelPlan, diagnosticoDeLaMateria, puedeGenerar, seOfreceElPase, TIPOS_SIN_PASE } from '@/lib/autodidacta'
import type { MateriaConPlan } from '@/lib/autodidacta-server'
import type { Question, QuestionType, QuizConfig } from '@/lib/types'
import { AUTODIDACTA as T, MENSAJE_DE_PROGRESO, PASES_DEL_INSTITUTO, PORTAL_MATERIA as TP, SIN_DIAGNOSTICO_DESPUES, SIN_DIAGNOSTICO_ENLACE } from '@/lib/textos'
import { CargaFallida } from '@/components/carga-fallida'
import { GuardarProgreso } from '@/components/autodidacta/guardar-progreso'
import { PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { CambiarFechaDelExamen } from '@/components/alumno/cambiar-fecha-del-examen'
import { AgendarExamen, AvisoDeAgendar } from '@/components/autodidacta/agendar-examen'
import { PonerLaFecha } from '@/components/autodidacta/poner-la-fecha'
import { useSession } from 'next-auth/react'
import { ComoTeFue } from '@/components/autodidacta/como-te-fue'
import { Encuesta } from '@/components/autodidacta/encuesta'
import { CompartirConProfe } from '@/components/autodidacta/compartir-con-profe'
import { SugerenciaDelDocente } from '@/components/autodidacta/sugerencia-del-docente'
import { CompartirConElDocente, cursoCambiadoEnEstaPestana, LUGAR_DE_LA_TARJETA_DEL_CURSO } from '@/components/autodidacta/compartir-con-el-docente'
import { PRACTICAS_PARA_LA_ENCUESTA } from '@/lib/opiniones'
import { SemanaDelFinal, hayCajaDeLaSemana, primarioDeLaSemana } from '@/components/autodidacta/semana-del-final'
import { CambiarNombre } from '@/components/autodidacta/cambiar-nombre'
import { ResumenDesplegable } from '@/components/autodidacta/resumen-desplegable'
import { EditarTemas } from '@/components/autodidacta/editar-temas'
import { SumarTemas } from '@/components/autodidacta/sumar-temas'
import { RepasarHoy } from '@/components/alumno/repasar-hoy'
import { PaseConCodigo } from '@/components/alumno/pase-con-codigo'
import { PasesDelInstituto } from '@/components/alumno/pases-del-instituto'
import { ErrorDeGeneracion } from '@/components/autodidacta/error-de-generacion'
import { TopeDelBasico } from '@/components/autodidacta/tope-del-basico'
import { EsperaDePreguntas } from '@/components/autodidacta/espera-de-preguntas'
import { paraReforzarDeLaPractica } from '@/lib/que-cambio'
import { listaEnFrase } from '@/lib/elegir-alumnos'
import { AUTODIDACTA_PROGRESO } from '@/lib/textos'
import { ProgresoPorUnidad, QueCambio, TemasAReforzar } from '@/components/autodidacta/progreso-por-unidad'
import { ofrecidosPorElCambio } from '@/lib/que-cambio'
import { borrarFotoDeCookie, cambiosDeLaPractica, escribirFotoEnCookie, fotoDeNiveles, guardarFoto, leerFoto, progresoPorUnidad, type FotoGuardada, temasAReforzar, temasConPocasRespuestas, temasSinEvaluar, type CambioDeTema } from '@/lib/autodidacta-progreso'
import { mensajeDeFalla } from '@/lib/falla-de-red'
import { textoDeManana } from '@/lib/autodidacta-lista'
import { PracticarAMedida } from '@/components/autodidacta/practicar-a-medida'
import { ResumenDeAvance } from '@/components/autodidacta/resumen-de-avance'
import { LoQueYaSabes } from '@/components/autodidacta/lo-que-ya-sabes'
import { TrabajoPractico } from '@/components/autodidacta/trabajo-practico'
import { useCursoInicial, useEncuestaDelExamenInicial, useEncuestaInicial, useMateriaInicial, useRepasoInicial, marcarCambiosUsados, useCambiosIniciales } from '@/components/autodidacta/materia-inicial'
import { tipoDeTrabajoSugerido, type TipoDeTrabajo } from '@/lib/trabajo-practico'
import { fechaCortaAR, fechaCompletaDeDiaAR, fechaLargaDeDiaAR } from '@/lib/fecha-ar'
import { BorradorDePractica } from '@/components/quiz-borrador'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { PracticarSinPrograma } from '@/components/autodidacta/practicar-sin-programa'
import { tomarPedidoDeDiagnostico } from '@/lib/abrir-diagnostico'
import { BorradorDelTrabajoPractico } from '@/components/autodidacta/borrador-del-trabajo-practico'
import { mostrarPonerLaFecha } from '@/lib/autodidacta-sin-fecha'
import { cn } from '@/lib/utils'
import type { BorradorDelTP } from '@/lib/borrador-del-trabajo-practico'

/**
 * Ronda T · E1 — Una materia personal: el diagnóstico inicial, lo que ya sabe
 * y lo que tiene que reforzar, el plan hasta el examen con la práctica de hoy
 * (10 preguntas) y los simulacros cronometrados. Las preguntas salen de la
 * generación de siempre con el programa de la materia (su área, A4).
 */
/** BX1: sin tiempo de espera en la respuesta, el botón queda deshabilitado este rato (segundos). */
const ESPERA_SIN_DATO_S = 60

/** P3-18: la foto de antes va a sessionStorage y, compacta, a una cookie para que el servidor dibuje «Qué cambió» al volver. */
function dejarFoto(materiaId: number, foto: FotoGuardada) {
  guardarFoto(window.sessionStorage, materiaId, foto)
  escribirFotoEnCookie(document, materiaId, foto)
}

function tomarFoto(materiaId: number) {
  borrarFotoDeCookie(document, materiaId)
  return leerFoto(window.sessionStorage, materiaId)
}

export default function MateriaAutodidactaPage() {
  const { id } = useParams<{ id: string }>()
  const { startQuiz, agregarPreguntas, ajustarTotal, setActiveView } = useAppStore()
  const { data: session } = useSession()
  // BL4: la materia viene leída del servidor (layout); sin ella, se pide como siempre.
  const inicial = useMateriaInicial(id)
  const repasoInicial = useRepasoInicial(id)
  // CJ5: si el servidor ya leyó que la alumna decidió, la tarjeta del curso se dibuja directo en su lugar (sin portal ni salto).
  // Se decide UNA vez, al montar, con la materia leída en el servidor: si después pasa a tener resultados (`conResultados` cambia),
  // la tarjeta no cambia de padre (se remontaría y perdería el aviso, el diálogo abierto y el foco). Tampoco si el curso ya cambió
  // en esta pestaña (la lectura del layout quedó vieja: la tarjeta pide y se ubica como antes de CJ5).
  const cursoLeido = useCursoInicial(id)
  const [enSuLugar] = useState(() => {
    const decidio = Boolean(cursoLeido?.curso) && !(cursoLeido?.curso && 'respondio' in cursoLeido && cursoLeido.curso.activo !== false && cursoLeido.respondio === false)
    const conResultadosAlMontar = inicial != null && !inicial.portal && (inicial.hizoDiagnostico || inicial.resultados > 0)
    return decidio && conResultadosAlMontar && !cursoCambiadoEnEstaPestana(Number(id))
  })
  // CL2: con la tarjeta en su lugar (abajo), la sugerencia de la docente va bajo el título con la lectura del servidor (sin portal ni fetch).
  const [salioDelCurso, setSalioDelCurso] = useState(false)
  const sugerenciaDelServidor = enSuLugar && !salioDelCurso && cursoLeido?.curso?.activo && 'sugerencia' in cursoLeido && cursoLeido.sugerencia && cursoLeido.sugerencia.temas.length > 0 ? { docente: cursoLeido.curso.docente, temas: cursoLeido.sugerencia.temas } : null
  // L22-b (C421): los temas de la sugerencia que dibuja la tarjeta del curso (quien todavía no respondió); null si no la dibuja. Arranca con la lectura del servidor para que «Generar» no cambie de color al hidratar; después lo dice la tarjeta.
  const [sugerenciaEnLaTarjeta, setSugerenciaEnLaTarjeta] = useState<readonly string[] | null>(() => (!enSuLugar && cursoLeido?.curso && cursoLeido.curso.activo !== false && 'sugerencia' in cursoLeido && cursoLeido.sugerencia && cursoLeido.sugerencia.temas.length > 0 && !cursoCambiadoEnEstaPestana(Number(id)) ? cursoLeido.sugerencia.temas : null))
  const [materia, setMateria] = useState<MateriaConPlan | null>(inicial)
  // CI5: si le toca la encuesta, leído en el servidor; solo vale con las prácticas con que se leyó.
  const encuestaInicial = useEncuestaInicial(id, materia?.practicas ?? -1)
  const [usoElInicial, setUsoElInicial] = useState(inicial != null)
  // L41 (C537): la del examen, igual; solo vale con la fecha con que se leyó.
  const encuestaDelExamenInicial = useEncuestaDelExamenInicial(id, materia?.fechaExamen ?? null)
  // LS22: «no cargó la materia» (reemplaza la página) y «falló la generación» (sale junto al botón apretado) son cosas distintas.
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null)
  // LS458: la materia no existe o es de otra persona (para la API es lo mismo): la 404 de siempre, sin «Reintentar».
  const [noEncontrada, setNoEncontrada] = useState(false)
  const [errorDeGen, setErrorDeGen] = useState<{ donde: string; texto: string; topeBasico?: true } | null>(null)
  // BI7d: qué botón pidió las preguntas (la espera sale debajo de ése); null si no se está armando nada.
  const [espera, setEspera] = useState<string | null>(null)
  const generando = espera !== null
  // BX1: el tope de IA (429) donde no hay nada para repasar: el botón apretado queda deshabilitado, con el aviso asociado, hasta que pase el tiempo.
  const [tope, setTope] = useState<{ donde: string; texto: string; hasta: number } | null>(null)
  useEffect(() => {
    if (!tope) return
    const t = setTimeout(() => {
      // Pasó el tiempo: el botón se habilita y el aviso de ese botón se va con él.
      setErrorDeGen((e) => (e?.donde === tope.donde ? null : e))
      setTope(null)
    }, Math.max(0, tope.hasta - Date.now()))
    return () => clearTimeout(t)
  }, [tope])
  // C460 · «Elegí qué practicar»: se abre cuando la pantalla lo pide y después solo lo cierra el alumno (`pedia` detecta el pedido nuevo).
  const [practicarDesplegado, setPracticarDesplegado] = useState(false)
  const [pedia, setPedia] = useState(false)
  const [planCompleto, setPlanCompleto] = useState(false)
  const [version, setVersion] = useState(0)
  // CK2: la fecha del examen cambió en esta visita (pide volver a agendar).
  const [fechaCambiada, setFechaCambiada] = useState(false)
  // CK7a: la fecha nueva vino de «¿Cómo te fue?» (el texto no dice «de nuevo»).
  const [fechaNueva, setFechaNueva] = useState(false)
  // L23-b (C428): la fecha se puso por primera vez en esta visita: «Agendar» va dentro de la tarjeta de la fecha.
  const [fechaPrimera, setFechaPrimera] = useState(false)
  // BI2: lo que cambió desde antes de la última práctica (null si no venimos de una). P3-18: llega ya calculado del servidor,
  // así está en el primer HTML; al montar, sessionStorage lo confirma.
  const cambiosIniciales = useCambiosIniciales(id)
  const [cambios, setCambios] = useState<CambioDeTema[] | null>(cambiosIniciales)
  const fotoDelArranque = useRef<{ foto: ReturnType<typeof leerFoto> } | null>(null)
  // BI3: los temas del trabajo práctico en curso (null si no hay uno abierto).
  const [trabajo, setTrabajo] = useState<string[] | null>(null)
  const [tipoDeTrabajo, setTipoDeTrabajo] = useState<TipoDeTrabajo>('variado')
  // CM1: el trabajo práctico que se retoma (si no es null, abre con sus consignas y no pide `generar`).
  const [borradorDelTP, setBorradorDelTP] = useState<BorradorDelTP | null>(null)
  // LS28: el botón que pidió las preguntas; si el pedido falla, el foco vuelve ahí (el botón se deshabilita mientras pide).
  const botonApretado = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!errorDeGen) return
    const b = botonApretado.current
    botonApretado.current = null
    // C486: con el tope del básico en el portal (la única caja enfocable), el foco va a la caja, que dice qué pasó.
    const caja = errorDeGen.topeBasico ? document.querySelector<HTMLElement>('[data-tope-del-basico][tabindex]') : null
    if (caja) caja.focus()
    else if (b?.isConnected) b.focus()
  }, [errorDeGen])

  // L53 (C651): antes de generar otra se ofrece la que quedó a medias en esta materia (se pisa: hay un solo lugar).
  // Al «Salir» sin elegir se vuelve a ofrecer el de la entrada: si no, no queda ningún «Seguir» a la vista.
  const { antes, aviso: avisoDeLoEmpezado } = useAntesDePracticar(`materia-${id}`, () => setLlegoConTema(false))
  // Con `?practicar=` el que pregunta es ese aviso: el de la entrada no se dibuja debajo (serían dos diálogos).
  const [llegoConTema, setLlegoConTema] = useState(false)
  // L59 (K1): el simulacro se confirma antes de generarlo; al cancelar el foco vuelve al botón.
  const [simulacroPorConfirmar, setSimulacroPorConfirmar] = useState<{ cantidad: number; armar: () => void } | null>(null)
  const botonDelSimulacro = useRef<HTMLElement | null>(null)

  // BK4: «Practicar <tema>» del mensaje de progreso llega con ?practicar=<tema>: se arma esa práctica una sola vez y se limpia la dirección.
  const temaPedido = useRef<string | null>(null)
  // CD4: sin resultados «Practicá lo que quieras» viene plegado; cualquier ?practicar lo abre (BY2: se practica sin diagnóstico).
  const pidioPracticar = useRef(false)
  // Identidad estable: corre solo al montarse el plegable (no pisa lo que el alumno abra o cierre después).
  const abrirSiLoPidio = useCallback((el: HTMLDetailsElement | null) => {
    if (el && pidioPracticar.current) el.open = true
  }, [])
  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search)
    if (!parametros.has('practicar')) return
    pidioPracticar.current = true
    document.querySelector<HTMLDetailsElement>('[data-practicar-plegado]')?.setAttribute('open', '')
    const t = parametros.get('practicar')
    if (t) temaPedido.current = t
    const limpia = new URL(window.location.href)
    limpia.searchParams.delete('practicar')
    window.history.replaceState(null, '', limpia.pathname + limpia.search + limpia.hash)
  }, [])

  useEffect(() => {
    // La primera vez, con la materia del servidor, no se vuelve a pedir: solo se lee «qué cambió» (sessionStorage, del navegador).
    if (usoElInicial && inicial) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo se lee en el cliente; es el arranque, no una carga
      setUsoElInicial(false)
      // `leerFoto` BORRA la foto al leerla. En desarrollo React corre este efecto dos veces seguidas con el mismo render: la
      // segunda lectura vería la foto ya borrada y pisaría «Qué cambió» con nada. La primera lectura se guarda y se reusa.
      if (!fotoDelArranque.current) fotoDelArranque.current = { foto: tomarFoto(inicial.id) }
      marcarCambiosUsados(cambiosIniciales)
      // Sin foto en esta pestaña (otra pestaña, PWA, navegador reabierto) vale lo que dibujó el servidor: sacarlo sería un salto.
      const { foto } = fotoDelArranque.current
      if (foto) setCambios(cambiosDeLaPractica(foto, fotoDeNiveles(inicial.estados), inicial.resultados))
      return
    }
    let vigente = true
    void pedirJson<MateriaConPlan>(`/api/autodidacta/${id}`).then((res) => {
      if (!vigente) return
      if ('error' in res) {
        if (res.noEncontrado) setNoEncontrada(true)
        else setErrorDeCarga(res.error)
      } else {
        setErrorDeCarga(null)
        setNoEncontrada(false)
        setMateria(res.data)
        const antes = tomarFoto(res.data.id)
        // Sólo hay mensaje si hay un resultado nuevo; si no, la foto ya se borró al leerla.
        setCambios(cambiosDeLaPractica(antes, fotoDeNiveles(res.data.estados), res.data.resultados))
      }
    })
    return () => {
      vigente = false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- usoElInicial e inicial solo cuentan la primera vez
  }, [id, version])

  const [avisoPedido, setAvisoPedido] = useState<string | null>(null)
  // L13.4-c: mientras está «¿Cuándo rendís?», no se ofrece además «Cambiar la fecha».
  // C477: null hasta que la tarjeta avisa (antes de pintar); mientras tanto vale la misma regla con la que se dibuja.
  const [pideLaFecha, setPideLaFecha] = useState<boolean | null>(null)
  useEffect(() => {
    if (!materia) return
    // Con la materia ya cargada, el pedido se resuelve (o se descarta) de una vez: nunca queda pendiente.
    const tema = temaPedido.current
    temaPedido.current = null
    // C690 · «Empezar con el diagnóstico» (la lista o el link del programa) lo abre acá, con las mismas condiciones que el botón.
    const sinPendiente = !materia.portal && !materia.hizoDiagnostico && materia.resultados === 0
    const sinVencer = !materia.fechaExamen || diasHastaElExamen(new Date(), materia.fechaExamen) >= 0
    if (tomarPedidoDeDiagnostico(materia.id) && sinPendiente && sinVencer && puedeGenerar(materia.acceso, 'diagnostico')) {
      const elegidos = temasDelDiagnostico(materia.unidades).map((t) => ({ id: t.id, name: t.name }))
      const { preguntas } = diagnosticoDeLaMateria(materia.unidades.flatMap((u) => u.topics).length)
      if (preguntas > 0) {
        // Si hay algo a medias pregunta `antes`: el aviso de la entrada no se apila debajo.
        setLlegoConTema(true)
        return void empezar('diagnostico', 'diagnostico', elegidos, preguntas)
      }
    }
    // BY2: el tema pedido se resuelve con la misma condición que muestra la grilla (diagnóstico o prácticas, también en el portal).
    if (!tema || !(materia.hizoDiagnostico || materia.resultados > 0)) return
    const temas = materia.unidades.flatMap((u) => u.topics).filter((x) => x.name === tema).map((x) => ({ id: x.id, name: x.name }))
    if (temas.length === 0) {
      setAvisoPedido(MENSAJE_DE_PROGRESO.temaNoEncontrado)
      return
    }
    if (!puedeGenerar(materia.acceso, 'practica')) {
      setAvisoPedido(MENSAJE_DE_PROGRESO.sinPracticas(tema))
      return
    }
    // `empezar` es una función declarada más abajo (se eleva); acá sólo se llama una vez, con la materia ya cargada.
    setLlegoConTema(true)
    void empezar(`tema:${tema}`, 'practica', temas, 5)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intencional: solo cuando llega la materia; `empezar` se redeclara en cada dibujo y el pedido de `temaPedido` se consume una vez
  }, [materia])

  // BK4: «Hacer el simulacro» del mensaje de progreso llega con #simulacro: la sección existe recién cuando la materia cargó.
  const yaFueAlSimulacro = useRef(false)
  useEffect(() => {
    if (!materia || yaFueAlSimulacro.current || window.location.hash !== '#simulacro') return
    yaFueAlSimulacro.current = true
    document.getElementById('simulacro')?.scrollIntoView?.({ block: 'start' })
  }, [materia])

  // L70-2: «Ver el pase de la materia» llega con #pase. Trae además `?ver=pase` para que `assign` recargue la materia aunque ya se
  // esté en ella (con solo el `#` no recarga); se saca acá, así la próxima vez vuelve a recargar.
  const yaFueAlPase = useRef(false)
  useEffect(() => {
    if (!materia || yaFueAlPase.current || window.location.hash !== '#pase') return
    yaFueAlPase.current = true
    document.getElementById('pase')?.scrollIntoView?.({ block: 'start' })
    if (new URLSearchParams(window.location.search).get('ver') === 'pase') window.history.replaceState(null, '', `${window.location.pathname}#pase`)
  }, [materia])

  // CD3: «Practicar hoy» de la lista llega con #para-hoy; la sección existe recién cuando la materia cargó (mismo patrón que #simulacro).
  // L24-b (C432): sin «Para hoy», va a la acción del día: la caja de la semana del final o «Para empezar»; con el examen pasado, «¿Cómo te fue?»; si no, la práctica a medida.
  const yaFueAParaHoy = useRef(false)
  useEffect(() => {
    if (!materia || yaFueAParaHoy.current || window.location.hash !== '#para-hoy') return
    yaFueAParaHoy.current = true
    // L25: en día de simulacro «Para hoy» no tiene botón; la acción está en la caja.
    const sinAccion = document.querySelector('[data-para-hoy][data-sin-accion]') && document.querySelector('[data-semana-del-final]')
    const destino = sinAccion || (document.getElementById('para-hoy') ?? document.querySelector('[data-semana-del-final], [data-para-empezar]') ?? document.querySelector('[data-post-examen]') ?? document.querySelector('[data-practicar-a-medida]'))
    destino?.scrollIntoView?.({ block: 'start' })
  }, [materia])

  // CJ2: «Contar cómo me fue» de la tarjeta llega con #como-te-fue; el bloque existe recién cuando la materia cargó.
  const yaFueAComoTeFue = useRef(false)
  useEffect(() => {
    if (!materia || yaFueAComoTeFue.current || window.location.hash !== '#como-te-fue') return
    yaFueAComoTeFue.current = true
    document.getElementById('como-te-fue')?.scrollIntoView?.({ block: 'start' })
  }, [materia])

  if (noEncontrada) return <PaginaNoEncontrada inicio="/autodidacta" />
  // LS458: un fallo de lectura no es «no existe»: se dice que no cargó y se puede reintentar.
  if (errorDeCarga) return <CargaFallida que={T.queCargamos} detalle={errorDeCarga} onReintentar={() => {
    setErrorDeCarga(null)
    setFechaPrimera(false)
    setVersion((v) => v + 1)
  }} />
  if (!materia) return <Cargando />

  if (trabajo)
    return (
      <TrabajoPractico
        materia={{ id: materia.id, nombre: materia.nombre }}
        temas={trabajo}
        tipoDeTrabajo={tipoDeTrabajo}
        borrador={borradorDelTP ?? undefined}
        elegirOtra={materia.portal ? { href: `/i/${materia.portal.slug}`, texto: TP.elegirOtra } : undefined}
        alTerminar={() => {
          setTrabajo(null)
          setBorradorDelTP(null)
          // La tarjeta de la fecha se volvió a montar sin su «Listo»: «Agendar» queda en el plegado.
          setFechaPrimera(false)
          setVersion((v) => v + 1)
        }}
      />
    )

  const todos = materia.unidades.flatMap((u) => u.topics.map((t) => ({ id: t.id, name: t.name })))
  const hoy = materia.plan[0]
  const dias = materia.fechaExamen ? diasHastaElExamen(new Date(), materia.fechaExamen) : null
  // CD4: una sola cuenta de cuántas preguntas y cuántos minutos; el pedido y los textos salen de acá.
  const diag = diagnosticoDeLaMateria(todos.length)
  // CD7: los temas del diagnóstico, repartidos en todas las unidades; el pedido y los dos conteos usan la misma lista.
  const delDiagnostico = temasDelDiagnostico(materia.unidades)
  const pedirDiagnostico = () => empezar('diagnostico', 'diagnostico', delDiagnostico.map((t) => ({ id: t.id, name: t.name })), diag.preguntas)

  // El simulacro no se guarda (ver `idDeBorrador`): no pisa nada.
  function empezar(...pedido: Parameters<typeof generar>) {
    if (pedido[1] === 'simulacro') {
      botonDelSimulacro.current = botonApretado.current
      return setSimulacroPorConfirmar({ cantidad: pedido[3], armar: () => void generar(...pedido) })
    }
    antes(() => void generar(...pedido))
  }

  async function generar(donde: string, tipo: 'diagnostico' | 'practica' | 'simulacro', temas: { id: string; name: string }[], cantidad: number, minutos?: number, tipos?: QuestionType[]) {
    if (!materia) return
    setEspera(donde)
    setErrorDeGen(null)
    // BW4: el diagnóstico corrige y explica pregunta por pregunta (devolución inmediata, sin Revancha ni pista);
    // sigue midiendo la primera respuesta. Solo el simulacro va de corrido, con la devolución al final.
    const conAlFinal = tipo === 'simulacro'
    const config: QuizConfig = {
      subject: `autodidacta-${materia.id}`,
      subjectName: materia.nombre,
      topics: temas,
      mode: tipo === 'practica' ? 'practico' : 'mixto',
      questionCount: cantidad,
      nivel: materia.nivel,
      ...(conAlFinal ? { devolucion: 'al_final' as const } : {}),
      autodidacta: { programId: materia.id, tipo, ...(materia.portal ? { portal: materia.portal } : {}) },
      ...(minutos ? { limiteMinutos: minutos } : {}),
    }
    // CC1: un solo pedido por cuestionario; el store lo aborta al salir, terminar o empezar otro (`alAbandonar`).
    const corte = new AbortController()
    const res = await pedirGeneracion(
      JSON.stringify({
        subject: materia.nombre,
        subjectUnits: materia.unidades,
        topics: temas,
        mode: config.mode,
        questionCount: cantidad,
        nivel: materia.nivel,
        teacherProgramId: materia.id,
        // E2: lo gratis y el pase se cuentan por tipo, en el servidor.
        autodidactaTipo: tipo,
        // BW2: los tipos que tildó en «Practicá lo que quieras»; sin ellos, la mezcla de la materia.
        ...(tipos && tipos.length > 0 ? { questionTypes: tipos } : {}),
      }),
      // BX1 / CY6: «algo abajo» = diagnóstico hecho o prácticas hechas; el diagnóstico mismo nunca lo tiene. El portal cuenta igual.
      hayAlgoAbajoDe(tipo, materia),
      corte.signal,
    )
    setEspera(null)
    if ('error' in res || ('data' in res && !res.data.questions?.length)) {
      // L40-a (H1): el texto del tope que manda el servidor nombra el pase; sin oferta, se dice sin él.
      const sinOferta = !hayPaseALaVenta(seOfreceElPase({ acceso: materia.acceso, fechaExamen: materia.fechaExamen, hoy: new Date() }) ? materia.precioPase : null, materia.ofertas)
      const { basico } = materia.acceso
      const texto = !('error' in res) ? T.noSePudo : res.topeBasico && basico && sinOferta && !materia.portal ? (tipo === 'diagnostico' ? T.topeDelBasico.diagnosticoSinPase(basico.cupo.diagnostico, fechaLargaDeDiaAR(basico.renuevaEl)) : T.topeDelBasico.practicaSinPase(basico.cupo.practica, fechaLargaDeDiaAR(basico.renuevaEl))) : res.error
      // COM5: el 402 del tope mensual del básico además muestra cómo seguir ahora (pase o, sin cuenta, entrar con Google).
      setErrorDeGen({ donde, texto, ...('error' in res && res.topeBasico ? { topeBasico: true as const } : {}) })
      if ('error' in res && res.sinSalida) setTope({ donde, texto, hasta: Date.now() + (res.segundos ?? ESPERA_SIN_DATO_S) * 1000 })
      return
    }
    // BI2: la foto del estado de antes, recién ahora que hay preguntas, para decir qué cambió al volver.
    if (tipo !== 'diagnostico') dejarFoto(materia.id, { niveles: fotoDeNiveles(materia.estados), resultados: materia.resultados, tipo })
    if ('stream' in res) {
      // CC1: se abre con la primera pregunta verificada; las demás se suman a medida que llegan.
      const { total, primera, seguir, cobro } = res.stream
      // CQ1: el diagnóstico guarda el cobro firmado en su configuración (también en el borrador, para retomarlo).
      if (cobro && config.autodidacta) config.autodidacta.cobro = cobro
      startQuiz(config, [primera], { totalEsperado: total, alAbandonar: () => corte.abort() })
      setActiveView('quiz')
      // `agregarPreguntas` devuelve false si el cuestionario ya se cerró: ahí se corta la lectura.
      void seguir((pregunta) => agregarPreguntas(config, [pregunta]))
        .catch(() => undefined)
        // Con `fin` o con el stream cortado, el total pasa a ser lo que llegó.
        .finally(() => ajustarTotal(config))
      return
    }
    if (res.data.cobro && config.autodidacta) config.autodidacta.cobro = res.data.cobro
    startQuiz(config, res.data.questions)
    setActiveView('quiz')
  }

  const { acceso } = materia
  const topeDe = (donde: string) => (tope?.donde === donde ? tope : null)
  // COM4a · Durante el piloto la cuenta del instituto ve lo mismo que quien tiene el pase (simulacro, sin «cuenta como gratis»).
  const conTodo = Boolean(acceso.pase) || Boolean(materia.pilotoGratis)
  const diagnosticoUsado = !acceso.pase && acceso.quedan.diagnostico === 0
  // COM5 · Con el tope del básico y el cupo de prácticas del mes agotado.
  const topeAgotado = Boolean(acceso.basico) && !puedeGenerar(acceso, 'practica')
  // BV5 · Un invitado del portal: sin pase, fecha, compartir, encuesta, plan ni simulacros; «Practicá lo que quieras» va primero.
  const portal = materia.portal
  // C486: en el portal el motivo del tope lo dice la caja; junto al botón apretado no se repite.
  const errorJuntoAlBoton = portal && errorDeGen?.topeBasico ? null : errorDeGen
  // BY2: lo practicado cuenta como lo hecho: con prácticas y sin diagnóstico también se ven «Para hoy», los temas, el plan y el progreso. CR1: el portal también ve la grilla y el progreso (sin «Para hoy», plan ni pase, que siguen con `!portal`).
  const conResultados = materia.hizoDiagnostico || materia.resultados > 0
  // L18-a: sin resultados no hay caja de la semana del final; lo que falta lo dice «Para empezar» (y el encabezado no lo repite).
  // ux81: sin diagnóstico ni prácticas no queda nada para generar: ni «acá abajo» ni el botón apagado.
  const sinNadaQueGenerar = diagnosticoUsado && !puedeGenerar(acceso, 'practica')
  const faltanEnParaEmpezar = !portal && !conResultados && !sinNadaQueGenerar && avisoDeLaSemanaDelFinal(dias) !== null
  // ux76: sin precio (o sin forma de pagarlo) el pase no se ofrece; el canje de un código sigue.
  const textoDelPase = materia.precioPase ? T.sacarPase(formatearPesos(materia.precioPase)) : null
  const sabidos = materia.estados.filter((e) => e.estado === 'sabido')
  const flojos = temasAReforzar(materia.estados)
  const flojosVigentes = flojos.filter((t) => todos.some((x) => x.name === t))
  const sinEvaluar = temasSinEvaluar(todos.map((t) => t.name), materia.estados)
  const ocultas = filasDelPlan(materia.plan.slice(1)).ocultas
  const { visibles: filasDelResto } = filasDelPlan(materia.plan.slice(1), { completo: planCompleto })
  const separador = indiceDelSeparadorDelPlan(filasDelResto, planCompleto ? 0 : ocultas)
  const pocasRespuestas = temasConPocasRespuestas(todos.map((t) => t.name), materia.estados)
  const temasDeHoy = hoy ? todos.filter((t) => hoy.temas.includes(t.name)) : []
  // L20-a: en la semana del final un día de simulacro es, en «Para hoy», una línea sin botón: si sus temas ya son los que
  // la caja manda a repasar, o (C428) la caja ya ofrece repasar, no se dibuja. Sin cupo sigue, porque dice el motivo y a dónde ir.
  const semanaDelFinal = avisoDeLaSemanaDelFinal(dias)
  const cajaOfreceRepasar = flojos.length > 0 && (semanaDelFinal?.tipo === 'hoy-es-el-examen' || !puedeGenerar(materia.acceso, 'simulacro'))
  const temasYaEnLaCaja = Boolean(hoy && hoy.temas.length > 0 && hoy.temas.every((t) => flojos.includes(t)) && semanaDelFinal?.tipo === 'faltan')
  const paraHoyRepite = Boolean(hoy?.simulacro && semanaDelFinal && (temasYaEnLaCaja || cajaOfreceRepasar) && puedeGenerar(materia.acceso, 'practica'))
  // BK5c: en los días finales el aviso de arriba ya es «hoy, simulacro» con su botón: «Para hoy» no repite la tarjeta.
  // Solo con el simulacro disponible (con el pase): sin él, el aviso no tiene el botón del simulacro y «Para hoy» sigue.
  // CJ2: con una práctica o un simulacro de hoy en la semana del final, «listo por hoy» y lo de mañana los dice el aviso: «Para hoy» no los repite.
  // C538: sin cupo no hay caja, y «listo por hoy» lo dice «Para hoy».
  const hayCaja = hayCajaDeLaSemana({ dias, puedeSimulacro: puedeGenerar(materia.acceso, 'simulacro'), puedePracticar: puedeGenerar(materia.acceso, 'practica') })
  const avisoDiceListo = Boolean(materia.practicoHoy && avisoDeLaSemanaDelFinal(dias)?.tipo === 'faltan' && hayCaja)
  // Y si hoy toca simulacro (no hay «Practicar otra vez»), la caja de «Para hoy» quedaría vacía: no se dibuja.
  const listoYSimulacro = avisoDiceListo && Boolean(hoy?.simulacro)
  const paraHoyVacio = listoYSimulacro || paraHoyRepite
  const juntoAlAviso = Boolean(hoy?.simulacro && hoy.corto && avisoDeLaSemanaDelFinal(dias)?.tipo === 'faltan' && puedeGenerar(materia.acceso, 'simulacro'))

  // L21-a (C413): un solo primario. Con resultados es el de la caja de la semana del final o el de «Para hoy» (las mismas
  // condiciones con que se dibujan); sin resultados, el del diagnóstico si se puede hacer. En el portal «Generar» queda primario.
  const enLaSemana = avisoDeLaSemanaDelFinal(dias)
  const primarioDeParaHoy = Boolean(hoy) && !juntoAlAviso && !paraHoyVacio && puedeGenerar(acceso, 'practica') && (hoy?.simulacro ? enLaSemana === null : !materia.practicoHoy)
  const hayPrimarioDelDia = !portal && (conResultados
    ? primarioDeLaSemana({ dias, puedeSimulacro: puedeGenerar(acceso, 'simulacro'), puedePracticar: puedeGenerar(acceso, 'practica'), hayFlojos: flojos.length > 0, practicoHoy: Boolean(materia.practicoHoy) }) || primarioDeParaHoy
    : puedeGenerar(acceso, 'diagnostico') && !topeDe('diagnostico') && !diagnosticoUsado && diag.preguntas > 0)
  // L21-a (C412): cambiada la fecha en esta visita, «Agendar» sube junto al aviso. C428: puesta por primera vez, va en la
  // tarjeta de la fecha; si no, queda en el plegado.
  const agendarALaVista = fechaCambiada || fechaNueva
  const agendar = (className: string) => (
    <AgendarExamen className={className} materiaId={materia.id} fechaExamen={materia.fechaExamen} portal={Boolean(portal)} vistaPrevia={session?.user?.role === 'DOCENTE'} conCuenta={Boolean(session?.user)} />
  )

  // BI1: practicar a medida, debajo de la práctica de hoy (BJ4). En modo portal va primero (BV5).
  // P2-1: con la caja del pase a la vista, «Practicá» sólo avisa (sin botón); si la caja no se muestra, queda el aviso con su botón.
  // COM4d: en la materia del instituto los pases del instituto reemplazan al de siempre; sin ofertas (sin precios, sin calendario) no hay caja.
  const ofertas = materia.ofertas ?? []
  // Las ofertas son por turno del calendario; con el examen de la materia ya pasado el servidor no manda ninguna (L48-1). Sin ofertas, el pase de siempre (falla hacia lo que ya funciona).
  const sinPaseDeSiempre = ofertas.length > 0
  // L40-a (H1, H2): la oferta del pase de la materia, la misma regla en toda la pantalla.
  const ofreceElPase = seOfreceElPase({ acceso, fechaExamen: materia.fechaExamen, hoy: new Date() })
  const hayCajaDelPase = !materia.pilotoGratis && Boolean(acceso.pase || sinPaseDeSiempre || ofreceElPase)
  const cajaDelPaseVisible = !portal && hayCajaDelPase
  const delInstituto = materia.paseDelInstituto && acceso.pase && String(acceso.pase).slice(0, 10) === materia.paseDelInstituto.hasta ? materia.paseDelInstituto : null
  // CD8: el bloque del pase; sin resultados baja debajo de «Prefiero practicar sin diagnóstico» para que esa opción entre en el primer pantallazo.
  // COM5 + COM4d: con el tope agotado (o su 402) la caja la muestra el bloque del tope: acá no se repite, ni en el portal.
  const conElTope = topeAgotado || Boolean(errorDeGen?.topeBasico)
  // L40-a (H1): pasado el examen y sin ofertas del instituto, el tope del básico solo dice cuándo se renueva.
  const hayPaseEnElTope = hayPaseALaVenta(ofreceElPase ? materia.precioPase : null, ofertas)
  const textoDelTope = errorDeGen?.topeBasico && portal
    ? errorDeGen.texto
    // BAJA 4: el 402 del diagnóstico ya se dice junto a su botón; con prácticas todavía, la caja no habla de ellas.
    : !acceso.basico || (errorDeGen?.topeBasico && (hayPaseEnElTope || (errorDeGen.donde === 'diagnostico' && puedeGenerar(acceso, 'practica'))))
      ? undefined
      : (hayPaseEnElTope ? T.topeDelBasico.practica : T.topeDelBasico.practicaSinPase)(acceso.basico.cupo.practica, fechaLargaDeDiaAR(acceso.basico.renuevaEl))
  // C461 · Sin cupo de prácticas no hay formulario, y el motivo se dice una sola vez: si lo dice «Para hoy» (o el tope del básico), la caja del pase no lo repite.
  const sinCupo = !puedeGenerar(acceso, 'practica')
  const paraHoyALaVista = !portal && conResultados && Boolean(hoy) && !juntoAlAviso && !paraHoyVacio
  const motivoEnParaHoy = paraHoyALaVista && sinCupo && !conElTope
  // ux81: en el tope, con precio y sin forma de pagar, se dice cuánto sale y que todavía no se puede.
  const sinCobro = !acceso.pase && acceso.quedan.practica === 0 && materia.precioPaseSinCobro ? T.paseSinCobro(formatearPesos(materia.precioPaseSinCobro), dias !== null && dias > 0) : undefined
  const bloqueDelPase = portal ? (
    // COM4d: el invitado del portal ve las ofertas y el botón de entrar (nunca un enlace de pago).
    !conElTope && ofertas.length > 0 && <PasesDelInstituto materiaId={materia.id} ofertas={ofertas} invitado volverA={`/i/${portal.slug}`} />
  ) : (
    hayCajaDelPase && !conElTope && (
          <div id="pase" className="scroll-mt-24 space-y-3">
          {/* C461: con el motivo en «Para hoy» y los pases del instituto, la caja de siempre quedaría vacía. */}
          {!(motivoEnParaHoy && sinPaseDeSiempre && !acceso.pase) && (
          <section className="space-y-2 rounded-lg border border-borde bg-superficie-suave p-4" data-pase={acceso.pase ? 'vigente' : 'gratis'}>
            {acceso.pase ? (
              <p className="cuerpo-s text-texto">
                {delInstituto ? PASES_DEL_INSTITUTO.caja.vigente[delInstituto.alcance](fechaCompletaDeDiaAR(delInstituto.hasta)) : T.conPase(fechaCompletaDeDiaAR(acceso.pase))}
              </p>
            ) : (
              <>
                {/* COM5: con el tope del básico lo gratis es del mes; con el cupo agotado, todo esto lo dice el bloque del tope (más abajo del título). */}
                {!motivoEnParaHoy && <p className="cuerpo-s text-texto">{acceso.basico ? T.topeDelBasico.quedan(acceso.quedan.practica ?? 0, examenYaPaso(dias) ? 0 : acceso.quedan.diagnostico ?? 0, fechaLargaDeDiaAR(acceso.basico.renuevaEl)) : T.gratis(acceso.quedan.practica ?? 0, !diagnosticoUsado && !examenYaPaso(dias))}</p>}
                {!sinPaseDeSiempre && <PaseConCodigo materiaId={materia.id} textoDelPase={textoDelPase} sinCobro={sinCobro} dias={dias} />}
              </>
            )}
          </section>
          )}
          {!acceso.pase && ofertas.length > 0 && <PasesDelInstituto materiaId={materia.id} ofertas={ofertas} />}
          </div>
          )
  )

  // L22-b (C421): «Practicar estos temas» es principal solo con diagnóstico y sin primario del día. Mientras genera sigue siéndolo (deshabilitado).
  // C458 · Pasado el examen la acción del día es «¿Cómo te fue?»: ningún botón de generar va primario.
  // C487: la invitada del portal no tiene fecha de examen; allá no hay «ya rindió».
  const yaRindio = !portal && examenYaPaso(dias)
  const fechaPorPedir = pideLaFecha ?? mostrarPonerLaFecha({ portal: Boolean(portal), fechaExamen: materia.fechaExamen, vistaPrevia: session?.user?.role === 'DOCENTE', invitado: !session?.user })
  // C480: con la fecha pedida y resultados, el principal es el de la tarjeta de la fecha.
  const sugerenciaPrincipal = !portal && !yaRindio && !(conResultados && fechaPorPedir) && materia.hizoDiagnostico && !hayPrimarioDelDia && puedeGenerar(acceso, 'practica') && !topeDe('medida')
  const practicar = ({ tituloOculto = false, enPlegado = false } = {}) => (
    <PracticarAMedida
      soloTipos={acceso.pase ? undefined : TIPOS_SIN_PASE}
      tituloOculto={tituloOculto}
      enPlegado={enPlegado}
      conTema={Boolean(portal)}
      todoTildado
      conDatos={conResultados}
      // C421: si la sugerencia (bajo el título o en la tarjeta) es la principal, «Generar» le deja el lugar.
      // C477: mientras se pide la fecha, el principal de la práctica a medida es el de la tarjeta de la fecha.
      // C486: en el portal, con la caja del tope a la vista, el principal es el de la caja.
      secundario={(Boolean(portal) && conElTope) || yaRindio || hayPrimarioDelDia || (conResultados && fechaPorPedir) || (Boolean(sugerenciaDelServidor || sugerenciaEnLaTarjeta) && sugerenciaPrincipal)}
      idEstado="autodidacta-generando"
      esperando={espera === 'medida'}
      error={errorJuntoAlBoton?.donde === 'medida' && !topeDe('medida') ? errorJuntoAlBoton.texto : null}
      unidades={materia.unidades}
      estados={materia.estados}
      deshabilitado={generando || sinCupo || Boolean(topeDe('medida'))}
      aviso={topeDe('medida') && <p role="alert" data-error-de-generacion="">{topeDe('medida')?.texto}</p>}
      area={materia.area}
      onEmpezar={(temas, cantidad, tipos) => empezar('medida', 'practica', temas, cantidad, undefined, tipos)}
      tipoSugerido={tipoDeTrabajoSugerido(materia.area)}
      alTrabajoPractico={(temas, tipo) => {
        // BI2: también el TP deja una foto, así al volver se ve «Qué cambió» (sólo si se guardó un resultado nuevo).
        dejarFoto(materia.id, { niveles: fotoDeNiveles(materia.estados), resultados: materia.resultados, tipo: 'trabajo' })
        setTipoDeTrabajo(tipo)
        setTrabajo(temas.map((t) => t.name))
        window.scrollTo({ top: 0 })
      }}
    />
  )

  // C461 · Sin cupo y sin caja ni bloque del tope que lo digan (portal, o pasado el examen sin ofertas), quedan el motivo y el pase, sin formulario.
  const motivoSinFormulario = !cajaDelPaseVisible && !conElTope && !acceso.basico && (
    <div className="cuerpo-s space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">
      <p>{T.gratis(acceso.quedan.practica ?? 0)}</p>
      {!sinPaseDeSiempre && ofreceElPase && <PaseConCodigo materiaId={materia.id} textoDelPase={textoDelPase} sinCobro={sinCobro} dias={dias} />}
    </div>
  )
  // C460 · El formulario llega plegado si hay otra acción del día: «¿Cómo te fue?», poner la fecha (C477), el botón de «Para hoy», el de la semana del final o la sugerencia.
  // `fechaPrimera`: recién puesta, el plan todavía se está leyendo y el plegado no se abre en ese rato.
  const hayOtraAccion =
    yaRindio ||
    fechaPorPedir ||
    fechaPrimera ||
    (paraHoyALaVista && (hoy?.simulacro ? !semanaDelFinal : temasDeHoy.length > 0)) ||
    (semanaDelFinal !== null && (semanaDelFinal.tipo === 'faltan' || flojos.length > 0)) ||
    Boolean(sugerenciaDelServidor || sugerenciaEnLaTarjeta)
  const practicarAbierto = !hayOtraAccion || espera === 'medida' || errorDeGen?.donde === 'medida'
  if (practicarAbierto !== pedia) {
    setPedia(practicarAbierto)
    if (practicarAbierto) setPracticarDesplegado(true)
  }

  const alPracticarLosTemas: ((nombres: string[]) => void) | undefined = puedeGenerar(acceso, 'practica') && !generando && !topeDe('medida') ? (nombres) => void empezar('medida', 'practica', todos.filter((t) => nombres.includes(t.name)), PREGUNTAS_POR_DIA) : undefined
  // L24-a (C431): con la sugerencia a la vista (bajo el título o en la tarjeta), sus temas no repiten el botón en «Lo que tenés que reforzar».
  // Son los temas que se dibujan (los de la tarjeta los avisa ella). Con el tope de IA el botón de la sugerencia queda apagado: los temas lo recuperan.
  const temasSugeridos = portal || topeDe('medida') ? [] : sugerenciaDelServidor?.temas ?? sugerenciaEnLaTarjeta ?? []
  const tarjetaDelCurso = (
    <CompartirConElDocente enSuLugar={enSuLugar} sinSugerencia={enSuLugar && sugerenciaDelServidor !== null} alSalir={() => setSalioDelCurso(true)} key={`curso-${materia.id}`} materiaId={materia.id} hizoDiagnostico={materia.hizoDiagnostico} tienePase={conTodo} alPracticar={alPracticarLosTemas} secundario={!sugerenciaPrincipal} alMostrarSugerencia={setSugerenciaEnLaTarjeta} />
  )
  const pedidos = (
    <>
      {/* BR8: lo que pide algo al alumno va DESPUÉS de la práctica. «Compartir con tu profe» (BR3) queda en una línea si ya contestó,
          o completo si nunca contestó (solo en una materia que vino de un programa compartido: el componente lo averigua). */}
      <CompartirConProfe key={`compartir-${materia.id}`} materiaId={materia.id} />
      {/* BZ2: si la materia está en un curso del instituto, la casilla del curso (hacia la docente, sin marcar al sumarse). La de arriba se oculta sola en ese caso.
          BZ5: la tarjeta la dibuja `CompartirConElDocente` (montado bajo el título): arriba si la alumna recién se sumó, o acá si ya decidió. */}
      <div id={LUGAR_DE_LA_TARJETA_DEL_CURSO} className="space-y-3 empty:hidden">{enSuLugar && tarjetaDelCurso}</div>
    </>
  )

  return (
    <div
      className="mx-auto max-w-xl space-y-6 py-6"
      data-materia-autodidacta={materia.id}
      // LS28: Safari no da foco al botón con el clic; se guarda el botón apretado desde el evento.
      onClickCapture={(e) => {
        botonApretado.current = (e.target as Element).closest('button')
      }}
    >
      {/* CL1: lo empezado en esta materia (práctica o diagnóstico) se ofrece al entrar: no genera nada ni descuenta un uso. */}
      <BorradorDePractica id={`materia-${materia.id}`} callado={llegoConTema} />
      {avisoDeLoEmpezado}
      <ConfirmarAccion
        abierto={simulacroPorConfirmar !== null}
        titulo={T.confirmarSimulacro.titulo(simulacroPorConfirmar?.cantidad ?? 0)}
        textoConfirmar={T.confirmarSimulacro.si}
        textoCancelar={T.confirmarSimulacro.no}
        confirmarComo="principal"
        alConfirmar={() => {
          simulacroPorConfirmar?.armar()
          setSimulacroPorConfirmar(null)
        }}
        alCancelar={() => setSimulacroPorConfirmar(null)}
        alCerrarFoco={(e) => {
          e.preventDefault()
          botonDelSimulacro.current?.focus()
        }}
      />
      {/* CM1: lo mismo con el trabajo práctico empezado (después del cuestionario, si hay los dos): seguir no genera nada. */}
      <BorradorDelTrabajoPractico
        materiaId={materia.id}
        materiaNombre={materia.nombre}
        alSeguir={(b) => {
          setTipoDeTrabajo(b.tipoDeTrabajo)
          setBorradorDelTP(b)
          setTrabajo(b.temas)
          window.scrollTo({ top: 0 })
        }}
      />
      {portal ? (
        <Link href={`/i/${portal.slug}`} aria-label={TP.volver(portal.nombre)} className="nota inline-flex min-h-11 max-w-full items-center gap-1 text-texto-suave hover:text-texto">
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" strokeWidth={TRAZO_ICONO} /> <span className="truncate" title={TP.volver(portal.nombre)}>{TP.volver(portal.nombre)}</span>
        </Link>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4">
          <Link href="/autodidacta" className="nota inline-flex min-h-11 items-center gap-1 text-texto-suave hover:text-texto">
            <ArrowLeft className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} /> {T.volver}
          </Link>
          {/* COM9b: la cuenta que vino del portal vuelve a la portada de su instituto (el dato lo lee el servidor). */}
          {materia.volverAlInstituto && (
            <Link href={`/i/${materia.volverAlInstituto.slug}`} aria-label={TP.volver(materia.volverAlInstituto.nombre)} className="nota inline-flex min-h-11 max-w-full items-center gap-1 text-texto-suave hover:text-texto">
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" strokeWidth={TRAZO_ICONO} /> <span className="truncate" title={TP.volver(materia.volverAlInstituto.nombre)}>{TP.volver(materia.volverAlInstituto.nombre)}</span>
            </Link>
          )}
        </div>
      )}
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{materia.nombre}</h1>
        {materia.ultimaPractica && (
          <p className="cuerpo-s text-texto-suave" data-ultima-practica="">
            {T.ultimaPractica(materia.ultimaPractica.correctas, materia.ultimaPractica.total, materia.ultimaPractica.fecha ? fechaCortaAR(materia.ultimaPractica.fecha) : null)}
          </p>
        )}
        {/* C428: el bloque de la fecha (fecha, cambiarla, aviso y «Agendar») va junto y antes de la sugerencia de la docente. */}
        {!portal && materia.fechaExamen && dias !== null && (
          <p className="cuerpo-s text-texto-suave">
            {dias < 0
              ? T.examenFue(fechaCompletaDeDiaAR(materia.fechaExamen))
              : faltanEnParaEmpezar
                ? T.examenEl(fechaCompletaDeDiaAR(materia.fechaExamen))
                : `${T.examenEl(fechaCompletaDeDiaAR(materia.fechaExamen))} · ${T.faltan(dias)}`}
          </p>
        )}
        {/* L18-a: de la materia, arriba queda solo la fecha; el nombre, los temas y el calendario van después de «Para hoy». */}
        {!portal && !pideLaFecha && (
          <CambiarFechaDelExamen
            className="pt-3"
            materiaId={materia.id}
            fechaExamen={materia.fechaExamen}
            // U2: el plan hasta el examen cambia con la fecha: se vuelve a leer.
            onCambio={() => { setFechaCambiada(true); setFechaNueva(false); setFechaPrimera(false); setVersion((v) => v + 1) }}
          />
        )}
        {/* C398: el aviso de volver a agendar, junto a la fecha; C412: con él, el botón. */}
        {!portal && <AvisoDeAgendar fechaExamen={materia.fechaExamen} vistaPrevia={session?.user?.role === 'DOCENTE'} conCuenta={Boolean(session?.user)} fechaCambiada={fechaCambiada} fechaNueva={fechaNueva} />}
        {!portal && agendarALaVista && agendar('pt-2')}
        {/* BZ5: «Te sumaste a «{curso}»» y la tarjeta del curso, después del bloque de la fecha, solo para quien todavía no decidió. */}
        {!portal && !enSuLugar && tarjetaDelCurso}
        {!portal && sugerenciaDelServidor && <div className="pt-2"><SugerenciaDelDocente docente={sugerenciaDelServidor.docente} temas={sugerenciaDelServidor.temas} hizoDiagnostico={materia.hizoDiagnostico} tienePase={conTodo} alPracticar={alPracticarLosTemas} secundario={!sugerenciaPrincipal} /></div>}
        {/* BI7d: lo que cambió con la práctica, justo debajo del encabezado. Siempre montado (BI2). */}
        <QueCambio
          cambios={cambios}
          temasActuales={todos.map((t) => t.name)}
          onPracticar={puedeGenerar(acceso, 'practica') ? (nombres) => void empezar('cambio', 'practica', todos.filter((t) => nombres.includes(t.name)), PREGUNTAS_POR_DIA) : undefined}
          ocupado={generando || Boolean(topeDe('cambio'))}
          cuentaComoGratis={!conTodo && acceso.quedan.practica !== null}
          sinNivelTodavia={progresoPorUnidad(materia.unidades, materia.estados).every((u) => u.resumen.sinDatos === u.resumen.total)}
        />
        {/* ux67: al volver otro día no hay «Qué cambió»: lo que queda a reforzar se dice igual, arriba de «Listo por hoy». */}
        {flojosVigentes.length > 0 && !(cambios && paraReforzarDeLaPractica(cambios)) && <p className="cuerpo-s break-words text-texto" data-para-reforzar="">{AUTODIDACTA_PROGRESO.paraReforzar(listaEnFrase(flojosVigentes.slice(0, 3)))}</p>}
        {espera === 'cambio' && <EsperaDePreguntas id="autodidacta-generando" />}
        {errorJuntoAlBoton?.donde === 'cambio' && !generando && <ErrorDeGeneracion texto={errorJuntoAlBoton.texto} />}
        {/* BK4: si el botón «Practicar <tema>» no pudo armar la práctica, se dice acá (región siempre montada). */}
        <div role="status">{avisoPedido && <p className="cuerpo-s text-texto">{avisoPedido}</p>}</div>
      </header>
      {/* L13.1-a (C336): sin fecha no hay plan ni calendario; solo a la alumna con cuenta. La tarjeta decide si se dibuja. */}
      <PonerLaFecha
        key={`fecha-${materia.id}`}
        materiaId={materia.id}
        fechaExamen={materia.fechaExamen}
        portal={Boolean(portal)}
        vistaPrevia={session?.user?.role === 'DOCENTE'}
        invitado={!session?.user}
        conResultados={conResultados}
        proximaMesa={materia.proximaMesa}
        alCambiarVisible={setPideLaFecha}
        alGuardar={() => { setFechaPrimera(true); setFechaCambiada(false); setFechaNueva(false); setVersion((v) => v + 1) }}
        sinAgendar={agendarALaVista}
      />
      {/* COM5 · El tope mensual del básico: el texto (si el 402 no lo puso ya junto al botón), cómo seguir ahora y, sin cuenta, entrar con Google.
          La caja de los pases es el punto de enganche: COM4d la reemplaza por la del instituto. */}
      {(errorDeGen?.topeBasico || topeAgotado) && !generando && (portal || textoDelTope || hayPaseEnElTope) && (
        <div id="pase" className="scroll-mt-24">
          <TopeDelBasico
            invitado={Boolean(portal)}
            volverA={portal ? `/i/${portal.slug}` : undefined}
            texto={textoDelTope}
            cajaDePases={
              ofertas.length > 0 ? (
                <PasesDelInstituto materiaId={materia.id} ofertas={ofertas} />
              ) : (
                ofreceElPase && <PaseConCodigo materiaId={materia.id} textoDelPase={textoDelPase} sinCobro={sinCobro} dias={dias} />
              )
            }
          />
        </div>
      )}

      {/* CD4: sin resultados, lo primero es el diagnóstico (único botón primario); «Practicá lo que quieras» queda plegado más abajo. */}
      {/* C473: pasado el examen no hay plan posible; la acción del día es «¿Cómo te fue?». */}
      {!portal && !conResultados && !yaRindio && !sinNadaQueGenerar && (
        <section className="scroll-mt-24 space-y-2 rounded-lg border-2 border-accion bg-accion-tenue p-4" aria-labelledby="para-empezar" data-para-empezar="">
          <h2 id="para-empezar" className="titulo-m scroll-mt-24 text-texto">
            {T.paraEmpezar}
          </h2>
          {faltanEnParaEmpezar && dias !== null && <p className="cuerpo-s font-semibold text-texto">{T.faltan(dias)}</p>}
          <p className="cuerpo-s text-texto">{T.paraEmpezarDetalle(diag.minutos, materia.fechaExamen ? fechaCompletaDeDiaAR(materia.fechaExamen) : null)}</p>
          {/* BX3: si el diagnóstico gratis ya se usó, el motivo va junto al botón. */}
          {diagnosticoUsado && !topeDe('diagnostico') && (
            <p id="autodidacta-diagnostico-usado" className="cuerpo-s text-texto">
              {T.diagnosticoUsadoPracticar}
            </p>
          )}
          <Boton
            disabled={generando || diag.preguntas === 0 || !puedeGenerar(acceso, 'diagnostico') || Boolean(topeDe('diagnostico'))}
            aria-describedby={topeDe('diagnostico') ? 'autodidacta-tope' : diagnosticoUsado ? 'autodidacta-diagnostico-usado' : undefined}
            onClick={pedirDiagnostico}
          >
            {T.hacerDiagnostico}
          </Boton>
          {espera === 'diagnostico' && <EsperaDePreguntas id="autodidacta-generando" />}
          {errorDeGen?.donde === 'diagnostico' && !generando && <ErrorDeGeneracion id={topeDe('diagnostico') ? 'autodidacta-tope' : undefined} texto={errorDeGen.texto} />}
        </section>
      )}

      {/* BK3: pasó la fecha → «¿Cómo te fue?»; con 7 días o menos → la semana del final.
          BR8: después del examen, «¿Cómo te fue?» y la encuesta del examen van juntas, en un solo bloque (no tres tarjetas
          apiladas: «Compartir con tu profe» baja al lugar de siempre, debajo de la práctica). */}
      {!portal && examenYaPaso(dias) && (
        <div className="scroll-mt-24 space-y-3" data-post-examen="">
          <ComoTeFue materiaId={materia.id} fechaExamen={materia.fechaExamen} alCambiarLaFecha={() => { setFechaNueva(true); setFechaPrimera(false); setVersion((v) => v + 1) }} />
          {/* BR4: la encuesta, no bloqueante y una sola vez por momento; junto a «¿Cómo te fue?». */}
          <Encuesta key={`post-${materia.id}`} materiaId={materia.id} momento="post_examen" inicial={encuestaDelExamenInicial} />
        </div>
      )}
      {!portal && conResultados && (
      <SemanaDelFinal
        dias={dias}
        puedeSimulacro={puedeGenerar(acceso, 'simulacro')}
        puedePracticar={puedeGenerar(acceso, 'practica')}
        ocupado={generando}
        hayFlojos={flojos.length > 0}
        practicoHoy={Boolean(materia.practicoHoy)}
        sinPase={!conTodo}
        manana={materia.manana}
        onSimulacro={() => empezar('final', 'simulacro', todos, SIMULACRO_CORTO.preguntas, SIMULACRO_CORTO.minutos)}
        onRepasarLoFlojo={() => empezar('final', 'practica', todos.filter((t) => flojos.includes(t.name)), PREGUNTAS_POR_DIA)}
        onPracticarTodo={() => empezar('final', 'practica', todos, PREGUNTAS_POR_DIA)}
        temasDeHoy={juntoAlAviso ? hoy?.temas : undefined}
      />
      )}
      {espera === 'final' && <EsperaDePreguntas id="autodidacta-generando" />}
      {errorDeGen?.donde === 'final' && !generando && <ErrorDeGeneracion texto={errorDeGen.texto} />}
      {/* BJ9: «Para hoy», justo debajo de la fecha del examen y antes de los temas; el DOM sigue al orden visual. Junta el
          repaso espaciado (X2) y la práctica de hoy (BJ4). */}
      {!portal && conResultados && (!hoy || juntoAlAviso || paraHoyVacio) && !generando && <RepasarHoy materia={materia.nombre} nivel={materia.nivel} inicial={repasoInicial} version={materia.practicas} />}
      {!portal && conResultados && hoy && !juntoAlAviso && !paraHoyVacio && (
        <section className="space-y-3" aria-labelledby="para-hoy" data-para-hoy="" data-sin-accion={hoy.simulacro && semanaDelFinal ? '' : undefined}>
          <h2 id="para-hoy" className="titulo-m scroll-mt-24 text-texto">
            {T.paraHoy}
          </h2>
          {!generando && <RepasarHoy materia={materia.nombre} nivel={materia.nivel} nivelTitulo={3} inicial={repasoInicial} version={materia.practicas} />}
          {/* C475: sin cupo no hay nada que apretar, así que no lleva el marco de acción. */}
          <div data-practica-de-hoy="" className={cn('space-y-2 rounded-lg p-4', sinCupo ? 'border border-borde bg-superficie-tarjeta' : 'border-2 border-accion bg-accion-tenue')}>
            <p className={cn('etiqueta', sinCupo ? 'text-texto-suave' : 'text-accion')}>{T.hoy}</p>
            {/* CI2: con una práctica o un simulacro de hoy, «Listo por hoy» y qué toca mañana; no es región viva (se ve al cargar). */}
            {/* ux76: sin prácticas no hay «listo por hoy» ni se promete lo de mañana. */}
            {avisoDiceListo || (materia.practicoHoy && sinCupo && !conElTope) ? null : materia.practicoHoy ? (
              <>
                <p className="cuerpo-s font-semibold text-texto" data-listo-por-hoy="">
                  {T.paraHoyListo}
                </p>
                {!sinCupo && textoDeManana(materia.manana, undefined, !conTodo) && (
                  <p className="cuerpo-s text-texto" data-manana="">
                    {textoDeManana(materia.manana, undefined, !conTodo)}
                  </p>
                )}
              </>
            ) : (
              <p className="cuerpo-s text-texto">{hoy.corto ? (conTodo ? T.semanaDelFinal.simulacroCorto : T.semanaDelFinal.repasoCorto)(hoy.temas.join(' · ')) : hoy.simulacro ? (conTodo ? T.diaDeSimulacro : T.diaDeRepaso) : hoy.temas.join(' · ')}</p>
            )}
            {/* L18-a: la práctica, el repaso del día o, sin cupo, a dónde ir (C396). C398: en la semana del final la acción
                es la de la caja de arriba: acá no se suma otro botón que gaste una práctica. */}
            {sinCupo ? (
              conElTope ? null : <p className="cuerpo-s text-texto" data-sin-cupo-hoy="">
                {T.sinCupoHoy(Boolean(acceso.basico))}
                <AnclaASeccion destino="progreso-unidades" className="font-semibold text-accion underline hover:text-accion-hover">
                  {T.sinCupoHoyEnlace}
                </AnclaASeccion>
                .
              </p>
            ) : hoy.simulacro ? (
              avisoDeLaSemanaDelFinal(dias) === null && <Boton disabled={generando || todos.length === 0} onClick={() => empezar('hoy', 'practica', temasDeHoy.length > 0 ? temasDeHoy : todos, PREGUNTAS_POR_DIA)}>
                {T.repasoDeHoy}
              </Boton>
            ) : (
              <Boton
                variante={materia.practicoHoy ? 'secundario' : undefined}
                disabled={generando || temasDeHoy.length === 0}
                onClick={() => empezar('hoy', 'practica', temasDeHoy, PREGUNTAS_POR_DIA)}
              >
                {materia.practicoHoy ? T.paraHoyOtraVez : T.practicaDeHoy}
              </Boton>
            )}
            {/* CJ2: sin pase, esta práctica es una de las gratis (un hecho de hoy; no cambia qué descuenta). */}
            {!hoy.simulacro && materia.practicoHoy && puedeGenerar(acceso, 'practica') && !conTodo && !(avisoDiceListo && flojos.length > 0) && (
              <p className="nota text-texto-suave" data-cuenta-como-gratis="">
                {T.cuentaComoGratis}
              </p>
            )}
            {espera === 'hoy' && <EsperaDePreguntas id="autodidacta-generando" />}
            {errorDeGen?.donde === 'hoy' && !generando && <ErrorDeGeneracion texto={errorDeGen.texto} />}
          </div>
        </section>
      )}

      {/* C461 · Sin cupo, la salida va pegada al motivo. */}
      {!portal && sinCupo && bloqueDelPase}
      {!portal && sinCupo && motivoSinFormulario}

      {/* L20-a (C408): «Tu avance» va después de la acción del día; en el portal va después de «Elegí qué practicar» (más arriba). Solo con resultados. */}
      {!portal && <ResumenDeAvance unidades={materia.unidades} estados={materia.estados} conResultados={conResultados} />}

      {/* L18-a: lo que se toca de vez en cuando, plegado. */}
      {!portal && (
        <details className="group rounded-lg border border-borde bg-superficie-tarjeta" data-ajustes-de-la-materia="">
          <ResumenDesplegable className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-4 font-semibold text-texto">{T.ajustesYCalendario}</ResumenDesplegable>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-3 px-4 pb-4 pt-1" data-cambiar-de-la-materia>
            {/* LS24: el nombre se puede corregir (por ejemplo, si quedó sin tildes). */}
            <CambiarNombre className="has-[form]:basis-full" id={materia.id} nombre={materia.nombre} alCambiar={() => setVersion((v) => v + 1)} />
            {/* CH1: quitar y volver a poner temas. No se dibuja en materias de un programa compartido o de un curso. */}
            {materia.temasEditables && <EditarTemas className="has-[form]:basis-full" id={materia.id} unidades={materia.unidades} quitados={materia.temasQuitados ?? []} alGuardar={() => setVersion((v) => v + 1)} />}
            {/* CO1: sumar temas escribiéndolos; solo donde se pueden editar. */}
            {materia.temasEditables && <SumarTemas className="has-[form]:basis-full" id={materia.id} unidades={materia.unidades} alGuardar={() => setVersion((v) => v + 1)} />}
            {/* CG1: el examen y un recordatorio diario, al calendario del celular. */}
            {!agendarALaVista && !fechaPrimera && agendar('basis-full')}
          </div>
        </details>
      )}

      {!portal && conResultados && pedidos}

      {/* E2: el pase por materia, o lo gratis que queda.
          BS2: con el examen vencido y sin pase, el cartel se esconde hasta que conteste «¿Cómo te fue?»: si va a rendir de nuevo
          o a recursar, la fecha nueva hace que `examenYaPaso` sea falso y el cartel vuelve solo. Con el pase vigente se ve igual
          (informa, no ofrece). */}
      {conResultados && (portal || !sinCupo) && bloqueDelPase}

      {/* BV5: en modo portal «Practicá lo que quieras» va primero, también sin diagnóstico; el diagnóstico es una tarjeta opcional al final. */}
      {portal && (sinCupo ? motivoSinFormulario : practicar())}
      {portal && <ResumenDeAvance unidades={materia.unidades} estados={materia.estados} conResultados={conResultados} />}
      {/* CW3: el repaso del portal va DESPUÉS de «Practicá lo que quieras» (C176); sin preguntas la tarjeta no se dibuja. */}
      {portal && conResultados && !generando && <RepasarHoy materia={materia.nombre} nivel={materia.nivel} inicial={repasoInicial} version={materia.practicas} />}
      {/* COM6b: la mesa del calendario del instituto terminó y todavía no contestó: «¿Cómo te fue?» sin archivo ni fecha. */}
      {portal && materia.comoTeFuePendiente && <ComoTeFue portal materiaId={materia.id} />}

      {/* BX2: con cuenta, «Practicá lo que quieras» también va sin diagnóstico; el diagnóstico queda como tarjeta opcional debajo. */}
      {!portal && !conResultados && !sinCupo && (
        <>
        {/* L70: un encabezado adentro de <summary> no se anuncia como tal; va oculto a la vista, antes del desplegable. */}
        <h2 className="sr-only">{yaRindio ? T.practicar.titulo : T.practicarSinDiagnostico}</h2>
        <details
          ref={abrirSiLoPidio}
          // CD4: abierto cuando no hay diagnóstico para hacer (usado, tope, sin acceso) o hay una práctica esperando o con error.
          // C480: pasado el examen, que falte el diagnóstico no lo abre.
          open={(!yaRindio && (!puedeGenerar(acceso, 'diagnostico') || Boolean(topeDe('diagnostico')) || diagnosticoUsado)) || espera === 'medida' || errorDeGen?.donde === 'medida' || undefined}
          className="group rounded-lg border border-borde bg-superficie-tarjeta"
          data-practicar-plegado=""
        >
          <ResumenDesplegable className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-4 font-semibold text-texto">
            {/* C473: pasado el examen no hay diagnóstico del que hablar. */}
            {yaRindio ? T.practicar.titulo : T.practicarSinDiagnostico}
          </ResumenDesplegable>
          <div className="p-4 pt-0">{practicar({ tituloOculto: yaRindio, enPlegado: true })}</div>
        </details>
        </>
      )}
      {!conResultados && (portal || !sinCupo) && bloqueDelPase}

      <>
        {conResultados && (
        <>
          {/* BK5c: lo que explica los «Todavía sin datos» va ANTES de la lista, no al final de la página. */}
          {/* C480: pasado el examen no se pide el diagnóstico; sin esa frase el párrafo puede quedar vacío y no se dibuja. */}
          {/* C487: este párrafo sigue mirando la fecha también en el portal (C480). */}
          {((sinEvaluar > 0 && (materia.hizoDiagnostico || !examenYaPaso(dias))) || pocasRespuestas > 0) && (
            <p className="cuerpo-s text-texto" data-sin-evaluar="">
              {materia.hizoDiagnostico ? (
                T.sinDatosAviso(sinEvaluar, pocasRespuestas)
              ) : (
                <>
                  {sinEvaluar > 0 && !portal && !examenYaPaso(dias) && T.sinDatosSinDiagnostico(todos.length - sinEvaluar, todos.length)}
                  {sinEvaluar > 0 && portal && !examenYaPaso(dias) && (
                    <>
                      {T.sinDatosSinDiagnosticoPartes(todos.length - sinEvaluar, todos.length).antes}
                      <AnclaASeccion destino="diagnostico-opcional" className="font-semibold text-accion underline hover:text-accion-hover">{SIN_DIAGNOSTICO_ENLACE}</AnclaASeccion>
                      {SIN_DIAGNOSTICO_DESPUES}
                    </>
                  )}
                  {sinEvaluar > 0 && !examenYaPaso(dias) && pocasRespuestas > 0 ? ' ' : ''}
                  {pocasRespuestas > 0 ? T.sinDatosAviso(0, pocasRespuestas) : ''}
                </>
              )}
            </p>
          )}
          {/* L18-c: con «Lo que ya sabés» escondido, la nota de por qué todavía no hay «Bien» queda suelta. */}
          {/* C436: en el portal el único párrafo de advertencia es el de arriba. */}
          {!portal && sabidos.length === 0 && materia.resultados > 0 && <p className="nota text-texto-suave" data-sin-bien-aun="">{T.sinBienAun}</p>}
          <section className={`grid items-start gap-3 ${sabidos.length > 0 ? 'sm:grid-cols-2' : ''}`}>
            <LoQueYaSabes temas={sabidos.map((e) => e.tema)} />
            {/* L20-b · Sin temas para reforzar, la caja no es naranja. */}
            <div className={`space-y-1 rounded-lg border border-borde p-4 ${flojos.length > 0 ? 'bg-flojo-fondo' : 'bg-superficie-tarjeta'}`}>
              <h2 className={`etiqueta ${flojos.length > 0 ? 'text-flojo' : 'text-texto'}`}>{T.loQueReforzar}</h2>
              <TemasAReforzar
                temas={flojos}
                yaOfrecidos={[...(topeDe('cambio') ? [] : ofrecidosPorElCambio(cambios, todos.map((t) => t.name))), ...temasSugeridos]}
                temaEnEspera={espera?.startsWith('tema:') ? espera.slice(5) : null}
                puedePracticar={puedeGenerar(acceso, 'practica')}
                ocupado={generando}
                onPracticar={(tema) => empezar(`tema:${tema}`, 'practica', todos.filter((t) => t.name === tema), 5)}
              />
              {errorJuntoAlBoton?.donde.startsWith('tema:') && !generando && <ErrorDeGeneracion texto={errorJuntoAlBoton.texto} />}
            </div>
          </section>

          {/* C460 · Plegado: no compite con la acción del día ni entierra el plan y el progreso. */}
          {!portal && !sinCupo && (
            <>
            <h2 className="sr-only">{T.practicar.titulo}</h2>
            <details
              ref={abrirSiLoPidio}
              open={practicarDesplegado}
              onToggle={(e) => setPracticarDesplegado(e.currentTarget.open)}
              className="group rounded-lg border border-borde bg-superficie-tarjeta"
              data-practicar-plegado=""
            >
              <ResumenDesplegable className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-4 font-semibold text-texto">
                {T.practicar.titulo}
              </ResumenDesplegable>
              <div className="p-4 pt-0">{practicar({ tituloOculto: true, enPlegado: true })}</div>
            </details>
            </>
          )}
        </>
        )}
        {!portal && !materia.hizoDiagnostico && conResultados && !yaRindio && !sinNadaQueGenerar && (
        <section className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h2 className="titulo-m text-texto">{T.diagnostico}</h2>
          <p className="cuerpo-s text-texto-suave">{T.diagnosticoDetalle(diag.preguntas)}</p>
          {/* BX3: si el diagnóstico gratis ya se usó, el motivo va junto al botón. */}
          {diagnosticoUsado && !topeDe('diagnostico') && (
            <p id="autodidacta-diagnostico-usado" className="cuerpo-s text-texto">
              {T.diagnosticoUsado}
            </p>
          )}
          {/* L20-a (C408): con resultados el primario es el de la práctica del día. */}
          <Boton
            variante="secundario"
            disabled={generando || diag.preguntas === 0 || !puedeGenerar(acceso, 'diagnostico') || Boolean(topeDe('diagnostico'))}
            aria-describedby={topeDe('diagnostico') ? 'autodidacta-tope' : diagnosticoUsado ? 'autodidacta-diagnostico-usado' : undefined}
            onClick={pedirDiagnostico}
          >
            {T.hacerDiagnostico}
          </Boton>
          {espera === 'diagnostico' && <EsperaDePreguntas id="autodidacta-generando" />}
          {errorDeGen?.donde === 'diagnostico' && !generando && <ErrorDeGeneracion id={topeDe('diagnostico') ? 'autodidacta-tope' : undefined} texto={errorDeGen.texto} />}
        </section>
        )}
      </>

      {/* BR8: sin diagnóstico, lo que se pide va debajo del botón del diagnóstico (con diagnóstico, debajo de «Para hoy»). */}
      {!portal && !conResultados && pedidos}

      {/* C474: pasado el examen, sin pase para hacerlo, la tarjeta quedaría vacía. */}
      {!portal && !(yaRindio && !puedeGenerar(acceso, 'simulacro')) && (
      <section className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" aria-labelledby="simulacro">
        <h2 id="simulacro" className="titulo-m text-texto">
          {T.simulacro}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.simulacroDetalle}</p>
        <p className="cuerpo-s font-semibold text-texto">{T.nuncaReales}</p>
        {!puedeGenerar(acceso, 'simulacro') && <p className="cuerpo-s text-texto-suave">{T.conPaseSimulacros}</p>}
        {puedeGenerar(acceso, 'simulacro') && (
          <div className="flex flex-wrap gap-2">
            {SIMULACROS.map((s) => (
              <Boton key={s.preguntas} variante="secundario" disabled={generando} onClick={() => empezar('simulacro', 'simulacro', todos, s.preguntas, s.minutos)}>
                {T.empezarSimulacro(s.preguntas, s.minutos)}
              </Boton>
            ))}
          </div>
        )}
        {espera === 'simulacro' && <EsperaDePreguntas id="autodidacta-generando" />}
        {errorDeGen?.donde === 'simulacro' && !generando && <ErrorDeGeneracion texto={errorDeGen.texto} />}
      </section>
      )}


      {conResultados && (
        <>
          {!portal && filasDelResto.length > 0 && (
            <section className="space-y-2" aria-labelledby="plan">
              <h2 id="plan" className="titulo-m text-texto">
                {T.plan}
              </h2>
              {/* C693 · Sin cupo los días del plan no se pueden practicar: el mismo aviso corto de la lista. Se dice una sola vez (C461): no si ya lo dicen «Para hoy» o el bloque del tope. */}
              {sinCupo && !conElTope && !motivoEnParaHoy && (
                <p className="cuerpo-s text-texto" data-plan-sin-cupo="">
                  {T.lista.sinCupo}
                </p>
              )}
              {/* ux76: en el tope, para seguir el plan hace falta el pase (solo si está a la venta). */}
              {sinCupo && !conTodo && hayPaseEnElTope && <p className="cuerpo-s text-texto">{T.planPideElPase}</p>}
              <ol role="list" id="plan-filas" className="space-y-1">
                {filasDelResto.map((d, i) => (
                  <Fragment key={d.fecha}>
                    {i === separador && <li className="nota pt-2 font-semibold text-texto">{T.separadorDelPlan}</li>}
                    <li className="nota grid grid-cols-[5.5rem_1fr] gap-x-3 text-texto-suave">
                      <span className="whitespace-nowrap tabular-nums">{fechaDeFilaDelPlan(d.fecha)}</span>
                      <span className="min-w-0 break-words text-texto">{d.corto ? (conTodo ? T.semanaDelFinal.simulacroCorto : T.semanaDelFinal.repasoCorto)(d.temas.join(' · ')) : d.simulacro ? (conTodo ? T.diaDeSimulacro : d.temas.length > 0 ? T.diaDeRepasoDe(d.temas.join(' · ')) : T.diaDeRepaso) : d.temas.join(' · ')}</span>
                    </li>
                  </Fragment>
                ))}
              </ol>
              {ocultas > 0 && (
                <Boton variante="secundario" aria-expanded={planCompleto} aria-controls="plan-filas" onClick={() => setPlanCompleto((v) => !v)}>
                  {planCompleto ? T.verPlanCorto : T.verPlanCompleto}
                </Boton>
              )}
            </section>
          )}

          <ProgresoPorUnidad unidades={materia.unidades} estados={materia.estados} />
        </>
      )}

      {/* L18-c (C397): la tarjeta de Google va debajo de «Cómo vas en cada unidad». */}
      {portal && materia.practicas >= 1 && <GuardarProgreso volverA={`/i/${portal.slug}`} />}

      {/* BV5: sin diagnóstico, en modo portal, es una tarjeta opcional al final. */}
      {portal && !materia.hizoDiagnostico && (
        <section className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" aria-labelledby="diagnostico-opcional">
          <h2 id="diagnostico-opcional" className="titulo-m text-texto">
            {TP.diagnosticoTitulo}
          </h2>
          <p className="cuerpo-s text-texto-suave">{TP.diagnosticoDetalle(diag.preguntas)}</p>
          <Boton variante="secundario" disabled={generando} onClick={pedirDiagnostico}>
            {TP.hacerDiagnostico(diag.minutos)}
          </Boton>
          {espera === 'diagnostico' && <EsperaDePreguntas id="autodidacta-generando" />}
          {errorJuntoAlBoton?.donde === 'diagnostico' && !generando && <ErrorDeGeneracion texto={errorJuntoAlBoton.texto} />}
        </section>
      )}

      {/* C687: con una sola materia se llega directo acá, y la barra ya no lleva a /practicar. Antes de la encuesta, que es lo último (C459). */}
      {!portal && <PracticarSinPrograma />}

      {/* C459 · La encuesta (BR4) es lo último de la página y no aparece en la semana del final; con el examen vencido va la del examen
          (LS213). La clave la vuelve a preguntar cuando hay una práctica nueva. Sin nada que mostrar, no suma separación al pie. */}
      {!portal && materia.practicas >= PRACTICAS_PARA_LA_ENCUESTA && !yaRindio && semanaDelFinal === null && (
        <Encuesta key={`practica-${materia.id}-${materia.practicas}`} className="[&:not(:has(section,p))]:-mt-6" materiaId={materia.id} momento="segunda_practica" inicial={encuestaInicial} />
      )}
    </div>
  )
}

/**
 * LS22: igual que `pedirJson`, pero se queda con el estado y con lo que dice el tope (429) para poder explicarlo.
 * CC1: pide el stream; si responde en NDJSON, devuelve la primera pregunta y cómo seguir. Un error antes del stream
 * (429, 402, 409) llega como JSON y se trata como siempre.
 */
async function pedirGeneracion(
  body: string,
  hayAlgoAbajo: boolean,
  signal?: AbortSignal,
): Promise<{ data: { questions: Question[]; cobro?: { emitidoEn: number; firma: string } } } | { stream: Extract<AperturaDeStream, { tipo: 'abierto' }> } | { error: string; sinSalida?: boolean; segundos?: number; topeBasico?: true }> {
  try {
    const res = await fetch('/api/generate-quiz', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: TIPO_NDJSON }, body, signal })
    if (esRespuestaDeStream(res)) {
      const pedidas = Number((JSON.parse(body) as { questionCount?: unknown }).questionCount)
      const apertura = await abrirStream(res.body as ReadableStream<Uint8Array>, Number.isInteger(pedidas) ? pedidas : 1)
      if (apertura.tipo === 'abierto') return { stream: apertura }
      // Sin ninguna pregunta: el error de siempre (con lo que dijo el servidor, si dijo algo).
      return { error: apertura.mensaje ? errorDeGeneracion({ status: apertura.status, mensaje: apertura.mensaje, hayAlgoAbajo }).texto : T.noSePudo }
    }
    const cuerpo = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (res.ok) return { data: cuerpo as { questions: Question[] } }
    const mensaje = typeof cuerpo.error === 'string' && cuerpo.error ? cuerpo.error : T.noSePudo
    const e = errorDeGeneracion({
      status: res.status,
      mensaje,
      rateLimited: cuerpo.rateLimited === true,
      retryAfterSeconds: typeof cuerpo.retryAfterSeconds === 'number' ? cuerpo.retryAfterSeconds : undefined,
      hayAlgoAbajo,
      guestBudgetExhausted: cuerpo.guestBudgetExhausted === true,
      motivo: typeof cuerpo.motivo === 'string' ? cuerpo.motivo : undefined,
    })
    return { error: e.texto, ...(e.sinSalida ? { sinSalida: true, segundos: e.segundos } : {}), ...(e.tipo === 'tope_basico' ? { topeBasico: true as const } : {}) }
  } catch (causa) {
    // L18-b · Sin red (el fetch rechazó con TypeError o el navegador está sin conexión) se dice eso.
    return { error: mensajeDeFalla(causa, T.noSePudo, T.sinRed) }
  }
}
