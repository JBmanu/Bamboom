import { describe, expect, it } from 'vitest'
import { type FailureName, failures } from '../../../src/domain/shared/failures.ts'

const failureNames = Object.keys(failures) as FailureName[]
const toKebabCase = (camelCaseName: string) => camelCaseName.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)

describe('failures', () => {
    it.each(failureNames)('given %s, when its code is read, then it is the name written in kebab-case', (name) => {
        expect(failures[name].code).toBe(toKebabCase(name))
    })
})
