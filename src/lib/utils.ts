const allowedOriginPatterns = [
  /^https:\/\/(.+\.)?bonelycheng\.cc$/,
  /^http:\/\/localhost:\d+$/,
]

export function getCorsHeaders(request: Request) {
  const origin = request.headers.get('Origin') || ''
  const isAllowed = allowedOriginPatterns.some((pattern) =>
    pattern.test(origin),
  )

  return {
    'Access-Control-Allow-Origin': isAllowed
      ? origin
      : 'https://chatbot.bonelycheng.cc',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  }
}
