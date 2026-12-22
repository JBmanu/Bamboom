import { InMemoryAccountRepository, InMemoryAttemptWindowRepository, InMemoryPasswordResetRepository, InMemorySessionRepository } from './inMemoryRepositories.ts'
import {
    describeAccountRepositoryContract,
    describeAttemptWindowRepositoryContract,
    describePasswordResetRepositoryContract,
    describeSessionRepositoryContract,
} from './repositoryContracts.ts'

describeAccountRepositoryContract('in memory', async () => new InMemoryAccountRepository())
describeSessionRepositoryContract('in memory', async () => new InMemorySessionRepository())
describeAttemptWindowRepositoryContract('in memory', async () => new InMemoryAttemptWindowRepository())
describePasswordResetRepositoryContract('in memory', async () => new InMemoryPasswordResetRepository())
