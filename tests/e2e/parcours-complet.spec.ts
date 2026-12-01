// Partie 26 — Parcours complet d'un soumissionnaire (connexion → marché → lignes → lettre → ZIP → déconnexion)
import { test, expect } from '@playwright/test';
import { COMPTE_E2E } from './preparation';

test('parcours complet de soumission', async ({ page }) => {
  const numeroDao = `E2E-${Date.now()}`;

  await test.step('1. La racine redirige vers la connexion', async () => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  });

  await test.step('2. Connexion avec le compte de démonstration', async () => {
    await page.getByLabel('Email', { exact: true }).fill(COMPTE_E2E.email);
    await page.getByLabel('Mot de passe', { exact: true }).fill(COMPTE_E2E.motDePasse);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  await test.step('3. Fiche entreprise complétée et enregistrée', async () => {
    await page.getByRole('link', { name: 'Fiche de l’entreprise' }).click();
    await page.getByLabel('Adresse', { exact: true }).fill('01 BP 5678 Ouagadougou 01');
    await page.getByLabel('Téléphone', { exact: true }).fill('+226 25 36 00 00');
    await page.getByLabel('Email', { exact: true }).fill('contact@btpsahel.bf');
    await page.getByLabel('Banque ou compagnie d’assurance de la caution', { exact: true }).fill('Coris Bank International');
    await page.getByLabel('Qualité du signataire', { exact: true }).fill('Directeur Général');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Enregistré')).toBeVisible();
  });

  await test.step('4. Création d’un marché', async () => {
    await page.getByRole('link', { name: 'Nouveau marché' }).first().click();
    await page.getByLabel('Titre (objet du marché)', { exact: true }).fill('Fourniture de mobilier de bureau (test E2E)');
    await page.getByLabel('Numéro du DAO', { exact: true }).fill(numeroDao);
    await page.getByLabel('Autorité contractante', { exact: true }).fill('Ministère de la Santé');
    const dans30Jours = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel('Date limite de dépôt', { exact: true }).fill(dans30Jours);
    await page.getByLabel('Caution exigée (FCFA)', { exact: true }).fill('300000');
    await page.getByRole('button', { name: 'Créer', exact: true }).click();
    await expect(page).toHaveURL(/\/marches\/\d+$/);
    await expect(page.getByText(numeroDao)).toBeVisible();
  });

  const article = page.getByLabel(/^Article/);
  const prix = page.getByLabel('Prix unitaire HT (FCFA)', { exact: true });

  await test.step('5. Ligne au prix trop élevé : alerte rouge', async () => {
    await article.selectOption({ label: '06.01 · Table de bureau en bois (160 x 80 cm)' });
    await page.getByLabel('Quantité', { exact: true }).fill('5');
    await prix.fill('700000');
    await expect(page.getByRole('status')).toContainText('Dépassement');
    await expect(prix).toHaveClass(/border-red-500/);
    await page.getByRole('button', { name: 'Enregistrer la ligne' }).click();
    await expect(page.locator('tbody tr').first()).toContainText('Dépassement');
  });

  await test.step('6. Ligne au prix conforme : alerte verte', async () => {
    await article.selectOption({ label: '05.20 · Imprimante laser monochrome A4' });
    await page.getByLabel('Quantité', { exact: true }).fill('2');
    await prix.fill('150000');
    await expect(page.getByRole('status')).toContainText('Conforme');
    await expect(prix).toHaveClass(/border-emerald-500/);
    await page.getByRole('button', { name: 'Enregistrer la ligne' }).click();
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await expect(page.locator('tbody tr').nth(1)).toContainText('Conforme');
  });

  await test.step('7. Téléchargement de la lettre de soumission (PDF)', async () => {
    const [telechargement] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Lettre de Soumission' }).click(),
    ]);
    expect(telechargement.suggestedFilename()).toMatch(/^lettre-soumission-.*\.pdf$/);
  });

  await test.step('8. Téléchargement du dossier complet (ZIP)', async () => {
    const [telechargement] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Télécharger le Dossier Complet (ZIP)' }).click(),
    ]);
    expect(telechargement.suggestedFilename()).toBe(`dossier-soumission-${numeroDao}.zip`);
  });

  await test.step('9. Déconnexion', async () => {
    await page.locator('button[aria-haspopup="menu"]').click();
    await page.getByRole('menuitem', { name: 'Déconnexion' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
