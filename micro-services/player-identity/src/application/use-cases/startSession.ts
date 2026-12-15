import { type Account, toPlayer } from '../../domain/account/account.ts'
import { openSession } from '../../domain/session/session.ts'
import type { SessionRepository } from '../../domain/session/sessionRepository.ts'
import type { Instant } from '../../domain/shared/time.ts'
import type { SignedIn } from '../ports/inbound/accountUseCases.ts'
import type { SecretGenerator, SessionTokenHasher } from '../ports/outbound/technicalPorts.ts'

export type SessionStartDependencies = Readonly<{
    sessions: SessionRepository
    secretGenerator: SecretGenerator
    sessionTokenHasher: SessionTokenHasher
}>

/** The last step of registering and logging in: the token goes back to the person, only its hash is stored. */
export async function startSession({ sessions, secretGenerator, sessionTokenHasher }: SessionStartDependencies, account: Account, now: Instant): Promise<SignedIn> {
    const sessionToken = secretGenerator.generateSessionToken()
    await sessions.saveSession(openSession({ tokenHash: sessionTokenHasher.hashSessionToken(sessionToken), accountId: account.id, now }))
    return { player: toPlayer(account), sessionToken }
}
