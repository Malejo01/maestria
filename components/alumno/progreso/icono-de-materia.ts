import { Atom, BookOpen, Calculator, ChartLine, FlaskConical, Landmark, PieChart, Ruler, Sigma, Target } from 'lucide-react'
import type { ElementType } from 'react'
import type { SubjectIconName } from '@/lib/types'

/** El ícono de cada materia; el color ya no cambia por materia (un solo azul). */
export const ICONO_DE_MATERIA: Record<SubjectIconName, ElementType> = {
  'book-open': BookOpen,
  calculator: Calculator,
  sigma: Sigma,
  'chart-line': ChartLine,
  'flask-conical': FlaskConical,
  atom: Atom,
  ruler: Ruler,
  landmark: Landmark,
  'pie-chart': PieChart,
  target: Target,
}
