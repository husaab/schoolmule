import { execSync } from 'node:child_process';
import path from 'node:path';
import { test, expect } from '@playwright/test';

/**
 * Someone starts their own school at /start, and the school's sign-up page
 * works for everyone else at once (spec: 2026-12-29-self-serve-signup-design).
 *
 * The backend must run with SELF_SERVE_SIGNUP=on and any made-up
 * RESEND_API_KEY (the sender drops mail to example.test, but it won't start
 * without a key). A code is stored only as a hash, so say how to find one:
 * E2E_SIGNUP_CODE is a command that prints the open code for the address given
 * as its last argument. One network makes 3 schools a day: reset the database
 * (scripts/e2e/reset-db.sh) after three runs.
 */
const FIND_CODE = process.env.E2E_SIGNUP_CODE;
const LOGO = path.join(__dirname, '../public/marketing/mule-mark.png');

test.skip(!FIND_CODE, 'E2E_SIGNUP_CODE is not set');

test('start a school, land in it, and find its sign-up page', async ({ page, browser }) => {
  const id = Date.now().toString(36);
  const school = `Maple Grove ${id}`;
  const link = `maplegrove${id}`;
  const email = `founder.${id}@example.test`;
  const password = `made-up-${id}`;

  await page.goto('/');
  await page.getByRole('link', { name: 'Start your school', exact: true }).first().click();
  await page.waitForURL('**/start');

  // Step 1: an email, proved with a code, and a password. A wrong code says so and can be tried again.
  await page.getByLabel('Your name').fill('Test Founder');
  await page.getByLabel('Work email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const code = execSync(`${FIND_CODE} ${email}`, { encoding: 'utf8' }).trim();
  await page.keyboard.type(code === '111111' ? '222222' : '111111');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Choose a password.', { exact: true })).toBeVisible();
  await page.getByLabel('Choose a password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText("That code isn't right. 4 tries left.")).toBeVisible();
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused();
  await page.keyboard.type(code);
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 2: the school. A refresh keeps the place but not the password, and a reserved link is refused.
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await page.getByLabel('School name').fill(school);
  await expect(page.getByText('Available', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('School name')).toHaveValue(school);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /Change your sign-up page/ }).click();
  await page.locator('#start-link').fill('admin');
  await expect(page.getByText("That link name can't be used.")).toBeVisible();
  await page.locator('#start-link').fill(link);
  await expect(page.getByText('Available', { exact: true })).toBeVisible();
  await page.getByText('50 to 150').click();
  await page.locator('input[type=file]').setInputFiles(LOGO);
  await page.getByRole('checkbox', { name: /I agree to the/ }).check();
  // Once the school is made the page lets go of the password, though it waits for the logo, and calls that no mistake.
  await page.route('**/school-setup/logo', async (route) => {
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
    await expect(page.getByText('Choose a password.', { exact: true })).toHaveCount(0);
    await route.continue();
  });
  await page.getByRole('button', { name: 'Create my school' }).click();

  // Inside: signed in as its admin, with the logo in the menu.
  await page.waitForURL('**/get-started');
  await expect(page.getByRole('heading', { name: `${school} is ready, Test.` })).toBeVisible();
  await expect(page.locator(`img[src*="${link.toUpperCase()}/brand/logo"]`).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Choose a password')).toHaveCount(0);
  await page.getByText('Share your sign-up page').click();
  await expect(page.locator(`input[value$="/signup/${link}"]`)).toBeVisible();

  // Outside, to someone who isn't signed in: by its link and by search.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/signup/${link}`);
  await expect(visitor.getByRole('heading', { name: school })).toBeVisible();
  for (const role of ['Parent or guardian', 'Teacher or staff', 'Student']) await expect(visitor.getByText(role, { exact: true })).toBeVisible();
  await visitor.goto('/signup');
  await expect(visitor.getByText(school)).toHaveCount(0);
  await visitor.getByPlaceholder('Search schools').fill(id);
  await visitor.getByText(school).click();
  await visitor.waitForURL(`**/signup/${link}`);
});
