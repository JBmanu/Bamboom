// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { createHttpAuthService } from '../../../../src/player-identity/api/http/httpAuthService.ts'
import { identityApi, identityApiServer, testConnection, useIdentityApiServer } from '../../../utils/identityApiServer.ts'
import { ADA } from '../../../utils/testAccounts.ts'

/** Apart from the other tests of the adapter: only here the default language is read from a document. */
describe('createHttpAuthService without a language', () => {
    useIdentityApiServer()
    afterEach(() => {
        document.documentElement.lang = ''
    })

    it('given the document in Italian, as the translations leave it, when a code is asked, then the request asks for Italian', async () => {
        let askedLanguage: string | null = null
        identityApiServer.use(
            identityApi.post('/password-reset/code-requests', ({ request, response }) => {
                askedLanguage = request.headers.get('Accept-Language')
                return response(202).json({ resendAfterSeconds: 60 })
            })
        )
        document.documentElement.lang = 'it'

        await createHttpAuthService({ apiBaseUrl: testConnection.apiBaseUrl }).requestResetCode({ email: ADA.email })

        expect(askedLanguage).toBe('it')
    })
})
