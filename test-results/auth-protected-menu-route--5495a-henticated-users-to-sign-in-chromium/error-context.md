# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> protected menu route redirects unauthenticated users to sign in
- Location: e2e\auth.spec.ts:3:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Welcome back' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Welcome back' }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Welcome back' })

```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test'
  2  | 
  3  | test('protected menu route redirects unauthenticated users to sign in', async ({ page }) => {
  4  |   await page.goto('/admin/production')
  5  | 
> 6  |   await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
     |                                                                     ^ Error: expect(locator).toBeVisible() failed
  7  |   await expect(page).toHaveURL('/')
  8  | })
  9  | 
  10 | test('rejects an invalid identifier before sending a login request', async ({ page }) => {
  11 |   let loginRequests = 0
  12 |   await page.route('**/api/auth/login', async (route) => {
  13 |     loginRequests += 1
  14 |     await route.continue()
  15 |   })
  16 | 
  17 |   await page.goto('/')
  18 |   await page.getByRole('textbox', { name: 'Email address or phone number' }).fill('not-an-email')
  19 |   await page.getByLabel('Password').fill('password')
  20 |   await page.getByRole('button', { name: 'Sign in securely' }).click()
  21 | 
  22 |   await expect(page.getByRole('alert')).toContainText('Enter a valid email address or phone number.')
  23 |   expect(loginRequests).toBe(0)
  24 | })
  25 | 
  26 | test('shows the server login error and supports password visibility', async ({ page }) => {
  27 |   await page.route('**/api/auth/login', async (route) => {
  28 |     await route.fulfill({
  29 |       status: 401,
  30 |       contentType: 'application/json',
  31 |       body: JSON.stringify({ success: false, message: 'Invalid credentials' }),
  32 |     })
  33 |   })
  34 | 
  35 |   await page.goto('/')
  36 |   const password = page.getByLabel('Password')
  37 |   await password.fill('incorrect-password')
  38 |   await page.getByRole('button', { name: 'Show password' }).click()
  39 |   await expect(password).toHaveAttribute('type', 'text')
  40 |   await page.getByRole('button', { name: 'Hide password' }).click()
  41 |   await expect(password).toHaveAttribute('type', 'password')
  42 | 
  43 |   await page.getByRole('textbox', { name: 'Email address or phone number' }).fill('customer@example.com')
  44 |   await page.getByRole('button', { name: 'Sign in securely' }).click()
  45 |   await expect(page.getByRole('alert')).toContainText('Invalid credentials')
  46 | })
  47 | 
```