import type { Collection, Db } from 'mongodb'
import { accountIdFrom } from '../../../domain/account/account.ts'
import { createEmailAddress, type EmailAddress } from '../../../domain/account/emailAddress.ts'
import { type PasswordReset, passwordResetPhases } from '../../../domain/password-reset/passwordReset.ts'
import type { PasswordResetRepository } from '../../../domain/password-reset/passwordResetRepository.ts'
import { resetCodeHashFrom } from '../../../domain/password-reset/resetCode.ts'
import { type ResetTokenHash, resetTokenHashFrom } from '../../../domain/password-reset/resetToken.ts'
import { instantAt } from '../../../domain/shared/time.ts'
import { PASSWORD_RESETS, type PasswordResetDocument } from './identityCollections.ts'

function toDocument(reset: PasswordReset): PasswordResetDocument {
    const common = { _id: reset.email, tokenHash: reset.tokenHash, requestedAt: new Date(reset.requestedAt), keptUntil: new Date(reset.keptUntil) }
    if (reset.phase === passwordResetPhases.confirmed) {
        return { ...common, phase: reset.phase, accountId: reset.accountId, proofExpiresAt: new Date(reset.proofExpiresAt) }
    }
    const requested = { ...common, phase: reset.phase, codeHash: reset.codeHash, codeExpiresAt: new Date(reset.codeExpiresAt), wrongCodeCount: reset.wrongCodeCount }
    return reset.accountId === undefined ? requested : { ...requested, accountId: reset.accountId }
}

/** The email is checked again: a document that breaks the rules is a fault of the data, not an answer. */
function toPasswordReset(document: PasswordResetDocument): PasswordReset {
    const email = createEmailAddress(document._id)
    if (!email.ok) throw new Error('a stored password reset has an email that breaks the rules')
    const common = {
        email: email.value,
        tokenHash: resetTokenHashFrom(document.tokenHash),
        requestedAt: instantAt(document.requestedAt.getTime()),
        keptUntil: instantAt(document.keptUntil.getTime()),
    }
    if (document.phase === passwordResetPhases.confirmed) {
        return { ...common, phase: document.phase, accountId: accountIdFrom(document.accountId), proofExpiresAt: instantAt(document.proofExpiresAt.getTime()) }
    }
    return {
        ...common,
        phase: document.phase,
        accountId: document.accountId === undefined ? undefined : accountIdFrom(document.accountId),
        codeHash: resetCodeHashFrom(document.codeHash),
        codeExpiresAt: instantAt(document.codeExpiresAt.getTime()),
        wrongCodeCount: document.wrongCodeCount,
    }
}

/** A class: it keeps the collection and offers several operations on it. */
export class MongoPasswordResetRepository implements PasswordResetRepository {
    readonly #resets: Collection<PasswordResetDocument>

    constructor(database: Db) {
        this.#resets = database.collection<PasswordResetDocument>(PASSWORD_RESETS)
    }

    async savePasswordReset(reset: PasswordReset): Promise<void> {
        await this.#resets.replaceOne({ _id: reset.email }, toDocument(reset), { upsert: true })
    }

    async findPasswordResetByEmail(email: EmailAddress): Promise<PasswordReset | undefined> {
        const document = await this.#resets.findOne({ _id: email })
        return document === null ? undefined : toPasswordReset(document)
    }

    async findPasswordResetByTokenHash(tokenHash: ResetTokenHash): Promise<PasswordReset | undefined> {
        const document = await this.#resets.findOne({ tokenHash })
        return document === null ? undefined : toPasswordReset(document)
    }

    async deletePasswordReset(email: EmailAddress): Promise<void> {
        await this.#resets.deleteOne({ _id: email })
    }
}
