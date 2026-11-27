import { NextStepBar } from '../../components/NextStepBar';
import { Cheguei } from '../../components/Cheguei';
import { useChegouHoje } from '../../store/chegada';
import { NovidadesNotebook } from '../../components/NovidadesNotebook';
import { ChamadaFaculdade } from '../faculdade/ChamadaFaculdade';
import { GradeLobby } from './GradeLobby';
import { PrimeirasImpressoes } from './PrimeirasImpressoes';
import { useTrofeus } from './useTrofeus';
import { FeedbackAutomatico } from '../planner/FeedbackSemana';
import { ResgateCard } from './ResgateCard';

// Lobby "cockpit": em cima, UMA ação (Próximo passo). Embaixo, os widgets numa grade que a
// pessoa arruma como a tela inicial do celular (GradeLobby). Catálogo em widgets.tsx.

export default function Lobby() {
  useTrofeus(); // destrava e paga troféus mesmo com a aba de troféus fechada
  const chegou = useChegouHoje();

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 p-4">
      <PrimeirasImpressoes />
      <FeedbackAutomatico />
      {/* Prova amanhã e quase nada estudado: o resgate vem antes de tudo. */}
      <ResgateCard />
      {/* Um card só no topo: Voltei > Hoje (depois do Cheguei) > Cheguei. O Próximo passo fica embaixo do Cheguei. */}
      <Cheguei />
      {!chegou && <NextStepBar variant="hero" />}
      <ChamadaFaculdade />
      <NovidadesNotebook />
      <GradeLobby />
    </div>
  );
}
