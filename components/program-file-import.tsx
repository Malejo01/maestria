'use client'

import { Cargando } from '@/components/sistema/cargando'
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { LECTURA_DE_ARCHIVO as T, SUBIR_PROGRAMA } from '@/lib/textos'
import { TIPO_DE_PROGRESO, leerNivelSugerido, type EventoDeLectura, type NivelSugerido } from '@/lib/wizard-temario'
import { Campo, Etiqueta } from '@/components/sistema/campo'
import { Superficie } from '@/components/temario/temario-ui'
import { useToast } from '@/hooks/use-toast'
import { Check, Landmark, PenLine, Upload } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import {
  ESPERA_DE_LA_PRIMERA_NOVEDAD_MS,
  ESPERA_SIN_NOVEDADES_MS,
  ESPERA_PARA_YA_CASI_MS,
  NO_SE_PUDO_LEER,
  PESO_MAXIMO_BYTES,
  mensajeDePesoExcedido,
} from '@/lib/lectura-programa'
import type { ProgramUnit } from '@/lib/types'
import { esAreaId, esCaracter, type AreaId } from '@/lib/areas'
import { textoDelError } from '@/lib/mensaje-de-error'

export interface ProgramSourceMeta {
  sourceFileName: string
  sourceMimeType: string
  sourceFileSizeBytes: number
}

/** Ronda T · A2: el área detectada, como la guarda `pedagogy_profile`. */
export interface AreaSugerida {
  area: AreaId
  areaConfianza: number
  areaOrigen: 'ia' | 'inferida'
}

interface ProgramFileImportProps {
  /**
   * Called with the units the AI pulled out of the document. `anchorUnitName`
   * is set only for guided suggestions: it's the reference unit the teacher
   * typed, and the parent inserts the suggestion right after it so the guided
   * continuation lands where the document continues.
   */
  onUnitsSuggested: (units: ProgramUnit[], anchorUnitName?: string) => void
  onSourceMetaChange?: (meta: ProgramSourceMeta | null) => void
  /** El nivel y el año que el archivo dice de forma explícita, si los dice. */
  onNivelSugerido?: (sugerido: NivelSugerido | null) => void
  /** Ronda T · A2: el área que se detectó al leer el programa. */
  onAreaSugerida?: (sugerida: AreaSugerida) => void
  /**
   * I4: los otros dos caminos del wizard. Cuando el archivo no se puede leer,
   * se ofrecen ahí mismo como botones: un error no es un callejón sin salida.
   */
  alternativas?: { escribirlo: () => void; planOficial: () => void }
  disabled?: boolean
  /**
   * LS8 · Ticket (contador): cuando sube y es mayor al último atendido, abre el selector de
   * archivos. Lo emite quien viene de un toque que ya dijo «subir un archivo» («Sí, subirlo»).
   * Leer el archivo (el gasto de IA) sigue siendo un botón aparte.
   */
  abrirSelector?: number
  /** Avisa qué ticket se atendió, para que quien lo emite no lo reofrezca si este componente se vuelve a montar. */
  alAbrirSelector?: (ticket: number) => void
}

function sanitizeSuggestedUnits(input: unknown): ProgramUnit[] {
  if (!Array.isArray(input)) return []

  return input
    .map((unit, unitIndex) => {
      const raw = unit as Partial<ProgramUnit>
      const topics = Array.isArray(raw?.topics) ? raw.topics : []

      return {
        id: String(raw?.id || `import-u-${unitIndex + 1}`),
        name: String(raw?.name || '').trim(),
        // Ronda T · A2: el carácter detectado de la unidad.
        ...(esCaracter(raw?.caracter) ? { caracter: raw.caracter } : {}),
        topics: topics
          .map((topic, topicIndex) => ({
            id: String(topic?.id || `import-u-${unitIndex + 1}-t-${topicIndex + 1}`),
            name: String(topic?.name || '').trim(),
            // Anything read out of a document is the teacher's own material,
            // not a pick from the official curriculum.
            origin: 'custom' as const,
          }))
          .filter((topic) => topic.name.length > 0),
      }
    })
    .filter((unit) => unit.name.length > 0 && unit.topics.length > 0)
}

/**
 * Optional "import my syllabus" step of the subject wizard. Owns the whole
 * PDF/DOCX extraction conversation (upload → AI extract → optional guided
 * retry when confidence is low) and hands finished units back to the parent,
 * which decides where to merge them.
 */
export function ProgramFileImport({
  onUnitsSuggested,
  onSourceMetaChange,
  onNivelSugerido,
  onAreaSugerida,
  alternativas,
  disabled = false,
  abrirSelector = 0,
  alAbrirSelector,
}: ProgramFileImportProps) {
  const { toast } = useToast()
  const sinMovimiento = useReducedMotion()
  const selector = useRef<HTMLInputElement>(null)
  // LS8 · El último ticket ya atendido: volver a montar (Atrás y Siguiente) o el doble efecto de StrictMode no reabren el selector.
  const ticketAtendido = useRef(0)

  useEffect(() => {
    if (abrirSelector <= ticketAtendido.current) return
    ticketAtendido.current = abrirSelector
    if (!disabled) selector.current?.click()
    // El asistente se entera para no volver a ofrecer el mismo ticket si este componente se desmonta y vuelve.
    alAbrirSelector?.(abrirSelector)
  }, [abrirSelector, disabled, alAbrirSelector])

  const [file, setFile] = useState<File | null>(null)
  const [sourceMeta, setSourceMeta] = useState<ProgramSourceMeta | null>(null)
  /**
   * Lo que fue pasando con el archivo, en orden. Cada renglón es una etapa que
   * el servidor informó de verdad (o la subida, que ocurre acá): no hay
   * porcentaje, porque no hay forma honesta de calcularlo.
   */
  const [pasos, setPasos] = useState<string[]>([])
  const [falloDeLectura, setFalloDeLectura] = useState<string | null>(null)
  // EQC14.3: el aviso (y sus salidas) queda entero a la vista, por encima del pie.
  const avisoDeFallo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (falloDeLectura) avisoDeFallo.current?.scrollIntoView?.({ block: 'nearest' })
  }, [falloDeLectura])
  const [isExtracting, setIsExtracting] = useState(false)
  // CA1 · Pasados 5 s leyendo, el aviso pasa a «Ya casi»; al terminar o fallar, desaparece.
  const idDeLectura = useId()
  const [esperaLarga, setEsperaLarga] = useState(false)
  useEffect(() => {
    if (!isExtracting) return
    const t = setTimeout(() => setEsperaLarga(true), ESPERA_PARA_YA_CASI_MS)
    return () => {
      clearTimeout(t)
      setEsperaLarga(false)
    }
  }, [isExtracting])
  const [extractSummary, setExtractSummary] = useState<{
    extractionMethod: 'ai' | 'heuristic'
    extractionConfidence: number
    lowConfidence: boolean
    unitCount: number
    topicCount: number
  } | null>(null)

  const [showGuidePanel, setShowGuidePanel] = useState(false)
  const [guideUnitName, setGuideUnitName] = useState('')
  const [guideTopicOne, setGuideTopicOne] = useState('')
  const [guideTopicTwo, setGuideTopicTwo] = useState('')
  const [guideRejectedUnits, setGuideRejectedUnits] = useState<string[]>([])
  const [guideRejectedTopics, setGuideRejectedTopics] = useState<string[]>([])
  const [guideFeedbackNote, setGuideFeedbackNote] = useState('')
  const [guideRetryCount, setGuideRetryCount] = useState(0)
  const [isGuiding, setIsGuiding] = useState(false)
  const [guidePreviewUnits, setGuidePreviewUnits] = useState<ProgramUnit[] | null>(null)
  const [guideSummary, setGuideSummary] = useState<{
    extractionMethod: 'ai' | 'heuristic'
    strategy: 'semantic' | 'numbering' | 'hybrid'
    guideConfidence: number
    lowConfidence: boolean
    unitCount: number
    topicCount: number
  } | null>(null)

  const resetGuideState = () => {
    setShowGuidePanel(false)
    setGuideUnitName('')
    setGuideTopicOne('')
    setGuideTopicTwo('')
    setGuideRejectedUnits([])
    setGuideRejectedTopics([])
    setGuideFeedbackNote('')
    setGuideRetryCount(0)
    setGuidePreviewUnits(null)
    setGuideSummary(null)
  }

  const updateSourceMeta = (meta: ProgramSourceMeta | null) => {
    setSourceMeta(meta)
    onSourceMetaChange?.(meta)
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const elegido = event.target.files?.[0] ?? null
    updateSourceMeta(null)
    setExtractSummary(null)
    resetGuideState()
    setPasos([])
    // Más de 5 MB: se dice antes de subir nada, con el peso de verdad.
    if (elegido && elegido.size > PESO_MAXIMO_BYTES) {
      setFile(null)
      setFalloDeLectura(mensajeDePesoExcedido(elegido.size))
      return
    }
    setFalloDeLectura(null)
    setFile(elegido)
  }

  /** El vigía de los 45 s: se rearma con cada novedad del servidor. */
  const vigia = useRef<ReturnType<typeof setTimeout> | null>(null)
  /**
   * LS82 · Si el docente se va (Atrás, cierra el asistente) con la lectura en curso, el pedido se corta: no sigue gastando IA ni
   * escribe estado de un componente que ya no está. `montado` evita además tocar el estado cuando el corte llega tarde.
   */
  const montado = useRef(true)
  const corteDeLaLectura = useRef<AbortController | null>(null)
  const corteDeLaGuia = useRef<AbortController | null>(null)
  const lectorEnCurso = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
      if (vigia.current) clearTimeout(vigia.current)
      corteDeLaLectura.current?.abort()
      corteDeLaGuia.current?.abort()
      void lectorEnCurso.current?.cancel().catch(() => {})
    }
  }, [])

  const toggleRejectedUnit = (name: string) => {
    const normalized = name.trim().toLowerCase()
    if (!normalized) return

    setGuideRejectedUnits((prev) =>
      prev.includes(normalized) ? prev.filter((item) => item !== normalized) : [...prev, normalized]
    )
  }

  const toggleRejectedTopic = (name: string) => {
    const normalized = name.trim().toLowerCase()
    if (!normalized) return

    setGuideRejectedTopics((prev) =>
      prev.includes(normalized) ? prev.filter((item) => item !== normalized) : [...prev, normalized]
    )
  }

  const isRejectedUnit = (name: string) => guideRejectedUnits.includes(name.trim().toLowerCase())
  const isRejectedTopic = (name: string) => guideRejectedTopics.includes(name.trim().toLowerCase())

  const handleExtract = async () => {
    if (!file) {
      toast({ title: T.avisos.faltaArchivoTitulo, description: T.avisos.faltaArchivo })
      return
    }

    setIsExtracting(true)
    updateSourceMeta(null)
    setExtractSummary(null)
    resetGuideState()
    setPasos([T.subiendo])
    setFalloDeLectura(null)
    onNivelSugerido?.(null)

    // Sin novedades del servidor en 45 s, no se espera más: el docente ve qué
    // hacer en vez de mirar un spinner hasta que el servidor corte (I4).
    const controlador = new AbortController()
    corteDeLaLectura.current = controlador
    let lector: ReadableStreamDefaultReader<Uint8Array> | null = null
    let agotado = false
    const rearmar = (espera: number = ESPERA_SIN_NOVEDADES_MS) => {
      if (vigia.current) clearTimeout(vigia.current)
      vigia.current = setTimeout(() => {
        agotado = true
        controlador.abort()
        void lector?.cancel().catch(() => {})
      }, espera)
    }
    rearmar(ESPERA_DE_LA_PRIMERA_NOVEDAD_MS)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/teacher/programs/extract', {
        method: 'POST',
        headers: { Accept: TIPO_DE_PROGRESO },
        body: formData,
        signal: controlador.signal,
      })

      // Un rechazo previo al procesamiento (sin sesión, archivo inválido, sin
      // cupo de IA) llega como JSON común, no como progreso.
      if (!response.ok || !response.body || !response.headers.get('content-type')?.includes(TIPO_DE_PROGRESO)) {
        const rechazo = await response.json().catch(() => null)
        throw new Error(rechazo?.error || T.fallo)
      }

      // El servidor manda una línea JSON por etapa, a medida que ocurren.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- el resultado de lectura se lee campo por campo; tiparlo obliga a reescribir su consumo
      let data: Record<string, any> | null = null
      lector = response.body.getReader()
      lectorEnCurso.current = lector
      const decodificador = new TextDecoder()
      let pendiente = ''
      for (;;) {
        const { done, value } = await lector.read()
        pendiente += decodificador.decode(value ?? new Uint8Array(), { stream: !done })
        const lineas = pendiente.split('\n')
        pendiente = lineas.pop() ?? ''
        for (const linea of lineas) {
          if (!linea.trim()) continue
          // Cualquier línea rearma el vigía, también el `latido` (LS240b): el servidor sigue esperando al modelo; no se muestra nada.
          rearmar()
          const evento = JSON.parse(linea) as EventoDeLectura
          if (evento.etapa === 'leyendo') setPasos((previos) => [...previos, T.leyendo])
          else if (evento.etapa === 'leido') setPasos((previos) => [...previos, T.leido])
          else if (evento.etapa === 'leyendo-con-ia') setPasos((previos) => [...previos, T.leyendoConIA])
          else if (evento.etapa === 'ordenando') setPasos((previos) => [...previos, T.ordenando])
          else if (evento.etapa === 'error') throw new Error(evento.error)
          else if (evento.etapa === 'listo') data = evento.resultado
        }
        if (done) break
      }
      if (!data) throw new Error(NO_SE_PUDO_LEER)

      const extractedUnits = sanitizeSuggestedUnits(data.units)
      if (extractedUnits.length > 0) {
        onUnitsSuggested(extractedUnits)
      }

      updateSourceMeta({
        sourceFileName: data.sourceFileName,
        sourceMimeType: data.sourceMimeType,
        sourceFileSizeBytes: data.sourceFileSizeBytes,
      })

      setExtractSummary({
        extractionMethod: data.extractionMethod === 'heuristic' ? 'heuristic' : 'ai',
        extractionConfidence: Number(data.extractionConfidence || 0),
        lowConfidence: Boolean(data.lowConfidence),
        unitCount: Number(data?.summary?.unitCount || 0),
        topicCount: Number(data?.summary?.topicCount || 0),
      })

      if (Boolean(data.lowConfidence)) {
        const firstUnit = extractedUnits[0]
        setGuideUnitName(firstUnit?.name || '')
        setGuideTopicOne(firstUnit?.topics[0]?.name || '')
        setGuideTopicTwo(firstUnit?.topics[1]?.name || '')
        setShowGuidePanel(true)
      }

      onNivelSugerido?.(leerNivelSugerido(data.nivelSugerido))
      if (esAreaId(data.area)) {
        onAreaSugerida?.({
          area: data.area,
          areaConfianza: typeof data.areaConfianza === 'number' ? data.areaConfianza : 0.5,
          areaOrigen: data.areaOrigen === 'inferida' ? 'inferida' : 'ia',
        })
      }
      setPasos((previos) => [
        ...previos,
        T.listo(Number(data?.summary?.unitCount || 0), Number(data?.summary?.topicCount || 0)),
      ])
    } catch (error) {
      // LS82: si el componente ya no está, el corte es el nuestro y no hay a quién mostrarle el motivo.
      if (!montado.current) return
      // El motivo queda escrito al lado del archivo, no en un aviso que se va.
      setFalloDeLectura(
        agotado ? NO_SE_PUDO_LEER : textoDelError(error, NO_SE_PUDO_LEER),
      )
    } finally {
      if (vigia.current) clearTimeout(vigia.current)
      if (corteDeLaLectura.current === controlador) corteDeLaLectura.current = null
      lectorEnCurso.current = null
      if (montado.current) setIsExtracting(false)
    }
  }

  const handleGuideAutocomplete = async () => {
    if (!sourceMeta?.sourceFileName) {
      toast({ title: T.avisos.faltaFuenteTitulo, description: T.avisos.faltaFuente })
      return
    }

    const seedTopics = [guideTopicOne, guideTopicTwo].map((value) => value.trim()).filter((value) => value.length > 0)

    if (!guideUnitName.trim() || seedTopics.length < 2) {
      toast({ title: T.avisos.pocosDatosTitulo, description: T.avisos.pocosDatos })
      return
    }

    setIsGuiding(true)
    const corte = new AbortController()
    corteDeLaGuia.current = corte

    try {
      const response = await fetch('/api/teacher/programs/guide', {
        method: 'POST',
        signal: corte.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceFileName: sourceMeta.sourceFileName,
          seedUnitName: guideUnitName.trim(),
          seedTopics,
          rejectedUnitNames: guideRejectedUnits,
          rejectedTopicNames: guideRejectedTopics,
          guidanceNote: guideFeedbackNote.trim() || undefined,
          retryCount: guideRetryCount,
        }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || T.avisos.noGuioTitulo)
      }

      setGuidePreviewUnits(sanitizeSuggestedUnits(data.previewUnits))
      setGuideSummary({
        extractionMethod: data.extractionMethod === 'heuristic' ? 'heuristic' : 'ai',
        strategy: data.strategy === 'numbering' || data.strategy === 'hybrid' ? data.strategy : 'semantic',
        guideConfidence: Number(data.guideConfidence || 0),
        lowConfidence: Boolean(data.lowConfidence),
        unitCount: Number(data?.summary?.unitCount || 0),
        topicCount: Number(data?.summary?.topicCount || 0),
      })
      setGuideRetryCount((prev) => prev + 1)

      toast({
        title: T.avisos.vistaPreviaTitulo,
        description: T.avisos.vistaPrevia(data?.summary?.unitCount || 0, data?.summary?.topicCount || 0),
      })
    } catch (error) {
      // LS82: sin componente no hay a quién avisar.
      if (!montado.current) return
      toast({
        title: T.avisos.noGuioTitulo,
        description: textoDelError(error, T.avisos.errorDesconocido),
      })
    } finally {
      if (corteDeLaGuia.current === corte) corteDeLaGuia.current = null
      if (montado.current) setIsGuiding(false)
    }
  }

  const handleApplyGuidePreview = () => {
    if (!guidePreviewUnits || guidePreviewUnits.length === 0) {
      toast({ title: T.avisos.sinVistaTitulo, description: T.avisos.sinVista })
      return
    }

    onUnitsSuggested(guidePreviewUnits, guideUnitName.trim())
    toast({ title: T.avisos.aplicadaTitulo, description: T.avisos.aplicada })
    resetGuideState()
  }

  // AS8b · Ya leído, la lista de pasos se pliega en su última línea («Listo: N unidades y M temas»).
  const yaLeido = extractSummary !== null && !isExtracting
  const pasosVisibles = yaLeido ? pasos.slice(-1) : pasos

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Etiqueta htmlFor="program-file">{T.etiquetaArchivo}</Etiqueta>
        {/* El texto nativo del input sale en el idioma del navegador («Choose File»):
            el input queda accesible pero fuera de la vista, y el botón es su label. */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={selector}
            id="program-file"
            className="peer sr-only"
            type="file"
            accept=".pdf,.docx,.doc,.png,.jpg,.jpeg"
            onChange={handleFileChange}
            disabled={disabled}
          />
          <label
            htmlFor="program-file"
            className="cuerpo-s inline-flex min-h-11 cursor-pointer items-center rounded-md border border-borde-control bg-superficie-tarjeta px-4 font-bold text-texto hover:border-texto peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accion peer-disabled:cursor-not-allowed peer-disabled:opacity-60"
          >
            {SUBIR_PROGRAMA.elegirArchivo}
          </label>
          <span className="nota min-w-0 break-all text-texto-suave">{file?.name ?? SUBIR_PROGRAMA.sinArchivo}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div>
          <Boton
            variante={yaLeido ? 'secundario' : 'principal'}
            onClick={handleExtract}
            disabled={disabled || isExtracting || !file}
            aria-describedby={isExtracting ? idDeLectura : undefined}
          >
            {isExtracting ? <Cargando /> : <Upload aria-hidden="true" />}
            {yaLeido ? T.leerDeNuevo : T.boton}
          </Boton>
        </div>
        {/* CA1 · La región nace vacía (así se anuncia) y el aviso entra en ella mientras dura la lectura. */}
        <p id={idDeLectura} role="status" className="cuerpo-s font-semibold text-texto empty:sr-only">
          {isExtracting ? (esperaLarga ? T.yaCasi : T.leyendoPrograma) : null}
        </p>
        {!file && !falloDeLectura && <p className="nota text-texto-suave">{T.pistaElegir}</p>}
      </div>

      {/* Qué está pasando, renglón por renglón. El último es el que está en
          curso mientras dura la lectura. */}
      {/* LS124b: la región viva está siempre montada (vacía no ocupa lugar) y los renglones entran en ella. */}
      {/* CA1 · Mientras lee, el único anuncio es el de arriba: la lista de pasos no se anuncia a la vez. */}
      <div aria-live={isExtracting ? undefined : 'polite'} data-progreso-de-lectura="" className="empty:sr-only">
        {pasosVisibles.length > 0 && (
          <ol role="list" aria-label={T.progreso} className="flex flex-col gap-2">
            {pasosVisibles.map((paso, indice) => {
              const enCurso = isExtracting && indice === pasosVisibles.length - 1
              return (
                <motion.li
                  key={indice}
                  initial={sinMovimiento ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className={`cuerpo-s flex items-start gap-2 ${enCurso ? 'font-semibold text-texto' : 'text-texto-suave'}`}
                >
                  <span aria-hidden="true" className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                    {enCurso ? <Cargando /> : <Check className="size-4 text-logrado" />}
                  </span>
                  {paso}
                </motion.li>
              )
            })}
          </ol>
        )}
      </div>

      {falloDeLectura && (
        <div ref={avisoDeFallo} className="flex scroll-mb-[calc(6rem+var(--alto-barra-inferior,0px))] scroll-mt-20 flex-col gap-3 rounded-lg border border-flojo bg-flojo-fondo p-4" role="alert">
          <p className="cuerpo-s text-texto">{falloDeLectura}</p>
          {alternativas && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Boton variante="secundario" onClick={alternativas.escribirlo}>
                <PenLine aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {T.alternativas.escribirlo}
              </Boton>
              <Boton variante="secundario" onClick={alternativas.planOficial}>
                <Landmark aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {T.alternativas.planOficial}
              </Boton>
            </div>
          )}
        </div>
      )}

      {sourceMeta && (
        <p className="cuerpo-s text-texto-suave">
          {T.resultado.procesado(sourceMeta.sourceFileName)}
        </p>
      )}

      {extractSummary?.lowConfidence && <p className="cuerpo-s text-flojo">{T.resultado.bajaConfianza}</p>}

      {extractSummary?.lowConfidence && showGuidePanel && (
        <Superficie className="border-dashed">
          <h4 className="cuerpo-l text-texto">{T.guia.titulo}</h4>
          <p className="cuerpo-s text-texto-suave">
            {T.guia.explicacion}
          </p>

          <Campo autoComplete="off"
            id="guia-unidad"
            etiqueta={T.guia.unidad}
            placeholder={T.guia.unidad}
            value={guideUnitName}
            onChange={(event) => setGuideUnitName(event.target.value)}
          />

          <div className="grid gap-2 sm:grid-cols-2">
            <Campo autoComplete="off"
              id="guia-tema-1"
              etiqueta={T.guia.tema1}
              placeholder={T.guia.tema1}
              value={guideTopicOne}
              onChange={(event) => setGuideTopicOne(event.target.value)}
            />
            <Campo autoComplete="off"
              id="guia-tema-2"
              etiqueta={T.guia.tema2}
              placeholder={T.guia.tema2}
              value={guideTopicTwo}
              onChange={(event) => setGuideTopicTwo(event.target.value)}
            />
          </div>

          <Campo autoComplete="off"
            id="guia-nota"
            multilinea
            etiqueta={T.guia.notaEtiqueta}
            placeholder={T.guia.notaEjemplo}
            value={guideFeedbackNote}
            onChange={(event) => setGuideFeedbackNote(event.target.value)}
            rows={2}
          />

          <div>
            <Boton
              variante={guidePreviewUnits && guidePreviewUnits.length > 0 ? 'secundario' : 'principal'}
              onClick={handleGuideAutocomplete}
              disabled={isGuiding || !sourceMeta}
            >
              {isGuiding ? <Cargando /> : null}
              {isGuiding
                ? T.guia.analizando
                : guidePreviewUnits && guidePreviewUnits.length > 0
                  ? T.guia.actualizar
                  : T.guia.generar}
            </Boton>
          </div>

          {guideSummary && (
            <p className={`cuerpo-s ${guideSummary.lowConfidence ? 'text-flojo' : 'text-logrado'}`}>
              {T.guia.resumen(guideSummary.unitCount, guideSummary.topicCount)}
            </p>
          )}

          {guidePreviewUnits && guidePreviewUnits.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="cuerpo-s font-semibold text-texto">{T.guia.previa}</p>
              <div className="flex max-h-56 flex-col gap-3 overflow-y-auto rounded-md border border-borde p-2">
                {guidePreviewUnits.map((unit, unitIndex) => (
                  <div key={unit.id} className="cuerpo-s">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-texto">{unitIndex + 1}. {unit.name}</p>
                      <Boton
                        variante={isRejectedUnit(unit.name) ? 'principal' : 'secundario'}
                        onClick={() => toggleRejectedUnit(unit.name)}
                      >
                        {isRejectedUnit(unit.name) ? T.guia.unidadMarcada : T.guia.unidadMal}
                      </Boton>
                    </div>
                    <ul className="list-disc pl-5 text-texto-suave">
                      {unit.topics.map((topic) => (
                        <li key={topic.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span>{topic.name}</span>
                          <Boton
                            variante={isRejectedTopic(topic.name) ? 'principal' : 'secundario'}
                            onClick={() => toggleRejectedTopic(topic.name)}
                          >
                            {isRejectedTopic(topic.name) ? T.guia.temaMarcado : T.guia.temaMal}
                          </Boton>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div>
                <Boton onClick={handleApplyGuidePreview}>{T.guia.aplicar}</Boton>
              </div>
            </div>
          )}
        </Superficie>
      )}
    </div>
  )
}
