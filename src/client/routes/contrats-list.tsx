import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createLink } from '@tanstack/react-router';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { formatEuros, GARANTIE_LABELS } from '@client/lib/labels';
import { SouscrireDialog } from '@client/features/contrat/SouscrireDialog';
import { Badge, Button, ErrorBanner, Heading, Muted, Stack } from '@client/components/ui';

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

const SheetAnchor = styled.a<{ $resilie: boolean }>`
  display: block;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.spacing(4)};
  color: inherit;
  opacity: ${({ $resilie }) => ($resilie ? 0.6 : 1)};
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

export function ContratsListPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, error } = useQuery(trpc.contrat.list.queryOptions());

  return (
    <Stack gap={0}>
      <PageHeader>
        <div>
          <Heading>Contrats</Heading>
          <Muted>
            {data?.length ?? 0} contrat{(data?.length ?? 0) > 1 ? 's' : ''}
          </Muted>
        </div>
        <Button variant="primary" onClick={() => setDialogOpen(true)}>
          + Nouveau contrat
        </Button>
      </PageHeader>

      {isLoading && <Muted>Chargement…</Muted>}
      {error && <ErrorBanner>{error.message}</ErrorBanner>}

      {data && data.length === 0 && <EmptyState>Aucun contrat pour l'instant.</EmptyState>}

      {data && data.length > 0 && (
        <Grid>
          {data.map((contrat) => (
            <Sheet
              key={contrat.contratId}
              $resilie={!contrat.actif}
              to="/contrats/$contratId"
              params={{ contratId: contrat.contratId }}
              search={{ onglet: 'garanties' }}
            >
              <Stack direction="row" justify="space-between" align="flex-start" gap={2}>
                <div>
                  <Name>{contrat.souscripteur.nom}</Name>
                  <Siret>SIRET {contrat.souscripteur.siret}</Siret>
                </div>
                {contrat.actif ? (
                  <Badge tone="success">Actif</Badge>
                ) : (
                  <Badge tone="danger">Résilié</Badge>
                )}
              </Stack>

              <Prime>{formatEuros(contrat.prime)} / an</Prime>

              <Tags>
                {contrat.garanties.map((g) => (
                  <Badge key={g.code} tone="muted">
                    {GARANTIE_LABELS[g.code]}
                  </Badge>
                ))}
              </Tags>
            </Sheet>
          ))}
        </Grid>
      )}

      <SouscrireDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </Stack>
  );
}
