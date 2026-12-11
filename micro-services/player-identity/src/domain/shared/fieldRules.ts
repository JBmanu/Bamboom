/** The rules a field can break, named as the `ValidationRule` values of the contract. A test keeps them equal. */
export const fieldRules = {
    required: 'required',
    emailInvalid: 'email-invalid',
    usernameTooShort: 'username-too-short',
    usernameTooLong: 'username-too-long',
    usernameCharacters: 'username-characters',
    passwordTooShort: 'password-too-short',
    passwordTooLong: 'password-too-long',
    codeLength: 'code-length',
    codeDigitsOnly: 'code-digits-only',
} as const

/** One rule of the contract: a value of `fieldRules`. */
export type FieldRule = (typeof fieldRules)[keyof typeof fieldRules]
