import type { Player } from '../services/authService.ts'
import { readBodyField } from './readBodyField.ts'

/** The player carried by a body of the contract, with only what the screens use; `undefined` when the body is not one. */
export function readPlayer(body: unknown): Player | undefined {
    const username = readBodyField(body, 'username')
    const email = readBodyField(body, 'email')
    return typeof username === 'string' && typeof email === 'string' ? { username, email } : undefined
}
