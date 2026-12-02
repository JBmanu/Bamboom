import { describe, expectTypeOf, it } from 'vitest'
import type { components } from '../../../src/player-identity/api/contract/identityApiContract.ts'
import type { Failure } from '../../../src/player-identity/errors/failures.ts'

type ContractErrorCode = components['schemas']['ErrorCode']
type CatalogCode = Failure['code']
type ClientOnlyCode = 'network-unreachable' | 'request-timeout' | 'unexpected-response'

describe('the failure catalog against the identity contract', () => {
    it('given the catalog without the client-only failures, when it is compared with the contract, then both have the same codes', () => {
        expectTypeOf<Exclude<CatalogCode, ClientOnlyCode>>().toEqualTypeOf<ContractErrorCode>()
    })

    it('given the client-only failures, when they are looked up, then they are in the catalog and never in the contract', () => {
        expectTypeOf<ClientOnlyCode>().toExtend<CatalogCode>()
        expectTypeOf<Extract<ClientOnlyCode, ContractErrorCode>>().toBeNever()
    })
})
