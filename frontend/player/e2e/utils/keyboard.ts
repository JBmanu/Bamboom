import { expect, type Locator, type Page } from '@playwright/test'

/** More than the controls of any access page: past this, the target cannot be reached with the keyboard. */
const MAX_TAB_PRESSES = 15

const hasFocus = (target: Locator) => target.evaluate((element) => element === document.activeElement)

/** Presses Tab, as a person without a mouse would, until the target has the focus. Fails if it never gets it. */
export async function tabUntilFocused(page: Page, target: Locator): Promise<void> {
    for (let pressCount = 0; pressCount < MAX_TAB_PRESSES; pressCount++) {
        await page.keyboard.press('Tab')
        if (await hasFocus(target)) return
    }
    await expect(target, `not reachable with ${MAX_TAB_PRESSES} presses of Tab`).toBeFocused()
}
