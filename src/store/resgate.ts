import { create } from 'zustand';
import { persist } from '../lib/persistir';
import { vesperaParaIA, type Resgate } from '../domain/resgate';
import type { Id } from '../domain/types';
import { useStudy } from './study';

// Os planos de resgate (um por prova). Sincronizado: monta no PC, estuda no celular.

interface Estado {
  porEntrega: Record<Id, Resgate>;
  salvar: (r: Resgate) => void;
  marcarFeito: (entregaId: Id, i: number, feito?: boolean) => void;
  guardarFolha: (entregaId: Id, folha: string) => void;
  apagar: (entregaId: Id) => void;
}

export const useResgate = create<Estado>()(
  persist(
    (set) => ({
      porEntrega: {},
      salvar: (r) => set((s) => ({ porEntrega: { ...s.porEntrega, [r.entregaId]: r } })),
      marcarFeito: (id, i, feito = true) =>
        set((s) => {
          const r = s.porEntrega[id];
          if (!r) return {};
          const feitos = feito ? [...new Set([...r.feitos, i])] : r.feitos.filter((k) => k !== i);
          return { porEntrega: { ...s.porEntrega, [id]: { ...r, feitos } } };
        }),
      guardarFolha: (id, folha) => set((s) => (s.porEntrega[id] ? { porEntrega: { ...s.porEntrega, [id]: { ...s.porEntrega[id], folha } } } : {})),
      apagar: (id) =>
        set((s) => {
          const porEntrega = { ...s.porEntrega };
          delete porEntrega[id];
          return { porEntrega };
        }),
    }),
    { name: 'neural-os.resgate', version: 1 },
  ),
);

/** O resgate em andamento: o mais recente cuja hora de parar ainda não passou há mais de 18 h. */
export function resgateAtivo(): Resgate | undefined {
  const limite = Date.now() - 18 * 3600_000;
  return Object.values(useResgate.getState().porEntrega)
    .filter((r) => new Date(r.pararEm).getTime() > limite)
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];
}

/** Pro professor (chat, correção): estamos em véspera de prova. */
export function resgateParaIA(): string {
  const r = resgateAtivo();
  if (!r) return '';
  const materia = useStudy.getState().subjects.find((s) => s.id === r.subjectId)?.name ?? 'a matéria';
  return vesperaParaIA(r, materia);
}
