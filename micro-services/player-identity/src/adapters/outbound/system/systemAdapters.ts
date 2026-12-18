import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import type { Clock, IdentifierGenerator, SecretGenerator } from '../../../application/ports/outbound/technicalPorts.ts'
import { accountIdFrom } from '../../../domain/account/account.ts'
import { readResetCode } from '../../../domain/password-reset/resetCode.ts'
import { readResetToken } from '../../../domain/password-reset/resetToken.ts'
import { readSessionToken } from '../../../domain/session/sessionToken.ts'
import { instantAt } from '../../../domain/shared/time.ts'

export const systemClock: Clock = { now: () => instantAt(Date.now()) }

/** 256 bits: far beyond what anyone can guess, as OWASP asks for session identifiers (at least 64). */
const RANDOM_TOKEN_BYTES = 32
/** Six digits: 000000 to 999999, all equally likely. */
const RESET_CODE_VALUES = 1_000_000
const RESET_CODE_DIGITS = 6

/** The value of a reading that cannot fail with what the generator gives: a failure is a bug, so it is thrown. */
function generatedValueOf<Value>(reading: { ok: true; value: Value } | { ok: false }, valueName: string): Value {
    if (!reading.ok) throw new Error(`the generator made a ${valueName} of the wrong shape`)
    return reading.value
}

const randomTokenText = () => randomBytes(RANDOM_TOKEN_BYTES).toString('base64url')

export const randomSecretGenerator: SecretGenerator = {
    generateSessionToken: () => generatedValueOf(readSessionToken(randomTokenText()), 'session token'),
    generateResetToken: () => generatedValueOf(readResetToken(randomTokenText()), 'reset token'),
    generateResetCode: () => generatedValueOf(readResetCode(String(randomInt(RESET_CODE_VALUES)).padStart(RESET_CODE_DIGITS, '0')), 'reset code'),
}

export const randomIdentifierGenerator: IdentifierGenerator = { generateAccountId: () => accountIdFrom(randomUUID()) }
