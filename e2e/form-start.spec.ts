import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { AUTH_DIR } from './global-setup';

/**
 * Forms: starting from a ready-made or a described form, publishing it and
 * handing it out, and a family filling it in. No OpenAI key is needed: the
 * draft's answer is stood in for here. Reset the database
 * (scripts/e2e/reset-db.sh) between full runs.
 */
test.use({ storageState: path.join(AUTH_DIR, 'admin.json') });
test.describe.configure({ mode: 'serial' });

/** Set to keep a picture of each step. */
const SHOTS = process.env.E2E_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(400); // the window has settled
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
const openForms = async (page: Page) => {
  await page.goto('/admin-panel/forms');
  await expect(page.getByRole('heading', { name: 'Forms', level: 1 })).toBeVisible();
};

test('the first form: a ready-made one is looked over, used, published, shared and filled in', async ({ page, browser }) => {
  await openForms(page);
  // No form yet: the ways to start one are on the page itself.
  await expect(page.getByRole('heading', { name: 'Start with a ready-made form' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Family details/ })).toBeVisible();
  await shot(page, '1-empty');

  await page.getByRole('button', { name: /^Family details/ }).click();
  const look = dialog(page, 'Family details');
  await expect(look.getByText('Read this before you use it')).toBeVisible();
  await expect(look.getByText('Asked for each child.')).toBeVisible();
  await shot(page, '2-preview');
  await look.getByRole('button', { name: 'Use this form' }).click();

  await page.waitForURL(/\/admin-panel\/forms\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Form Fields (8)')).toBeVisible();
  await expect(page.getByText('schoolmule.ca/playground/')).toBeVisible();
  await shot(page, '3-builder');
  await page.getByRole('button', { name: 'Publish' }).click();

  const live = dialog(page, 'Share this form');
  await expect(live.getByRole('heading', { name: 'Your form is live' })).toBeVisible();
  await expect(live.getByLabel('Link to the form')).toHaveValue(/playground\/family-details$/);
  await expect(live.getByLabel('A note to send with it')).toHaveValue(/Please fill in this form: Family details\nhttp.+\/playground\/family-details/);
  await expect(live.getByAltText('QR code for Family details')).toBeVisible();
  await shot(page, '4-live');
  await live.getByRole('button', { name: 'Write an announcement' }).click();
  const post = page.getByRole('dialog').last();
  await expect(post.locator('textarea').first()).toHaveValue(/Please fill in this form: Family details/);
  await shot(page, '5-announcement');

  // A family, signed in to nothing.
  const family = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await family.goto('/playground/family-details');
  await family.getByLabel(/Student’s full name/).fill('Test Child');
  await family.getByLabel(/\. Grade/).selectOption('Grade 3');
  await family.getByLabel(/Date of birth/).fill('2018-04-05');
  const person = family.getByRole('group', { name: 'Person 1' });
  await person.getByRole('textbox').first().fill('Test Parent');
  const named = family.getByRole('group', { name: 'Test Parent' });
  await named.getByRole('combobox').selectOption('Mother');
  await named.locator('input[type="email"]').fill('parent.one@example.test');
  await family.getByLabel(/Emergency contact/).fill('Test Aunt, aunt, 416-555-0109');
  await family.getByRole('button', { name: 'Submit' }).click();
  await expect(family.getByText(/Thank you|received|submitted/i).first()).toBeVisible();
  await shot(family, '6-family-sent');
});

test('a trip can’t be published until its blanks are filled in', async ({ page }) => {
  await openForms(page);
  await page.getByRole('button', { name: 'New form' }).click();
  await shot(page, '7-new-form');
  await dialog(page, 'New form').getByRole('button', { name: /^Trip permission/ }).click();
  await shot(page, '8-trip-preview');
  await dialog(page, 'Trip permission').getByRole('button', { name: 'Use this form' }).click();
  await expect(page.getByText('Fill these in before you publish')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Add the real risks of this trip' })).toBeVisible();
  await shot(page, '9-trip-blanks');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText(/^Still blank: Add the place/)).toBeVisible();
  // Typed in, they go from the list one by one, and then it can be published.
  const editor = page.locator('.ql-editor');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('We are going skating. [Add the time]');
  await expect(page.getByRole('status').filter({ hasText: 'Fill these in' }).getByRole('listitem')).toHaveText(['Add the time']);
  await expect(dialog(page, 'Share this form')).toHaveCount(0);
});

test('a described form is a draft to look over, and a refusal is said in place', async ({ page }) => {
  const field = (label: string, more = {}) => ({ fieldType: 'text', label, placeholder: null, helpText: null, isRequired: true, options: null, perChild: false, ...more });
  let answer: { status: number; json: object } = { status: 422, json: { status: 'failed', code: 'NOT_A_FORM', message: 'Muley couldn’t tell what form you need.' } };
  await page.route('**/api/registration/form-drafts', (route) => route.fulfill(answer));
  await openForms(page);
  await page.getByRole('button', { name: 'New form' }).click();
  const start = dialog(page, 'New form');
  await expect(start.getByRole('button', { name: 'Draft it' })).toBeDisabled();
  await start.getByLabel('Describe the form').fill('what time is it');
  await start.getByRole('button', { name: 'Draft it' }).click();
  await expect(start.getByRole('alert')).toHaveText('Muley couldn’t tell what form you need.');

  answer = { status: 200, json: { status: 'success', data: {
    key: 'described', name: 'Spring fair helpers', title: 'Spring fair helpers', line: '', readFirst: 'Read each one.', basedOn: null, checks: ['Add the day to the description.'], description: '<p>We need helpers.</p>',
    fields: [field('Your name'), field('When can you help?', { fieldType: 'checkbox', options: ['Morning', 'Afternoon'] })],
  } } };
  await start.getByLabel('Describe the form').fill('Helpers for the spring fair');
  await start.getByRole('button', { name: 'Draft it' }).click();
  const look = dialog(page, 'Spring fair helpers');
  await expect(look.getByText('Add the day to the description.')).toBeVisible();
  // Back keeps the words.
  await look.getByRole('button', { name: 'Back' }).click();
  await expect(start.getByLabel('Describe the form')).toHaveValue('Helpers for the spring fair');
  await start.getByRole('button', { name: 'Draft it' }).click();
  await look.getByRole('button', { name: 'Use this form' }).click();
  await expect(page.getByText('Form Fields (2)')).toBeVisible();
});

test('a blank form takes its link from its title, and can still start from a ready-made one', async ({ page }) => {
  await openForms(page);
  await page.getByRole('button', { name: 'New form' }).click();
  await dialog(page, 'New form').getByRole('button', { name: 'Start with a blank form' }).click();
  await page.waitForURL(/\/admin-panel\/forms\/[0-9a-f-]{36}$/);
  await page.getByPlaceholder(/Registration Form For Returning/).fill('Book club');
  await expect(page.getByPlaceholder('returning-student-registration-2026')).toHaveValue('book-club');
  await page.getByRole('button', { name: 'Start from a ready-made form' }).click();
  await dialog(page, 'Start from a ready-made form').getByRole('button', { name: /^Photo and video/ }).click();
  await dialog(page, 'Photo and video permission').getByRole('button', { name: 'Use this form' }).click();
  await expect(page.getByText('Form Fields (8)')).toBeVisible();
  await expect(page.getByPlaceholder('returning-student-registration-2026')).toHaveValue('photo-and-video-permission');
});

test('a published form is shared from the list', async ({ page }) => {
  await openForms(page);
  await page.getByRole('button', { name: 'Share Family details' }).click();
  await expect(dialog(page, 'Share this form').getByLabel('Link to the form')).toHaveValue(/playground\/family-details$/);
  await shot(page, '10-share-from-list');
});
