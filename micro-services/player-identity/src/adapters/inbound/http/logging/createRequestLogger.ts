import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'

/** Cookies carry sessions and reset proofs: they never reach the logs. Bodies, with their passwords, are never logged. */
const SECRET_HEADERS = ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]']

/** One log line per request, written by `logger`; handlers add their own lines through `request.log`. */
export function createRequestLogger(logger: Logger) {
    return pinoHttp({ logger, redact: { paths: SECRET_HEADERS, censor: '[secret]' } })
}
