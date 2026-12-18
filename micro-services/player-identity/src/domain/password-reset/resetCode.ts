import type { Branded } from '../shared/branded.ts'
import { type InternalFailure, internalFailures } from '../shared/errors/failures.ts'
import { fail, type Result, succeed } from '../shared/errors/result.ts'
import { RESET_CODE_SHAPE } from '../shared/validation/textShapes.ts'

/** The six digits sent by mail. Never stored: only its signature is. */
export type ResetCode = Branded<string, 'ResetCode'>
/** The HMAC of a code with the secret of the service: a stolen database does not give the codes. */
export type ResetCodeHash = Branded<string, 'ResetCodeHash'>
/** Not a code of the contract: the contract already refuses a code of another shape, so this is a bug if it happens. */
export type MalformedResetCode = InternalFailure<'malformedResetCode'>

/** Only six digits become a ResetCode. */
export function readResetCode(rawCode: string): Result<ResetCode, MalformedResetCode> {
    if (!RESET_CODE_SHAPE.test(rawCode)) return fail(internalFailures.malformedResetCode)
    return succeed(rawCode as ResetCode)
}

/** Trusted: only the code signer and the database give code hashes. */
export function resetCodeHashFrom(encodedHash: string): ResetCodeHash {
    return encodedHash as ResetCodeHash
}
