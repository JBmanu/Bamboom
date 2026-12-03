import { convertKebabToCamelCase } from '@bamboom/common'
import type { TranslatableMessage, ValidationFailure } from '../../errors/validationFailure.ts'
import { validationMessageKeys } from '../../schemas/validationMessageKeys.ts'

type MessageName = keyof typeof validationMessageKeys

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Own keys only, never `in`: a rule named `constructor` must not find the prototype of the object. */
const isMessageName = (name: string): name is MessageName => Object.hasOwn(validationMessageKeys, name)

function translateLimits(limits: unknown): TranslatableMessage['values'] | undefined {
    if (limits === undefined) return {}
    if (!isPlainObject(limits) || !Object.values(limits).every(Number.isInteger)) return undefined
    return limits as Record<string, number>
}

function translateViolation(violation: unknown): TranslatableMessage | undefined {
    if (!isPlainObject(violation) || typeof violation.rule !== 'string') return undefined
    const messageName = convertKebabToCamelCase(violation.rule)
    const values = translateLimits(violation.limits)
    if (!isMessageName(messageName) || values === undefined) return undefined
    return { key: validationMessageKeys[messageName], values }
}

/**
 * Turns the `fields` of an `invalid-input` answer into the ValidationFailure the forms already show.
 * Anything the contract does not allow gives `undefined`, so the caller answers `unexpectedResponse`
 * instead of showing half a message.
 */
export function translateInvalidInput<Field extends string>(
    invalidFields: unknown,
    formFields: readonly Field[]
): ValidationFailure<Field> | undefined {
    if (!isPlainObject(invalidFields)) return undefined
    const violations = Object.entries(invalidFields)
    if (violations.length === 0) return undefined

    const isFormField = (field: string): field is Field => (formFields as readonly string[]).includes(field)
    const fieldMessages: Partial<Record<Field, TranslatableMessage>> = {}
    for (const [field, violation] of violations) {
        const message = translateViolation(violation)
        if (!isFormField(field) || message === undefined) return undefined
        fieldMessages[field] = message
    }
    return { kind: 'validation', fieldMessages }
}
