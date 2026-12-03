const WHOLE_SECONDS = /^\d+$/

/**
 * The moment a wait sent by the server ends, counted from when its answer arrived, in milliseconds since 1970.
 * The server sends seconds, not a moment: the two clocks never have to agree.
 * Gives `undefined` for anything but a whole number of seconds from 1, the only form the contract allows.
 */
export function computeWaitEnd(waitInSeconds: string | number | null, receivedAt: number): number | undefined {
    const seconds = typeof waitInSeconds === 'string' && WHOLE_SECONDS.test(waitInSeconds) ? Number(waitInSeconds) : waitInSeconds
    if (typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 1) return undefined
    return receivedAt + seconds * 1000
}
