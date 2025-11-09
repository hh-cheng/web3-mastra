import { Mastra } from '@mastra/core/mastra'
import { PinoLogger } from '@mastra/loggers'
import { D1Store } from '@mastra/cloudflare-d1'
import { CloudflareDeployer } from '@mastra/deployer-cloudflare'

import { speechCoachAgent } from './agents/speech-coach-agent'

export const mastra = new Mastra({
  workflows: {},
  agents: { speechCoachAgent },
  scorers: {},
  storage: new D1Store({
    // The D1 database binding from wrangler.toml
    binding: (globalThis as any).MASTRA_DB,
  }),
  logger: new PinoLogger({
    name: 'Mastra',
    level: 'info',
  }),
  observability: {
    // Enables DefaultExporter and CloudExporter for AI tracing
    default: { enabled: true },
  },
  deployer: new CloudflareDeployer({
    projectName: 'mastra-worker',
    env: {
      OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
    },
    d1Databases: [
      {
        binding: 'MASTRA_DB',
        database_name: 'mastra-db',
        database_id: '2f7812bb-a2ae-4772-b470-22fa628f0d41',
      },
    ],
  }),
})
