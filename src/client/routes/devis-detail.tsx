import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import {
  DEVIS_EVENT_LABELS,
  formatDate,
  formatDay,
  formatEuros,
  GARANTIE_LABELS,
  SECTEUR_LABELS,
} from '@client/lib/labels';
import { ReviserDevisDialog } from '@client/features/devis/ReviserDevisDialog';
import { RefuserDevisDialog } from '@client/features/devis/RefuserDevisDialog';
import { Badge, Button, ErrorBanner, Heading, Muted, Stack } from '@client/components/ui';
import type { DevisState, DevisStatut } from '@server/projection/devisProjection';
import type { DevisEvent } from '@server/events/events';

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

const RefusNote = styled.div`
  padding: ${({ theme }) => theme.spacing(3)};
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #b91c1c;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: 13px;
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const AcceptNote = styled.div`
  padding: ${({ theme }) => theme.spacing(3)};
  border: 1px solid #bbf7d0;
  background: #f0fdf4;
  color: #166534;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: 13px;
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const SectionTitle = styled.div`
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: ${({ theme }) => theme.spacing(3)};
`;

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

const RowSide = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing(4)};
  align-items: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const STATUT_TONE: Record<DevisStatut, 'warning' | 'success' | 'danger'> = {
  en_cours: 'warning',
  accepte: 'success',
  refuse: 'danger',
};

const STATUT_LABEL: Record<DevisStatut, string> = {
  en_cours: 'En cours',
  accepte: 'Accepté',
  refuse: 'Refusé',
};

export function DevisDetailPage() {
  const { devisId } = useParams({ from: '/devis/$devisId' });
  const queryClient = useQueryClient();
  const [reviserOpen, setReviserOpen] = useState(false);
  const [refuserOpen, setRefuserOpen] = useState(false);

  const { data: devis, isLoading, error } = useQuery(trpc.devis.getById.queryOptions({ devisId }));

  const accepter = useMutation(
    trpc.devis.accepter.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.devis.pathFilter());
      },
    }),
  );

  if (isLoading) return <Muted>Chargement…</Muted>;
  if (error) return <ErrorBanner>{error.message}</ErrorBanner>;
  if (!devis) return null;

  const enCours = devis.statut === 'en_cours';

  return (
    <div>
      <HeaderRow>
        <div>
          <Stack direction="row" gap={3} align="center">
            <Heading>{devis.souscripteurPropose.nom}</Heading>
            <Badge tone={STATUT_TONE[devis.statut]}>{STATUT_LABEL[devis.statut]}</Badge>
          </Stack>
          <MetaRow>
            <span>SIRET {devis.souscripteurPropose.siret}</span>
            <span>·</span>
            <span>{SECTEUR_LABELS[devis.souscripteurPropose.secteurActivite]}</span>
            <span>·</span>
            <span>Créé le {formatDay(devis.creeLe)}</span>
            <span>·</span>
            <span>{formatEuros(devis.prime)} / an</span>
          </MetaRow>
        </div>

        {enCours && (
          <Stack direction="row" gap={2}>
            <Button onClick={() => setReviserOpen(true)}>Réviser</Button>
            <Button
              variant="primary"
              onClick={() =>
                accepter.mutate({
                  requestId: genRequestId(),
                  devisId,
                  expectedVersion: devis.version,
                })
              }
              disabled={accepter.isPending}
            >
              {accepter.isPending ? 'En cours…' : 'Accepter'}
            </Button>
            <Button variant="danger" onClick={() => setRefuserOpen(true)}>
              Refuser
            </Button>
          </Stack>
        )}
      </HeaderRow>

      {accepter.error && <ErrorBanner>{accepter.error.message}</ErrorBanner>}

      {devis.statut === 'accepte' && (
        <AcceptNote>
          Ce devis a été accepté. Il pourrait donner lieu à la souscription d'un contrat.
        </AcceptNote>
      )}

      {devis.statut === 'refuse' && devis.motifRefus && (
        <RefusNote>Motif du refus : {devis.motifRefus}</RefusNote>
      )}

      <SectionTitle>Garanties proposées</SectionTitle>
      <div>
        {devis.garanties.map((g) => (
          <ListRow key={g.code}>
            <RowMain>{GARANTIE_LABELS[g.code]}</RowMain>
            <RowSide>
              <span>Plafond {formatEuros(g.plafond)}</span>
              <span>Franchise {formatEuros(g.franchise)}</span>
            </RowSide>
          </ListRow>
        ))}
      </div>

      <div style={{ marginTop: 32 }}>
        <SectionTitle>Historique</SectionTitle>
        <HistoriquePanel devisId={devisId} />
      </div>

      {enCours && (
        <>
          <ReviserDevisDialog
            key={`reviser-${devis.version}`}
            open={reviserOpen}
            onClose={() => setReviserOpen(false)}
            devis={devis as DevisState}
          />
          <RefuserDevisDialog
            open={refuserOpen}
            onClose={() => setRefuserOpen(false)}
            devisId={devisId}
            expectedVersion={devis.version}
          />
        </>
      )}
    </div>
  );
}

function HistoriquePanel({ devisId }: { devisId: string }) {
  const {
    data: events,
    isLoading,
    error,
  } = useQuery(trpc.devis.historique.queryOptions({ devisId }));

  if (isLoading) return <Muted>Chargement…</Muted>;
  if (error) return <ErrorBanner>{error.message}</ErrorBanner>;
  if (!events) return null;

  return (
    <div>
      {events.map((event) => (
        <ListRow key={event.eventId}>
          <div>
            <RowMain>{DEVIS_EVENT_LABELS[event.type]}</RowMain>
            <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
              {renderEventDetail(event)}
            </div>
          </div>
          <RowSide>{formatDate(event.occurredAt)}</RowSide>
        </ListRow>
      ))}
    </div>
  );
}

function renderEventDetail(event: DevisEvent): string {
  switch (event.type) {
    case 'DevisCree':
      return `${event.garantiesProposees.length} garantie(s), prime ${formatEuros(event.primeProposee)}`;
    case 'DevisRevise':
      return `Nouvelles conditions : ${event.garantiesProposees.length} garantie(s), prime ${formatEuros(event.primeProposee)}`;
    case 'DevisAccepte':
      return 'Le prospect a accepté.';
    case 'DevisRefuse':
      return `Motif : ${event.motif}`;
  }
}
