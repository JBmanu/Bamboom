import { describe, expect, it } from 'vitest'
import { fieldRules } from '../../../../src/domain/shared/validation/fieldRules.ts'
import { type ContractNode, contractDocument } from '../../../support/contractValues.ts'

const contractSchemas = (contractDocument.components as ContractNode).schemas as Record<string, ContractNode>
const contractRules = (contractSchemas.ValidationRule.oneOf as ContractNode[]).map((rule) => rule.const)

describe('the field rules of the domain and the contract', () => {
    it('given the ValidationRule schema of the contract, then the domain has exactly the same rules', () => {
        expect(Object.values(fieldRules).toSorted()).toEqual(contractRules.toSorted())
    })
})
