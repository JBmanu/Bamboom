import type { Page } from '@playwright/test'

declare global {
    interface Window {
        startedCssMotions?: string[]
    }
}

/**
 * Notes every CSS animation and transition that starts, from before the app loads. The notes live in the page:
 * a new `page.goto` loses them, so the journey that follows must move with links and buttons.
 */
export async function recordCssMotion(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const startedCssMotions: string[] = []
        window.startedCssMotions = startedCssMotions

        const describeElement = (element: Element) => `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`
        document.addEventListener(
            'animationstart',
            (event) => startedCssMotions.push(`animation ${event.animationName} on ${describeElement(event.target as Element)}`),
            true
        )
        document.addEventListener(
            'transitionrun',
            (event) => startedCssMotions.push(`transition of ${event.propertyName} on ${describeElement(event.target as Element)}`),
            true
        )
    })
}

export async function readStartedCssMotions(page: Page): Promise<string[]> {
    return page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return window.startedCssMotions ?? []
    })
}
