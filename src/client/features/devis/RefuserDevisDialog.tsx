import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Stack, Textarea } from '@client/components/ui';

export function RefuserDevisDialog({
  open,
  onClose,
  devisId,
  expectedVersion,
}: {
  open: boolean;
  onClose: () => void;
  devisId: string;
  expectedVersion: number;
}) {
  const queryClient = useQueryClient();
  const [motif, setMotif] = useState('');

  const mutation = useMutation(
    trpc.devis.refuser.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.devis.pathFilter());
        setMotif('');
        onClose();
      },
    }),
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({ requestId: genRequestId(), devisId, expectedVersion, motif });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Refuser le devis">
      <form onSubmit={handleSubmit}>
        <Stack gap={4}>
          <Field label="Motif du refus">
            <Textarea
              rows={4}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              required
              minLength={3}
              placeholder="Ex : prime trop élevée"
            />
          </Field>

          {mutation.error && <ErrorBanner>{mutation.error.message}</ErrorBanner>}

          <Stack direction="row" gap={2} justify="flex-end">
            <Button type="button" onClick={onClose} disabled={mutation.isPending}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" disabled={mutation.isPending}>
              {mutation.isPending ? 'En cours…' : 'Refuser'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
