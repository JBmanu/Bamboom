declare const brand: unique symbol

/**
 * A value that only its constructor can create: `Branded<string, 'EmailAddress'>` is a string that passed the checks of
 * `createEmailAddress`. The brand exists only for the compiler, so it costs nothing at runtime.
 */
export type Branded<Value, Name extends string> = Value & { readonly [brand]: Name }
