import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import RetryCountdown from '../../../src/player-identity/components/RetryCountdown.vue'
import englishVocabulary from '../../../src/player-identity/vocabulary/en.ts'

const ONE_MINUTE_MS = 60_000

function mountCountdown(retryAllowedAt: number) {
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { playerIdentity: englishVocabulary } } })
    return mount(RetryCountdown, { props: { retryAllowedAt }, global: { plugins: [i18n] } })
}

const visibleWaitOf = (wrapper: ReturnType<typeof mountCountdown>) => wrapper.find('p:not([role])').text()
const announcementOf = (wrapper: ReturnType<typeof mountCountdown>) => wrapper.find('[role="status"]').text()

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('RetryCountdown', () => {
    it('given a moment one minute away, when it is shown, then it says the wait and announces nothing yet', () => {
        const wrapper = mountCountdown(Date.now() + ONE_MINUTE_MS)

        expect(visibleWaitOf(wrapper)).toBe('You can try again in 1:00.')
        expect(announcementOf(wrapper)).toBe('')
    })

    it('given a running wait, when a second passes, then the visible wait goes down without being announced', async () => {
        const wrapper = mountCountdown(Date.now() + ONE_MINUTE_MS)
        await vi.advanceTimersByTimeAsync(1_000)

        expect(visibleWaitOf(wrapper)).toBe('You can try again in 0:59.')
        expect(announcementOf(wrapper)).toBe('')
    })

    it('given a running wait, when it ends, then it says the person can try again and announces it once', async () => {
        const wrapper = mountCountdown(Date.now() + ONE_MINUTE_MS)
        await vi.advanceTimersByTimeAsync(ONE_MINUTE_MS)

        expect(visibleWaitOf(wrapper)).toBe('You can try again now.')
        expect(announcementOf(wrapper)).toBe('You can try again now.')
    })

    it('given a finished wait, when a new refusal names a later moment, then the wait starts again from now', async () => {
        const wrapper = mountCountdown(Date.now())
        await wrapper.setProps({ retryAllowedAt: Date.now() + 2 * ONE_MINUTE_MS })

        expect(visibleWaitOf(wrapper)).toBe('You can try again in 2:00.')
    })
})
