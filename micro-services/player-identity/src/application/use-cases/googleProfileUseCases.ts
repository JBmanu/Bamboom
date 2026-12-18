import { internalFailures } from '../../domain/shared/errors/failures.ts'
import { fail } from '../../domain/shared/errors/result.ts'
import type { CancelGoogleProfile, CompleteGoogleProfile, FetchPendingGoogleProfile } from '../ports/inbound/googleProfileUseCases.ts'

/** No Google sign-in yet, so no profile is ever pending: the routes answer as the contract says for that case. */
export const fetchPendingGoogleProfile: FetchPendingGoogleProfile = async () => undefined

export const cancelGoogleProfile: CancelGoogleProfile = async () => {}

export const completeGoogleProfile: CompleteGoogleProfile = async () => fail(internalFailures.noPendingGoogleProfile)
