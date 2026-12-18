import { describe, expectTypeOf, it } from 'vitest'
import type { components } from '../../../../../src/adapters/inbound/http/contract/identityApiContract.ts'
import type { Failure, InternalFailure } from '../../../../../src/domain/shared/errors/failures.ts'

type ContractErrorCode = components['schemas']['ErrorCode']
type DomainCode = Failure['code']
type AdapterOnlyCode = 'session-expired' | 'server-failure' | 'invalid-input' | 'cross-site-request' | 'malformed-request' | 'unsupported-media-type' | 'request-too-large'

describe('the domain failures against the identity contract', () => {
    it('given the contract without the adapter-only codes, when it is compared with the domain failures, then both have the same codes', () => {
        expectTypeOf<Exclude<ContractErrorCode, AdapterOnlyCode>>().toEqualTypeOf<DomainCode>()
    })

    it('given the adapter-only codes, when they are looked up, then they are in the contract and never in the domain', () => {
        expectTypeOf<AdapterOnlyCode>().toExtend<ContractErrorCode>()
        expectTypeOf<Extract<AdapterOnlyCode, DomainCode>>().toBeNever()
    })

    it('given the internal failures, when they are looked up, then none of them is a code of the contract', () => {
        expectTypeOf<Extract<InternalFailure['code'], ContractErrorCode>>().toBeNever()
    })
})
