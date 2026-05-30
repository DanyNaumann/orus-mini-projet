import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createLink, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import {
  EVENT_LABELS,
  formatDate,
  formatDay,
  formatEuros,
  GARANTIE_LABELS,
  parseInputDateEndOfDay,
  SINISTRE_LABELS,
  toInputDate,
  todayInputDate,
} from '@client/lib/labels';
import { AvenantDialog } from '@client/features/contrat/AvenantDialog';
import { ResilierDialog } from '@client/features/contrat/ResilierDialog';
import { DeclarerSinistreDialog } from '@client/features/sinistre/DeclarerSinistreDialog';
import { IndemniserDialog } from '@client/features/sinistre/IndemniserDialog';
import { Badge, Button, ErrorBanner, Heading, Input, Muted, Stack } from '@client/components/ui';
import type { ContratState, SinistreState } from '@server/projection/projection';
import type { ContratEvent } from '@server/events/events';

const HeaderRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing(4)};
  margin-bottom: ${({ theme }) => theme.spacing(6)};
  flex-wrap: wrap;
`;

const MetaRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing(4)};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 13px;
  margin-top: ${({ theme }) => theme.spacing(2)};
`;

const HeaderRight = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: ${({ theme }) => theme.spacing(3)};
`;

const DatePickerRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing(2)};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};

  input {
    font-size: 12px;
    padding: 4px 8px;
  }
`;

const TimeTravelBanner = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: ${({ theme }) => theme.spacing(2)} ${({ theme }) => theme.spacing(3)};
  background: #fef3c7;
  border: 1px solid #fde68a;
  border-radius: ${({ theme }) => theme.radius.sm};
  color: #a16207;
  font-size: 13px;
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const ResetLinkAnchor = styled.a`
  color: #a16207;
  font-weight: 500;
  text-decoration: underline;
`;
const ResetLink = createLink(ResetLinkAnchor);

const ResilieNote = styled.div`
  padding: ${({ theme }) => theme.spacing(3)};
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #b91c1c;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: 13px;
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const Tabs = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing(4)};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const TabAnchor = styled.a<{ $active: boolean }>`
  padding: ${({ theme }) => theme.spacing(2)} 0;
  font-size: 13px;
  font-weight: ${({ $active }) => ($active ? 600 : 500)};
  color: ${({ $active, theme }) => ($active ? theme.colors.text : theme.colors.textMuted)};
  border-bottom: 2px solid
    ${({ $active, theme }) => ($active ? theme.colors.primary : 'transparent')};
  margin-bottom: -1px;
  transition:
    color 0.15s,
    border-color 0.15s;

  &:hover {
    color: ${({ theme }) => theme.colors.text};
    text-decoration: none;
  }
`;
const Tab = createLink(TabAnchor);

const ListRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: ${({ theme }) => theme.spacing(4)};
  padding: ${({ theme }) => theme.spacing(3)} 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  &:last-child {
    border-bottom: none;
  }
`;

const RowMain = styled.div`
  font-size: 14px;
  font-weight: 500;
`;

const RowMeta = styled.div`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 2px;
`;

const RowSide = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing(4)};
  align-items: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyPanel = styled.div`
  padding: ${({ theme }) => theme.spacing(10)} 0;
  text-align: center;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 13px;
`;

export function ContratDetailPage() {
  const { contratId } = useParams({ from: '/contrats/$contratId' });
  const { onglet, asOf } = useSearch({ from: '/contrats/$contratId' });
  const navigate = useNavigate();
  const [avenantOpen, setAvenantOpen] = useState(false);
  const [sinistreOpen, setSinistreOpen] = useState(false);
  const [resilierOpen, setResilierOpen] = useState(false);
  const [sinistreAIndemniser, setSinistreAIndemniser] = useState<SinistreState | null>(null);

  const isTimeTravel = !!asOf;

  const {
    data: contrat,
    isLoading,
    error,
  } = useQuery(trpc.contrat.getById.queryOptions({ contratId, asOf }));

  function setAsOf(value: string) {
    navigate({
      to: '/contrats/$contratId',
      params: { contratId },
      search: (prev) => ({
        ...prev,
        asOf: value ? parseInputDateEndOfDay(value) : undefined,
      }),
    });
  }

  if (isLoading) return <Muted>Chargement…</Muted>;
  if (error) return <ErrorBanner>{error.message}</ErrorBanner>;
  if (!contrat) return null;

  return (
    <div>
      <HeaderRow>
        <div>
          <Stack direction="row" gap={3} align="center">
            <Heading>{contrat.souscripteur.nom}</Heading>
            {contrat.actif ? (
              <Badge tone="success">Actif</Badge>
            ) : (
              <Badge tone="danger">Résilié</Badge>
            )}
          </Stack>
          <MetaRow>
            <span>SIRET {contrat.souscripteur.siret}</span>
            <span>·</span>
            <span>{formatEuros(contrat.prime)} / an</span>
          </MetaRow>
        </div>

        <HeaderRight>
          <DatePickerRow>
            <span>État au</span>
            <Input
              type="date"
              max={todayInputDate()}
              value={asOf ? toInputDate(asOf) : ''}
              onChange={(e) => setAsOf(e.target.value)}
            />
            <span>(vide = aujourd'hui)</span>
          </DatePickerRow>

          {contrat.actif && !isTimeTravel && (
            <Stack direction="row" gap={2}>
              <Button onClick={() => setAvenantOpen(true)}>Avenant</Button>
              <Button onClick={() => setSinistreOpen(true)}>Déclarer un sinistre</Button>
              <Button variant="danger" onClick={() => setResilierOpen(true)}>
                Résilier
              </Button>
            </Stack>
          )}
        </HeaderRight>
      </HeaderRow>

      {isTimeTravel && (
        <TimeTravelBanner>
          <span>
            Vous consultez l'état au <strong>{formatDay(asOf)}</strong>. Les actions sont
            désactivées en consultation historique.
          </span>
          <ResetLink to="/contrats/$contratId" params={{ contratId }} search={{ onglet }}>
            Revenir à aujourd'hui
          </ResetLink>
        </TimeTravelBanner>
      )}

      {!contrat.actif && contrat.motifResiliation && (
        <ResilieNote>Motif de résiliation : {contrat.motifResiliation}</ResilieNote>
      )}

      <Tabs>
        <Tab
          to="/contrats/$contratId"
          params={{ contratId }}
          search={(prev) => ({ ...prev, onglet: 'garanties' })}
          $active={onglet === 'garanties'}
        >
          Garanties
        </Tab>
        <Tab
          to="/contrats/$contratId"
          params={{ contratId }}
          search={(prev) => ({ ...prev, onglet: 'sinistres' })}
          $active={onglet === 'sinistres'}
        >
          Sinistres
        </Tab>
        <Tab
          to="/contrats/$contratId"
          params={{ contratId }}
          search={(prev) => ({ ...prev, onglet: 'historique' })}
          $active={onglet === 'historique'}
        >
          Historique
        </Tab>
      </Tabs>

      {onglet === 'garanties' && <GarantiesPanel contrat={contrat} />}
      {onglet === 'sinistres' && (
        <SinistresPanel
          contrat={contrat}
          canAct={contrat.actif && !isTimeTravel}
          onIndemniser={setSinistreAIndemniser}
        />
      )}
      {onglet === 'historique' && <HistoriquePanel contrat={contrat} />}

      <AvenantDialog open={avenantOpen} onClose={() => setAvenantOpen(false)} contrat={contrat} />
      <DeclarerSinistreDialog
        open={sinistreOpen}
        onClose={() => setSinistreOpen(false)}
        contratId={contrat.contratId}
        expectedVersion={contrat.version}
      />
      <ResilierDialog
        open={resilierOpen}
        onClose={() => setResilierOpen(false)}
        contratId={contrat.contratId}
        expectedVersion={contrat.version}
      />
      <IndemniserDialog
        open={!!sinistreAIndemniser}
        onClose={() => setSinistreAIndemniser(null)}
        contratId={contrat.contratId}
        expectedVersion={contrat.version}
        sinistre={sinistreAIndemniser}
      />
    </div>
  );
}

function GarantiesPanel({ contrat }: { contrat: ContratState }) {
  if (contrat.garanties.length === 0) {
    return <EmptyPanel>Aucune garantie souscrite.</EmptyPanel>;
  }
  return (
    <div>
      {contrat.garanties.map((g) => (
        <ListRow key={g.code}>
          <div>
            <RowMain>{GARANTIE_LABELS[g.code]}</RowMain>
          </div>
          <RowSide>
            <span>Plafond {formatEuros(g.plafond)}</span>
            <span>Franchise {formatEuros(g.franchise)}</span>
          </RowSide>
        </ListRow>
      ))}
    </div>
  );
}

function SinistresPanel({
  contrat,
  canAct,
  onIndemniser,
}: {
  contrat: ContratState;
  canAct: boolean;
  onIndemniser: (s: SinistreState) => void;
}) {
  if (contrat.sinistres.length === 0) {
    return <EmptyPanel>Aucun sinistre déclaré.</EmptyPanel>;
  }
  return (
    <div>
      {contrat.sinistres.map((s) => (
        <ListRow key={s.id}>
          <div>
            <RowMain>{SINISTRE_LABELS[s.type]}</RowMain>
            <RowMeta>#{s.id.slice(0, 10)}</RowMeta>
          </div>
          <RowSide>
            {s.statut === 'indemnise' && s.montantIndemnisation !== undefined && (
              <span>Indemnisé {formatEuros(s.montantIndemnisation)}</span>
            )}
            <Badge
              tone={
                s.statut === 'declare' ? 'warning' : s.statut === 'indemnise' ? 'success' : 'danger'
              }
            >
              {s.statut}
            </Badge>
            {canAct && s.statut === 'declare' && (
              <Button onClick={() => onIndemniser(s)}>Indemniser</Button>
            )}
          </RowSide>
        </ListRow>
      ))}
    </div>
  );
}

function HistoriquePanel({ contrat }: { contrat: ContratState }) {
  const {
    data: events,
    isLoading,
    error,
  } = useQuery(trpc.contrat.historique.queryOptions({ contratId: contrat.contratId }));

  if (isLoading) return <Muted>Chargement…</Muted>;
  if (error) return <ErrorBanner>{error.message}</ErrorBanner>;
  if (!events) return null;

  return (
    <div>
      {events.map((event) => (
        <ListRow key={event.eventId}>
          <div>
            <RowMain>{EVENT_LABELS[event.type]}</RowMain>
            <RowMeta>{renderEventDetail(event)}</RowMeta>
          </div>
          <RowSide>{formatDate(event.occurredAt)}</RowSide>
        </ListRow>
      ))}
    </div>
  );
}

function renderEventDetail(event: ContratEvent): string {
  switch (event.type) {
    case 'ContratSouscrit':
      return `${event.garanties.length} garantie(s), prime ${formatEuros(event.prime)}`;
    case 'AvenantSigne': {
      const ajouts = event.garantiesAjoutees.map((g) => GARANTIE_LABELS[g.code]);
      const retraits = event.garantiesRetirees.map((c) => GARANTIE_LABELS[c]);
      const parts: string[] = [];
      if (ajouts.length) parts.push(`+ ${ajouts.join(', ')}`);
      if (retraits.length) parts.push(`− ${retraits.join(', ')}`);
      parts.push(`prime ${formatEuros(event.nouvellePrime)}`);
      return parts.join(' · ');
    }
    case 'SinistreDeclare':
      return `${SINISTRE_LABELS[event.typeSinistre]} (survenu le ${formatDate(event.dateSurvenance)})`;
    case 'SinistreIndemnise':
      return `Indemnisation versée : ${formatEuros(event.montantIndemnisation)}`;
    case 'ContratResilie':
      return `Motif : ${event.motif}`;
  }
}
