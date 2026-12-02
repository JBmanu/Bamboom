import { defineStore } from 'pinia'
import { ref } from 'vue'

export const resetFlowSteps = { idle: 'idle', codeRequested: 'codeRequested', codeConfirmed: 'codeConfirmed' } as const
export type ResetFlowStep = (typeof resetFlowSteps)[keyof typeof resetFlowSteps]

export const RESET_FLOW_STORE_ID = 'resetFlow'

/**
 * Where the person is in the password reset, as the screen needs to know it. Only in memory: a reload starts the flow again,
 * and the server, which remembers the real reset, stays the only authority on whether a code or a password is accepted.
 */
export const useResetFlowStore = defineStore(RESET_FLOW_STORE_ID, () => {
    const step = ref<ResetFlowStep>(resetFlowSteps.idle)
    /** The email the code was asked for, as the person typed it. */
    const email = ref('')
    /** When another code may be asked for, in milliseconds since 1970; 0 when no code is waiting. */
    const resendAllowedAt = ref(0)

    /** The server sent a code, the first one or a new one: it replaces the previous request, and the server names when another may be asked for. */
    function markCodeRequested(requestedEmail: string, nextResendAllowedAt: number) {
        step.value = resetFlowSteps.codeRequested
        email.value = requestedEmail
        resendAllowedAt.value = nextResendAllowedAt
    }

    /** The server accepted the code: the flow moves to the new password. Ignored unless a code was requested. */
    function markCodeConfirmed() {
        if (step.value !== resetFlowSteps.codeRequested) return
        step.value = resetFlowSteps.codeConfirmed
    }

    /** The server refused a new code: the wait moves to the moment it names. Ignored outside the code step, so a screen out of order cannot move it. */
    function markResendRefused(retryAllowedAt: number) {
        if (step.value !== resetFlowSteps.codeRequested) return
        resendAllowedAt.value = retryAllowedAt
    }

    /** Back to the start: the person leaves the flow, changes the email, or has finished. */
    function clearFlow() {
        step.value = resetFlowSteps.idle
        email.value = ''
        resendAllowedAt.value = 0
    }

    return { step, email, resendAllowedAt, markCodeRequested, markCodeConfirmed, markResendRefused, clearFlow }
})
