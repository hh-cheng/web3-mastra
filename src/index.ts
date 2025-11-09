import { serve } from '@mastra/cloudflare'
import { mastra } from './mastra'

export default serve({
  mastra,
  // Optional: customize the base path
  // basePath: '/api'
})
