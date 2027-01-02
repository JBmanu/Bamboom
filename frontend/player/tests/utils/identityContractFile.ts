import { join, resolve } from 'node:path'

/** The root of the monorepo, seen from the tests of the player. */
export const REPOSITORY_ROOT = resolve(import.meta.dirname, '../../../..')

/** The contract of player-identity: the generated types and the rules of the forms follow it. */
export const IDENTITY_CONTRACT_FILE = join(REPOSITORY_ROOT, 'micro-services/player-identity/contract/openapi.yaml')
