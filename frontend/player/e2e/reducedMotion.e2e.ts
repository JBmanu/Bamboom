import { expect, test } from '@playwright/test'
import { LOGIN_PATH } from '../src/player-identity/routePaths.ts'
import { openLanguageMenu, submitIncompleteRegistration, submitWrongPassword } from './utils/accessPageSteps.ts'
import { readStartedCssMotions, recordCssMotion } from './utils/cssMotionRecorder.ts'
import { requestResetCode, saveNewPassword } from './utils/passwordResetScreens.ts'

/** The only motion left on purpose: the pulse of the spinner. Vue may add a hash to the keyframes of scoped styles. */
const ALLOWED_CSS_MOTION = /^animation pulse(-[0-9a-f]+)? on svg\./

test.use({ contextOptions: { reducedMotion: 'reduce' } })

test('given reduced motion, when the player moves through the access screens, then no CSS animation or transition starts', async ({ page }) => {
    await recordCssMotion(page)
    await page.goto(LOGIN_PATH)

    await test.step('a refused login, with its error banner', async () => {
        await submitWrongPassword(page)
    })

    await test.step('the registration, with field errors and the strength meter, and back', async () => {
        await page.getByRole('link', { name: 'Create an account' }).click()
        await expect(page.getByRole('heading', { name: 'Join the explosion!' })).toBeVisible()
        await submitIncompleteRegistration(page)
        await page.getByRole('link', { name: 'Log in now' }).click()
        await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible()
    })

    await test.step('the language menu', async () => {
        await openLanguageMenu(page)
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
