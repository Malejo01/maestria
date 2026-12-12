import { beforeAll } from 'vitest'

// Loop del 10/12: con agentes y el dev server corriendo, la suite completa tarda el triple
// y los `findBy*`/`waitFor` de Testing Library (1 s por defecto) vencían sin que nada
// estuviera mal: share-quiz-dialog, trabajo-practico. 5 s alcanza y no tapa un bug real,
// porque una espera que nunca se cumple igual falla.
//
// LS478 · Solo en los archivos con DOM (`// @vitest-environment jsdom`): los ~775 de lógica pura corren en `node`, no usan Testing
// Library y no tienen por qué cargarla antes de cada archivo.
// (En un `beforeAll` y no con `await` suelto: tsc compila tests/ con un target sin top-level await.)
beforeAll(async () => {
  if (typeof document === 'undefined') return
  const { configure } = await import('@testing-library/dom')
  configure({ asyncUtilTimeout: 5_000 })
})
