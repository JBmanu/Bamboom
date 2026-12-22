import { describe, expect, it } from 'vitest'
import { fieldLimits } from '../../../src/domain/account/fieldLimits.ts'
import { type ContractNode, contractDocument } from '../../support/contractValues.ts'

const contractSchemas = (contractDocument.components as ContractNode).schemas as Record<string, ContractNode>

describe('the field limits of the domain and the contract', () => {
    it('given the Email schema of the contract, then the domain allows the same longest email', () => {
        expect(fieldLimits.email.maximumLength).toBe(contractSchemas.Email.maxLength)
    })

    it('given the Username schema of the contract, then the domain has the same lengths and characters', () => {
        expect(fieldLimits.username.minimumLength).toBe(contractSchemas.Username.minLength)
        expect(fieldLimits.username.maximumLength).toBe(contractSchemas.Username.maxLength)
        expect(fieldLimits.username.allowedCharacters.source).toBe(contractSchemas.Username.pattern)
    })

    it('given the NewPassword schema of the contract, then the domain has the same lengths', () => {
        expect(fieldLimits.newPassword.minimumLength).toBe(contractSchemas.NewPassword.minLength)
        expect(fieldLimits.newPassword.maximumLength).toBe(contractSchemas.NewPassword.maxLength)
    })
})
