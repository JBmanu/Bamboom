import { MongoMemoryServer } from 'mongodb-memory-server'

export const TEST_DATABASE_NAME = 'identity-test'

/** Nothing listens on port 9 (the old "discard" service). */
export const UNREACHABLE_DATABASE_URI = 'mongodb://127.0.0.1:9'

/** The first run downloads the `mongod` of package.json (`config.mongodbMemoryServer`), then it is cached. */
export const MONGOD_DOWNLOAD_TIMEOUT = 120_000

/** A real `mongod`, the version of Atlas, started for the tests of one file: stop it in `afterAll`. */
export const startTestDatabase = () => MongoMemoryServer.create()
