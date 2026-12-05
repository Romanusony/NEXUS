import type { Result } from '@shared/types/ipc'

export async function unwrap<T>(promise: Promise<Result<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) {
    throw new Error(result.error.message)
  }
  return result.data
}

export function errorMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message
  }
  return fallback
}
