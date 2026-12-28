// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MisAulas } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/**
 * LS69 · Una cuenta que todavía tiene la cookie de un invitado llega a /aulas con la lista del servidor SIN los grupos
 * del invitado (el traspaso sale recién en el navegador). Hasta que el traspaso responda no se dibuja «Todavía no
 * estás en ningún grupo»: se muestra «buscando». Si el traspaso termina sin pasar nada, se muestra lo que haya y, con
 * materias del modo examen y sin grupos, se va a «Mis materias» (lo que habría hecho el servidor). Datos ficticios.
 */
const h = vi.hoisted(() => ({ estado: 'authenticated', consulta: '', replace: vi.fn(), toast: vi.fn(), lecturaLenta: false }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: h.toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: h.estado, data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(h.consulta), useRouter: () => ({ replace: h.replace, push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const viewer = { isGuest: false, displayName: 'Sofi de Prueba' }
const aula = { id: 3, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [] }
const respuesta = (cuerpo: unknown) => ({ ok: true, status: 200, json: async () => cuerpo })

let responderElClaim: (r: unknown) => void
let rechazarElClaim: () => void
let llamadasAlClaim: number
let soltarLaLectura: () => void

beforeEach(() => {
  olvidarLecturas()
  h.estado = 'authenticated'
  h.consulta = ''
  h.replace.mockClear()
  h.toast.mockClear()
  h.lecturaLenta = false
  Element.prototype.scrollIntoView = vi.fn() // jsdom no lo trae: con ?codigo se enfoca el campo del código
  llamadasAlClaim = 0
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (String(url).includes('/guest/claim')) {
        llamadasAlClaim++
        return new Promise((resolver, rechazar) => {
          responderElClaim = resolver
          rechazarElClaim = () => rechazar(new Error('sin red'))
          init?.signal?.addEventListener('abort', () => rechazar(new DOMException('cortado', 'AbortError')))
        })
      }
      if (String(url).includes('/api/student/classrooms')) {
        // LS110b · `lecturaLenta`: la lectura de grupos tarda hasta que el test la suelta.
        if (h.lecturaLenta) return new Promise((resolver) => (soltarLaLectura = () => resolver(respuesta({ classrooms: [aula], viewer }))))
        return Promise.resolve(respuesta({ classrooms: [aula], viewer }))
      }
      return Promise.resolve(respuesta({}))
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  cleanup()
  vi.unstubAllGlobals()
})

const vacioDelServidor = { classrooms: [], viewer }
const pendiente = { ...vacioDelServidor, traspasoPendiente: true }

describe('LS69 · «mis aulas» con un traspaso pendiente', () => {
  it('sin el aviso (cuenta sin cookie de invitado) el cartel de «sin grupo» sale de entrada, como siempre', async () => {
    const { findByText } = render(<MisAulas inicial={vacioDelServidor} />)
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
  })

  it('con el traspaso pendiente no aparece el cartel hasta que el claim responde; después aparece el grupo', async () => {
    const { findByText, queryByText } = render(<MisAulas inicial={pendiente} />)
    expect(await findByText(T.cargando)).toBeTruthy()
    expect(queryByText(T.sinGrupo.titulo), 'ni en la primera pintura').toBeNull()
    await act(async () => responderElClaim(respuesta({ claimed: true, movedAttempts: 2, movedMemberships: 1 })))
    expect(await findByText('Matemática de Prueba')).toBeTruthy()
    expect(queryByText(T.sinGrupo.titulo)).toBeNull()
    expect(h.replace).not.toHaveBeenCalled()
  })

  it('si el claim dice que no había nada que pasar, se muestra lo que haya (el cartel)', async () => {
    const { findByText, queryByText } = render(<MisAulas inicial={pendiente} />)
    expect(queryByText(T.sinGrupo.titulo)).toBeNull()
    await act(async () => responderElClaim(respuesta({ claimed: false, reason: 'sin_invitado' })))
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
    expect(h.replace).not.toHaveBeenCalled()
  })

  it('si el claim falla, se muestra lo que haya (el cartel)', async () => {
    const { findByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => rechazarElClaim())
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
  })

  it('el tope de 8 s: sin un traspaso en vuelo (la sesión no termina de llegar), se muestra lo que haya', async () => {
    h.estado = 'loading'
    vi.useFakeTimers()
    const { queryByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => vi.advanceTimersByTime(7_900))
    expect(queryByText(T.sinGrupo.titulo), 'todavía espera').toBeNull()
    await act(async () => vi.advanceTimersByTime(200))
    expect(queryByText(T.sinGrupo.titulo)).toBeTruthy()
    expect(llamadasAlClaim).toBe(0)
  })

  it('LS110 · un traspaso lento (pasan los 8 s) no pinta el cartel: sigue «buscando» y después aparece el grupo', async () => {
    vi.useFakeTimers()
    const { queryByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => vi.advanceTimersByTime(8_500))
    expect(llamadasAlClaim).toBe(1)
    expect(queryByText(T.sinGrupo.titulo), 'a los 8 s con el traspaso en vuelo no hay cartel').toBeNull()
    expect(queryByText(T.cargando)).toBeTruthy()
    await act(async () => responderElClaim(respuesta({ claimed: true, movedAttempts: 1, movedMemberships: 1 })))
    await act(async () => vi.advanceTimersByTime(50))
    expect(queryByText('Matemática de Prueba')).toBeTruthy()
    expect(queryByText(T.sinGrupo.titulo), 'ni después').toBeNull()
  })

  it('LS110 · un traspaso colgado se corta a los 20 s y recién entonces se muestra lo que haya', async () => {
    vi.useFakeTimers()
    const { queryByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => vi.advanceTimersByTime(19_900))
    expect(queryByText(T.sinGrupo.titulo), 'a los 19,9 s todavía espera').toBeNull()
    await act(async () => vi.advanceTimersByTime(200))
    expect(queryByText(T.sinGrupo.titulo)).toBeTruthy()
  })

  it('LS110b · el traspaso vuelve a los 3 s y la lectura de grupos tarda más de 5 s: a los 8 s no hay cartel; aparece el grupo al llegar', async () => {
    vi.useFakeTimers()
    h.lecturaLenta = true
    const { queryByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => vi.advanceTimersByTime(3_000))
    await act(async () => responderElClaim(respuesta({ claimed: true, movedAttempts: 1, movedMemberships: 1 })))
    await act(async () => vi.advanceTimersByTime(5_500))
    expect(queryByText(T.sinGrupo.titulo), 'a los 8,5 s, con la lectura todavía en vuelo').toBeNull()
    await act(async () => soltarLaLectura())
    await act(async () => vi.advanceTimersByTime(50))
    expect(queryByText('Matemática de Prueba')).toBeTruthy()
    expect(queryByText(T.sinGrupo.titulo)).toBeNull()
  })

  it('LS110b · el corte de los 20 s no avisa con un toast de traspaso', async () => {
    vi.useFakeTimers()
    render(<MisAulas inicial={pendiente} />)
    await act(async () => vi.advanceTimersByTime(20_500))
    expect(h.toast).not.toHaveBeenCalled()
  })

  it('sin sesión (`unauthenticated`) no espera un claim que no va a salir', async () => {
    h.estado = 'unauthenticated'
    const { findByText } = render(<MisAulas inicial={pendiente} />)
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
    expect(llamadasAlClaim).toBe(0)
  })
})

describe('LS69 · el redirect a «Mis materias» (BK7) que el servidor no pudo hacer', () => {
  const conMaterias = { ...pendiente, tieneMaterias: true }

  it('el claim no traspasa nada, sin grupos y con materias del modo examen: va a /autodidacta', async () => {
    render(<MisAulas inicial={conMaterias} />)
    await act(async () => responderElClaim(respuesta({ claimed: false, reason: 'sin_invitado' })))
    expect(h.replace).toHaveBeenCalledWith('/autodidacta')
  })
  it('el claim falla: también va a /autodidacta', async () => {
    render(<MisAulas inicial={conMaterias} />)
    await act(async () => rechazarElClaim())
    expect(h.replace).toHaveBeenCalledWith('/autodidacta')
  })
  it('el traspaso colgado (a los 20 s) también', async () => {
    vi.useFakeTimers()
    render(<MisAulas inicial={conMaterias} />)
    await act(async () => vi.advanceTimersByTime(8_100))
    expect(h.replace, 'con el traspaso en vuelo no se va antes de saber').not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTime(12_000))
    expect(h.replace).toHaveBeenCalledWith('/autodidacta')
  })
  it('LS110b · si el claim ya terminó sin traspaso, el tope de 8 s no vuelve a navegar', async () => {
    vi.useFakeTimers()
    render(<MisAulas inicial={conMaterias} />)
    await act(async () => vi.advanceTimersByTime(1_000))
    await act(async () => responderElClaim(respuesta({ claimed: false, reason: 'sin_invitado' })))
    expect(h.replace).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTime(9_000))
    expect(h.replace).toHaveBeenCalledTimes(1)
  })
  it('con ?codigo se queda (ahí se escribe el código)', async () => {
    h.consulta = 'codigo=1'
    render(<MisAulas inicial={conMaterias} />)
    await act(async () => responderElClaim(respuesta({ claimed: false })))
    expect(h.replace).not.toHaveBeenCalled()
  })
  it('sin materias del modo examen se queda con el cartel', async () => {
    render(<MisAulas inicial={{ ...pendiente, tieneMaterias: false }} />)
    await act(async () => responderElClaim(respuesta({ claimed: false })))
    expect(h.replace).not.toHaveBeenCalled()
  })
  it('si la pantalla ya no está, lo que vuelva tarde no navega', async () => {
    const { unmount } = render(<MisAulas inicial={conMaterias} />)
    unmount()
    await act(async () => responderElClaim(respuesta({ claimed: false })))
    expect(h.replace).not.toHaveBeenCalled()
  })
})

describe('CZ1 · «mis aulas» en una compu compartida', () => {
  const preguntar = () => ({ ok: false, status: 409, json: async () => ({ claimed: false, reason: 'preguntar', nombre: 'Ana Cz', par: 'par-1' }) })
  const llamadasAlClaimConInit = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes('/guest/claim')) as [string, RequestInit][]
  beforeEach(() => window.sessionStorage.clear())

  it('con el 409 la pregunta aparece arriba, se deja de esperar y no se pasa nada', async () => {
    const { findByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => responderElClaim(preguntar()))
    expect(await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })).toBeTruthy()
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
    expect(h.toast).not.toHaveBeenCalled()
  })

  it('DD6 · la pregunta va alineada con el título de la página (mx-0), no centrada', async () => {
    render(<MisAulas inicial={pendiente} />)
    await act(async () => responderElClaim(preguntar()))
    const region = await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })
    expect(region.className).toContain('mx-0')
  })

  it("«Sí, es mía» vuelve a pedir el traspaso con confirmado y, si pasó, muestra el grupo", async () => {
    render(<MisAulas inicial={pendiente} />)
    await act(async () => responderElClaim(preguntar()))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, es mía' }))
    expect(llamadasAlClaim).toBe(2)
    expect(JSON.parse(String(llamadasAlClaimConInit()[1][1].body))).toEqual({ confirmado: true })
    await act(async () => responderElClaim(respuesta({ claimed: true, movedAttempts: 1, movedMemberships: 1 })))
    expect(await screen.findByText('Matemática de Prueba')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
  })

  it('«No soy Ana Cz» no manda otro pedido, deja la marca y la pregunta se va', async () => {
    render(<MisAulas inicial={pendiente} />)
    await act(async () => responderElClaim(preguntar()))
    await userEvent.click(await screen.findByRole('button', { name: 'No soy Ana Cz' }))
    expect(llamadasAlClaim).toBe(1)
    expect(JSON.parse(window.sessionStorage.getItem('maestria:traspaso-no-es-mia') ?? 'null')).toEqual({ par: 'par-1' })
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
  })

  it('con la marca del mismo par, el 409 no pregunta y se muestra lo que haya', async () => {
    window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-1' }))
    const { findByText } = render(<MisAulas inicial={pendiente} />)
    await act(async () => responderElClaim(preguntar()))
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
  })

  describe('con materias del modo examen y sin grupos', () => {
    const conMaterias = { ...pendiente, tieneMaterias: true }
    const nombreDeLaPregunta = 'En este navegador hay práctica de Ana Cz. ¿Es tuya?'

    it('el 409 «preguntar» muestra la pregunta y no navega, ni a los 8 s', async () => {
      vi.useFakeTimers()
      render(<MisAulas inicial={conMaterias} />)
      await act(async () => responderElClaim(preguntar()))
      expect(screen.queryByRole('region', { name: nombreDeLaPregunta })).toBeTruthy()
      expect(h.replace).not.toHaveBeenCalled()
      await act(async () => vi.advanceTimersByTime(9_000))
      expect(screen.queryByRole('region', { name: nombreDeLaPregunta })).toBeTruthy()
      expect(h.replace).not.toHaveBeenCalled()
    })

    it('«No soy …» aplica BK7: va a /autodidacta', async () => {
      render(<MisAulas inicial={conMaterias} />)
      await act(async () => responderElClaim(preguntar()))
      expect(h.replace).not.toHaveBeenCalled()
      await userEvent.click(await screen.findByRole('button', { name: 'No soy Ana Cz' }))
      expect(h.replace).toHaveBeenCalledWith('/autodidacta')
      expect(h.replace).toHaveBeenCalledTimes(1)
    })

    it('con la marca ya vigente no hay pregunta y se navega como siempre', async () => {
      window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-1' }))
      render(<MisAulas inicial={conMaterias} />)
      await act(async () => responderElClaim(preguntar()))
      expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
      expect(h.replace).toHaveBeenCalledWith('/autodidacta')
    })
  })

  it('con otra cuenta (otro par) la marca no vale: sale la pregunta', async () => {
    window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-de-otra-cuenta' }))
    render(<MisAulas inicial={pendiente} />)
    await act(async () => responderElClaim(preguntar()))
    expect(await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })).toBeTruthy()
  })
})

describe('EQC15.3 · salió del grupo y hay un traspaso pendiente', () => {
  it('no se la lleva a «Mis materias» sin haber visto el aviso', async () => {
    document.cookie = 'maestria_salio_visto=; path=/; max-age=0'
    const { findByRole } = render(<MisAulas inicial={{ ...pendiente, viewer: { ...viewer, id: 'u-sofi' }, salio: true, tieneMaterias: true } as never} />)
    await act(async () => responderElClaim(respuesta({ claimed: false, reason: 'sin_invitado' })))
    expect(await findByRole('heading', { name: 'Ya no estás en el grupo de tu profe' })).toBeTruthy()
    expect(h.replace).not.toHaveBeenCalled()
  })
})
