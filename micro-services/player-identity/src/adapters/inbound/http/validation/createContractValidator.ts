import { fileURLToPath } from 'node:url'
import { middleware } from 'express-openapi-validator'

/** Read at runtime: the image copies `contract/` next to `dist/`, at the same distance as from `src/`. */
export const PUBLIC_CONTRACT_FILE = fileURLToPath(new URL('../../../../../contract/openapi.yaml', import.meta.url))
/** What only the other services may ask, on the internal port. */
export const INTERNAL_CONTRACT_FILE = fileURLToPath(new URL('../../../../../contract/internal-openapi.yaml', import.meta.url))

/**
 * Checks every request against the contract and, when `checksResponses` (in the tests), every response too.
 * Routes the contract does not describe are left to the 404 of the app.
 */
export function createContractValidator({ contractFile, checksResponses }: Readonly<{ contractFile: string; checksResponses: boolean }>) {
    return middleware({
        apiSpec: contractFile,
        validateRequests: { allErrors: true, allowUnknownQueryParameters: true },
        validateResponses: checksResponses,
        ignoreUndocumented: true,
    })
}
