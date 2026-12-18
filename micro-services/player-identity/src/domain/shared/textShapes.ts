/** The shapes a text must have, kept in one place to find the ones that exist. Lengths stay in `fieldLimits`. */
export const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const USERNAME_SHAPE = /^[A-Za-z0-9_]+$/

/** 32 bytes in base64url without padding are exactly 43 characters. */
export const RANDOM_TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

/** The six ASCII digits of the mail: the digits of other scripts look alike but are other characters. */
export const RESET_CODE_SHAPE = /^[0-9]{6}$/
