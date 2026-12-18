import { describe, expect, it } from 'vitest'
import { createInProcessEventPublisher } from '../../../../src/adapters/outbound/in-process-events/inProcessEventPublisher.ts'
import { accountIdFrom } from '../../../../src/domain/account/account.ts'
import type { PasswordChanged } from '../../../../src/domain/account/events/passwordChanged.ts'
import { instantAt } from '../../../../src/domain/shared/time.ts'

const PASSWORD_CHANGED: PasswordChanged = { type: 'password-changed', accountId: accountIdFrom('account-of-ada'), occurredAt: instantAt(1_000) }

describe('the in-process event publisher', () => {
    it('given two handlers of an event, when it is published, then each gets the event, one after the other, in their order', async () => {
        const handledBy: string[] = []
        const publisher = createInProcessEventPublisher({
            'password-changed': [
                async (event) => {
                    await Promise.resolve()
                    handledBy.push(`first:${event.accountId}`)
                },
                async (event) => {
                    handledBy.push(`second:${event.accountId}`)
                },
            ],
        })

        await publisher.publish(PASSWORD_CHANGED)

        expect(handledBy).toEqual(['first:account-of-ada', 'second:account-of-ada'])
    })

    it('given a handler that fails, when the event is published, then the publishing fails too and the next handler does not run', async () => {
        const handledBy: string[] = []
        const publisher = createInProcessEventPublisher({
            'password-changed': [
                async () => {
                    throw new Error('the sessions could not be ended')
                },
                async () => {
                    handledBy.push('second')
                },
            ],
        })

        await expect(publisher.publish(PASSWORD_CHANGED)).rejects.toThrow('the sessions could not be ended')
        expect(handledBy).toEqual([])
    })

    it('given no handler for an event, when it is published, then nothing happens and nothing fails', async () => {
        await expect(createInProcessEventPublisher({ 'password-changed': [] }).publish(PASSWORD_CHANGED)).resolves.toBeUndefined()
    })
})
