import type { components } from '../contract/identityApiContract.ts'

/** What the translation needs from a validator error: where it is (`/body/username`) and which check failed (`minLength…`). */
export type ContractViolation = Readonly<{ path: string; errorCode?: string }>

/** The `fields` of an `invalid-input` answer: for each invalid field, the first rule it broke. */
export type InvalidFields = Readonly<Record<string, components['schemas']['FieldViolation']>>
