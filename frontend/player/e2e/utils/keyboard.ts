import { expect, type Locator, type Page } from '@playwright/test'

/** More than the controls of any access page: past this, the target cannot be reached with the keyboard. */
const MAX_TAB_PRESSES = 15

const hasFocus = (target: Locator) => target.evaluate((element) => element === document.activeElement)

/** WebKit, like Safari with its default settings, moves the focus to buttons and links only with Alt (Option) + Tab. */
export async function pressTab(page: Page): Promise<void> {
    const isWebKit = page.context().browser()?.browserType().name() === 'webkit'
    await page.keyboard.press(isWebKit ? 'Alt+Tab' : 'Tab')
}

/** Presses Tab, as a person without a mouse would, until the target has the focus. Fails if it never gets it. */
export async function tabUntilFocused(page: Page, target: Locator): Promise<void> {
    for (let pressCount = 0; pressCount < MAX_TAB_PRESSES; pressCount++) {
        await pressTab(page)
        if (await hasFocus(target)) return
    }
    await expect(target, `not reachable with ${MAX_TAB_PRESSES} presses of Tab`).toBeFocused()
}
