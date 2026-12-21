/**
 * The attributes of one `Set-Cookie` line, without its name and value. Checking them one by one in the whole line
 * passed by chance: `__Secure-password-reset` contains `Secure`, and `Path=/api/…` contains `Path=/`.
 */
export function attributesOfSetCookie(setCookieLine: string | undefined): string[] {
    return (setCookieLine ?? '').split('; ').slice(1)
}
