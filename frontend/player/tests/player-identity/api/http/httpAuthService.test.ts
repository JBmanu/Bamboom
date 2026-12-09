// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createHttpAuthService } from '../../../../src/player-identity/api/http/httpAuthService.ts'
import { succeed } from '../../../../src/player-identity/errors/result.ts'
import { portMethodNames } from '../authServiceContract.ts'
import { identityApi, identityApiServer, testConnection, useIdentityApiServer } from '../../../utils/identityApiServer.ts'
import { ADA } from '../../../utils/testAccounts.ts'

describe('createHttpAuthService', () => {
    useIdentityApiServer()

    it.each(portMethodNames)('given the default options, when the adapter is created, then it has the method %s of the port', (methodName) => {
        expect(createHttpAuthService()[methodName]).toBeTypeOf('function')
    })

    it('given a connection, when a method is called, then it uses that address and that clock', async () => {
        identityApiServer.use(identityApi.post('/password-reset/code-requests', ({ response }) => response(202).json({ resendAfterSeconds: 1 })))

        const service = createHttpAuthService(testConnection)

        expect(await service.requestResetCode({ email: ADA.email })).toEqual(succeed({ resendAllowedAt: testConnection.now() + 1_000 }))
    })
})
