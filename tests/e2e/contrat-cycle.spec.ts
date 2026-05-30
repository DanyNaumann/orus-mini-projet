import { test, expect } from '@playwright/test';
import { souscrireContrat } from './helpers/trpc';

// Critère d'acceptation #1 — golden path : Souscrire → Avenant → Sinistre →
// l'état projeté contient 3 entrées d'historique cohérentes.
test('un contrat évolue via avenant puis sinistre et expose les 3 onglets', async ({ page }) => {
  // Arrange : seed un contrat avec RC_PRO + MULTI_PRO via tRPC.
  const { contratId } = await souscrireContrat({
    garanties: [
      { code: 'RC_PRO', plafond: 1_000_000, franchise: 500 },
      { code: 'MULTI_PRO', plafond: 50_000, franchise: 200 },
    ],
    prime: 720,
  });

  // Act 1 : ouvrir la page détail et signer un avenant qui ajoute CYBER.
  await page.goto(`/contrats/${contratId}?onglet=garanties`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Avenant', exact: true }).click();
  await expect(dialog).toBeVisible();
  // Cocher la garantie Cyber dans la section "ajouter".
  await dialog.getByText('Cyber', { exact: true }).click();
  await dialog.getByLabel('Nouvelle prime annuelle (€)').fill('900');
  await dialog.getByRole('button', { name: 'Signer' }).click();
  await expect(dialog).toBeHidden();

  // Act 2 : déclarer un sinistre cyber.
  await page.getByRole('button', { name: 'Déclarer un sinistre' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Type de sinistre').selectOption('cyber');
  await dialog
    .getByLabel(/Description/)
    .fill('Compromission du serveur de facturation suite à un phishing.');
  await dialog.getByRole('button', { name: 'Déclarer' }).click();
  await expect(dialog).toBeHidden();

  // Assert onglet garanties : 3 garanties (RC_PRO, MULTI_PRO, CYBER).
  // .first() : les dialogs (Avenant/Sinistre/Résilier) restent montés dans le DOM
  // une fois fermés et contiennent aussi ces labels. Le panneau actif est
  // rendu avant les dialogs → first() = élément du panneau.
  await expect(page.getByText('Responsabilité Civile Pro').first()).toBeVisible();
  await expect(page.getByText('Multirisque Pro').first()).toBeVisible();
  await expect(page.getByText('Cyber', { exact: true }).first()).toBeVisible();

  // Assert onglet sinistres : 1 sinistre cyber en statut declare.
  await page.getByRole('link', { name: 'Sinistres' }).click();
  await expect(page).toHaveURL(/onglet=sinistres/);
  await expect(page.getByText('Cyber', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('declare')).toBeVisible();

  // Assert onglet historique : 3 events ContratSouscrit / AvenantSigne / SinistreDeclare.
  await page.getByRole('link', { name: 'Historique' }).click();
  await expect(page).toHaveURL(/onglet=historique/);
  await expect(page.getByText('Contrat souscrit')).toBeVisible();
  await expect(page.getByText('Avenant signé')).toBeVisible();
  await expect(page.getByText('Sinistre déclaré')).toBeVisible();
});
