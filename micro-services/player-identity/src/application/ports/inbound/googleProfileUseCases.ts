import type { InternalFailure } from '../../../domain/shared/errors/failures.ts'
import type { Result } from '../../../domain/shared/errors/result.ts'

/** What Google handed over for a person who still has to choose a username (filled in with the Google sign-in). */
export type PendingGoogleProfile = Readonly<{ email: string }>

/** The pending profile, or `undefined` when nobody is waiting: having none is an answer, not a failure. */
export type FetchPendingGoogleProfile = () => Promise<PendingGoogleProfile | undefined>

/** Forgets the pending profile; having none is not a failure. */
export type CancelGoogleProfile = () => Promise<void>

/** Without a pending profile there is nothing to complete. */
export type NoPendingGoogleProfile = InternalFailure<'noPendingGoogleProfile'>

/** Chooses the username of the pending profile. Until the Google sign-in exists, nobody is ever waiting. */
export type CompleteGoogleProfile = (command: Readonly<{ username: string }>) => Promise<Result<never, NoPendingGoogleProfile>>
