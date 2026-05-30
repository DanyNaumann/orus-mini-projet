import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createLink } from '@tanstack/react-router';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { formatEuros, GARANTIE_LABELS } from '@client/lib/labels';
import { CreerDevisDialog } from '@client/features/devis/CreerDevisDialog';
import { Badge, Button, ErrorBanner, Heading, Muted, Stack } from '@client/components/ui';
import type { DevisStatut } from '@server/projection/devisProjection';

const PageHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: ${({ theme }) => theme.spacing(3)};
`;

const SheetAnchor = styled.a<{ $tranché: boolean }>`
  display: block;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.spacing(4)};
  color: inherit;
  opacity: ${({ $tranché }) => ($tranché ? 0.6 : 1)};
  transition: border-color 0.15s;

  &:hover {
    text-decoration: none;
    border-color: ${({ theme }) => theme.colors.borderStrong};
  }
`;
const Sheet = createLink(SheetAnchor);

const Name = styled.div`
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 2px;
`;

const Siret = styled.div`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: ${({ theme }) => theme.spacing(3)};
`;

const Prime = styled.div`
  font-size: 13px;
  color: ${({ theme }) => theme.colors.text};
`;

const Tags = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing(1)};
  margin-top: ${({ theme }) => theme.spacing(3)};
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${({ theme }) => theme.spacing(12)} 0;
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

export function DevisListPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, error } = useQuery(trpc.devis.list.queryOptions());

  return (
    <Stack gap={0}>
      <PageHeader>
        <div>
          <Heading>Devis</Heading>
          <Muted>{data?.length ?? 0} devis</Muted>
        </div>
        <Button variant="primary" onClick={() => setDialogOpen(true)}>
          + Nouveau devis
        </Button>
      </PageHeader>

      {isLoading && <Muted>Chargement…</Muted>}
      {error && <ErrorBanner>{error.message}</ErrorBanner>}

      {data && data.length === 0 && <EmptyState>Aucun devis pour l'instant.</EmptyState>}

      {data && data.length > 0 && (
        <Grid>
          {data.map((devis) => (
            <Sheet
              key={devis.devisId}
              $tranché={devis.statut !== 'en_cours'}
              to="/devis/$devisId"
              params={{ devisId: devis.devisId }}
            >
              <Stack direction="row" justify="space-between" align="flex-start" gap={2}>
                <div>
                  <Name>{devis.souscripteurPropose.nom}</Name>
                  <Siret>SIRET {devis.souscripteurPropose.siret}</Siret>
                </div>
                <Badge tone={STATUT_TONE[devis.statut]}>{STATUT_LABEL[devis.statut]}</Badge>
              </Stack>

              <Prime>{formatEuros(devis.prime)} / an</Prime>

              <Tags>
                {devis.garanties.map((g) => (
                  <Badge key={g.code} tone="muted">
                    {GARANTIE_LABELS[g.code]}
                  </Badge>
                ))}
              </Tags>
            </Sheet>
          ))}
        </Grid>
      )}

      <CreerDevisDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </Stack>
  );
}
