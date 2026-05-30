import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { GARANTIE_CODES, GARANTIE_LABELS } from '@client/lib/labels';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Input, Stack } from '@client/components/ui';
import type { GarantieCode } from '@server/events/events';
import type { DevisState } from '@server/projection/devisProjection';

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

type GarantieEntry = { selected: boolean; plafond: number; franchise: number };

const DEFAULTS: Record<GarantieCode, Omit<GarantieEntry, 'selected'>> = {
  RC_PRO: { plafond: 1_000_000, franchise: 500 },
  MULTI_PRO: { plafond: 50_000, franchise: 200 },
  CYBER: { plafond: 100_000, franchise: 1000 },
  DECENNALE: { plafond: 1_000_000, franchise: 1000 },
};

function initFromDevis(devis: DevisState): Record<GarantieCode, GarantieEntry> {
  const byCode = new Map(devis.garanties.map((g) => [g.code, g]));
  return Object.fromEntries(
    GARANTIE_CODES.map((code) => {
      const existing = byCode.get(code);
      return [
        code,
        existing
          ? { selected: true, plafond: existing.plafond, franchise: existing.franchise }
          : { selected: false, ...DEFAULTS[code] },
      ];
    }),
  ) as Record<GarantieCode, GarantieEntry>;
}

export function ReviserDevisDialog({
  open,
  onClose,
  devis,
}: {
  open: boolean;
  onClose: () => void;
  devis: DevisState;
}) {
  const queryClient = useQueryClient();
  const [prime, setPrime] = useState(devis.prime);
  const [garanties, setGaranties] = useState(() => initFromDevis(devis));

  const mutation = useMutation(
    trpc.devis.reviser.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.devis.pathFilter());
        onClose();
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
      devisId: devis.devisId,
      expectedVersion: devis.version,
      garantiesProposees: selected,
      primeProposee: prime,
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Réviser le devis" width={640}>
      <form onSubmit={handleSubmit}>
        <Stack gap={5}>
          <Field label="Prime annuelle (€)">
            <Input
              type="number"
              min={1}
              value={prime}
              onChange={(e) => setPrime(Number(e.target.value))}
              required
            />
          </Field>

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
              {mutation.isPending ? 'En cours…' : 'Réviser'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
