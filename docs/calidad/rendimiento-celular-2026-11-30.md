# Rendimiento en celular · AL3 (30/11/2026)

Medido por ux-ui-al con un build de producción local (`next build && next start -p 3100`, en un worktree aparte, contra staging). El script de medición quedó fuera del repo; el método está abajo. Los arreglos están en la PR de AL1–AL5.


Método: build de producción (wt-prod, base pre-AL) en :3100 contra staging; Chromium móvil 412x823, CPU x4, 4G lenta, caché apagada, mediana de 3, 3,5 s de espera tras load. Puntaje = curvas Lighthouse 10 (aprox., como AB2). Sesión: cookie de :3000 inyectada (alumna stg-demo-sofia, docente Irina stg-user-0008, grupo 2). JS = bytes transferidos (comprimidos) de scripts en la carga.

| # | Ruta | Rol | FCP ms | LCP ms | TBT ms | CLS | JS transf. | Puntaje | vs /profes |
|---|------|-----|-------|--------|--------|-----|-----------|---------|-----------|
| 1 | / | visitante | 976 | 976 | 294 | 0.000 | 354 KB | 94 | igual |
| 2 | /profes | visitante | 996 | 2540 | 286 | 0.000 | 293 KB | 91 (AB2: 93) | ref |
| 3 | /precios | visitante | 1008 | 1008 | 437 | 0.000 | 474 KB | 89 | un poco peor (TBT) |
| 4 | /probar | visitante | 976 | 976 | 324 | 0.000 | 287 KB | 93 | igual |
| 5 | /aulas | alumno | 9540 | 7156 | 5291 | 0.195 | 536 KB | 26 | MUY peor |
| 6 | /practicar | alumno | 9712 | 9712 | 5385 | 0.769 | 497 KB | 3 | MUY peor |
| 7 | /history | alumno | 8072 | 8072 | 4048 | 0.000 | 489 KB | 28 | MUY peor |
| 8 | /teacher | docente | 10216 | 11220 | 5425 | 0.004 | 585 KB | 26 | MUY peor |
| 9 | /teacher?seccion=alumnos | docente | 5392 | 6692 | 6301 | 0.000 | 585 KB | 30 | MUY peor |
| 10 | /teacher/grupos/2 | docente | 4672 | 5620 | 747 | 0.241 | 549 KB | 36 | MUY peor |

Lectura: lo público está bien (89-94). Las 6 pantallas con sesión están entre 3 y 36: FCP 5-10 s y TBT 4-6 s. Ojo: con sesión el servidor además renderiza (getViewer, DB) y la cookie fuerza ruta dinámica; parte del FCP es TTFB de staging remoto (Neon) bajo latencia de 150 ms simulada. El TBT de 4-6 s es CPU del cliente, no red.

Peso de JS del manifiesto (peso-de-pagina.mjs, gzip, incluye chunks diferidos): teacher 719 KB, grupos/[id] 649, aulas 623, practicar 546, history 531, precios 502, profes 149, probar 137. KaTeX: 0 en todas (descartado).

## Causas (por lectura de código, coherentes con las cifras)
A. Costo común a TODAS las pantallas con sesión (~+200-300 KB sobre /profes): app/(app)/layout.tsx envuelve todo en components/app-guards.tsx, que importa estáticamente QuizOverlay -> QuizEngine + ResultsScreen + LoadingScreen (el motor entero del cuestionario con sus tipos de pregunta), FeedbackButton (framer-motion), OnboardingGate -> Bienvenida, Toaster, y el store. Además useSession (next-auth/react) hidrata y hace fetch /api/auth/session. Todo eso se ejecuta antes de que cualquier pantalla sea interactiva. Es la causa de que hasta una pantalla chica pese 500+ KB.
B. Páginas "use client" en la raíz: teacher/page.tsx (207 líneas, ~20 componentes), history, aulas, practicar. Dibujan «Cargando» y recién después de hidratar piden datos (useEffect/fetch) => FCP/LCP tardíos, y al llegar los datos el contenido empuja => CLS.
C. CLS: /practicar 0.769 (CurriculumSelector aparece/crece cuando llegan sesión y /api/autodidacta: el bloque de TemasDeTuProfe/autodidacta entra arriba), /teacher/grupos/2 0.241 (PaginaDelGrupo: cabecera server, pestañas y planilla entran después), /aulas 0.195.

## Arreglos propuestos (con archivo), por impacto/esfuerzo
1. [Alto/Bajo] components/app-guards.tsx: cargar QuizOverlay con next/dynamic({ ssr:false }) y montarlo solo cuando useAppStore tenga un quiz activo (o ya hay estado de quiz). Idem FeedbackButton (dynamic, ssr:false) y Bienvenida dentro de OnboardingGate (dynamic, solo si hace falta mostrarla). Esperable: -150 a -250 KB y bastante TBT en las 6 rutas. Es el arreglo más barato y de mayor alcance.
2. [Alto/Medio] app/(app)/teacher/page.tsx: pasar a Server Component que lea el viewer (ya lo resuelve el layout) y entregue datos iniciales por props, o como mínimo Suspense + EsqueletoPanel con altura fija; next/dynamic para lo que está bajo el pliegue (Recomendar, ComoDasClases, MuroDesdeElAviso, ArranqueGuiado, MisTareas) y para MisAlumnos solo con ?seccion=alumnos. Quitar el useState+useEffect de carga a favor de datos del servidor.
3. [Alto/Medio] app/(app)/history/page.tsx: dynamic() de WeakPointsSection, DiagnosticReportCard, YaLoDominas, TipsDelAlumno (están dentro de pestañas); useSession no hace falta si el layout pasa el viewer.
4. [Alto en CLS/Bajo] app/(app)/practicar/page.tsx: reservar el espacio del bloque que entra tarde (TemasDeTuProfe, aviso de autodidacta) con min-height o renderizarlo siempre con esqueleto del mismo alto; mover el fetch('/api/autodidacta') al servidor (disponible se calcula en page.tsx server y se pasa por props). CurriculumSelector con next/dynamic y esqueleto de alto fijo. CLS 0.77 -> ~0 vale por sí solo +20 puntos.
5. [Medio/Medio] app/(app)/aulas/page.tsx (464 líneas): separar lista (server) de formulario de unirse (cliente, dynamic); altura mínima del listado para que no salte (CLS 0.195).
6. [Medio/Bajo] components/docente/grupo/pagina-del-grupo.tsx (434 líneas, 1 solo client component): dynamic() de cada pestaña (PlanillaDelGrupo, ReportesDelGrupo, TareasDelGrupo, TemasDelGrupo, DiagnosticosDelGrupo, PracticaDeInvitados, MandarTareaAlGrupo) y de Dialog/DropdownMenu; cargar solo la pestaña activa. Esqueleto de alto fijo en Desplazable/planilla para el CLS 0.241.
7. [Bajo] /precios (89, TBT 437): precios/page.tsx es server pero arrastra 474 KB; revisar qué cliente trae (probable el mismo caparazón/AppGuards del layout público). No urgente.

Meta razonable tras 1+2+4: las 6 rutas de >=26 a >=60 sin tocar lógica; ≥85 requiere además 3/5/6 y datos desde el servidor.



# ANTES / DESPUÉS (mismo método; build :3100 con arreglos AL3 + borrado de components/ui)
| Ruta | Puntaje a->d | LCP ms a->d | TBT ms a->d | CLS a->d | JS KB a->d |
|---|---|---|---|---|---|
| / | 94 -> 97 | 976 -> 988 | 294 -> 193 | 0 -> 0 | 354 -> 355 |
| /profes | 91 -> 96 | 2540 -> 2224 | 286 -> 185 | 0 -> 0 | 293 -> 293 |
| /precios | 89 -> 97 | 1008 -> 964 | 437 -> 189 | 0 -> 0 | 474 -> 401 |
| /probar | 93 -> 95 | 976 -> 928 | 324 -> 268 | 0 -> 0 | 287 -> 287 |
| /aulas | 26 -> 40 | 7156 -> 6324 | 5291 -> 959 | 0.195 -> 0.121 | 536 -> 495 |
| /practicar | 3 -> 28 | 9712 -> 7856 | 5385 -> 5809 | 0.769 -> 0.000 | 497 -> 452 |
| /history | 28 -> 51 | 8072 -> (0: no medido) | 4048 -> 6491 | 0 -> 0 | 489 -> 423 |
| /teacher | 26 -> 27 | 11220 -> 9000 | 5425 -> 4244 | 0.004 -> 0.004 | 585 -> 474 |
| /teacher?seccion=alumnos | 30 -> 28 | 6692 -> 8568 | 6301 -> 3517 | 0 -> 0.003 | 585 -> 474 |
| /teacher/grupos/2 | 36 -> 52 | 5620 -> (0: no medido) | 747 -> 4972 | 0.241 -> 0 | 549 -> 466 |
(El «0» de LCP es que Chromium no emitió LCP en la ventana; el puntaje lo trata como excelente, así que /history y /grupos/2 quedan algo sobreestimados.)

Lectura: lo público sube a 95-97 (todas >= /profes antes). CLS resuelto en /practicar (0.77 -> 0) y /grupos (0.24 -> 0). JS bajó 40-110 KB en las 6 rutas con sesión. Pero ninguna con sesión llega a 60: FCP sigue en 7-8 s y TBT en 3,5-6,5 s; /history y /grupos/2 EMPEORARON en TBT (4 -> 6,5 s; 0,7 -> 5 s), probablemente porque el trabajo pasó del primer render al cliente tras cargar el módulo dinámico (más hidratación tardía dentro de la ventana). Sigue pendiente la causa de fondo: el FCP de 7-8 s con sesión. Candidatos: SessionProvider/useSession esperando /api/auth/session antes de pintar (OnboardingGate devuelve null mientras status==='loading': ver components/onboarding-gate.tsx:23, bloquea TODO el árbol hasta que llega la sesión), y TTFB del servidor con getViewer + DB. Arreglo propuesto: pasar `session` al SessionProvider desde el layout servidor (getViewer) para que status nunca sea 'loading', y que OnboardingGate no devuelva null sino children. Eso solo puede bajar el FCP en varios segundos y es el mayor pendiente.

Vista a ojo en 390 px (build :3100): /aulas muestra «Buscando tus tareas…» con spinner y el cuadro «Sumarme a otro grupo» anclado abajo; al llegar la lista hay un salto de CLS 0.12 (la lista empuja el formulario de código, que baja). /practicar muestra «Cargando…» sola, y luego la lista «Temas de tu profe», sin saltos (CLS 0.038 en una medición aparte, a ~9 s). png, vis-aulas-6000.png, vis-practicar-2500.png, vis-practicar-6000.png.
Propuesta /aulas: renderizar el bloque «Sumarme a otro grupo» al pie del contenido (no fijo) o dar al estado de carga una altura mínima ~ 3 tarjetas (esqueleto) para evitar el salto.
