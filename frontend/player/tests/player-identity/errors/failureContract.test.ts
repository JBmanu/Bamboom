import { describe, expectTypeOf, it } from 'vitest'
import type { components } from '../../../src/player-identity/api/contract/identityApiContract.ts'
import type { Failure } from '../../../src/player-identity/errors/failures.ts'

type ContractErrorCode = components['schemas']['ErrorCode']
type CatalogCode = Failure['code']
type ClientOnlyCode = 'network-unreachable' | 'request-timeout' | 'unexpected-response'
type OutsideCatalogCode = 'invalid-input' | 'cross-site-request' | 'malformed-request' | 'unsupported-media-type' | 'request-too-large'

describe('the failure catalog against the identity contract', () => {
    it('given the catalog without the client-only failures, when it is compared with the contract without the codes kept outside it, then both have the same codes', () => {
        expectTypeOf<Exclude<CatalogCode, ClientOnlyCode>>().toEqualTypeOf<Exclude<ContractErrorCode, OutsideCatalogCode>>()
    })

    it('given the client-only failures, when they are looked up, then they are in the catalog and never in the contract', () => {
        expectTypeOf<ClientOnlyCode>().toExtend<CatalogCode>()
        expectTypeOf<Extract<ClientOnlyCode, ContractErrorCode>>().toBeNever()
    })

    it('given the codes kept outside the catalog, when they are looked up, then they are in the contract and never in the catalog', () => {
        expectTypeOf<OutsideCatalogCode>().toExtend<ContractErrorCode>()
        expectTypeOf<Extract<OutsideCatalogCode, CatalogCode>>().toBeNever()
    })
})
