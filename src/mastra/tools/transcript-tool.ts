import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { OpenAIVoice } from '@mastra/voice-openai'

const voice = new OpenAIVoice({
  listeningModel: {
    apiKey: process.env.OPENAI_API_KEY,
  },
})

export const transcriptTool = createTool({
  id: 'transcribe-audio',
  description:
    'Transcribes audio file to text. Use this tool when you receive an audio file that needs to be converted to text for analysis or evaluation. The audio stream is available in the runtime context.',
  inputSchema: z.object({}),
  outputSchema: z.object({
    transcript: z.string().describe('The transcribed text from the audio'),
  }),
  execute: async ({ runtimeContext }) => {
    const audioStream = runtimeContext.get(
      'audioStream',
    ) as NodeJS.ReadableStream
    const filetype = runtimeContext.get('filetype') as string | undefined

    if (!audioStream) {
      throw new Error('No audio stream found in runtime context')
    }

    console.log('[TranscriptTool] Starting transcription...', {
      filetype: filetype || 'unknown',
    })

    // Validate filetype
    const validFiletypes = [
      'webm',
      'mp3',
      'mp4',
      'mpeg',
      'mpga',
      'm4a',
      'wav',
    ] as const
    const validFiletype = validFiletypes.includes(filetype as any)
      ? (filetype as (typeof validFiletypes)[number])
      : 'webm'

    const transcriptionResult = await voice.listen(audioStream, {
      filetype: validFiletype,
    })

    let transcript: string
    if (typeof transcriptionResult === 'string') {
      transcript = transcriptionResult
    } else {
      // If it's a ReadableStream, convert it to string
      const reader = (
        transcriptionResult as unknown as ReadableStream<Uint8Array>
      ).getReader()
      const chunks: Uint8Array[] = []
      let done = false

      while (!done) {
        const { value, done: streamDone } = await reader.read()
        done = streamDone
        if (value) {
          chunks.push(value)
        }
      }

      const decoder = new TextDecoder()
      transcript = decoder.decode(
        new Uint8Array(chunks.flatMap((chunk) => Array.from(chunk))),
      )
    }

    console.log('[TranscriptTool] Transcription complete:', {
      length: transcript.length,
      preview: transcript.substring(0, 100),
    })

    return { transcript }
  },
})
