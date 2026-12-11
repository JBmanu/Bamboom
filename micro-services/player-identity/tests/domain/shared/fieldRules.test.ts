import { describe, expect, it } from 'vitest'
import { fieldRules } from '../../../src/domain/shared/fieldRules.ts'
import { type ContractNode, contractDocument } from '../../support/contractValues.ts'

const contractSchemas = (contractDocument.components as ContractNode).schemas as Record<string, ContractNode>
const contractRules = (contractSchemas.ValidationRule.oneOf as ContractNode[]).map((rule) => rule.const)
const toKebabCase = (name: string) => name.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)

describe('the field rules of the domain and the contract', () => {
    it('given the ValidationRule schema of the contract, then the domain has exactly the same rules', () => {
        expect(Object.values(fieldRules).toSorted()).toEqual(contractRules.toSorted())
    })

    it.each(Object.entries(fieldRules))('given the rule named %s, then its value is its name in kebab-case', (name, rule) => {
        expect(rule).toBe(toKebabCase(name))
    })
})
