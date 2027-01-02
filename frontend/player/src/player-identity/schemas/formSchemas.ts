import * as z from 'zod/mini'
import { validationMessageKeys as messageKeys } from './validationMessageKeys'

const EMAIL_MAX_LENGTH = 254
const USERNAME_MIN_LENGTH = 3
const USERNAME_MAX_LENGTH = 20
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128
export const RESET_CODE_LENGTH = 6

/** Not `minLength(1)`: "required" has no number to show. */
const isNotEmpty = (text: string) => text.length > 0

/** Missing, non-text and empty all answer "required", checked first because the form shows the first message. */
const requiredText = z.string({ error: messageKeys.required }).check(z.refine(isNotEmpty, { error: messageKeys.required }))
const requiredTrimmedText = z.string({ error: messageKeys.required }).check(z.trim(), z.refine(isNotEmpty, { error: messageKeys.required }))

const emailSchema = z.pipe(
    requiredTrimmedText.check(z.maxLength(EMAIL_MAX_LENGTH, { error: messageKeys.emailInvalid })),
    z.email({ error: messageKeys.emailInvalid })
)

const usernameSchema = requiredTrimmedText.check(
    z.minLength(USERNAME_MIN_LENGTH, { error: messageKeys.usernameTooShort }),
    z.maxLength(USERNAME_MAX_LENGTH, { error: messageKeys.usernameTooLong }),
    z.regex(/^[A-Za-z0-9_]+$/, { error: messageKeys.usernameCharacters })
)

/** The password being chosen: it must follow the rules. Not trimmed, spaces are part of a password. */
const newPasswordSchema = requiredText.check(
    z.minLength(PASSWORD_MIN_LENGTH, { error: messageKeys.passwordTooShort }),
    z.maxLength(PASSWORD_MAX_LENGTH, { error: messageKeys.passwordTooLong })
)

const resetCodeSchema = z.pipe(
    requiredTrimmedText,
    z
        .string({ error: messageKeys.required })
        .check(z.trim(), z.length(RESET_CODE_LENGTH, { error: messageKeys.codeLength }), z.regex(/^\d+$/, { error: messageKeys.codeDigitsOnly }))
)

/** The values each form hands over once it is valid (trimmed where the schema trims): `FormValues['logIn']`. */
export type FormValues = { [Form in keyof typeof formSchemas]: z.output<(typeof formSchemas)[Form]> }

/** One schema for each form of the module, named after what the person is doing. */
export const formSchemas = {
    // Login checks presence only: new rules must not lock anyone out.
    logIn: z.object({ email: emailSchema, password: requiredText }),
    register: z.object({ username: usernameSchema, email: emailSchema, password: newPasswordSchema }),
    codeRequest: z.object({ email: emailSchema }),
    codeConfirmation: z.object({ code: resetCodeSchema }),
    /** The last step of the reset: the new password, with the same rules as in the registration. */
    passwordReset: z.object({ password: newPasswordSchema }),
    /** Google gives no username: the person chooses it, with the same rules as in the registration. */
    googleProfile: z.object({ username: usernameSchema })
}
