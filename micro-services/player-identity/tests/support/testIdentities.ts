/** The origin the test app accepts changes from, and one it must refuse. */
export const TEST_PUBLIC_ORIGIN = 'https://bamboom.test'
export const OTHER_SITE_ORIGIN = 'https://elsewhere.test'

/** A registration that breaks no rule of the contract. */
export const VALID_REGISTRATION = { username: 'ada_99', email: 'ada@example.com', password: 'long enough' } as const

/** A secret that must never leave the service: not in an answer, not in a log. */
export const DATABASE_PASSWORD = 'database-password'
