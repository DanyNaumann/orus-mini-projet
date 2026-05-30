import { test, expect } from '@playwright/test';
import { souscrireContrat } from './helpers/trpc';

// Critère d'acceptation #3 — un sinistre dont la garantie n'est pas souscrite
// est refusé côté domaine ; le message d'erreur tRPC doit apparaître dans l'UI.
test('déclarer un sinistre cyber sur un contrat sans la garantie CYBER est refusé', async ({
  page,
}) => {
  // Arrange : contrat avec uniquement RC_PRO (pas de CYBER).
  const { contratId } = await souscrireContrat({
    garanties: [{ code: 'RC_PRO', plafond: 1_000_000, franchise: 500 }],
    prime: 480,
  });

  // Act : ouvrir le détail puis tenter de déclarer un sinistre cyber.
  await page.goto(`/contrats/${contratId}?onglet=garanties`);
  await page.getByRole('button', { name: 'Déclarer un sinistre' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Type de sinistre').selectOption('cyber');
  await dialog
    .getByLabel(/Description/)
    .fill('Tentative de phishing visant le service comptabilité du client.');
  await dialog.getByRole('button', { name: 'Déclarer' }).click();

  // Assert : le dialog reste ouvert, l'ErrorBanner du back est affiché tel quel.
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/non couvert.*CYBER.*non souscrite/i)).toBeVisible();

  // Aucun sinistre n'a été persisté.
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('link', { name: 'Sinistres' }).click();
  await expect(page.getByText('Aucun sinistre déclaré.')).toBeVisible();
});
