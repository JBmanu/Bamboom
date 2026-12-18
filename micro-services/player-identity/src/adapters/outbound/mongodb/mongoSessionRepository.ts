import type { Collection, Db } from 'mongodb'
import { type AccountId, accountIdFrom } from '../../../domain/account/account.ts'
import type { Session } from '../../../domain/session/session.ts'
import type { SessionRepository } from '../../../domain/session/sessionRepository.ts'
import { type SessionTokenHash, sessionTokenHashFrom } from '../../../domain/session/sessionToken.ts'
import { instantAt } from '../../../domain/shared/time.ts'
import { SESSIONS, type SessionDocument } from './identityCollections.ts'

export class MongoSessionRepository implements SessionRepository {
    readonly #sessions: Collection<SessionDocument>

    constructor(database: Db) {
        this.#sessions = database.collection<SessionDocument>(SESSIONS)
    }

    async saveSession(session: Session): Promise<void> {
        await this.#sessions.insertOne({ _id: session.tokenHash, accountId: session.accountId, expiresAt: new Date(session.expiresAt) })
    }

    async findSessionByTokenHash(tokenHash: SessionTokenHash): Promise<Session | undefined> {
        const document = await this.#sessions.findOne({ _id: tokenHash })
        if (document === null) return undefined
        return {
            tokenHash: sessionTokenHashFrom(document._id),
            accountId: accountIdFrom(document.accountId),
            expiresAt: instantAt(document.expiresAt.getTime()),
        }
    }

    async deleteSession(tokenHash: SessionTokenHash): Promise<void> {
        await this.#sessions.deleteOne({ _id: tokenHash })
    }

    async deleteSessionsOfAccount(accountId: AccountId): Promise<void> {
        await this.#sessions.deleteMany({ accountId })
    }
}
