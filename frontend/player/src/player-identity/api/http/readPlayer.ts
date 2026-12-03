import type { Player } from '../services/authService.ts'

/** The player carried by a body of the contract, with only what the screens use; `undefined` when the body is not one. */
export function readPlayer(body: unknown): Player | undefined {
    if (typeof body !== 'object' || body === null) return undefined
    const { username, email } = body as Record<string, unknown>
    return typeof username === 'string' && typeof email === 'string' ? { username, email } : undefined
}
