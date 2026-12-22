import { EMAIL_SHAPE, USERNAME_SHAPE } from '../shared/validation/textShapes.ts'

/** The rules of the fields of an account, written once for the value objects. A test keeps them equal to the contract. */
export const fieldLimits = {
    email: { maximumLength: 254, emailShape: EMAIL_SHAPE },
    username: { minimumLength: 3, maximumLength: 20, allowedCharacters: USERNAME_SHAPE },
    newPassword: { minimumLength: 8, maximumLength: 128 },
} as const
