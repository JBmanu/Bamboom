import { expect, test } from '@playwright/test'
import { DEMO_ACCOUNT } from '../src/player-identity/api/demoAuthService.ts'
import { LOGIN_PATH } from '../src/player-identity/routePaths.ts'
import { readStartedCssMotions, recordCssMotion } from './utils/cssMotionRecorder.ts'
import { requestResetCode, saveNewPassword } from './utils/passwordResetScreens.ts'

/** The spinner fades in and out instead of turning, on purpose: without it, waiting would look like being stuck. */
const ALLOWED_CSS_MOTION = /^animation pulse on svg\./

test.use({ contextOptions: { reducedMotion: 'reduce' } })

test('given reduced motion, when the player moves through the access screens, then no CSS animation or transition starts', async ({ page }) => {
    await recordCssMotion(page)
    await page.goto(LOGIN_PATH)

    await test.step('a refused login, with its error banner', async () => {
        await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_ACCOUNT.email)
        await page.getByLabel('Password', { exact: true }).fill('not-the-demo-password')
        await page.getByRole('button', { name: 'Log in now' }).click()
        await expect(page.getByText('Email or password is incorrect.')).toBeVisible()
    })

    await test.step('the registration, with field errors and the strength meter, and back', async () => {
        await page.getByRole('link', { name: 'Create an account' }).click()
        // The old card is still there for a moment, with fields of the same name: wait for the new one before typing.
        await expect(page.getByRole('heading', { name: 'Join the explosion!' })).toBeVisible()
        await page.getByLabel('Password', { exact: true }).fill('panda')
        await page.getByRole('button', { name: 'Create my account' }).click()
        await expect(page.getByText(/^(Very weak|Weak|Fair|Good|Strong)$/)).toBeVisible()
        await page.getByRole('link', { name: 'Log in now' }).click()
        await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    })

    await test.step('the language menu', async () => {
        await page.getByRole('button', { name: 'Language: English' }).click()
        await expect(page.getByRole('button', { name: 'Italiano' })).toBeVisible()
        await page.keyboard.press('Escape')
    })

    await test.step('the password reset, up to the pop-up and out of it', async () => {
        await page.getByRole('link', { name: 'Forgot your password?' }).click()
        await expect(page.getByRole('heading', { name: 'Boom! Password exploded?' })).toBeVisible()
        await requestResetCode(page)
        await saveNewPassword(page)
        await page.getByRole('button', { name: 'Go to login' }).click()
        await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    })

    const startedCssMotions = await readStartedCssMotions(page)
    expect(startedCssMotions.filter((motion) => !ALLOWED_CSS_MOTION.test(motion))).toEqual([])
})