import type { Collection, Db } from 'mongodb'
import { type AccountId, accountIdFrom } from '../../../domain/account/account.ts'
import type { Session } from '../../../domain/session/session.ts'
import type { SessionRepository } from '../../../domain/session/sessionRepository.ts'
import { type SessionTokenHash, sessionTokenHashFrom } from '../../../domain/session/sessionToken.ts'
import { instantAt } from '../../../domain/shared/time.ts'
import { convertFoundDocument } from './convertFoundDocument.ts'
import { SESSIONS, type SessionDocument } from './identityCollections.ts'

function toSession(document: SessionDocument): Session {
    return {
        tokenHash: sessionTokenHashFrom(document._id),
        accountId: accountIdFrom(document.accountId),
        expiresAt: instantAt(document.expiresAt.getTime()),
    }
}

export class MongoSessionRepository implements SessionRepository {
    readonly #sessions: Collection<SessionDocument>

    constructor(database: Db) {
        this.#sessions = database.collection<SessionDocument>(SESSIONS)
    }

    async saveSession(session: Session): Promise<void> {
        await this.#sessions.insertOne({ _id: session.tokenHash, accountId: session.accountId, expiresAt: new Date(session.expiresAt) })
    }

    async findSessionByTokenHash(tokenHash: SessionTokenHash): Promise<Session | undefined> {
        return convertFoundDocument(await this.#sessions.findOne({ _id: tokenHash }), toSession)
    }

    async deleteSession(tokenHash: SessionTokenHash): Promise<void> {
        await this.#sessions.deleteOne({ _id: tokenHash })
    }

    async deleteSessionsOfAccount(accountId: AccountId): Promise<void> {
        await this.#sessions.deleteMany({ accountId })
    }
}
