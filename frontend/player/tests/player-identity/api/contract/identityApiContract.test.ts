import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { IDENTITY_CONTRACT_FILE, REPOSITORY_ROOT } from '../../../utils/identityContractFile.ts'

const GENERATED_TYPES_PATH = join(REPOSITORY_ROOT, 'frontend/player/src/player-identity/api/contract/identityApiContract.ts')
const GENERATOR_PATH = join(dirname(createRequire(import.meta.url).resolve('openapi-typescript/package.json')), 'bin/cli.js')

describe('the generated types of the identity contract', () => {
    it('given the contract of the service, when its types are generated again, then they match the committed ones', () => {
        const regeneratedTypes = execFileSync(process.execPath, [GENERATOR_PATH, IDENTITY_CONTRACT_FILE], { encoding: 'utf8' })

        expect(readFileSync(GENERATED_TYPES_PATH, 'utf8'), 'the contract changed: run `npm run contract:types -w player`').toBe(regeneratedTypes)
    })
})
