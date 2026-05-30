import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { GARANTIE_CODES, GARANTIE_LABELS, SECTEUR_CODES, SECTEUR_LABELS } from '@client/lib/labels';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Input, Select, Stack } from '@client/components/ui';
import type { GarantieCode, SecteurActivite } from '@server/events/events';

type SecteurSelectable = Exclude<SecteurActivite, 'non_classe'>;

const SectionTitle = styled.div`
  font-size: 13px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
  margin-bottom: ${({ theme }) => theme.spacing(2)};
`;

const TwoCol = styled.div`
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: ${({ theme }) => theme.spacing(3)};
`;

const GARANTIE_COLUMNS = '24px minmax(180px, 1fr) 130px 130px';

const GarantieHeader = styled.div`
  display: grid;
  grid-template-columns: ${GARANTIE_COLUMNS};
  gap: ${({ theme }) => theme.spacing(3)};
  padding: 0 ${({ theme }) => theme.spacing(3)};
  font-size: 11px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const GarantieRow = styled.label<{ selected: boolean }>`
  display: grid;
  grid-template-columns: ${GARANTIE_COLUMNS};
  gap: ${({ theme }) => theme.spacing(3)};
  align-items: center;
  padding: ${({ theme }) => theme.spacing(2)} ${({ theme }) => theme.spacing(3)};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme, selected }) => (selected ? `${theme.colors.primary}11` : 'transparent')};
  border-color: ${({ theme, selected }) => (selected ? theme.colors.primary : theme.colors.border)};
  cursor: pointer;
  transition:
    background 0.1s,
    border-color 0.1s;

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const GarantieLabel = styled.strong`
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const FooterBar = styled.div`
  position: sticky;
  bottom: -20px;
  margin: ${({ theme }) => theme.spacing(4)} -${({ theme }) => theme.spacing(5)} -${({ theme }) =>
      theme.spacing(5)};
  padding: ${({ theme }) => theme.spacing(3)} ${({ theme }) => theme.spacing(5)};
  background: ${({ theme }) => theme.colors.surface};
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing(2)};
`;

type GarantieEntry = { selected: boolean; plafond: number; franchise: number };

const DEFAULTS: Record<GarantieCode, Omit<GarantieEntry, 'selected'>> = {
  RC_PRO: { plafond: 1_000_000, franchise: 500 },
  MULTI_PRO: { plafond: 50_000, franchise: 200 },
  CYBER: { plafond: 100_000, franchise: 1000 },
  DECENNALE: { plafond: 1_000_000, franchise: 1000 },
};

export function SouscrireDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [nom, setNom] = useState('');
  const [siret, setSiret] = useState('');
  const [secteur, setSecteur] = useState<SecteurSelectable>('Services');
  const [prime, setPrime] = useState(720);
  const [garanties, setGaranties] = useState<Record<GarantieCode, GarantieEntry>>(
    () =>
      Object.fromEntries(
        GARANTIE_CODES.map((code) => [code, { selected: false, ...DEFAULTS[code] }]),
      ) as Record<GarantieCode, GarantieEntry>,
  );

  const mutation = useMutation(
    trpc.contrat.souscrire.mutationOptions({
      onSuccess: ({ contratId }) => {
        queryClient.invalidateQueries(trpc.contrat.pathFilter());
        onClose();
        navigate({
          to: '/contrats/$contratId',
          params: { contratId },
          search: { onglet: 'garanties' },
        });
      },
    }),
  );

  function toggle(code: GarantieCode) {
    setGaranties((g) => ({ ...g, [code]: { ...g[code], selected: !g[code].selected } }));
  }

  function setField(code: GarantieCode, key: 'plafond' | 'franchise', value: number) {
    setGaranties((g) => ({ ...g, [code]: { ...g[code], [key]: value } }));
  }

  const selectedCount = GARANTIE_CODES.filter((c) => garanties[c].selected).length;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const selected = GARANTIE_CODES.filter((code) => garanties[code].selected).map((code) => ({
      code,
      plafond: garanties[code].plafond,
      franchise: garanties[code].franchise,
    }));
    if (selected.length === 0) return;

    mutation.mutate({
      requestId: genRequestId(),
      souscripteur: { nom, siret, secteurActivite: secteur },
      garanties: selected,
      prime,
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Souscrire un contrat" width={680}>
      <form onSubmit={handleSubmit}>
        <Stack gap={5}>
          <div>
            <SectionTitle>Souscripteur</SectionTitle>
            <TwoCol>
              <Field label="Nom">
                <Input
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  required
                  minLength={1}
                  placeholder="Naumann SASU"
                />
              </Field>
              <Field label="SIRET (14 chiffres)">
                <Input
                  value={siret}
                  onChange={(e) => setSiret(e.target.value)}
                  required
                  pattern="\d{14}"
                  maxLength={14}
                  placeholder="99013246600014"
                />
              </Field>
            </TwoCol>
            <div style={{ marginTop: 12 }}>
              <Field label="Secteur d'activité">
                <Select
                  value={secteur}
                  onChange={(e) => setSecteur(e.target.value as SecteurSelectable)}
                  required
                >
                  {SECTEUR_CODES.map((code) => (
                    <option key={code} value={code}>
                      {SECTEUR_LABELS[code]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>Prime</SectionTitle>
            <Field label="Prime annuelle (€)">
              <Input
                type="number"
                min={1}
                value={prime}
                onChange={(e) => setPrime(Number(e.target.value))}
                required
              />
            </Field>
          </div>

          <div>
            <SectionTitle>
              Garanties ({selectedCount} sélectionnée{selectedCount > 1 ? 's' : ''})
            </SectionTitle>
            <Stack gap={2}>
              <GarantieHeader>
                <span />
                <span>Garantie</span>
                <span>Plafond (€)</span>
                <span>Franchise (€)</span>
              </GarantieHeader>
              {GARANTIE_CODES.map((code) => {
                const entry = garanties[code];
                return (
                  <GarantieRow key={code} selected={entry.selected}>
                    <input type="checkbox" checked={entry.selected} onChange={() => toggle(code)} />
                    <GarantieLabel>{GARANTIE_LABELS[code]}</GarantieLabel>
                    <Input
                      type="number"
                      min={1}
                      value={entry.plafond}
                      onChange={(e) => setField(code, 'plafond', Number(e.target.value))}
                      disabled={!entry.selected}
                    />
                    <Input
                      type="number"
                      min={0}
                      value={entry.franchise}
                      onChange={(e) => setField(code, 'franchise', Number(e.target.value))}
                      disabled={!entry.selected}
                    />
                  </GarantieRow>
                );
              })}
            </Stack>
          </div>

          <FooterBar>
            {mutation.error && <ErrorBanner>{mutation.error.message}</ErrorBanner>}
            <Stack direction="row" gap={2} justify="flex-end">
              <Button type="button" onClick={onClose} disabled={mutation.isPending}>
                Annuler
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={mutation.isPending || selectedCount === 0}
              >
                {mutation.isPending ? 'En cours…' : 'Souscrire'}
              </Button>
            </Stack>
          </FooterBar>
        </Stack>
      </form>
    </Dialog>
  );
}
