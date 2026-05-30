import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { formatEuros, SECTEUR_LABELS, SINISTRE_LABELS } from '@client/lib/labels';
import {
  ErrorBanner,
  Field,
  Heading,
  Input,
  Muted,
  Stack,
  Subheading,
} from '@client/components/ui';
import type { TypeSinistre } from '@server/events/events';

const PageHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${({ theme }) => theme.spacing(6)};
`;

const Section = styled.section`
  margin-top: ${({ theme }) => theme.spacing(8)};
`;

const SectionHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: ${({ theme }) => theme.spacing(3)};
  gap: ${({ theme }) => theme.spacing(4)};
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  overflow: hidden;
`;

const Th = styled.th`
  text-align: left;
  padding: ${({ theme }) => theme.spacing(3)} ${({ theme }) => theme.spacing(4)};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textMuted};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.surfaceAlt};
`;

const ThNum = styled(Th)`
  text-align: right;
`;

const Td = styled.td`
  padding: ${({ theme }) => theme.spacing(3)} ${({ theme }) => theme.spacing(4)};
  font-size: 14px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  tr:last-child & {
    border-bottom: none;
  }
`;

const TdNum = styled(Td)`
  text-align: right;
  font-variant-numeric: tabular-nums;
`;

const SectorName = styled(Td)`
  font-weight: 600;
`;

const Detail = styled.div`
  margin-top: ${({ theme }) => theme.spacing(1)};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-variant-numeric: tabular-nums;
`;

const EmptyState = styled.div`
  padding: ${({ theme }) => theme.spacing(12)} 0;
  text-align: center;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 13px;
`;

const SmallEmpty = styled(EmptyState)`
  padding: ${({ theme }) => theme.spacing(6)} 0;
`;

const TYPES_AFFICHES: readonly TypeSinistre[] = [
  'degat_eaux',
  'incendie',
  'vol',
  'cyber',
  'dommage_tiers',
  'defaut_construction',
];

const MOIS_LABELS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function libelleMois(key: string): string {
  const m = Number(key.slice(5, 7));
  return MOIS_LABELS[m - 1] ?? key;
}

export function ActuariatPage() {
  const [annee, setAnnee] = useState(() => new Date().getFullYear());

  const sinistraliteSecteur = useQuery(trpc.actuariat.sinistraliteParSecteur.queryOptions());
  const sinistraliteType = useQuery(trpc.actuariat.sinistraliteParType.queryOptions());
  const primesParMois = useQuery(trpc.actuariat.primesParMois.queryOptions({ annee }));

  return (
    <div>
      <PageHeader>
        <div>
          <Heading>Actuariat & comptabilité</Heading>
          <Muted>Projections recalculées à la volée depuis le flux d'événements.</Muted>
        </div>
      </PageHeader>

      <Section>
        <SectionHeader>
          <div>
            <Subheading>Sinistralité par activité</Subheading>
            <Muted>Projection à la volée — agrège tous les events cross-streams.</Muted>
          </div>
        </SectionHeader>

        {sinistraliteSecteur.isLoading && <Muted>Chargement…</Muted>}
        {sinistraliteSecteur.error && (
          <ErrorBanner>{sinistraliteSecteur.error.message}</ErrorBanner>
        )}

        {sinistraliteSecteur.data && sinistraliteSecteur.data.length === 0 && (
          <EmptyState>
            Aucune donnée pour l'instant. Souscris un contrat pour voir apparaître son secteur.
          </EmptyState>
        )}

        {sinistraliteSecteur.data && sinistraliteSecteur.data.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Secteur</Th>
                <ThNum>Actifs</ThNum>
                <ThNum>Résiliés</ThNum>
                <ThNum>Prime active</ThNum>
                <ThNum>Sinistres</ThNum>
                <ThNum>Fréquence</ThNum>
              </tr>
            </thead>
            <tbody>
              {sinistraliteSecteur.data.map((row) => {
                const frequence =
                  row.contratsActifs > 0 ? row.sinistresTotal / row.contratsActifs : 0;
                const breakdown = TYPES_AFFICHES.filter((t) => (row.sinistresParType[t] ?? 0) > 0)
                  .map((t) => `${SINISTRE_LABELS[t]}: ${row.sinistresParType[t]}`)
                  .join(' · ');
                return (
                  <tr key={row.secteur}>
                    <SectorName>{SECTEUR_LABELS[row.secteur]}</SectorName>
                    <TdNum>{row.contratsActifs}</TdNum>
                    <TdNum>{row.contratsResilies}</TdNum>
                    <TdNum>{formatEuros(row.primeAnnuelleTotaleActive)}</TdNum>
                    <TdNum>
                      {row.sinistresTotal}
                      {breakdown && <Detail>{breakdown}</Detail>}
                    </TdNum>
                    <TdNum>{frequence.toFixed(2)}</TdNum>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Section>

      <Section>
        <SectionHeader>
          <div>
            <Subheading>Sinistralité par type</Subheading>
            <Muted>Projection à la volée — agrège les SinistreDeclare.</Muted>
          </div>
        </SectionHeader>

        {sinistraliteType.isLoading && <Muted>Chargement…</Muted>}
        {sinistraliteType.error && <ErrorBanner>{sinistraliteType.error.message}</ErrorBanner>}

        {sinistraliteType.data && sinistraliteType.data.length === 0 && (
          <SmallEmpty>Aucun sinistre déclaré pour l'instant.</SmallEmpty>
        )}

        {sinistraliteType.data && sinistraliteType.data.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Type de sinistre</Th>
                <ThNum>Nombre</ThNum>
                <ThNum>Contrats impactés</ThNum>
              </tr>
            </thead>
            <tbody>
              {sinistraliteType.data.map((row) => (
                <tr key={row.typeSinistre}>
                  <SectorName>{SINISTRE_LABELS[row.typeSinistre]}</SectorName>
                  <TdNum>{row.nombre}</TdNum>
                  <TdNum>{row.contratsImpactes.length}</TdNum>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      <Section>
        <SectionHeader>
          <div>
            <Subheading>Primes encaissées par mois</Subheading>
            <Muted>
              Projection à la volée. Modèle événementiel : chaque souscription / avenant impute sa
              prime au mois de son event.
            </Muted>
          </div>
          <Stack direction="row" gap={2} align="flex-end">
            <Field label="Année">
              <Input
                type="number"
                min={2000}
                max={2099}
                value={annee}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setAnnee(v);
                }}
                style={{ width: 100 }}
              />
            </Field>
          </Stack>
        </SectionHeader>

        {primesParMois.isLoading && <Muted>Chargement…</Muted>}
        {primesParMois.error && <ErrorBanner>{primesParMois.error.message}</ErrorBanner>}

        {primesParMois.data && primesParMois.data.length === 0 && (
          <SmallEmpty>Aucune prime encaissée en {annee}.</SmallEmpty>
        )}

        {primesParMois.data && primesParMois.data.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Mois</Th>
                <ThNum>Total encaissé</ThNum>
              </tr>
            </thead>
            <tbody>
              {primesParMois.data.map((row) => (
                <tr key={row.mois}>
                  <SectorName>
                    {libelleMois(row.mois)} {annee}
                  </SectorName>
                  <TdNum>{formatEuros(row.total)}</TdNum>
                </tr>
              ))}
              <tr>
                <SectorName>Total {annee}</SectorName>
                <TdNum>
                  <strong>
                    {formatEuros(primesParMois.data.reduce((s, r) => s + r.total, 0))}
                  </strong>
                </TdNum>
              </tr>
            </tbody>
          </Table>
        )}
      </Section>
    </div>
  );
}
