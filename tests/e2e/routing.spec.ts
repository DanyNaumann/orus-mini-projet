import { test, expect } from '@playwright/test';
import { souscrireContrat } from './helpers/trpc';

// Critère d'acceptation #6 — la liste mène au détail, le search param ?onglet
// est typé (3 valeurs autorisées), un onglet invalide retombe sur "garanties".
test.describe('routing typé /contrats', () => {
  test('la liste mène au détail avec ?onglet=garanties par défaut', async ({ page }) => {
    const { contratId, nom } = await souscrireContrat();

    await page.goto('/contrats');
    await expect(page.getByRole('heading', { name: 'Contrats' })).toBeVisible();

    // On clique sur la carte du contrat fraîchement créé (nom unique).
    await page.getByRole('link', { name: new RegExp(nom) }).click();

    await expect(page).toHaveURL(new RegExp(`/contrats/${contratId}\\?onglet=garanties`));
  });

  test('les 3 onglets pilotent le search param', async ({ page }) => {
    const { contratId } = await souscrireContrat();
    await page.goto(`/contrats/${contratId}?onglet=garanties`);

    await page.getByRole('link', { name: 'Sinistres' }).click();
    await expect(page).toHaveURL(/onglet=sinistres/);

    await page.getByRole('link', { name: 'Historique' }).click();
    await expect(page).toHaveURL(/onglet=historique/);

    await page.getByRole('link', { name: 'Garanties' }).click();
    await expect(page).toHaveURL(/onglet=garanties/);
  });

  test("un onglet invalide retombe sur 'garanties' (catch Zod)", async ({ page }) => {
    const { contratId } = await souscrireContrat();
    // La validation Zod (.catch('garanties')) doit remplacer une valeur inconnue.
    await page.goto(`/contrats/${contratId}?onglet=nimporte_quoi`);

    // L'onglet Garanties est actif : le panneau affiche les garanties souscrites
    // (au moins RC_PRO par défaut dans le seed). .first() pour ignorer les
    // dialogs montés mais fermés (cf. contrat-cycle.spec.ts).
    await expect(page.getByText('Responsabilité Civile Pro').first()).toBeVisible();
  });
});
