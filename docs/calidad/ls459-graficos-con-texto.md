# LS459 · Gráficos y barras con alternativa de texto (WCAG 1.1.1 y 1.4.1)

## Qué se revisó

Todo lo que dibuja un dato con una forma en `app/` y `components/`: los anchos y altos en `%` (barras), `<progress>`, `<Progress>`, `role="progressbar"`/`"meter"`, los `<svg>` y las planillas y listas con estados en color (flojo, en camino, logrado).

## Estado de cada uno

| Dónde | Qué es | Veredicto |
|---|---|---|
| `classroom-report-parts` (`AccuracyBar`) | barra de aciertos del reporte | OK: `role="meter"` con `aria-valuenow/min/max` y nombre «N % de aciertos»; el número está escrito al lado |
| `profes/tarjeta-de-ejemplo` | barras por tema | OK: `role="meter"` con valor y nombre que incluye el nivel; el nivel también va escrito («63 % Regular») |
| `docente/primeros-pasos` | progreso de los primeros pasos | OK: `progressbar` con `aria-valuetext` |
| `quiz-engine` | avance del cuestionario | OK: `Progress` con `aria-label` |
| `docente/pantalla-de-limite` | barra llena del límite | OK: `role="img"` con el título («Tenés N de M alumnos») |
| `autodidacta/progreso-por-unidad`, `docente/grupo/diagnosticos-del-grupo`, `docente/seccion-diagnostico`, `caparazon/menu-usuario`, `docente/ficha-alumno` | barras por tema o unidad | OK: decorativas (`aria-hidden`) con el estado, la cuenta o el cupo escritos al lado («3 de 5 bien», «Flojo», «Dominado») |
| `grafico-funcion` | SVG de funciones | OK: `role="img"` con `aria-label` y `<title>` con la descripción completa; las curvas se distinguen también por el trazo |
| `distintivo-plan`, `campanita`, `logo` | SVG de ícono | OK: decorativos o con nombre (el Isotipo) |
| `grupo/en-vivo` | casillas por pregunta | OK: ✓/✗ con ícono, `aria-label` por casilla |
| `grupo/planilla-del-grupo` | planilla del grupo | OK: es una `<table>` con `<caption>`, todo con texto |
| `alumno/progreso/*`, `chip-tema`, `insignia` | estados bien/regular/a reforzar | OK: llevan la palabra o un ícono con nombre, no solo color |
| `admin/ai-usage` (costo por día) | barra del gasto diario | **Arreglado**: el costo y las llamadas ya están escritos en el renglón; la barra es decorativa y ahora lleva `aria-hidden` |
| `admin/embudo` | barra por paso del embudo | **Arreglado**: ídem (el conteo está escrito); `aria-hidden` |
| `loading-screen` | barra de carga (avance simulado) | **Arreglado**: la espera la dice el texto de al lado; la barra es decorativa (`aria-hidden`) |
| `subject-content` (`Progress` del alumno) | `Progress` de Radix sin nombre (rol `progressbar` sin etiqueta) | **Arreglado**: el «N % completado» está escrito en la misma tarjeta; la barra queda `aria-hidden` |

## Guardia y tests

- `tests/graficos-con-texto.test.ts` (compilador de TS sobre el JSX real): cada `<svg>` es decorativo (`aria-hidden` propio o de un ancestro) o `role="img"` con nombre; cada `<progress>`, `<Progress>` y `role="progressbar"|"meter"` tiene `aria-label`/`aria-labelledby` o es decorativo; cada elemento con `style` de ancho o alto en `%` (o `animate` con `%`) es decorativo o está dentro de un `meter`/`progressbar`/`img` con nombre. Una excepción con motivo: los SVG internos de `distintivo-plan` (se dibujan siempre dentro de un `<span aria-hidden>` de otro componente del mismo archivo). `app/icono-pwa` queda afuera (imagen generada, no se dibuja en pantalla). Un test avisa si la excepción deja de hacer falta.
- `components/graficos-con-texto.ls459.test.tsx`: el lector obtiene valor, mínimo, máximo y nombre de `AccuracyBar`, y cada tema de la ficha de ejemplo tiene medidor y el nivel escrito como texto.

## Para Mauro

- Sin textos nuevos ni cambios visibles: todo lo corregido son atributos para el lector de pantalla.
- Observación, sin tocar: `accuracyColorClass` usa `bg-flojo` tanto para menos de 60 % como para menos de 80 % (los dos tramos intermedios se ven igual). No es un problema de accesibilidad (el número está escrito), pero parece que faltaba un color intermedio.
