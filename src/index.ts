import { Mastra } from '@mastra/core/mastra'
import { PinoLogger } from '@mastra/loggers'
import { D1Store } from '@mastra/cloudflare-d1'

import { speechCoachAgent } from './mastra/agents/speech-coach-agent'

// Cloudflare D1 Database type
interface D1Database {
  prepare(query: string): D1PreparedStatement
  dump(): Promise<ArrayBuffer>
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
  exec(query: string): Promise<D1ExecResult>
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = unknown>(colName?: string): Promise<T | null>
  run<T = unknown>(): Promise<D1Result<T>>
  all<T = unknown>(): Promise<D1Result<T>>
  raw<T = unknown>(): Promise<T[]>
}

interface D1Result<T = unknown> {
  results?: T[]
  success: boolean
  error?: string
  meta?: Record<string, unknown>
}

interface D1ExecResult {
  count: number
  duration: number
}

// Wrangler bindings
export interface Env {
  DEEPSEEK_API_KEY?: string
  OPENAI_API_KEY: string
  MASTRA_DB: D1Database
}

const allowedOriginPatterns = [
  /^https:\/\/(.+\.)?bonelycheng\.cc$/,
  /^http:\/\/localhost:\d+$/,
]

function getCorsHeaders(request: Request) {
  const origin = request.headers.get('Origin') || ''
  const isAllowed = allowedOriginPatterns.some((pattern) =>
    pattern.test(origin),
  )

  return {
    // 'Access-Control-Allow-Origin': isAllowed
    //   ? origin
    //   : 'https://chatbot.bonelycheng.cc',
    'Access-Control-Allow-Origin': '*', // Allow all origins for testing
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  }
}

// Initialize Mastra with environment bindings
function createMastraInstance(env: Env): Mastra {
  return new Mastra({
    workflows: {},
    agents: { speechCoachAgent },
    scorers: {},
    storage: new D1Store({
      binding: env.MASTRA_DB,
    }),
    logger: new PinoLogger({
      name: 'Mastra',
      level: 'info',
    }),
    // Observability disabled: D1Store doesn't support AI tracing yet
    // For AI tracing support, consider using LibSQLStore or PostgreSQL
    // observability: {
    //   default: { enabled: false },
    // },
  })
}

interface RawEvaluationResponse {
  grammar_score: number
  accent_score: number
  pronunciation_score: number
  fluency_score: number
  vocabulary_score: number
  summary: string
  grammar_notes: string[]
  pronunciation_notes: string[]
  fluency_notes: string[]
  actionable_tips: string[]
  mispronounced_words?: string[]
  filler_words?: string[]
}

type SpeechEvaluationPayload = RawEvaluationResponse & {
  transcript: string
  goal?: string
  topic?: string
}

const MEMORY_RESOURCE = 'speech-coach'
const OPENAI_CHAT_COMPLETIONS_URL = 'https://api.openai.com/v1/chat/completions'
const OPENAI_TRANSCRIPTIONS_URL =
  'https://api.openai.com/v1/audio/transcriptions'
const OPENAI_TRANSCRIPTION_MODEL = 'gpt-4o-mini-transcribe'

async function transcribeAudio(file: File, apiKey: string): Promise<string> {
  const form = new FormData()
  const fileName = file.name || 'voice-recording.webm'
  form.append('file', file, fileName)
  form.append('model', OPENAI_TRANSCRIPTION_MODEL)
  form.append('response_format', 'json')

  const response = await fetch(OPENAI_TRANSCRIPTIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  })

  if (!response.ok) {
    const errorPayload = await response.text()
    throw new Error(
      `Transcription failed (${response.status}): ${errorPayload}`,
    )
  }

  const data = (await response.json()) as { text?: string }
  const transcript = data.text?.trim()
  if (!transcript) {
    throw new Error('Transcription succeeded but no text was returned.')
  }
  return transcript
}

async function scoreTranscript(
  transcript: string,
  apiKey: string,
  metadata: { goal?: string; topic?: string },
): Promise<RawEvaluationResponse> {
  const payload = {
    model: 'openai/gpt-4o-mini',
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `You grade spoken English. Given a transcript, return JSON with:
{
  "grammar_score": number 0-100,
  "accent_score": number 0-100,
  "pronunciation_score": number 0-100,
  "fluency_score": number 0-100,
  "vocabulary_score": number 0-100,
  "summary": string,
  "grammar_notes": string[],
  "pronunciation_notes": string[],
  "fluency_notes": string[],
  "actionable_tips": string[],
  "mispronounced_words": string[],
  "filler_words": string[]
}
Scores should reflect how close the speech is to clear, natural English. Keep arrays short (<=3 items).`,
      },
      {
        role: 'user',
        content: JSON.stringify({
          transcript,
          goal: metadata.goal,
          topic: metadata.topic,
        }),
      },
    ],
  }

  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const errorPayload = await response.text()
    throw new Error(`Evaluation failed (${response.status}): ${errorPayload}`)
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string | null }
    }>
  }

  const content = data.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('Evaluation succeeded but no content was returned.')
  }

  let parsed: RawEvaluationResponse
  try {
    parsed = JSON.parse(content)
  } catch (error) {
    throw new Error(
      `Failed to parse evaluation response as JSON: ${(error as Error).message}`,
    )
  }

  return {
    grammar_score: parsed.grammar_score,
    accent_score: parsed.accent_score ?? parsed.pronunciation_score,
    pronunciation_score: parsed.pronunciation_score ?? parsed.accent_score,
    fluency_score: parsed.fluency_score,
    vocabulary_score: parsed.vocabulary_score,
    summary: parsed.summary,
    grammar_notes: parsed.grammar_notes || [],
    pronunciation_notes: parsed.pronunciation_notes || [],
    fluency_notes: parsed.fluency_notes || [],
    actionable_tips: parsed.actionable_tips || [],
    mispronounced_words: parsed.mispronounced_words || [],
    filler_words: parsed.filler_words || [],
  }
}

function sanitizeFormValue(
  value: FormDataEntryValue | null,
): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  return undefined
}

async function handleSpeechEvaluation(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const contentType = request.headers.get('Content-Type') || ''
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return new Response(
      JSON.stringify({
        error:
          'Invalid request. Please upload audio using multipart/form-data under the "file" field.',
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      },
    )
  }

  const form = await request.formData()
  const audio = form.get('file')

  if (!(audio instanceof File) || audio.size === 0) {
    return new Response(
      JSON.stringify({
        error: 'No audio file found in "file" field.',
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      },
    )
  }

  const topic = sanitizeFormValue(form.get('topic'))
  const goal = sanitizeFormValue(form.get('goal'))
  const providedSessionId = sanitizeFormValue(form.get('sessionId'))
  const sessionId = providedSessionId || crypto.randomUUID()

  try {
    const transcript = await transcribeAudio(audio, env.OPENAI_API_KEY)
    const evaluation = await scoreTranscript(transcript, env.OPENAI_API_KEY, {
      goal,
      topic,
    })

    const mastra = createMastraInstance(env)
    const agent = mastra.getAgent('speechCoachAgent')
    if (!agent) {
      throw new Error('Speech coach agent not registered.')
    }

    const payloadForAgent: SpeechEvaluationPayload = {
      ...evaluation,
      transcript,
      goal,
      topic,
    }

    const agentResult = await agent.generate(
      [
        {
          role: 'user',
          content: `New speech submission (session: ${sessionId}), JSON payload:\n${JSON.stringify(
            payloadForAgent,
            null,
            2,
          )}\n\nStay consistent with your grading format and reference earlier advice if helpful.`,
        },
      ],
      {
        memory: {
          thread: sessionId,
          resource: MEMORY_RESOURCE,
        },
      },
    )

    const coachFeedback = (await agentResult.text).trim()

    return new Response(
      JSON.stringify({
        sessionId,
        transcript,
        evaluation,
        feedback: coachFeedback,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      },
    )
  } catch (error) {
    console.error('Speech evaluation failed:', error)
    return new Response(
      JSON.stringify({
        error: 'Unable to evaluate speech sample.',
        message: error instanceof Error ? error.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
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
    return handleSpeechEvaluation(request, env, corsHeaders)
  }

  if (url.pathname === '/health' && request.method === 'GET') {
    return new Response(
      JSON.stringify({
        status: 'ok',
        service: 'speech-evaluation-agent',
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
      message: 'Speech Evaluation Agent',
      endpoints: {
        'POST /evaluate': 'Upload an audio clip for scoring and feedback',
        'GET /health': 'Service status',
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
