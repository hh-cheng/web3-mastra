import { Mastra } from '@mastra/core/mastra'
import { PinoLogger } from '@mastra/loggers'

import { speechCoachAgent } from './agents/speech-coach-agent'

export const mastra = new Mastra({
  agents: { speechCoachAgent },
  logger: new PinoLogger({
    name: 'Mastra',
    level: 'info',
  }),
})
