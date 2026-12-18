import type { Collection, Db } from 'mongodb'
import type { AttemptRule, AttemptWindow } from '../../../domain/attempt-limits/attemptWindow.ts'
import type { AttemptWindowRepository } from '../../../domain/attempt-limits/attemptWindowRepository.ts'
import { addDuration, type Instant, instantAt } from '../../../domain/shared/time.ts'
import { convertFoundDocument } from './convertFoundDocument.ts'
import { ATTEMPT_WINDOWS, type AttemptWindowDocument } from './identityCollections.ts'

function toAttemptWindow(document: AttemptWindowDocument): AttemptWindow {
    return { attempts: document.attempts, endsAt: instantAt(document.endsAt.getTime()) }
}

/**
 * Counts with one atomic update instead of reading and writing: between a read and a write another request could count too.
 * The update repeats the rule of `countAttempt`, and the shared repository suite checks that the two agree.
 */
export class MongoAttemptWindowRepository implements AttemptWindowRepository {
    readonly #windows: Collection<AttemptWindowDocument>

    constructor(database: Db) {
        this.#windows = database.collection<AttemptWindowDocument>(ATTEMPT_WINDOWS)
    }

    async countAttempt(key: string, now: Instant, rule: AttemptRule): Promise<AttemptWindow> {
        const isStillOpen = { $gt: ['$endsAt', new Date(now)] }
        const counted = await this.#windows.findOneAndUpdate(
            { _id: key },
            [
                {
                    $set: {
                        attempts: { $cond: [isStillOpen, { $add: ['$attempts', 1] }, 1] },
                        endsAt: { $cond: [isStillOpen, '$endsAt', new Date(addDuration(now, rule.windowLength))] },
                    },
                },
            ],
            { upsert: true, returnDocument: 'after' },
        )
        if (counted === null) throw new Error(`the count of ${key} was not returned, although the update creates it`)
        return toAttemptWindow(counted)
    }

    async findAttemptWindow(key: string): Promise<AttemptWindow | undefined> {
        return convertFoundDocument(await this.#windows.findOne({ _id: key }), toAttemptWindow)
    }

    async clearAttemptWindow(key: string): Promise<void> {
        await this.#windows.deleteOne({ _id: key })
    }
}
