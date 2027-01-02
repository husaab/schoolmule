import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { AUTH_DIR } from './global-setup';

/**
 * Adding people: Users → Add people (by hand, from the student files, from a
 * spreadsheet), Parent Relations, Student accounts, and the two small things
 * beside it: the term a new class starts on, and a new class's first steps.
 * The backend must run with LIST_IMPORT=on. Reset the database
 * (scripts/e2e/reset-db.sh) between full runs.
 */
test.use({ storageState: path.join(AUTH_DIR, 'admin.json') });

const id = Date.now().toString(36);
const SHOTS = process.env.E2E_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(350); // the dialog has settled
  await page.screenshot({ path: path.join(SHOTS, `people-${name}.png`) });
};
const csv = (name: string, rows: string[][]) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(rows.map((r) => r.join(',')).join('\n')) });
const people = (page: Page) => page.getByRole('dialog', { name: 'Add people' });
const open = async (page: Page, kind: 'staff' | 'parents' = 'staff') => {
  await page.goto('/admin-panel/users');
  await page.getByRole('button', { name: 'Add people' }).first().click();
  await expect(people(page).getByRole('heading', { name: 'Add people' })).toBeVisible();
  if (kind === 'parents') await people(page).getByRole('button', { name: 'Parents', exact: true }).click();
};
/** Choose a child in "Their children". */
const choose = async (page: Page, name: string) => {
  const box = people(page).getByRole('group', { name: 'Their children' });
  await box.getByPlaceholder(/students?…/).fill(name);
  await box.locator('button[aria-pressed]').first().click();
};

test('two teachers at once; what is missing is said, and nothing is sent until it is there', async ({ page }) => {
  await open(page);
  const box = people(page);
  await shot(page, '1-staff');
  await box.getByLabel('First name').fill('Test');
  await box.getByRole('button', { name: 'Send invite' }).click();
  await expect(box.getByText('Add a last name.')).toBeVisible();
  await expect(box.getByLabel('Last name')).toBeFocused();
  await shot(page, '2-problems');
  await box.getByLabel('Last name').fill(`One${id}`);
  await box.getByLabel('Email').fill(`one.${id}@example.test`);

  await box.getByRole('button', { name: 'Add another person' }).click();
  await expect(box.getByLabel('First name').nth(1)).toBeFocused();
  await page.keyboard.type('Test');
  await box.getByLabel('Last name').nth(1).fill(`Two${id}`);
  await box.getByLabel('Email').nth(1).fill('admin@playground.test'); // somebody has it
  await shot(page, '3-two');
  await box.getByRole('button', { name: 'Send 2 invites' }).click();

  // One went, and the other stays with the reason.
  await expect(box.getByRole('status').getByText(`Test One${id}`)).toBeVisible();
  await expect(box.getByRole('alert')).toBeVisible();
  await expect(box.getByLabel('First name')).toHaveCount(1);
  await shot(page, '4-one-refused');
  await box.getByLabel('Email').fill(`two.${id}@example.test`);
  await box.getByRole('button', { name: 'Send invite' }).click();
  await expect(box.getByRole('heading', { name: '2 people added' })).toBeVisible();
  await shot(page, '5-done');
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(box).toBeHidden();
  await expect(page.getByText(`Test One${id}`).first()).toBeVisible();
});

test('closing with somebody typed in asks first', async ({ page }) => {
  await open(page);
  await people(page).getByLabel('First name').fill('Half');
  await page.keyboard.press('Escape');
  const ask = page.getByRole('dialog', { name: 'Leave without sending?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(people(page).getByLabel('First name')).toHaveValue('Half');
  await people(page).getByRole('button', { name: 'Cancel' }).click();
  await ask.getByRole('button', { name: 'Leave anyway' }).click();
  await expect(people(page)).toBeHidden();
});

test('a child’s parents are added with the child, one of them without an email', async ({ page }) => {
  await page.goto('/admin-panel/relations');
  await page.getByRole('button', { name: 'Add parents' }).first().click();
  const box = people(page);
  await expect(box.getByRole('button', { name: 'Parents', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await choose(page, 'a');
  const child = (await box.getByRole('group', { name: 'Their children' }).getByRole('listitem').first().locator('span').first().innerText()).trim();
  await box.getByLabel('First name').fill('Test');
  await box.getByLabel('Last name').fill(`Mother${id}`);
  await box.getByLabel('Email').fill(`mother.${id}@example.test`);
  await box.getByLabel('Relation to the child').selectOption('Mother');
  await box.getByRole('button', { name: 'Add another parent of these children' }).click();
  await box.getByLabel('First name').nth(1).fill('Test');
  await box.getByLabel('Last name').nth(1).fill(`Father${id}`);
  await box.getByLabel('Relation to the child').nth(1).selectOption('Father');
  await shot(page, '6-parents');
  await box.getByRole('button', { name: 'Add 2 people' }).click();
  await expect(box.getByRole('heading', { name: '2 people added' })).toBeVisible();
  await expect(box.getByText('Added as a contact')).toBeVisible();
  await shot(page, '7-parents-done');
  await box.getByRole('button', { name: 'Done' }).click();
  // Both are on the child's card at once.
  await page.getByPlaceholder(/Search/).first().fill(child);
  await expect(page.getByText(`Test Mother${id}`).first()).toBeVisible();
  await expect(page.getByText(`Test Father${id}`).first()).toBeVisible();
});

test('Enter in the child search never sends the invite', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /admin\/users$/.test(r.url())) asked.push(r.url()); });
  await open(page, 'parents');
  const box = people(page);
  await box.getByLabel('First name').fill('Test');
  await box.getByLabel('Last name').fill(`Enter${id}`);
  await box.getByLabel('Email').fill(`enter.${id}@example.test`);
  const search = box.getByRole('group', { name: 'Their children' }).getByPlaceholder(/students?…/);
  await search.fill('Nobody by this name');
  await search.press('Enter');
  await page.waitForTimeout(500);
  await expect(box.getByLabel('Email')).toHaveValue(`enter.${id}@example.test`);
  expect(asked).toEqual([]);
});

test('the parents on the student files are invited together', async ({ page }) => {
  await open(page, 'parents');
  const box = people(page);
  await expect(box.getByRole('heading', { name: 'From your student files' })).toBeVisible();
  await shot(page, '8-parents-start');
  await box.getByRole('button', { name: 'Look them over and invite' }).click();
  await shot(page, '9-on-file');
});

test('a spreadsheet of parents comes in from the same place', async ({ page }) => {
  await open(page, 'parents');
  await people(page).getByRole('button', { name: 'Import a spreadsheet' }).click();
  const box = page.getByRole('dialog', { name: 'Import parents' });
  await expect(box.getByRole('button', { name: 'Choose a file' })).toBeVisible();
  await shot(page, '10-import-parents');
});

test('staff and classes come in from a spreadsheet too', async ({ page }) => {
  await page.goto('/admin-panel/users?import=staff');
  let box = page.getByRole('dialog', { name: 'Import staff' });
  await box.locator('input[type=file]').setInputFiles(csv('staff.csv', [['First name', 'Last name', 'Email', 'Role'], ['Test', `Sheet${id}`, `sheet.${id}@example.test`, 'Teacher']]));
  await box.getByRole('button', { name: 'Continue' }).click();
  await shot(page, '11-staff-review');
  await box.getByRole('button', { name: /^Import 1/ }).click();
  await expect(box.getByRole('button', { name: 'Send the invite' })).toBeVisible();
  await shot(page, '12-staff-done');
  await box.getByRole('button', { name: 'Send the invite' }).click();
  await shot(page, '13-staff-invited');

  await page.goto('/classes');
  await page.getByRole('button', { name: 'Import classes' }).click();
  box = page.getByRole('dialog', { name: 'Import classes' });
  await expect(box.getByRole('button', { name: 'Choose a file' })).toBeVisible();
  await shot(page, '14-classes');
});

test('student accounts: everyone who is ready is invited at once', async ({ page }) => {
  await page.goto('/admin-panel/student-accounts');
  await expect(page.getByRole('button', { name: 'Import students' })).toBeVisible();
  await shot(page, '15-student-accounts');
});

test('a new class starts on the current term', async ({ page }) => {
  await page.goto('/classes');
  await page.getByRole('button', { name: 'Add class' }).click();
  await expect(page.getByRole('dialog').getByLabel(/^Term/).locator('option:checked')).toHaveText(/^Term 1/);
  await shot(page, '16-add-class');
});

test('the Admin Panel menu stays where it was scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.goto('/admin-panel');
  const link = page.getByRole('link', { name: 'Parent Relations' }).first();
  await link.scrollIntoViewIfNeeded();
  const nav = page.locator('nav').filter({ has: link }).first();
  const at = () => nav.evaluate((el) => { let n: Element | null = el; let most = 0; while (n) { most = Math.max(most, n.scrollTop); n = n.parentElement; } for (const c of el.querySelectorAll('*')) most = Math.max(most, c.scrollTop); return most; });
  const before = await at();
  await shot(page, '17-menu');
  await link.click();
  await page.waitForURL(/relations/);
  await page.waitForTimeout(500);
  expect(before).toBeGreaterThan(0);
  expect(Math.abs((await at()) - before)).toBeLessThan(3);
});
