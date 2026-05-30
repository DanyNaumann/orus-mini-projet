import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { formatEuros, GARANTIE_CODES, GARANTIE_LABELS } from '@client/lib/labels';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Input, Muted, Stack } from '@client/components/ui';
import type { GarantieCode } from '@server/events/events';
import type { ContratState } from '@server/projection/projection';

const SectionTitle = styled.div`
  font-size: 13px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};
  margin-bottom: ${({ theme }) => theme.spacing(2)};
`;

const RETIRE_COLUMNS = '24px minmax(180px, 1fr) 1fr 1fr';
const AJOUT_COLUMNS = '24px minmax(180px, 1fr) 130px 130px';

const GridHeader = styled.div<{ columns: string }>`
  display: grid;
  grid-template-columns: ${({ columns }) => columns};
  gap: ${({ theme }) => theme.spacing(3)};
  padding: 0 ${({ theme }) => theme.spacing(3)};
  font-size: 11px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.5px;
`;

const RowBase = styled.label<{ columns: string; selected: boolean }>`
  display: grid;
  grid-template-columns: ${({ columns }) => columns};
  gap: ${({ theme }) => theme.spacing(3)};
  align-items: center;
  padding: ${({ theme }) => theme.spacing(2)} ${({ theme }) => theme.spacing(3)};
  border: 1px solid
    ${({ theme, selected }) => (selected ? theme.colors.primary : theme.colors.border)};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme, selected }) => (selected ? `${theme.colors.primary}11` : 'transparent')};
  cursor: pointer;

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

type NouvelleGarantie = { plafond: number; franchise: number };

const DEFAULTS: Record<GarantieCode, NouvelleGarantie> = {
  RC_PRO: { plafond: 1_000_000, franchise: 500 },
  MULTI_PRO: { plafond: 50_000, franchise: 200 },
  CYBER: { plafond: 100_000, franchise: 1000 },
  DECENNALE: { plafond: 1_000_000, franchise: 1000 },
};

export function AvenantDialog({
  open,
  onClose,
  contrat,
}: {
  open: boolean;
  onClose: () => void;
  contrat: ContratState;
}) {
  const queryClient = useQueryClient();
  const codesActuels = useMemo(
    () => new Set(contrat.garanties.map((g) => g.code)),
    [contrat.garanties],
  );
  const codesAjoutables = useMemo(
    () => GARANTIE_CODES.filter((c) => !codesActuels.has(c)),
    [codesActuels],
  );

  const [retires, setRetires] = useState<Set<GarantieCode>>(new Set());
  const [ajouts, setAjouts] = useState<
    Record<GarantieCode, NouvelleGarantie & { selected: boolean }>
  >(
    () =>
      Object.fromEntries(
        codesAjoutables.map((code) => [code, { selected: false, ...DEFAULTS[code] }]),
      ) as Record<GarantieCode, NouvelleGarantie & { selected: boolean }>,
  );
  const [nouvellePrime, setNouvellePrime] = useState(contrat.prime);

  const mutation = useMutation(
    trpc.contrat.signerAvenant.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.contrat.pathFilter());
        onClose();
      },
    }),
  );

  function toggleRetire(code: GarantieCode) {
    setRetires((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  function toggleAjout(code: GarantieCode) {
    setAjouts((a) => ({ ...a, [code]: { ...a[code], selected: !a[code].selected } }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const garantiesAjoutees = codesAjoutables
      .filter((c) => ajouts[c]?.selected)
      .map((code) => ({ code, plafond: ajouts[code].plafond, franchise: ajouts[code].franchise }));
    mutation.mutate({
      requestId: genRequestId(),
      contratId: contrat.contratId,
      expectedVersion: contrat.version,
      garantiesAjoutees,
      garantiesRetirees: [...retires],
      nouvellePrime,
    });
  }

  const hasChange = retires.size > 0 || codesAjoutables.some((c) => ajouts[c]?.selected);

  return (
    <Dialog open={open} onClose={onClose} title="Signer un avenant" width={680}>
      <form onSubmit={handleSubmit}>
        <Stack gap={5}>
          {contrat.garanties.length > 0 && (
            <div>
              <SectionTitle>Garanties souscrites (retirer)</SectionTitle>
              <Stack gap={2}>
                <GridHeader columns={RETIRE_COLUMNS}>
                  <span />
                  <span>Garantie</span>
                  <span>Plafond</span>
                  <span>Franchise</span>
                </GridHeader>
                {contrat.garanties.map((g) => (
                  <RowBase key={g.code} columns={RETIRE_COLUMNS} selected={retires.has(g.code)}>
                    <input
                      type="checkbox"
                      checked={retires.has(g.code)}
                      onChange={() => toggleRetire(g.code)}
                    />
                    <GarantieLabel>{GARANTIE_LABELS[g.code]}</GarantieLabel>
                    <Muted>{formatEuros(g.plafond)}</Muted>
                    <Muted>{formatEuros(g.franchise)}</Muted>
                  </RowBase>
                ))}
              </Stack>
            </div>
          )}

          {codesAjoutables.length > 0 && (
            <div>
              <SectionTitle>Garanties disponibles (ajouter)</SectionTitle>
              <Stack gap={2}>
                <GridHeader columns={AJOUT_COLUMNS}>
                  <span />
                  <span>Garantie</span>
                  <span>Plafond (€)</span>
                  <span>Franchise (€)</span>
                </GridHeader>
                {codesAjoutables.map((code) => {
                  const a = ajouts[code];
                  return (
                    <RowBase key={code} columns={AJOUT_COLUMNS} selected={a.selected}>
                      <input
                        type="checkbox"
                        checked={a.selected}
                        onChange={() => toggleAjout(code)}
                      />
                      <GarantieLabel>{GARANTIE_LABELS[code]}</GarantieLabel>
                      <Input
                        type="number"
                        min={1}
                        value={a.plafond}
                        onChange={(e) =>
                          setAjouts((prev) => ({
                            ...prev,
                            [code]: { ...prev[code], plafond: Number(e.target.value) },
                          }))
                        }
                        disabled={!a.selected}
                      />
                      <Input
                        type="number"
                        min={0}
                        value={a.franchise}
                        onChange={(e) =>
                          setAjouts((prev) => ({
                            ...prev,
                            [code]: { ...prev[code], franchise: Number(e.target.value) },
                          }))
                        }
                        disabled={!a.selected}
                      />
                    </RowBase>
                  );
                })}
              </Stack>
            </div>
          )}

          <div>
            <SectionTitle>Prime</SectionTitle>
            <Field label="Nouvelle prime annuelle (€)">
              <Input
                type="number"
                min={1}
                value={nouvellePrime}
                onChange={(e) => setNouvellePrime(Number(e.target.value))}
                required
              />
            </Field>
          </div>

          <FooterBar>
            {mutation.error && <ErrorBanner>{mutation.error.message}</ErrorBanner>}
            <Stack direction="row" gap={2} justify="flex-end">
              <Button type="button" onClick={onClose} disabled={mutation.isPending}>
                Annuler
              </Button>
              <Button type="submit" variant="primary" disabled={mutation.isPending || !hasChange}>
                {mutation.isPending ? 'En cours…' : 'Signer'}
              </Button>
            </Stack>
          </FooterBar>
        </Stack>
      </form>
    </Dialog>
  );
}
