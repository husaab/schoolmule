import path from 'node:path';
import { test, expect } from '@playwright/test';
import { AUTH_DIR } from './global-setup';

/**
 * Admin Panel → Bring in your lists, from the drop to the undo. The backend
 * must run with LIST_IMPORT=on; without an OpenAI key our own rules match the
 * headings. Students → Import students is import-students.spec.ts.
 */
test.use({ storageState: path.join(AUTH_DIR, 'admin.json') });

const id = Date.now().toString(36);
const csv = (name: string, rows: string[][]) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(rows.map((r) => r.join(',')).join('\n')) });

test('students and staff come in together, and are undone', async ({ page }) => {
  await page.goto('/admin-panel/import');
  await page.getByLabel('Your lists').setInputFiles([
    csv('students.csv', [['Full name', 'Grade', 'Notes for us'], [`Sara ${id}`, '2', 'x'], [`Zaid ${id}`, 'Grade 99', 'y']]),
    csv('staff.csv', [['First name', 'Last name', 'Email', 'Role'], ['Test', `Teacher${id}`, `t.${id}@example.test`, 'Teacher']]),
  ]);
  await page.waitForURL(/\/admin-panel\/import\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'What we found' })).toBeVisible();

  // A correction saves by itself, and is there after a refresh.
  await page.getByLabel('Notes for us goes to').selectOption('medicalNotes');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Notes for us goes to')).toHaveValue('medicalNotes');

  await page.getByRole('button', { name: 'Check these lists' }).click();
  await expect(page.getByRole('heading', { name: 'Check', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Left out (1)' })).toBeVisible();
  await expect(page.getByText(`Sara ${id}`)).toBeVisible();
  await page.getByRole('button', { name: 'Back to what we found' }).last().click();
  await page.getByRole('button', { name: 'Check these lists' }).click();
  await page.getByRole('button', { name: 'Bring them in' }).click();

  await expect(page.getByRole('heading', { name: 'Your lists are in' })).toBeVisible();
  await expect(page.getByText('We added 1 student, 1 staff member.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Left out (1)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Invite your staff now' })).toBeVisible();

  await page.getByRole('button', { name: 'Undo this import' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Undo this import' }).click();
  await expect(page.getByRole('heading', { name: 'This import was undone' })).toBeVisible();
  await expect(page.getByText('Taken out: 1 student, 1 staff member.')).toBeVisible();
});

test('files that are thrown away are gone', async ({ page }) => {
  await page.goto('/admin-panel/import');
  await page.getByLabel('Your lists').setInputFiles(csv('students.csv', [['Full name', 'Grade'], [`Gone ${id}`, '2']]));
  await page.getByRole('button', { name: 'Throw away' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Throw away' }).click();
  await page.waitForURL(/\/admin-panel\/import$/);
});
