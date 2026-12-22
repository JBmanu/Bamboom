import { describe, expect, it } from 'vitest'
import { createEndSessionsWhenPasswordChanged } from '../../../src/application/event-handlers/endSessionsWhenPasswordChanged.ts'
import { accountIdFrom } from '../../../src/domain/account/account.ts'
import { sessionTokenHashFrom } from '../../../src/domain/session/sessionToken.ts'
import { instantAt } from '../../../src/domain/shared/time.ts'
import { InMemorySessionRepository } from '../../support/inMemoryRepositories.ts'
import { sessionOf } from '../../support/testRecords.ts'

describe('endSessionsWhenPasswordChanged', () => {
    it('given sessions of Ada on two devices and one of Grace, when Ada changes her password, then only the sessions of Ada end', async () => {
        const sessions = new InMemorySessionRepository()
        const gracePhone = sessionOf('grace', 'phone')
        await Promise.all([sessions.saveSession(sessionOf('ada', 'laptop')), sessions.saveSession(sessionOf('ada', 'phone')), sessions.saveSession(gracePhone)])
        const endSessions = createEndSessionsWhenPasswordChanged({ sessions })

        await endSessions({ type: 'password-changed', accountId: accountIdFrom('account-of-ada'), occurredAt: instantAt(2_000) })

        expect(await sessions.findSessionByTokenHash(sessionTokenHashFrom('hash-of-ada-laptop'))).toBeUndefined()
        expect(await sessions.findSessionByTokenHash(sessionTokenHashFrom('hash-of-ada-phone'))).toBeUndefined()
        expect(await sessions.findSessionByTokenHash(gracePhone.tokenHash)).toEqual(gracePhone)
    })
})
