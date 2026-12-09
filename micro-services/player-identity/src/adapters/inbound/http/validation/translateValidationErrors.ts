import type { ContractViolation, InvalidFields } from './invalidFields.ts'

type FieldViolation = InvalidFields[string]

/** Only the first broken check of a field is reported, in this order. */
const CHECK_ORDER = ['required', 'minLength', 'maxLength', 'format', 'pattern'] as const
type RulesOfField = Partial<Record<(typeof CHECK_ORDER)[number], FieldViolation>>

/** What each failed check means for each field. A test keeps the limits equal to the contract.. */
const RULES_BY_FIELD = {
    email: {
        format: { rule: 'email-invalid' },
        maxLength: { rule: 'email-invalid' },
    },
    username: {
        minLength: { rule: 'username-too-short', limits: { minimum: 3 } },
        maxLength: { rule: 'username-too-long', limits: { maximum: 20 } },
        pattern: { rule: 'username-characters' },
    },
    password: {
        minLength: { rule: 'password-too-short', limits: { minimum: 8 } },
        maxLength: { rule: 'password-too-long', limits: { maximum: 128 } },
    },
    code: {
        minLength: { rule: 'code-length', limits: { length: 6 } },
        maxLength: { rule: 'code-length', limits: { length: 6 } },
        pattern: { rule: 'code-digits-only' },
    },
} as const satisfies Record<string, RulesOfField>

const isPlainObject = (body: unknown): body is Record<string, unknown> => typeof body === 'object' && body !== null && !Array.isArray(body)

/** `/body/username` gives `username`; any other path, `undefined`. */
const fieldOf = (path: string) => path.match(/^\/body\/([^/]+)$/)?.[1]

/** Own keys only, never in: constructor is not a field. */
const isFieldWithRules = (field: string | undefined): field is keyof typeof RULES_BY_FIELD => field !== undefined && Object.hasOwn(RULES_BY_FIELD, field)

/** An empty or missing value is always `required`, whatever the validator reports; otherwise `minLength.openapi.validation` gives `minLength`. */
function brokenCheckOf(errorCode: string | undefined, value: unknown) {
    if (typeof value !== 'string' || value === '') return 'required'
    return errorCode?.split('.')[0]
}

/** What `check` means for a field, or `undefined` when the field has no rule for it. */
function violationOf(rulesOfField: Readonly<Record<string, FieldViolation | undefined>>, check: string | undefined) {
    return check !== undefined && Object.hasOwn(rulesOfField, check) ? rulesOfField[check] : undefined
}

/** Widened to `string`: the validator can report checks the order does not list. */
const rankOf = (check: string) => (CHECK_ORDER as readonly string[]).indexOf(check)

/** The first rule each field broke, as the fields of invalid-input; undefined means malformed-request. */
export function translateValidationErrors(violations: readonly ContractViolation[], body: unknown): InvalidFields | undefined {
    if (!isPlainObject(body)) return undefined
    const firstBroken = new Map<string, { check: string; violation: FieldViolation }>()
    for (const { path, errorCode } of violations) {
        const field = fieldOf(path)
        if (!isFieldWithRules(field)) return undefined
        const check = brokenCheckOf(errorCode, body[field])
        const violation = violationOf({ required: { rule: 'required' }, ...RULES_BY_FIELD[field] }, check)
        if (check === undefined || violation === undefined) return undefined
        const reported = firstBroken.get(field)
        if (reported === undefined || rankOf(check) < rankOf(reported.check)) firstBroken.set(field, { check, violation })
    }
    if (firstBroken.size === 0) return undefined
    return Object.fromEntries([...firstBroken].map(([field, { violation }]) => [field, violation]))
}
