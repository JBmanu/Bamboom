import { InMemoryAccountRepository, InMemoryAttemptWindowRepository, InMemorySessionRepository } from './inMemoryRepositories.ts'
import { describeAccountRepositoryContract, describeAttemptWindowRepositoryContract, describeSessionRepositoryContract } from './repositoryContracts.ts'

describeAccountRepositoryContract('in memory', async () => new InMemoryAccountRepository())
describeSessionRepositoryContract('in memory', async () => new InMemorySessionRepository())
describeAttemptWindowRepositoryContract('in memory', async () => new InMemoryAttemptWindowRepository())
