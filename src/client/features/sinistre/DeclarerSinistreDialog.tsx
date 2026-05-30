import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@client/lib/trpc';
import { genRequestId } from '@client/lib/requestId';
import { SINISTRE_CODES, SINISTRE_LABELS } from '@client/lib/labels';
import { Dialog } from '@client/components/Dialog';
import { Button, ErrorBanner, Field, Input, Select, Stack, Textarea } from '@client/components/ui';
import type { TypeSinistre } from '@server/events/events';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function DeclarerSinistreDialog({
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
  const [typeSinistre, setTypeSinistre] = useState<TypeSinistre>('degat_eaux');
  const [description, setDescription] = useState('');
  const [dateSurvenance, setDateSurvenance] = useState(today());

  const mutation = useMutation(
    trpc.sinistre.declarer.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.contrat.pathFilter());
        setDescription('');
        onClose();
      },
    }),
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({
      requestId: genRequestId(),
      contratId,
      expectedVersion,
      typeSinistre,
      description,
      dateSurvenance: new Date(dateSurvenance),
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Déclarer un sinistre">
      <form onSubmit={handleSubmit}>
        <Stack gap={4}>
          <Field label="Type de sinistre">
            <Select
              value={typeSinistre}
              onChange={(e) => setTypeSinistre(e.target.value as TypeSinistre)}
            >
              {SINISTRE_CODES.map((code) => (
                <option key={code} value={code}>
                  {SINISTRE_LABELS[code]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Date de survenance">
            <Input
              type="date"
              value={dateSurvenance}
              onChange={(e) => setDateSurvenance(e.target.value)}
              required
              max={today()}
            />
          </Field>

          <Field label="Description (≥ 20 caractères)">
            <Textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              minLength={20}
            />
          </Field>

          {mutation.error && <ErrorBanner>{mutation.error.message}</ErrorBanner>}

          <Stack direction="row" gap={2} justify="flex-end">
            <Button type="button" onClick={onClose} disabled={mutation.isPending}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={mutation.isPending}>
              {mutation.isPending ? 'En cours…' : 'Déclarer'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
