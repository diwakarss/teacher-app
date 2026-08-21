import { NextRequest, NextResponse } from 'next/server'
import { buildImageBrief } from '@/lib/image-style'

const MODEL = 'gpt-image-1'
// 'medium' is the right tier for educational line art — correct text + clear
// composition at roughly 4× cheaper than 'high'. Override via env if needed.
const QUALITY = process.env.OPENAI_IMAGE_QUALITY ?? 'medium'
// Square is fine for most computing diagrams; landscape for network/multi-device
const DEFAULT_SIZE = '1024x1024'

interface GenerateImageRequest {
  /** Key from COMPOSITIONS in image-style.ts, or pass 'custom' with fullPrompt */
  compositionKey: string
  /** Substitutions for [PLACEHOLDER] tokens in the composition template */
  substitutions?: Record<string, string>
  /** Override: supply the full prompt directly (bypasses STYLE_DNA + template) */
  fullPrompt?: string
  /** 'square' | 'landscape' | 'portrait' — maps to OpenAI size strings */
  aspect?: 'square' | 'landscape' | 'portrait'
}

interface GenerateImageResponse {
  success: boolean
  base64Image?: string
  error?: string
}

function apiKey(): string {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new Error('OPENAI_API_KEY env var is not set')
  return key
}

function resolveSize(aspect?: string): string {
  switch (aspect) {
    case 'landscape': return '1536x1024'
    case 'portrait':  return '1024x1536'
    default:          return DEFAULT_SIZE
  }
}

async function callOpenAI(key: string, prompt: string, size: string): Promise<string> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 90_000)

  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        size,
        quality: QUALITY,
        n: 1,
      }),
      signal: ctrl.signal,
    })

    if (!res.ok) {
      const body = await res.text()
      throw new Error(`OpenAI images ${res.status}: ${body.slice(0, 300)}`)
    }

    const json = (await res.json()) as { data?: { b64_json?: string }[] }
    const b64 = json.data?.[0]?.b64_json
    if (!b64) throw new Error('OpenAI images: no image in response')
    return b64
  } finally {
    clearTimeout(timer)
  }
}

export async function POST(request: NextRequest): Promise<NextResponse<GenerateImageResponse>> {
  try {
    const body: GenerateImageRequest = await request.json()

    let prompt: string
    if (body.fullPrompt) {
      prompt = body.fullPrompt
    } else if (body.compositionKey) {
      prompt = buildImageBrief(body.compositionKey, body.substitutions ?? {})
    } else {
      return NextResponse.json(
        { success: false, error: 'compositionKey or fullPrompt is required' },
        { status: 400 },
      )
    }

    const key = apiKey()
    const size = resolveSize(body.aspect)
    const b64 = await callOpenAI(key, prompt, size)

    return NextResponse.json({ success: true, base64Image: b64 })
  } catch (error) {
    console.error('OpenAI image generation error:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ success: false, error: errorMessage }, { status: 500 })
  }
}
