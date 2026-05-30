import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Input, Muted, Stack } from '@client/components/ui';
import { formatEuros, SINISTRE_LABELS } from '@client/lib/labels';
import type { SinistreState } from '@server/projection/projection';

export function IndemniserDialog({
  open,
  onClose,
  contratId,
  expectedVersion,
  sinistre,
}: {
  open: boolean;
  onClose: () => void;
  contratId: string;
  expectedVersion: number;
  sinistre: SinistreState | null;
}) {
  const queryClient = useQueryClient();
  const [montant, setMontant] = useState(1000);

  const mutation = useMutation(
    trpc.sinistre.indemniser.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.contrat.pathFilter());
        onClose();
      },
    }),
  );

  if (!sinistre) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!sinistre) return;
    mutation.mutate({
      requestId: genRequestId(),
      contratId,
      expectedVersion,
      sinistreId: sinistre.id,
      montantIndemnisation: montant,
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Indemniser le sinistre">
      <form onSubmit={handleSubmit}>
        <Stack gap={4}>
          <Muted>
            {SINISTRE_LABELS[sinistre.type]} · #{sinistre.id.slice(0, 10)}
          </Muted>

          <Field label="Montant de l'indemnisation (€)">
            <Input
              type="number"
              min={1}
              step={1}
              value={montant}
              onChange={(e) => setMontant(Number(e.target.value))}
              required
              autoFocus
            />
          </Field>

          <Muted>
            Le montant ne peut pas dépasser le plafond de la garantie qui couvre ce sinistre.
            Montant saisi : {formatEuros(montant)}.
          </Muted>

          {mutation.error && <ErrorBanner>{mutation.error.message}</ErrorBanner>}

          <Stack direction="row" gap={2} justify="flex-end">
            <Button type="button" onClick={onClose} disabled={mutation.isPending}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={mutation.isPending || montant <= 0}>
              {mutation.isPending ? 'En cours…' : 'Indemniser'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
