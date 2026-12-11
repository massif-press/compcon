import { UserStore } from '@/stores'
import { fetchAuthSession } from 'aws-amplify/auth'
import logger from '@/user/logger'
import { parseApiError, NotFoundError, BadRequestError } from './apiErrors'

export { NotFoundError, BadRequestError } from './apiErrors'

const invoke = `${import.meta.env.VITE_APP_INVOKE_URL || ''}`

const baseHeaders: Record<string, string> = {
  'Content-Type': 'application/json',
  'x-api-key': import.meta.env.VITE_APP_API_KEY || '',
}

export async function getHeaders(forceRefresh = false): Promise<Record<string, string>> {
  try {
    const session = await fetchAuthSession({ forceRefresh })
    const idToken = session.tokens?.idToken?.toString()
    if (idToken) {
      return { ...baseHeaders, Authorization: idToken }
    }
  } catch (e) {
    logger.warn('Unable to get auth session for request headers:', e)
  }
  return { ...baseHeaders }
}

const MAX_RETRIES = 3
const INITIAL_BACKOFF_MS = 1000
const REQUEST_TIMEOUT_MS = 30000

async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  retries = MAX_RETRIES
): Promise<Response> {
  let lastError: Error | undefined
  let hasRefreshedToken = false

  for (let attempt = 0; attempt < retries; attempt++) {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await fetch(input, { ...init, signal: controller.signal })
      clearTimeout(timeoutId)

      if (response.ok) return response

      if (response.status === 429) {
        const retryAfterHeader = response.headers.get('Retry-After')
        const waitMs = retryAfterHeader
          ? parseInt(retryAfterHeader, 10) * 1000 || INITIAL_BACKOFF_MS
          : INITIAL_BACKOFF_MS * Math.pow(2, attempt)

        if (attempt === retries - 1) {
          const body = await response.json().catch(() => null)
          const isDaily = body?.error === 'RateLimitExceeded'
          const retryAfterSecs = retryAfterHeader ? parseInt(retryAfterHeader, 10) : null
          throw new RateLimitError(retryAfterSecs, isDaily)
        }

        logger.info(
          `Rate limited (429). Retrying in ${waitMs}ms (attempt ${attempt + 1}/${retries})`
        )
        await new Promise(r => setTimeout(r, waitMs))
        continue
      }

      // Don't retry 400 or 404
      if (response.status === 400) {
        const body = await parseApiError(response)
        throw new BadRequestError(body.message, body.requestId, body.error)
      }

      if (response.status === 404) {
        const body = await parseApiError(response)
        throw new NotFoundError(body.message, body.requestId)
      }

      // On 401, force-refresh the auth session and retry once
      if (response.status === 401) {
        if (!hasRefreshedToken) {
          hasRefreshedToken = true
          logger.info('Received 401 - force-refreshing auth session and retrying')
          const freshHeaders = await getHeaders(true)
          init = { ...init, headers: freshHeaders }
          continue
        }
        const body = await parseApiError(response)
        throw new UnauthorizedError(body.message)
      }

      if (response.status >= 500 && attempt < retries - 1) {
        const waitMs = INITIAL_BACKOFF_MS * Math.pow(2, attempt)
        logger.info(
          `Server error (${response.status}). Retrying in ${waitMs}ms (attempt ${attempt + 1}/${retries})`
        )
        await new Promise(r => setTimeout(r, waitMs))
        continue
      }

      throw new Error(`HTTP error! status: ${response.status}`)
    } catch (error: any) {
      clearTimeout(timeoutId)

      // don't retry structured client errors
      if (
        error instanceof UnauthorizedError ||
        error instanceof NotFoundError ||
        error instanceof BadRequestError ||
        error instanceof RateLimitError
      ) {
        throw error
      }

      lastError = error
      if (error.name === 'AbortError') {
        lastError = new Error(`Request timed out after ${REQUEST_TIMEOUT_MS}ms`)
      }
      if (attempt < retries - 1) {
        const waitMs = INITIAL_BACKOFF_MS * Math.pow(2, attempt)
        logger.info(
          `Request failed: ${lastError?.message ?? 'Unknown error'}. Retrying in ${waitMs}ms (attempt ${attempt + 1}/${retries})`
        )
        await new Promise(r => setTimeout(r, waitMs))
      }
    }
  }

  throw lastError || new Error('Request failed after retries')
}

export const getUser = async (id: string): Promise<any> => {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', id)
  url.searchParams.append('scope', 'meta')

  const response = await fetchWithRetry(url.toString(), {
    method: 'GET',
    headers: await getHeaders(),
  })

  const data = await response.json()

  if (data?.error === 'Unauthorized') {
    throw new UnauthorizedError(data.message)
  }

  return data
}

export const getUserData = async (id: string): Promise<any> => {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', id)
  url.searchParams.append('scope', 'all')

  const response = await fetchWithRetry(url.toString(), {
    method: 'GET',
    headers: await getHeaders(),
  })

  const data = await response.json()

  return data
}

export async function getUserDataChanged(
  id: string,
  since: number
): Promise<{ items: any[]; serverTime: number }> {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', id)
  url.searchParams.append('scope', 'changed')
  url.searchParams.append('since', String(since))

  const response = await fetchWithRetry(url.toString(), {
    method: 'GET',
    headers: await getHeaders(),
  })

  const data = await response.json()
  return data
}

export async function updateItem(metadata: any, scope = 'item'): Promise<any> {
  logger.info('Updating item with metadata:', metadata)
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', UserStore().Cognito.userId ?? '')
  url.searchParams.append('scope', scope)

  const body = typeof metadata === 'string' ? metadata : JSON.stringify(metadata)
  const headers = await getHeaders()

  const response = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers,
    body,
  })

  const data = await response.json()

  return data
}

export type UploadTarget = string | { url: string; fields: Record<string, string> }

export async function getUploadPresigns(uris: string[]): Promise<Record<string, UploadTarget>> {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', UserStore().Cognito.userId ?? '')
  url.searchParams.append('scope', 'presign')

  const response = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers: await getHeaders(),
    body: JSON.stringify({ uris }),
  })

  const data = await response.json()
  if (data?.error) throw new Error(data.error)
  return data?.posts ?? data?.presigns ?? {}
}

export async function batchUpsert(items: any[]): Promise<any> {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', UserStore().Cognito.userId ?? '')
  url.searchParams.append('scope', 'batch')

  const response = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers: await getHeaders(),
    body: JSON.stringify({ items }),
  })

  const data = await response.json()
  return data
}

export async function patchItem(sortkey: string, fields: Record<string, any>): Promise<any> {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', UserStore().Cognito.userId ?? '')
  url.searchParams.append('scope', 'patch')

  const response = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers: await getHeaders(),
    body: JSON.stringify({ sortkey, ...fields }),
  })

  const data = await response.json()
  return data
}

export async function updateUser(id: string, payload: any): Promise<any> {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', id)
  url.searchParams.append('scope', 'meta')

  const response = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers: await getHeaders(),
    body: JSON.stringify(payload),
  })

  return response
}

export class RateLimitError extends Error {
  public readonly retryAfter: number | null
  public readonly isDaily: boolean
  constructor(retryAfter: number | null, isDaily: boolean) {
    super(
      isDaily
        ? 'Global daily request limit reached - try again tomorrow'
        : 'Too many requests - please try again shortly'
    )
    this.name = 'RateLimitError'
    this.retryAfter = retryAfter
    this.isDaily = isDaily
  }
}

export class PresignExpiredError extends Error {
  constructor() {
    super('Presigned URL expired (403)')
    this.name = 'PresignExpiredError'
  }
}

export class UnauthorizedError extends Error {
  constructor(message?: string) {
    super(message || 'Valid authentication token required')
    this.name = 'UnauthorizedError'
  }
}

function uploadRequest(target: UploadTarget, body, type: string): [string, RequestInit] {
  if (typeof target === 'string')
    return [target, { method: 'PUT', body, headers: { 'Content-Type': type } }]
  const form = new FormData()
  Object.entries(target.fields).forEach(([name, value]) => form.append(name, value))
  form.append('file', new Blob([body], { type }))
  return [target.url, { method: 'POST', body: form }]
}

export async function uploadToS3(data, target: UploadTarget, type = 'application/json') {
  const isPreSerialized = typeof data === 'string'
  logger.info(`Uploading data to S3, size=${isPreSerialized ? data.length : 'object'}`)

  if (!isPreSerialized && data.cloud?.cloud_data) delete data.cloud.cloud_data

  const body = isPreSerialized ? data : type === 'application/json' ? JSON.stringify(data) : data

  try {
    const response = await fetch(...uploadRequest(target, body, type))
    logger.info(`Response from S3 upload: ${response.status}`)

    if (response.ok) {
      logger.info(`Upload successful: ${response.status}`)
      return true
    } else if (response.status === 403) {
      throw new PresignExpiredError()
    } else {
      logger.error('Upload failed:', response.statusText)
      return false
    }
  } catch (error) {
    if (error instanceof PresignExpiredError) throw error
    throw new Error(`HTTP error! status: ${error}`, { cause: error })
  }
}

const _etagCache = new Map<string, { etag: string; data: any; bytes: number }>()
const ETAG_CACHE_MAX = 100
const ETAG_CACHE_MAX_BYTES = 16 * 1024 * 1024

export function invalidateETagCache(s3Url: string) {
  _etagCache.delete(s3Url)
}

export async function downloadFromS3(s3Url: string) {
  if (!s3Url) throw new Error(`downloadFromS3: missing url`)
  const url = `${import.meta.env.VITE_APP_USERDATA_DISTRIBUTOR || ''}/${s3Url}`

  const fetchHeaders: Record<string, string> = {}
  const cached = _etagCache.get(s3Url)
  if (cached?.etag) {
    fetchHeaders['If-None-Match'] = cached.etag
  }

  const response = await fetch(url, { headers: fetchHeaders, cache: 'no-cache' })

  if (response.status === 304 && cached) {
    _etagCache.delete(s3Url)
    _etagCache.set(s3Url, cached)
    return cached.data
  }

  if (response.ok) {
    const text = await response.text()
    const jsonData = JSON.parse(text)
    const etag = response.headers.get('ETag')
    if (etag) {
      _etagCache.delete(s3Url)
      _etagCache.set(s3Url, { etag, data: jsonData, bytes: text.length })
      let bytes = 0
      for (const e of _etagCache.values()) bytes += e.bytes
      while (
        (_etagCache.size > ETAG_CACHE_MAX || bytes > ETAG_CACHE_MAX_BYTES) &&
        _etagCache.size > 1
      ) {
        const oldest = _etagCache.keys().next().value!
        bytes -= _etagCache.get(oldest)!.bytes
        _etagCache.delete(oldest)
      }
    }
    return jsonData
  } else {
    throw new Error(`Download failed: ${response.status} ${response.statusText}`)
  }
}

export async function getFromPresignDirect(url) {
  try {
    const response = await fetch(url)
    if (response.ok) {
      return await response.blob()
    } else {
      throw new Error(`Download failed: ${response.status} ${response.statusText}`)
    }
  } catch (error) {
    logger.error('Error downloading JSON:', {}, error)
    throw error
  }
}

export async function cloudDelete(user_id: string, sortkey: string, uri?: string) {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', user_id)
  url.searchParams.append('sortkey', sortkey)
  if (uri) url.searchParams.append('uri', uri)

  const response = await fetchWithRetry(url.toString(), {
    method: 'DELETE',
    headers: await getHeaders(),
  })

  return response
}

export async function bulkDelete(
  user_id: string,
  sortkeys: string[],
  uris?: string[]
): Promise<any> {
  const url = new URL(`${invoke}/user`)
  url.searchParams.append('user_id', user_id)
  url.searchParams.append('scope', 'bulk')

  const body: any = { sortkeys }
  if (uris && uris.length > 0) body.uris = uris

  const response = await fetchWithRetry(url.toString(), {
    method: 'DELETE',
    headers: await getHeaders(),
    body: JSON.stringify(body),
  })

  const data = await response.json()
  return data
}

// sends auth token when logged in so the response includes the is_own flag.
export async function DownloadViaCode(code: string): Promise<any> {
  const url = new URL(`${invoke}/code`)
  url.searchParams.append('scope', 'item')
  url.searchParams.append('codes', JSON.stringify([code]))

  const headers = UserStore().IsLoggedIn ? await getHeaders() : { ...baseHeaders }
  const response = await fetchWithRetry(url.toString(), { method: 'GET', headers })
  const json = await response.json()

  const data = await downloadFromS3(json.uri)

  if (data?.save) {
    delete data.save.remote_code
    delete data.save.remote_author
    delete data.save.remote_collection
  }

  return data
}

export async function GetFromCode(codes: string | string[]) {
  const url = new URL(`${invoke}/code`)
  const isArray = Array.isArray(codes)
  url.searchParams.append('scope', isArray ? 'items' : 'item')
  url.searchParams.append('codes', JSON.stringify(isArray ? codes : [codes]))

  // share code lookups are public. send only the API key, not the auth token.
  const response = await fetchWithRetry(url.toString(), {
    method: 'GET',
    headers: { ...baseHeaders },
  })

  const data = await response.json()

  return data
}

export async function redeemKeycode(
  userId: string,
  keycode: string
): Promise<{ granted: string[] }> {
  const url = new URL(`${invoke}/keycode`)
  url.searchParams.append('user_id', userId)

  const response = await fetchWithRetry(url.toString(), {
    method: 'POST',
    headers: await getHeaders(),
    body: JSON.stringify({ keycode }),
  })

  return response.json()
}

export async function GetAchievement(code: string) {
  const url = new URL(`${invoke}/achievement`)
  url.searchParams.append('code', code)

  const response = await fetchWithRetry(url.toString(), {
    method: 'GET',
    headers: await getHeaders(),
  })

  const data = await response.json()

  return data
}
