import { kebabCaseNamed } from '../caseConversion.ts'

/** The rules a field can break, named as the `ValidationRule` values of the contract. A test keeps them equal. */
export const fieldRules = kebabCaseNamed(
    'required',
    'emailInvalid',
    'usernameTooShort',
    'usernameTooLong',
    'usernameCharacters',
    'passwordTooShort',
    'passwordTooLong',
    'codeLength',
    'codeDigitsOnly',
)

/** One rule of the contract: a value of `fieldRules`. */
export type FieldRule = (typeof fieldRules)[keyof typeof fieldRules]
