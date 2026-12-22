import { toPlayer } from '../../domain/account/account.ts'
import type { AccountRepository } from '../../domain/account/accountRepository.ts'
import { isSessionActive } from '../../domain/session/session.ts'
import type { SessionRepository } from '../../domain/session/sessionRepository.ts'
import type { SessionToken } from '../../domain/session/sessionToken.ts'
import type { FetchCurrentPlayer, IdentifyCurrentPlayer, LogOut } from '../ports/inbound/accountUseCases.ts'
import type { Clock, SessionTokenHasher } from '../ports/outbound/technicalPorts.ts'

export type CurrentPlayerDependencies = Readonly<{
    accounts: AccountRepository
    sessions: SessionRepository
    clock: Clock
    sessionTokenHasher: SessionTokenHasher
}>

export type LogOutDependencies = Readonly<{ sessions: SessionRepository; sessionTokenHasher: SessionTokenHasher }>

/** An ended session is no session, even while the database still holds it; so is one whose account is gone. */
async function findAccountOfSession({ accounts, sessions, clock, sessionTokenHasher }: CurrentPlayerDependencies, sessionToken: SessionToken | undefined) {
    if (sessionToken === undefined) return undefined
    const session = await sessions.findSessionByTokenHash(sessionTokenHasher.hashSessionToken(sessionToken))
    if (session === undefined || !isSessionActive(session, clock.now())) return undefined
    return accounts.findAccountById(session.accountId)
}

/** What the player sees of their own account. */
export function createFetchCurrentPlayer(dependencies: CurrentPlayerDependencies): FetchCurrentPlayer {
    return async (sessionToken) => {
        const account = await findAccountOfSession(dependencies, sessionToken)
        return account === undefined ? undefined : toPlayer(account)
    }
}

/** Only the id: the other services keep their own data of the player under it, and need nothing else of the account. */
export function createIdentifyCurrentPlayer(dependencies: CurrentPlayerDependencies): IdentifyCurrentPlayer {
    return async (sessionToken) => (await findAccountOfSession(dependencies, sessionToken))?.id
}

/** Deleting a session that does not exist changes nothing, so there is nothing to check first. */
export function createLogOut({ sessions, sessionTokenHasher }: LogOutDependencies): LogOut {
    return async (sessionToken) => {
        if (sessionToken === undefined) return
        await sessions.deleteSession(sessionTokenHasher.hashSessionToken(sessionToken))
    }
}
