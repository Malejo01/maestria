# LS400 · El foco en las capas propias (las que no son Radix)

Los diálogos, menús y popovers de Radix (`components/ui/`, `campanita`, `menu-usuario`, el buscador a pantalla completa, los
diálogos de confirmación) ya manejan foco, Tab, Escape e inerte. Se revisaron las capas hechas a mano.

## Tabla

| Capa | Foco entra | Tab queda adentro / fondo | Escape | Foco vuelve al cerrar | Qué se hizo |
| --- | --- | --- | --- | --- | --- |
| `quiz-overlay` (cuestionario a pantalla completa) | Sí: `quiz-engine` lleva el foco a la pregunta (LS157). Los **resultados** no: el foco quedaba en `<body>`. | Sí: el caparazón de atrás es `inert` (`caparazon.tsx`). | No corresponde: salir de un cuestionario a medias es una decisión, tiene su botón y su confirmación. | **No**: al cerrar, el foco quedaba en `<body>`. | `useDevolverElFoco` en el overlay; el título (h1) de los resultados recibe el foco al llegar. |
| `recorrido` (globo del recorrido guiado) | Sí (una vez por paso). | No modal por diseño (señala un botón de la pantalla, que sigue usable): ni trampa de Tab ni fondo inerte. | Sí. | **No**: al cerrar con Escape o «Listo» sin botón señalado, el foco quedaba en `<body>`. | `useDevolverElFoco`: vuelve a donde estaba antes de que el globo se lo llevara (si el paso ya lo mandó al botón señalado, no se pisa). |
| `feedback-button` (panel «Reportar un problema») | Sí (el campo). | No modal por diseño. | Sí. | Sí (al botón). **Pero** al enviar, el formulario (con el foco adentro) se reemplaza por el «Gracias» y el foco caía en `<body>`. | El foco pasa al botón «Cerrar» del «Gracias». |
| `BorradorDePractica` (`quiz-borrador.tsx`, «Tenés un cuestionario empezado», tapa `/practicar`) | **No.** | **No**: Tab llegaba a la barra y a la página tapadas; el lector las seguía leyendo; ni siquiera se anunciaba como diálogo. | Sin cierre posible: hay que elegir «Seguir» o «Empezar de nuevo» (el segundo pide confirmación con un diálogo de Radix). | No aplica: aparece sola al cargar la página, no la abrió ningún botón. | `role="dialog"` `aria-modal`, el foco entra en la capa y `useFondoInerte` deja inerte todo lo de atrás mientras está. |
| `aviso-de-cookies` | — | No modal: banner al pie. | — | — | Nada. |
| `revisar-cuestionario` (barra fija inferior) | — | No es una capa: es una barra de acciones de página. | — | — | Nada. |

## Hooks nuevos (con test)

- `hooks/use-devolver-el-foco.ts`: recuerda quién tenía el foco cuando la capa se abre y se lo devuelve al cerrar, sólo si el foco quedó perdido en `<body>`.
  El foco tiene que entrar a la capa en un efecto (como lo hacen las capas reales), no con `autoFocus`: `autoFocus` corre antes de que el hook recuerde.
- `hooks/use-fondo-inerte.ts`: marca `inert` a los hermanos de la capa y de sus ancestros hasta `<body>`, y al cerrar saca sólo lo que puso.

## Tests

`hooks/use-devolver-el-foco.test.tsx`, `hooks/use-fondo-inerte.test.tsx`, y por capa: `components/quiz-overlay.test.tsx`,
`components/results-screen-foco.test.tsx`, `components/sistema/recorrido.test.tsx`, `components/feedback-button.test.tsx`,
`components/quiz-borrador-capa.test.tsx`. Cada uno se vio en rojo quitando el arreglo.

## Para revisar a mano en un navegador

- Quiz: abrir con teclado desde «Empezar», terminar, cerrar los resultados: el foco debería volver al botón de partida (si todavía existe).
  En un navegador real el foco se pierde a `<body>` al volverse inerte el caparazón, y es lo que el hook arregla; jsdom no implementa `inert`.
- `/practicar` con una práctica a medias: Tab no debería salir de «Seguir» / «Empezar de nuevo».

## Queda fuera

- El recorrido cierra con Escape aunque haya un diálogo modal de Radix abierto encima (el mismo Escape cierra los dos). No se tocó.
- El botón «Reportar» queda inerte mientras está la capa de «Tenés un cuestionario empezado» (es un hermano más).
- Textos nuevos: ninguno (`aria-label` de la capa reutiliza `CUESTIONARIO_EMPEZADO.titulo`).

## LS407 · Lo que quedó fuera

- **Escape del recorrido con otra capa encima.** El globo cerraba con Escape aunque hubiera un diálogo abierto: el mismo Escape cerraba los dos.
  Ahora lo ignora si el evento ya está consumido (`defaultPrevented`: Radix hace `preventDefault` al cerrar un diálogo), o si hay encima
  un `[role=dialog|alertdialog][data-state=open]`, un `[role=menu][data-state=open]` o cualquier `[aria-modal=true]` que no sea el globo.
  El recorrido espera al siguiente Escape. Tests en `components/sistema/recorrido.test.tsx` (diálogo de Radix, capa modal propia, evento consumido).
- **«Reportar» con la capa del borrador.** Se dejó como está, por lo conservador: mientras la capa de «Tenés un cuestionario empezado» está abierta, el
  fondo es inerte y el botón no se alcanza (es correcto en una capa modal). Se comprobó que al cerrarla vuelve a ser alcanzable
  (`components/quiz-borrador-capa.test.tsx`).
  **Para Mauro:** si se quiere poder reportar un problema desde esa capa, habría que sacar el botón del inerte; no se hizo.
