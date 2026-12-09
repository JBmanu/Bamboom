import { fileURLToPath } from 'node:url'
import { middleware } from 'express-openapi-validator'

/** Read at runtime: the image copies `contract/` next to `dist/`, at the same distance as from `src/`. */
const CONTRACT_FILE = fileURLToPath(new URL('../../../../../contract/openapi.yaml', import.meta.url))

/**
 * Checks every request against the contract and, when `checksResponses` (in the tests), every response too.
 * Routes the contract does not describe are left to the 404 of the app.
 */
export function createContractValidator({ checksResponses }: Readonly<{ checksResponses: boolean }>) {
    return middleware({
        apiSpec: CONTRACT_FILE,
        validateRequests: { allErrors: true, allowUnknownQueryParameters: true },
        validateResponses: checksResponses,
        ignoreUndocumented: true,
    })
}
