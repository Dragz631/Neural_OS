import { CalendarDays, Code2, GraduationCap, LayoutGrid, Network, PenLine, Swords, type LucideIcon } from 'lucide-react';
import type { TabId } from '../store/nav';

// Ícone e nome curto de cada aba (barra de baixo do celular e topo).

export const ICONE_ABA: Record<TabId, LucideIcon> = {
  lobby: LayoutGrid,
  arvore: Network,
  professor: GraduationCap,
  sandbox: Code2,
  horario: CalendarDays,
  lousa: PenLine,
  dungeon: Swords,
};

/** Nome curto pra caber embaixo do ícone. */
export const NOME_CURTO: Record<TabId, string> = {
  lobby: 'Início',
  arvore: 'Árvore',
  professor: 'Aula',
  sandbox: 'Sandbox',
  horario: 'Semana',
  lousa: 'Lousa',
  dungeon: 'Dungeon',
};

