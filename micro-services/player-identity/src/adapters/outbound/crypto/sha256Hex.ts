import { createHash } from 'node:crypto'

/** The SHA-256 of a text in hexadecimal: the hash of the random tokens, which hold nothing to guess. */
export function sha256HexOf(text: string): string {
    return createHash('sha256').update(text).digest('hex')
}
