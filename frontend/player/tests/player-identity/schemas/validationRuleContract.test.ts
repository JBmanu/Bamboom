import { describe, expectTypeOf, it } from 'vitest'
import type { components } from '../../../src/player-identity/api/contract/identityApiContract.ts'
import type { validationMessageKeys } from '../../../src/player-identity/schemas/validationMessageKeys.ts'

type ContractRule = components['schemas']['ValidationRule']
type MessageName = keyof typeof validationMessageKeys
type CamelCase<Kebab extends string> = Kebab extends `${infer Head}-${infer Tail}` ? `${Head}${Capitalize<CamelCase<Tail>>}` : Kebab

describe('the validation messages against the identity contract', () => {
    it('given the rules of the contract, when they are written in camel case, then they are exactly the names of the validation messages', () => {
        expectTypeOf<CamelCase<ContractRule>>().toEqualTypeOf<MessageName>()
    })
})
