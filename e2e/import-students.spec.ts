import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { AUTH_DIR } from './global-setup';

/**
 * Students → Import students. The backend must run with LIST_IMPORT=on; without
 * an OpenAI key the headings are matched by our own rules, which is enough here.
 * Reset the database (scripts/e2e/reset-db.sh) between full runs.
 */
test.use({ storageState: path.join(AUTH_DIR, 'admin.json') });

const API = process.env.E2E_API_URL ?? 'http://localhost:4310/api';
const id = Date.now().toString(36);
/** Set to keep a picture of each step. */
const SHOTS = process.env.E2E_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(350); // the dialog has settled
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

const csv = (name: string, rows: string[][]) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(rows.map((r) => r.join(',')).join('\n')) });
const LIST = csv('our kids.csv', [
  ['Pupil', 'Yr Level', 'M/F', 'Birthday', 'Mom', 'Mom Cell', 'Mom E-mail', 'Locker'],
  [`Amina ${id}`, 'Gr. 4', 'F', '2016-03-04', 'Test Mother', '416-555-0101', 'mother.one@example.test', '12'],
  [`Omar ${id}`, 'Gr. 5', 'M', '2015-05-06', 'Test Parent', '416-555-0102', 'mother.two@example.test', '13'],
  [`Lina ${id}`, 'SK', 'F', '2021-07-08', '', '', '', '14'],
  [`Noor ${id}`, '', 'F', '2017-07-08', '', '', '', '15'],
]);

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Import students' });
const open = async (page: Page) => {
  await page.goto('/students');
  await page.getByRole('button', { name: 'Import students' }).first().click();
  await expect(dialog(page).getByRole('heading', { name: 'Drop your student list here' })).toBeVisible();
  // The keyboard comes along into the dialog.
  await expect(dialog(page).getByRole('button', { name: 'Choose a file' })).toBeFocused();
};
const choose = (page: Page, file: ReturnType<typeof csv> | string) => dialog(page).getByLabel('Your student list').setInputFiles(file);
/** Imports nobody finished, as the server has them. */
const unfinished = async (page: Page) => {
  const token = await page.evaluate(() => localStorage.getItem('auth_token'));
  const answer = await page.request.get(`${API}/list-import`, { headers: { Authorization: `Bearer ${token}` } });
  const { data } = (await answer.json()) as { data: { batches: { status: string }[] } };
  return data.batches.filter((b) => b.status === 'draft').length;
};

test('a list comes in: columns matched, one changed by hand, reviewed, imported, and not twice', async ({ page }) => {
  await open(page);
  await shot(page, '1-choose');
  await choose(page, LIST);

  const box = dialog(page);
  await expect(box.getByRole('heading', { name: 'Match your columns' })).toBeVisible();
  await shot(page, '2-match');
  // Whatever wasn't matched, or wrongly, is set by hand.
  await box.getByLabel('Pupil goes to').selectOption('name');
  await box.getByLabel('Yr Level goes to').selectOption('grade');
  await expect(box.getByLabel('Locker goes to')).toHaveValue('');
  await box.getByRole('button', { name: 'Continue' }).click();

  // Each step starts at its top, however far down the one before it was.
  await expect(box.getByRole('heading', { name: '3 new students' })).toBeFocused();
  await expect(box.getByRole('heading', { name: '3 new students' })).toBeInViewport();
  await expect(box.getByRole('heading', { name: 'Left out (1)' })).toBeVisible();
  await expect(box.getByText(`Amina ${id}`)).toBeVisible();
  await shot(page, '3-review');
  await box.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(box.getByRole('heading', { name: 'Match your columns' })).toBeFocused();
  await expect(box.getByLabel('Pupil goes to')).toHaveValue('name');
  await box.getByLabel('Locker goes to').scrollIntoViewIfNeeded();
  await box.getByRole('button', { name: 'Continue' }).click();
  await box.getByRole('button', { name: 'Import 3 students' }).click();

  await expect(box.getByRole('heading', { name: '3 students added' })).toBeVisible();
  await shot(page, '4-done');
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(box).toBeHidden();
  await page.getByLabel('Find a student').fill(id);
  await expect(page.getByRole('row', { name: new RegExp(`Amina ${id}`) })).toBeVisible();
  await expect(page.getByText('Showing 3 of')).toBeVisible();
  await shot(page, '5-list');

  // The same file again adds nobody twice.
  await page.getByRole('button', { name: 'Import students' }).click();
  await choose(page, LIST);
  await box.getByLabel('Pupil goes to').selectOption('name');
  await box.getByLabel('Yr Level goes to').selectOption('grade');
  await box.getByRole('button', { name: 'Continue' }).click();
  await expect(box.getByRole('heading', { name: 'No new students' })).toBeVisible();
  await expect(box.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
  await shot(page, '6-again');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Stop importing' }).click();
  await expect(box).toBeHidden();
  expect(await unfinished(page)).toBe(0);
});

test('an import is undone from the dialog, and the list behind it follows', async ({ page }) => {
  await open(page);
  await choose(page, csv('two.csv', [['First name', 'Last name', 'Grade'], ['Undo', `One${id}`, '3'], ['Undo', `Two${id}`, '3']]));
  const box = dialog(page);
  await box.getByRole('button', { name: 'Continue' }).click();
  await box.getByRole('button', { name: 'Import 2 students' }).click();
  await box.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Undo this import' }).click();
  await expect(box.getByRole('heading', { name: 'This import was undone' })).toBeVisible();
  await expect(box.getByText('Taken out: 2 students.')).toBeVisible();
  await box.getByRole('button', { name: 'Done' }).click();
  await page.getByLabel('Find a student').fill(`One${id}`);
  await expect(page.getByText('No students match')).toBeVisible();
});

test('closing leaves nothing behind, and asks first only when something was corrected', async ({ page }) => {
  await page.goto('/students?import=1'); // as a link from Muley or the app opens it
  const box = dialog(page);
  await choose(page, LIST);
  await expect(box.getByRole('heading', { name: 'Match your columns' })).toBeVisible();
  expect(await unfinished(page)).toBe(1);
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(box).toBeHidden();
  await expect(page).not.toHaveURL(/import=1/);
  await expect.poll(() => unfinished(page)).toBe(0);

  await open(page);
  await choose(page, LIST);
  await box.getByLabel('Locker goes to').selectOption('medicalNotes');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Stop this import?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(box.getByLabel('Locker goes to')).toHaveValue('medicalNotes');
  await box.getByRole('button', { name: 'Another file' }).click();
  await page.getByRole('button', { name: 'Stop importing' }).click();
  await expect(box.getByRole('heading', { name: 'Drop your student list here' })).toBeVisible();
  await expect.poll(() => unfinished(page)).toBe(0);
});

test('a whole-school workbook: only its students come in, and a sheet can be put back', async ({ page }) => {
  await open(page);
  await choose(page, path.join(__dirname, 'fixtures/school-workbook.xlsx'));
  const box = dialog(page);
  await expect(box.getByText('“Teachers” and “Who teaches what” in this file aren’t brought in.')).toBeVisible();
  await shot(page, '9-workbook');
  const teachers = box.getByRole('region', { name: /Teachers/ });
  await expect(teachers.getByText('Nothing from this sheet comes in.')).toBeVisible();
  await teachers.getByText('Students', { exact: true }).click();
  await expect(teachers.getByText('Column in your file')).toBeVisible();
  await expect(box.getByText('“Who teaches what” in this file isn’t brought in.')).toBeVisible();
  await teachers.getByText('Leave out', { exact: true }).click();
  await box.getByRole('button', { name: 'Continue' }).click();
  await expect(box.getByRole('heading', { name: /new students$/ })).toBeVisible();
  await expect(box.getByText('“Teachers” and “Who teaches what” in this file aren’t brought in.')).toBeVisible();
  await box.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Stop importing' }).click();
  await expect.poll(() => unfinished(page)).toBe(0);
});

test('a connection lost during the import: closing claims nothing, and the list is looked at again', async ({ page }) => {
  await open(page);
  await choose(page, csv('lost.csv', [['Full name', 'Grade', 'Notes'], [`Lost ${id}`, '6', 'x']]));
  const box = dialog(page);
  await box.getByLabel('Notes goes to').selectOption('address'); // corrected, so closing would ask
  await box.getByRole('button', { name: 'Continue' }).click();
  await expect(box.getByRole('heading', { name: '1 new student' })).toBeVisible();
  // It goes through, but the answer never comes, and neither does the next one.
  await page.route('**/list-import/batches/*/apply', async (route) => { await route.fetch(); await route.abort(); });
  await page.route(/list-import\/batches\/[0-9a-f-]+$/, (route) => route.abort());
  await box.getByRole('button', { name: 'Import 1 student' }).click();
  await expect(box.getByText(/we can’t tell if your lists came in/)).toBeVisible();
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: 'Stop this import?' })).toBeHidden();
  await expect(box).toBeHidden();
  await page.getByLabel('Find a student').fill(`Lost ${id}`);
  await expect(page.getByRole('row', { name: new RegExp(`Lost ${id}`) })).toBeVisible();
});

test('closed while it is being undone: the list still follows', async ({ page }) => {
  await open(page);
  await choose(page, csv('slow.csv', [['Full name', 'Grade'], [`Slow ${id}`, '6']]));
  const box = dialog(page);
  await box.getByRole('button', { name: 'Continue' }).click();
  await box.getByRole('button', { name: 'Import 1 student' }).click();
  await expect(box.getByRole('heading', { name: '1 student added' })).toBeVisible();
  await page.route('**/list-import/batches/*/undo', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await box.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Undo this import' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Undo this import' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await page.getByLabel('Find a student').fill(`Slow ${id}`);
  await expect(page.getByText('No students match')).toBeVisible();
});

test('a file that isn’t a student list says so, and waits for its columns', async ({ page }) => {
  await open(page);
  await choose(page, csv('books.csv', [['Shelf', 'Book', 'Copies'], ['A1', 'A Test Story', '3'], ['A2', 'Another Test Story', '2']]));
  const box = dialog(page);
  await expect(box.getByText('This file doesn’t look like a list of students.')).toBeVisible();
  await expect(box.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await shot(page, '7-not-students');
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(box).toBeHidden();

  await open(page);
  await choose(page, csv('photo.png', [['x']]));
  await expect(box.getByText('photo.png isn\'t a spreadsheet.')).toBeVisible();
});

test('on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/students');
  await shot(page, '8-phone-page');
  await page.getByRole('button', { name: 'Import students' }).click();
  await shot(page, '8-phone-choose');
  await choose(page, LIST);
  const box = dialog(page);
  await expect(box.getByRole('heading', { name: 'Match your columns' })).toBeVisible();
  await shot(page, '8-phone-match');
  await box.getByRole('button', { name: 'Continue' }).click();
  await expect(box.getByRole('heading', { name: /new students/i }).first()).toBeVisible();
  await shot(page, '8-phone-review');
  await box.getByRole('button', { name: 'Close' }).click();
});

test.describe('a teacher', () => {
  test.use({ storageState: path.join(AUTH_DIR, 'teacher.json') });
  test('isn’t offered it, with a link either', async ({ page }) => {
    await page.goto('/students?import=1');
    await expect(page.getByLabel('Find a student')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import students' })).toBeHidden();
    await expect(dialog(page)).toBeHidden();
  });
});
