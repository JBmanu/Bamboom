import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetFlowSteps, useResetFlowStore } from '../../../src/player-identity/stores/useResetFlowStore.ts'

describe('useResetFlowStore', () => {
    const ADA_EMAIL = 'ada@example.com'
    const GRACE_EMAIL = 'grace@example.com'
    const RESEND_ALLOWED_AT = 1_000_000

    beforeEach(() => {
        setActivePinia(createPinia())
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.useRealTimers()
    })

    it('when nothing was requested, the flow is idle with no email and no wait', () => {
        const resetFlow = useResetFlowStore()

        expect(resetFlow.step).toBe(resetFlowSteps.idle)
        expect(resetFlow.email).toBe('')
        expect(resetFlow.resendAllowedAt).toBe(0)
    })

    it('when a code is requested, the flow waits for the code and remembers the email', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)

        expect(resetFlow.step).toBe(resetFlowSteps.codeRequested)
        expect(resetFlow.email).toBe(ADA_EMAIL)
    })

    it('given a code sent, when it is marked as requested, then another one can be asked for from the moment the server named', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)

        expect(resetFlow.resendAllowedAt).toBe(RESEND_ALLOWED_AT)
    })

    it('given the code step, when a new code is refused, then the wait moves to the moment the server named and nothing else changes', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)
        resetFlow.markResendRefused(RESEND_ALLOWED_AT + 60_000)

        expect(resetFlow.resendAllowedAt).toBe(RESEND_ALLOWED_AT + 60_000)
        expect(resetFlow.step).toBe(resetFlowSteps.codeRequested)
        expect(resetFlow.email).toBe(ADA_EMAIL)
    })

    it.each([resetFlowSteps.idle, resetFlowSteps.codeConfirmed])(
        'given the %s step, when a refusal of a new code arrives, then the flow does not change',
        (step) => {
            const resetFlow = useResetFlowStore()
            if (step === resetFlowSteps.codeConfirmed) {
                resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)
                resetFlow.markCodeConfirmed()
            }
            const resendAllowedAtBefore = resetFlow.resendAllowedAt
            resetFlow.markResendRefused(RESEND_ALLOWED_AT + 60_000)

            expect(resetFlow.resendAllowedAt).toBe(resendAllowedAtBefore)
            expect(resetFlow.step).toBe(step)
        }
    )

    it('when a code is requested again, the wait starts over and the latest email is the one kept', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)
        resetFlow.markCodeRequested(GRACE_EMAIL, RESEND_ALLOWED_AT + 5_000)

        expect(resetFlow.step).toBe(resetFlowSteps.codeRequested)
        expect(resetFlow.email).toBe(GRACE_EMAIL)
        expect(resetFlow.resendAllowedAt).toBe(RESEND_ALLOWED_AT + 5_000)
    })

    it('when the requested code is confirmed, the flow moves on to the new password', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)
        resetFlow.markCodeConfirmed()

        expect(resetFlow.step).toBe(resetFlowSteps.codeConfirmed)
    })

    it('when no code was requested, confirming a code does not move the flow', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeConfirmed()

        expect(resetFlow.step).toBe(resetFlowSteps.idle)
    })

    it('when a code is requested again after the confirmation, the flow starts over from the code step', () => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)
        resetFlow.markCodeConfirmed()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT + 5_000)

        expect(resetFlow.step).toBe(resetFlowSteps.codeRequested)
    })

    it.each([resetFlowSteps.codeRequested, resetFlowSteps.codeConfirmed])('when the flow is cleared at the %s step, it goes back to idle', (step) => {
        const resetFlow = useResetFlowStore()
        resetFlow.markCodeRequested(ADA_EMAIL, RESEND_ALLOWED_AT)
        if (step === resetFlowSteps.codeConfirmed) resetFlow.markCodeConfirmed()
        resetFlow.clearFlow()

        expect(resetFlow.step).toBe(resetFlowSteps.idle)
        expect(resetFlow.email).toBe('')
        expect(resetFlow.resendAllowedAt).toBe(0)
    })
})
