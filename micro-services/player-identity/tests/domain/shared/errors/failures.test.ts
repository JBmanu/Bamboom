import { describe, expect, it } from 'vitest'
import { type FailureName, failures, type InternalFailureName, internalFailures } from '../../../../src/domain/shared/errors/failures.ts'

const failureNames = Object.keys(failures) as FailureName[]
const internalFailureNames = Object.keys(internalFailures) as InternalFailureName[]
const toKebabCase = (camelCaseName: string) => camelCaseName.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)

describe('failures', () => {
    it.each(failureNames)('given %s, when its code is read, then it is the name written in kebab-case', (name) => {
        expect(failures[name].code).toBe(toKebabCase(name))
    })

    it.each(internalFailureNames)('given the internal failure %s, when its code is read, then it is the name written in kebab-case', (name) => {
        expect(internalFailures[name].code).toBe(toKebabCase(name))
    })
})
