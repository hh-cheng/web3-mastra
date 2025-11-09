import z from 'zod'
import { RuntimeContext } from '@mastra/core/runtime-context'

import { mastra } from './mastra'
import { getCorsHeaders } from './lib/utils'

// Wrangler bindings
export interface Env {
  OPENAI_API_KEY: string
}

const EvaluationSchema = z.object({
  summary: z
    .string()
    .describe('A concise recap praising at least one specific strength'),
  scores: z.object({
    grammar: z.number().min(0).max(100).describe('Grammar score (0-100)'),
    pronunciation: z
      .number()
      .min(0)
      .max(100)
      .describe('Pronunciation/accent score (0-100)'),
    fluency: z.number().min(0).max(100).describe('Fluency score (0-100)'),
  }),
  scoreExplanations: z
    .object({
      grammar: z
        .string()
        .describe('Brief explanation of what the grammar score means'),
      pronunciation: z
        .string()
        .describe('Brief explanation of what the pronunciation score means'),
      fluency: z
        .string()
        .describe('Brief explanation of what the fluency score means'),
    })
    .describe(
      'Explanations for each score (e.g., "Pronunciation 72 – certain /th/ sounds were softened")',
    ),
  notes: z.object({
    grammar: z
      .array(z.string())
      .max(2)
      .describe('Grammar notes (max 2 bullet points)'),
    pronunciation: z
      .array(z.string())
      .max(2)
      .describe('Pronunciation/accent notes (max 2 bullet points)'),
    fluency: z
      .array(z.string())
      .max(2)
      .describe(
        'Fluency/vocabulary suggestions with alternative phrases (max 2 bullet points)',
      ),
  }),
  drill: z.object({
    pronunciation: z
      .string()
      .describe(
        'One targeted pronunciation exercise (e.g., repeat a phrase 3x)',
      ),
    speakingPrompt: z
      .string()
      .describe(
        'One follow-up speaking prompt that keeps them talking about the same topic',
      ),
  }),
  encouragement: z
    .string()
    .describe(
      'Encouraging sentence about next steps and reminder to upload another recording',
    ),
})

const runtimeContext = new RuntimeContext()

async function handleEvaluate(
  request: Request,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  try {
    const contentType = request.headers.get('Content-Type') || ''

    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      return new Response(
        JSON.stringify({
          error: 'Content-Type must be multipart/form-data',
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      )
    }

    const formData = await request.formData()
    const audioFile = formData.get('file')

    if (!(audioFile instanceof File) || audioFile.size === 0) {
      return new Response(
        JSON.stringify({
          error: 'Missing or invalid audio file. Please provide a file field.',
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      )
    }

    console.log('[Evaluate] Processing audio file:', {
      name: audioFile.name,
      size: audioFile.size,
      type: audioFile.type,
    })

    const speechCoachAgent = mastra.getAgent('speechCoachAgent')

    // Convert File to ReadableStream for the transcription tool
    const audioStream = audioFile.stream() as unknown as NodeJS.ReadableStream
    const filetype = audioFile.type.split('/')[1] || 'webm'

    console.log(
      '[Evaluate] Letting agent handle transcription and evaluation...',
    )

    runtimeContext.set('audioStream', audioStream)
    runtimeContext.set('filetype', filetype)

    const result = await speechCoachAgent.generate(
      [
        {
          role: 'user',
          content: `I have uploaded an audio file (${audioFile.name}, ${filetype} format) for speech evaluation. Please transcribe it first using the transcribe-audio tool, then provide your evaluation.`,
        },
      ],
      {
        runtimeContext: runtimeContext,
        structuredOutput: {
          schema: EvaluationSchema,
        },
      },
    )

    return new Response(
      JSON.stringify({
        evaluation: result.object,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      },
    )
  } catch (error) {
    console.error('[Evaluate] Error:', error)
    return new Response(
      JSON.stringify({
        error: 'Failed to evaluate speech',
        message: error instanceof Error ? error.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      },
    )
  }
}

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const corsHeaders = getCorsHeaders(request)

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    })
  }

  const url = new URL(request.url)

  if (url.pathname === '/evaluate' && request.method === 'POST') {
    return handleEvaluate(request, corsHeaders)
  }

  if (url.pathname === '/health' && request.method === 'GET') {
    return new Response(
      JSON.stringify({
        status: 'ok',
        service: 'speech-evaluation-service',
        timestamp: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      },
    )
  }

  return new Response(
    JSON.stringify({
      message: 'Speech Evaluation Service',
      endpoints: {
        'GET /health': 'Service status',
        'POST /evaluate': 'Evaluate a speech sample',
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders,
      },
    },
  )
}

export default {
  async fetch(request: Request, env: Env) {
    return handleRequest(request, env)
  },
}
