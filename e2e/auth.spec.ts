import { expect, test } from '@playwright/test'

test('protected menu route redirects unauthenticated users to sign in', async ({ page }) => {
  await page.goto('/admin/production')

  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('rejects an invalid identifier before sending a login request', async ({ page }) => {
  let loginRequests = 0
  await page.route('**/api/auth/login', async (route) => {
    loginRequests += 1
    await route.continue()
  })

  await page.goto('/')
  await page.getByRole('textbox', { name: 'Email address or phone number' }).fill('not-an-email')
  await page.getByLabel('Password').fill('password')
  await page.getByRole('button', { name: 'Sign in securely' }).click()

  await expect(page.getByRole('alert')).toContainText('Enter a valid email address or phone number.')
  expect(loginRequests).toBe(0)
})

test('shows the server login error and supports password visibility', async ({ page }) => {
  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, message: 'Invalid credentials' }),
    })
  })

  await page.goto('/')
  const password = page.getByLabel('Password')
  await password.fill('incorrect-password')
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(password).toHaveAttribute('type', 'password')

  await page.getByRole('textbox', { name: 'Email address or phone number' }).fill('customer@example.com')
  await page.getByRole('button', { name: 'Sign in securely' }).click()
  await expect(page.getByRole('alert')).toContainText('Invalid credentials')
})
