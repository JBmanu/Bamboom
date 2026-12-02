const SECONDS_PER_MINUTE = 60

/** A wait as minutes and seconds, "m:ss": 0:05, 1:00, 15:00. */
export function formatWaitingTime(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE)
    const seconds = totalSeconds % SECONDS_PER_MINUTE
    return `${minutes}:${String(seconds).padStart(2, '0')}`
}
