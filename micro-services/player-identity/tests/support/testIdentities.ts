/** The origin the test app accepts changes from, and one it must refuse. */
export const TEST_PUBLIC_ORIGIN = 'https://bamboom.test'
export const OTHER_SITE_ORIGIN = 'https://elsewhere.test'

/** Ada, the player of most tests, with what she types: a registration that breaks no rule of the contract. */
export const ADA = { username: 'Ada_99', email: 'ada@example.com', password: 'correct horse' } as const

/** What the service shows of Ada once she is signed in: never her password. */
export const ADA_AS_PLAYER = { username: ADA.username, email: ADA.email } as const

/** Another player, to check that what happens to Ada leaves everybody else alone. */
export const GRACE = { username: 'grace', email: 'grace@example.com' } as const

/** A secret that must never leave the service: not in an answer, not in a log. */
export const DATABASE_PASSWORD = 'database-password'
