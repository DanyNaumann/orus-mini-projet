import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Stack, Textarea } from '@client/components/ui';

export function ResilierDialog({
  open,
  onClose,
  contratId,
  expectedVersion,
}: {
  open: boolean;
  onClose: () => void;
  contratId: string;
  expectedVersion: number;
}) {
  const queryClient = useQueryClient();
  const [motif, setMotif] = useState('');

  const mutation = useMutation(
    trpc.contrat.resilier.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.contrat.pathFilter());
        setMotif('');
        onClose();
      },
    }),
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({ requestId: genRequestId(), contratId, expectedVersion, motif });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Résilier le contrat">
      <form onSubmit={handleSubmit}>
        <Stack gap={4}>
          <Field label="Motif de résiliation">
            <Textarea
              rows={4}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              required
              minLength={3}
              placeholder="Ex : cessation d'activité"
            />
          </Field>

          {mutation.error && <ErrorBanner>{mutation.error.message}</ErrorBanner>}

          <Stack direction="row" gap={2} justify="flex-end">
            <Button type="button" onClick={onClose} disabled={mutation.isPending}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" disabled={mutation.isPending}>
              {mutation.isPending ? 'En cours…' : 'Résilier'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
