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

const GarantieRow = styled.label<{ selected: boolean }>`
  display: grid;
  grid-template-columns: 24px 1fr 110px 110px;
  gap: ${({ theme }) => theme.spacing(3)};
  align-items: center;
  padding: ${({ theme }) => theme.spacing(2)} ${({ theme }) => theme.spacing(3)};
  border: 1px solid
    ${({ theme, selected }) => (selected ? theme.colors.primary : theme.colors.border)};
  background: ${({ theme, selected }) => (selected ? `${theme.colors.primary}11` : 'transparent')};
  border-radius: ${({ theme }) => theme.radius.sm};
  cursor: pointer;
`;

const TwoCol = styled.div`
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: ${({ theme }) => theme.spacing(3)};
`;

type GarantieEntry = { selected: boolean; plafond: number; franchise: number };

const DEFAULTS: Record<GarantieCode, Omit<GarantieEntry, 'selected'>> = {
  RC_PRO: { plafond: 1_000_000, franchise: 500 },
  MULTI_PRO: { plafond: 50_000, franchise: 200 },
  CYBER: { plafond: 100_000, franchise: 1000 },
  DECENNALE: { plafond: 1_000_000, franchise: 1000 },
};

export function CreerDevisDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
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
    trpc.devis.creer.mutationOptions({
      onSuccess: ({ devisId }) => {
        queryClient.invalidateQueries(trpc.devis.pathFilter());
        onClose();
        navigate({ to: '/devis/$devisId', params: { devisId } });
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
    const selected = GARANTIE_CODES.filter((c) => garanties[c].selected).map((code) => ({
      code,
      plafond: garanties[code].plafond,
      franchise: garanties[code].franchise,
    }));
    if (selected.length === 0) return;

    mutation.mutate({
      requestId: genRequestId(),
      souscripteurPropose: { nom, siret, secteurActivite: secteur },
      garantiesProposees: selected,
      primeProposee: prime,
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Créer un devis" width={640}>
      <form onSubmit={handleSubmit}>
        <Stack gap={5}>
          <div>
            <SectionTitle>Souscripteur proposé</SectionTitle>
            <TwoCol>
              <Field label="Nom">
                <Input
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  required
                  minLength={1}
                  placeholder="Acme SAS"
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
            <SectionTitle>Prime annuelle proposée (€)</SectionTitle>
            <Field label="Prime">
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
              Garanties proposées ({selectedCount} sélectionnée{selectedCount > 1 ? 's' : ''})
            </SectionTitle>
            <Stack gap={2}>
              {GARANTIE_CODES.map((code) => {
                const entry = garanties[code];
                return (
                  <GarantieRow key={code} selected={entry.selected}>
                    <input type="checkbox" checked={entry.selected} onChange={() => toggle(code)} />
                    <strong style={{ fontSize: 13 }}>{GARANTIE_LABELS[code]}</strong>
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
              {mutation.isPending ? 'En cours…' : 'Créer le devis'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
