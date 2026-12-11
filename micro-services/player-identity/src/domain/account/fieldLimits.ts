/** The rules of the fields of an account, written once for the value objects. A test keeps them equal to the contract. */
export const fieldLimits = {
    email: { maximumLength: 254, emailShape: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    username: { minimumLength: 3, maximumLength: 20, allowedCharacters: /^[A-Za-z0-9_]+$/ },
    newPassword: { minimumLength: 8, maximumLength: 128 },
} as const
