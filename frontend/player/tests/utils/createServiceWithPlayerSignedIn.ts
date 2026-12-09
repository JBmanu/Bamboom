import { createFakeAuthService } from '../../src/player-identity/api/services/fakeAuthService.ts'
import { ADA, ADA_CREDENTIALS } from './testAccounts.ts'

/** A fake that already has Ada signed in, as the server would after a login in a previous visit. */
export async function createServiceWithPlayerSignedIn() {
    const authService = createFakeAuthService({ accounts: [ADA] })
    await authService.logIn(ADA_CREDENTIALS)
    return authService
}
