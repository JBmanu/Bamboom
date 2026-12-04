/** The account that exists before the test starts: the person most tests sign in as. */
export const ADA = { username: 'ada', email: 'ada@example.com', password: 'correct-horse-9' }
export const ADA_PLAYER = { username: ADA.username, email: ADA.email }
export const ADA_CREDENTIALS = { email: ADA.email, password: ADA.password }

/** The email Google hands back for a person with no account yet, and the nickname they then choose. */
export const ADA_FROM_GOOGLE = { username: 'ada_g', email: 'ada.google@example.com' }
export const GOOGLE_PROFILE = { username: ADA_FROM_GOOGLE.username }

/** A second person, free to register: her nickname and email are not taken. */
export const GRACE = { username: 'grace', email: 'grace@example.com', password: 'another-horse-7' }
export const GRACE_PLAYER = { username: GRACE.username, email: GRACE.email }
export const GRACE_CREDENTIALS = { email: GRACE.email, password: GRACE.password }

/** An email no account uses. */
export const UNKNOWN_EMAIL = 'nobody@example.com'

/** A password that is not Ada's. */
export const WRONG_PASSWORD = 'not-the-password'
export const ADA_WRONG_PASSWORD_CREDENTIALS = { email: ADA.email, password: WRONG_PASSWORD }

/** A password on the list of common ones: the service refuses it. */
export const COMMON_PASSWORD = 'password'
/** The password chosen at the end of a reset, and a second one for a reset done twice. */
export const NEW_PASSWORD = 'brand-new-horse-1'
export const OTHER_NEW_PASSWORD = 'yet-another-horse-2'

/** The code the fake sends for a reset, and one it never sends. */
export const RESET_CODE = '123456'
export const WRONG_RESET_CODE = '000000'
