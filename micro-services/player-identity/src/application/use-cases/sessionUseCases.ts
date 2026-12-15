import { toPlayer } from '../../domain/account/account.ts'
import type { AccountRepository } from '../../domain/account/accountRepository.ts'
import { isSessionActive } from '../../domain/session/session.ts'
import type { SessionRepository } from '../../domain/session/sessionRepository.ts'
import type { FetchCurrentPlayer, LogOut } from '../ports/inbound/accountUseCases.ts'
import type { Clock, SessionTokenHasher } from '../ports/outbound/technicalPorts.ts'

export type FetchCurrentPlayerDependencies = Readonly<{
    accounts: AccountRepository
    sessions: SessionRepository
    clock: Clock
    sessionTokenHasher: SessionTokenHasher
}>

export type LogOutDependencies = Readonly<{ sessions: SessionRepository; sessionTokenHasher: SessionTokenHasher }>

/** An ended session is no session, even while the database still holds it; so is one whose account is gone. */
export function createFetchCurrentPlayer({ accounts, sessions, clock, sessionTokenHasher }: FetchCurrentPlayerDependencies): FetchCurrentPlayer {
    return async (sessionToken) => {
        if (sessionToken === undefined) return undefined
        const session = await sessions.findSessionByTokenHash(sessionTokenHasher.hashSessionToken(sessionToken))
        if (session === undefined || !isSessionActive(session, clock.now())) return undefined
        const account = await accounts.findAccountById(session.accountId)
        return account === undefined ? undefined : toPlayer(account)
    }
}

/** Deleting a session that does not exist changes nothing, so there is nothing to check first. */
export function createLogOut({ sessions, sessionTokenHasher }: LogOutDependencies): LogOut {
    return async (sessionToken) => {
        if (sessionToken === undefined) return
        await sessions.deleteSession(sessionTokenHasher.hashSessionToken(sessionToken))
    }
}
