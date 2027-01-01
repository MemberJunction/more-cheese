/**
 * @mj-biz-apps/more-cheese-server — the SERVER BOOTSTRAP package.
 *
 * This is the package named in mj-app.json under packages.server with role
 * "bootstrap". At startup MJAPI dynamically imports it and calls the function
 * named by "startupExport" (LoadMoreCheeseDemoServer below). The static
 * imports in this file — evaluated when MJAPI imports the package — fire
 * every @RegisterClass decorator in this app's server-side packages, which is
 * how MJ discovers the entities, actions, and GraphQL resolvers.
 *
 * WHAT LIVES HERE
 *   src/generated/  — CodeGen GraphQLServer output (resolvers; do not edit)
 *   src/            — hand-written resolvers / engines / providers
 *
 * Pattern mirrors bizapps-common's Server bootstrap.
 */

// Import the entities package first to trigger generated @RegisterClass decorators,
// then load server-side entity subclasses so they register at higher priority.
import '@mj-biz-apps/more-cheese-entities';
import './more-cheese-notification-entities.js';

// Import generated GraphQL resolvers (registers them with type-graphql)
import './generated/generated.js';

// Register the Betty AI provider (rasa.io). Fires @RegisterClass(BaseLLM,
// "BettyBotLLM") so MJ's class factory can resolve the DriverClass on the
// Betty AIModelVendor row (shipped via config/ai-model-vendors). The API key
// is supplied at runtime via AI_VENDOR_API_KEY__BETTYBOTLLM — never in the repo.
import '@memberjunction/ai-betty-bot';

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { GetMoreCheeseInboxFixtureDir, MJ_MOCK_COMM_DIR_ENV } from './unified-inbox-demo.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

/** Absolute paths to the generated resolver files, for use with createMJServer() */
export const RESOLVER_PATHS = [resolve(__dirname, 'generated/generated.{js,ts}')];

/**
 * Bootstrap function called by DynamicPackageLoader during MJAPI startup.
 * The static imports above handle all registration; this function also defaults
 * `MJ_MOCK_COMM_DIR` to More Cheese's packaged Unified Inbox fixtures when unset.
 */
export function LoadMoreCheeseDemoServer(): void {
    if (!process.env[MJ_MOCK_COMM_DIR_ENV]?.trim()) {
        try {
            process.env[MJ_MOCK_COMM_DIR_ENV] = GetMoreCheeseInboxFixtureDir();
        } catch {
            // Host opted out of bundled fixtures or supplied an external channel only.
        }
    }
}

export * from './unified-inbox-demo.js';
export * from './loom-inbox-appender.js';
export * from './icf-workflows.js';
export * from './icf-record-digests.js';
export * from './icf-meetings-e2e.js';
export * from './more-cheese-notifications.js';
export * from './more-cheese-notification-entities.js';
