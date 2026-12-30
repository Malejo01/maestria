'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { AnclaASeccion } from '@/components/sistema/ancla-a-seccion'
import { Aviso } from '@/components/sistema/aviso'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { actividadDe, Chips, ListaDeTemas } from '@/components/institucion/seguimiento/temas-del-alumno'
import { useCursoInicial } from '@/components/autodidacta/materia-inicial'
import { SugerenciaDelDocente } from '@/components/autodidacta/sugerencia-del-docente'
import { partirElConsentimiento, versionDelTextoMostrado, type SugerenciaDelCurso } from '@/lib/cursos-institucion'
import { pedirJson } from '@/lib/pedir-json'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '@/lib/textos'
import type { AlumnoDelCurso } from '@/lib/vista-del-curso'

const T = CURSOS_INSTITUTO.consentimiento
const V = CURSOS_INSTITUTO.consentimiento.comoTeVe
const S = SEGUIMIENTO_CURSO

/** El punto de la página donde la tarjeta queda cuando la alumna ya decidió (BZ5): la página lo dibuja con este id. */
export const LUGAR_DE_LA_TARJETA_DEL_CURSO = 'lugar-de-la-tarjeta-del-curso'
const ID_DE_LA_TARJETA = 'compartir-con-docente'
const ID_DE_LA_CASILLA = 'compartir-con-docente-casilla'
/** El `id` de «Para empezar» en la página de la materia. */
const ID_PARA_EMPEZAR = 'para-empezar'

type Curso = { nombre: string; docente: string; compartir: boolean; activo: boolean; coordina?: true; totales?: true }

/** Lo que dice la lectura (la ruta o el servidor) pasado al estado de la tarjeta; sin curso (o sin la lectura), null. */
function deLaLectura(r: { curso: { nombre: string; docente: string; activo?: boolean; coordina?: true; totales?: true } | null; compartir?: boolean; respondio?: boolean; comoTeVe?: AlumnoDelCurso; sugerencia?: SugerenciaDelCurso }) {
  if (!r.curso) return null
  const activo = r.curso.activo !== false
  return {
    curso: { ...r.curso, activo, compartir: r.compartir === true } as Curso,
    comoTeVe: activo && r.comoTeVe ? r.comoTeVe : null,
    sugerencia: activo && r.sugerencia && r.sugerencia.temas.length > 0 ? r.sugerencia : null,
    nuncaDecidio: activo && r.respondio === false,
    // CH8a · lo abierto se decide UNA vez, al leer.
    aLaVista: r.compartir !== true,
  }
}

/**
 * BZ2 · La casilla del CURSO, en la materia que está en un curso del instituto: el consentimiento hacia la docente del curso, con un
 * texto que la nombra y dice EXACTAMENTE lo que ella ve. Arranca SIN marcar (sumarse no comparte nada). Debajo, «Dejar de compartir» y
 * «Salir del curso» (suelta la materia; sus resultados siguen siendo suyos). Fuera de un curso, o con los cursos apagados, no dibuja nada.
 *
 * BZ5 · La alumna recién sumada (nunca compartió ni retiró nada): bajo el título de la materia, un aviso «Te sumaste a «{curso}»…» con un
 * ancla a la tarjeta, y la tarjeta justo debajo. Quien ya decidió, la ve donde siempre (en `LUGAR_DE_LA_TARJETA_DEL_CURSO`, si la página
 * lo dibuja; si no, en el mismo lugar del componente). El lugar se decide UNA vez, al leer: marcar la casilla no mueve la tarjeta.
 *
 * No es la casilla de BR3 (`CompartirConProfe`, hacia el admin): esa no se muestra en una materia de un curso.
 */
/**
 * CI8 · Materias cuyo curso cambió en esta pestaña (casilla o «Salir»). El layout de la materia no se vuelve a leer al navegar dentro
 * de la app, así que su lectura queda vieja: para estas materias la tarjeta no la usa y pide como antes de CI8.
 */
const cambiadasEnEstaPestana = new Set<number>()
/** CJ5 · La página lo mira para no ubicar la tarjeta con una lectura del layout que ya quedó vieja. */
export function cursoCambiadoEnEstaPestana(materiaId: number): boolean {
  return cambiadasEnEstaPestana.has(materiaId)
}
/** Para los tests: cada uno arranca sin cambios. */
export function olvidarCambiosDelCurso() {
  cambiadasEnEstaPestana.clear()
}

export function CompartirConElDocente({ materiaId, alPracticar, hizoDiagnostico = true, tienePase = true, enSuLugar = false, sinSugerencia = false, secundario = false, alSalir, alMostrarSugerencia }: { materiaId: number; /** CL2 · La página dibuja la sugerencia bajo el título (con la lectura del servidor): acá no se repite. */ sinSugerencia?: boolean; /** L22-b (C421) · Para la sugerencia: la pantalla ya tiene el primario del día. */ secundario?: boolean; /** CL2 · Avisa a la página que la alumna salió del curso, para que saque la sugerencia que ella dibuja. */ alSalir?: () => void; /** L22-b (C421) · Avisa a la página los temas de la sugerencia que la tarjeta está dibujando, o `null` si no la dibuja (un solo primario y, C431, un tema en un solo lugar). */ alMostrarSugerencia?: (temas: readonly string[] | null) => void; /** CJ5 · La página ya lo montó en el lugar de la tarjeta (`LUGAR_DE_LA_TARJETA_DEL_CURSO`): dibuja ahí mismo, sin portal. */ enSuLugar?: boolean; /** CI6b · Para la sugerencia: sin diagnóstico «Practicar estos temas» es secundario; sin pase dice que cuenta como gratis. */ hizoDiagnostico?: boolean; tienePase?: boolean; /** CI3 · Pide la práctica de esos temas (nombres de SU materia). Sin ella, el botón de la sugerencia queda apagado. */ alPracticar?: (temas: string[]) => void }) {
  const url = `/api/autodidacta/${materiaId}/curso`
  /**
   * CI8 · Si el servidor ya leyó el curso (layout de la materia), la tarjeta nace dibujada y no pide al montar: sin esto llegaba por fetch
   * y, en un celular lento, empujaba todo lo de abajo (CLS 0,565). Sin dato o con falla, undefined y pide como siempre.
   */
  const leidaEnElServidor = useCursoInicial(materiaId)
  const inicial = cambiadasEnEstaPestana.has(materiaId) ? undefined : leidaEnElServidor
  const [leidoDeEntrada] = useState(() => (inicial ? deLaLectura(inicial) : null))
  const [curso, setCurso] = useState<Curso | null>(leidoDeEntrada?.curso ?? null)
  /** CG5 · La fila que ve la docente (la ruta la calcula con la misma función); null si no hay. */
  const [comoTeVe, setComoTeVe] = useState<AlumnoDelCurso | null>(leidoDeEntrada?.comoTeVe ?? null)
  /** CI3 · La sugerencia de la docente (la ven todas las del curso, compartan o no). Va aparte de la tarjeta: no depende de lo abierto. */
  const [sugerencia, setSugerencia] = useState<SugerenciaDelCurso | null>(leidoDeEntrada?.sugerencia ?? null)
  const [guardando, setGuardando] = useState(false)
  /** 'texto' (L40-d): el texto cambió desde que lo leyó; no se guardó y ya se muestra el nuevo. */
  const [error, setError] = useState<false | 'guardar' | 'texto'>(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [salio, setSalio] = useState(false)
  /** L54 (C662): era de un curso que se cerró. */
  const [cerrado, setCerrado] = useState(Boolean(inicial && !inicial.curso && 'cerrado' in inicial && inicial.cerrado))
  /** L59 (O2): en un curso cerrado, si suma en los totales conservados; null si no hay casilla. */
  const [suma, setSuma] = useState<boolean | null>(inicial && !inicial.curso && 'sumaEnTotales' in inicial ? (inicial.sumaEnTotales ?? null) : null)
  const [confirmandoSalida, setConfirmandoSalida] = useState(false)
  /** Recién sumada: arriba, con el aviso. */
  const [reciente, setReciente] = useState(leidoDeEntrada?.nuncaDecidio ?? false)
  /** Ya decidió: el lugar de siempre en la página (null si la página no lo dibuja). */
  const [destino, setDestino] = useState<HTMLElement | null>(null)
  /**
   * CH8a · Si la fila va a la vista o plegada se decide UNA vez, al leer (`!comparte`), y no cambia al marcar la casilla: si no, la pantalla
   * subiría bajo el dedo y «Listo» apuntaría a algo cerrado. Vive acá (el componente no se remonta: la página lo monta con `key` fija).
   */
  const [aLaVista, setALaVista] = useState(leidoDeEntrada?.aLaVista ?? false)
  /** CH8a · «Ir al diagnóstico» solo si la página dibujó «Para empezar». */
  const [hayDiagnostico, setHayDiagnostico] = useState(false)
  /**
   * CI8 · Con la lectura del servidor, dónde va la tarjeta de quien ya decidió (el lugar de la página) solo se sabe al montar: hasta
   * entonces no se dibuja (si no, se dibujaría en el encabezado y saltaría). Sin lectura del servidor se resuelve junto con el fetch.
   */
  const [lugarResuelto, setLugarResuelto] = useState(leidoDeEntrada === null || enSuLugar)
  const avisoRef = useRef<HTMLParagraphElement>(null)
  const salioRef = useRef<HTMLElement>(null)

  useEffect(() => {
    // CI8 · Lo que depende de la página (el DOM) se decide al montar, con la lectura del servidor o con la del fetch.
    if (leidoDeEntrada) {
      let vigente = true
      void Promise.resolve().then(() => {
        if (!vigente) return
        setHayDiagnostico(leidoDeEntrada.nuncaDecidio && document.getElementById(ID_PARA_EMPEZAR) !== null)
        setDestino(leidoDeEntrada.nuncaDecidio || enSuLugar ? null : document.getElementById(LUGAR_DE_LA_TARJETA_DEL_CURSO))
        setLugarResuelto(true)
      })
      return () => {
        vigente = false
      }
    }
    // Con la lectura del servidor (aunque diga «sin curso») no se pide: la pantalla la trae con el primer HTML.
    if (inicial) return
    let vigente = true
    void pedirJson<{ curso: { nombre: string; docente: string; activo?: boolean } | null; compartir?: boolean; respondio?: boolean; comoTeVe?: AlumnoDelCurso; sugerencia?: SugerenciaDelCurso; cerrado?: boolean; sumaEnTotales?: boolean }>(url).then((res) => {
      if (!vigente || 'error' in res) return
      if (res.data.cerrado) {
        setSuma(res.data.sumaEnTotales ?? null)
        return setCerrado(true)
      }
      const l = deLaLectura(res.data)
      if (!l) return
      setCurso(l.curso)
      setComoTeVe(l.comoTeVe)
      setSugerencia(l.sugerencia)
      setReciente(l.nuncaDecidio)
      setALaVista(l.aLaVista)
      setHayDiagnostico(l.nuncaDecidio && document.getElementById(ID_PARA_EMPEZAR) !== null)
      setDestino(l.nuncaDecidio || enSuLugar ? null : document.getElementById(LUGAR_DE_LA_TARJETA_DEL_CURSO))
    })
    return () => {
      vigente = false
    }
  }, [url, inicial, leidoDeEntrada, enSuLugar])

  useEffect(() => {
    if (salio) salioRef.current?.focus()
  }, [salio])

  const dibujaSugerencia = !sinSugerencia && Boolean(curso?.activo && sugerencia)
  const temasDibujados = dibujaSugerencia && sugerencia ? sugerencia.temas : null
  useEffect(() => {
    alMostrarSugerencia?.(temasDibujados)
  }, [temasDibujados, alMostrarSugerencia])

  async function cambiar(compartir: boolean) {
    if (!curso || guardando || curso.compartir === compartir) return
    setGuardando(true)
    setError(false)
    setAviso(null)
    const res = await pedirJson<{ compartir: boolean }>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ compartir, version: versionDelTextoMostrado(curso) }) })
    if ('error' in res && res.codigo === 'texto_cambio') {
      // L40-d: se vuelve a leer para mostrar el texto vigente. Nada se marca solo.
      cambiadasEnEstaPestana.add(materiaId)
      const otra = await pedirJson<Parameters<typeof deLaLectura>[0]>(url)
      const l = 'error' in otra ? null : deLaLectura(otra.data)
      setGuardando(false)
      if (!l) return setError('guardar')
      setCurso(l.curso)
      setComoTeVe(l.comoTeVe)
      return setError('texto')
    }
    setGuardando(false)
    if ('error' in res) return setError('guardar')
    cambiadasEnEstaPestana.add(materiaId)
    setCurso({ ...curso, compartir: res.data.compartir })
    setAviso(res.data.compartir ? (aLaVista && comoTeVe ? T.avisoSiConFila : T.avisoSi) : T.avisoNo)
    avisoRef.current?.focus()
  }

  async function cambiarSuma(sumar: boolean) {
    if (guardando) return
    setGuardando(true)
    setError(false)
    const res = await pedirJson<{ sumaEnTotales: boolean }>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sumaEnTotales: sumar }) })
    setGuardando(false)
    if ('error' in res) return setError('guardar')
    cambiadasEnEstaPestana.add(materiaId)
    setSuma(res.data.sumaEnTotales)
  }

  async function salir() {
    setGuardando(true)
    setError(false)
    const res = await pedirJson<{ ok: true }>(url, { method: 'DELETE' })
    setGuardando(false)
    setConfirmandoSalida(false)
    if ('error' in res) return setError('guardar')
    cambiadasEnEstaPestana.add(materiaId)
    setCurso(null)
    setComoTeVe(null)
    setSugerencia(null)
    setReciente(false)
    setSalio(true)
    alSalir?.()
  }

  // BZ5 (P2-8): el MISMO texto del consentimiento, en dos párrafos; el segundo («No ve tus respuestas…») en `nota`.
  const [parteUno, parteDos] = curso ? partirElConsentimiento((curso.coordina ? T.textoSiCoordina : curso.totales ? T.textoConTotales : T.texto)(curso.docente, curso.nombre)) : ['', '']

  /** CH2 · La fila que vería la docente (la misma función que su seguimiento). Sin compartir va a la vista, antes de la casilla; compartiendo, plegada. */
  function vista(fila: AlumnoDelCurso, compartiendo: boolean, conTitulo: boolean): ReactNode {
    const idTitulo = `curso-${materiaId}-como-te-ve`
    return (
      <>
        {conTitulo && <p id={idTitulo} className="cuerpo font-semibold text-texto">{V.titulo}</p>}
        <p className="cuerpo-s text-texto">{compartiendo ? V.siComparte : V.noComparte}</p>
        <div role="group" {...(conTitulo ? { 'aria-labelledby': idTitulo } : { 'aria-label': V.filaEtiqueta })} className="space-y-2 rounded-lg border border-borde bg-superficie-base p-3" data-fila-como-te-ve data-tramo={fila.tramo}>
          <p className="cuerpo font-semibold text-texto">{fila.nombre || S.sinNombre}</p>
          <p className="cuerpo-s text-texto">{S.practicasYTramo(fila.practicas, actividadDe(fila))}</p>
          {fila.practicas === 0 && fila.temas.length === 0 && !fila.soloHizo ? <p className="nota text-texto-suave">{S.sinPracticas}</p> : (
            <>
              <Chips a={fila} />
              <ListaDeTemas a={fila} />
            </>
          )}
        </div>
        <p className="nota text-texto-suave">{V.nota}</p>
      </>
    )
  }

  const tarjeta: ReactNode = curso ? (
    <>
      <section id={ID_DE_LA_TARJETA} aria-labelledby={`curso-${materiaId}`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`curso-${materiaId}`} className="titulo-m text-texto">{T.titulo(curso.nombre)}</h2>
        {curso.activo ? (
          <>
            <div id={`curso-${materiaId}-texto`} className="space-y-1">
              <p className="cuerpo-s text-texto">{parteUno}</p>
              {parteDos && <p className="nota text-texto-suave">{parteDos}</p>}
            </div>
            {comoTeVe && aLaVista && (
              <div data-como-te-ve-abierto className="space-y-2">{vista(comoTeVe, curso.compartir, true)}</div>
            )}
            <label id={ID_DE_LA_CASILLA} className="flex min-h-11 scroll-mt-24 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-[var(--accion)]"
                checked={curso.compartir}
                disabled={guardando}
                aria-describedby={`curso-${materiaId}-texto`}
                onChange={(e) => void cambiar(e.target.checked)}
              />
              <span className="cuerpo-s font-semibold text-texto">{T.casilla}</span>
            </label>
            <p className="nota text-texto-suave">{curso.compartir ? T.estaCompartiendo : T.noEstaCompartiendo}</p>
            {comoTeVe && !aLaVista && curso.compartir && (
              <details data-como-te-ve className="rounded-md border border-borde px-3">
                <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center font-semibold text-accion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{V.abrir}</summary>
                <div className="space-y-2 pb-3">{vista(comoTeVe, true, false)}</div>
              </details>
            )}
          </>
        ) : (
          <p className="cuerpo-s text-texto">{T.sinDocente}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {curso.activo && curso.compartir && (
            <Boton variante="secundario" disabled={guardando} onClick={() => void cambiar(false)}>
              {T.dejar}
            </Boton>
          )}
          <Boton variante="secundario" disabled={guardando} onClick={() => setConfirmandoSalida(true)}>
            {T.salir}
          </Boton>
        </div>
        {error && (
          <p role="alert" className="cuerpo-s text-flojo">
            {error === 'texto' ? T.textoCambio : T.error}
          </p>
        )}
      </section>
      <p ref={avisoRef} tabIndex={-1} role="status" className="nota text-texto-suave empty:sr-only">
        {guardando ? T.guardando : aviso}
      </p>
    </>
  ) : salio ? (
    // BZ5 (P1-5): «Saliste del curso» es una tarjeta propia, con el camino de vuelta.
    <section ref={salioRef} tabIndex={-1} aria-label={T.salirTituloCorto} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-salio-del-curso>
      <p className="cuerpo-s text-texto">{T.avisoSalio}</p>
      <Boton variante="principal" asChild>
        <Link href="/autodidacta">{T.volverAMisMaterias}</Link>
      </Boton>
    </section>
  ) : cerrado ? (
    <div className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-curso-cerrado>
      <p className="cuerpo-s text-texto">{`${CURSOS_INSTITUTO.cerrado.titulo}. ${CURSOS_INSTITUTO.cerrado.detalle}`}</p>
      {suma !== null && (
        <>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" className="size-5 shrink-0 accent-[var(--accion)]" checked={suma} disabled={guardando} onChange={(e) => void cambiarSuma(e.target.checked)} />
            <span className="cuerpo-s font-semibold text-texto">{CURSOS_INSTITUTO.cerrado.totales.casilla}</span>
          </label>
          <p className="nota text-texto-suave" role="status">{suma ? CURSOS_INSTITUTO.cerrado.totales.suma : CURSOS_INSTITUTO.cerrado.totales.noSuma}</p>
          {error && (
            <p role="alert" className="cuerpo-s text-flojo">
              {T.error}
            </p>
          )}
        </>
      )}
    </div>
  ) : null

  return (
    <div data-compartir-con-el-docente className="space-y-3 pt-2 empty:hidden">
      {curso && reciente && (
        <Aviso
          visible
          etiqueta={T.recienSumada.titulo(curso.nombre)}
          accion={
            curso.compartir && !hayDiagnostico ? undefined : <div className="flex flex-wrap gap-2">
              {/* L51 (C615): con la casilla marcada no hay nada que ir a ver. */}
              {!curso.compartir && (
                <Boton variante="secundario" asChild>
                  <AnclaASeccion destino={ID_DE_LA_CASILLA}>{T.recienSumada.ancla}</AnclaASeccion>
                </Boton>
              )}
              {hayDiagnostico && (
                <Boton variante="secundario" asChild>
                  <AnclaASeccion destino={ID_PARA_EMPEZAR}>{T.recienSumada.irAlDiagnostico}</AnclaASeccion>
                </Boton>
              )}
            </div>
          }
        >
          <p className="cuerpo-s font-semibold text-texto">{T.recienSumada.titulo(curso.nombre)}</p>
          {!curso.compartir && <p className="cuerpo-s text-texto">{T.recienSumada.detalle}</p>}
        </Aviso>
      )}
      {dibujaSugerencia && curso && sugerencia && <SugerenciaDelDocente docente={curso.docente} temas={sugerencia.temas} alPracticar={alPracticar} hizoDiagnostico={hizoDiagnostico} tienePase={tienePase} secundario={secundario} />}
      {destino ? createPortal(tarjeta, destino) : lugarResuelto || reciente ? tarjeta : null}
      <ConfirmarAccion
        abierto={confirmandoSalida}
        titulo={T.salirTitulo(curso?.nombre ?? '')}
        detalle={T.salirDetalle}
        textoConfirmar={T.salirConfirmar}
        textoCancelar={T.cancelar}
        ocupado={guardando}
        alConfirmar={() => void salir()}
        alCancelar={() => setConfirmandoSalida(false)}
      />
    </div>
  )
}
