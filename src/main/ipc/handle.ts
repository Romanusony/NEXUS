import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { ZodError, type ZodType } from 'zod'
import type { IpcChannel } from '@shared/constants/channels'
import type { Result } from '@shared/types/ipc'
import { AppError } from '../core/errors'
import { log } from '../core/logger'
import { isTrustedSender } from './guard'

export function handle<TInput, TOutput>(
  channel: IpcChannel,
  schema: ZodType<TInput> | null,
  handler: (input: TInput, event: IpcMainInvokeEvent) => TOutput | Promise<TOutput>
): void {
  ipcMain.handle(channel, async (event, rawInput: unknown): Promise<Result<TOutput>> => {
    if (!isTrustedSender(event)) {
      log.warn(`Blocked IPC call from untrusted sender: ${channel}`)
      return {
        ok: false,
        error: { code: 'FORBIDDEN', message: 'Accès refusé.' }
      }
    }

    try {
      const input = schema ? schema.parse(rawInput) : (undefined as TInput)
      const data = await handler(input, event)
      return { ok: true, data }
    } catch (error) {
      if (error instanceof ZodError) {
        return {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: error.issues.map((issue) => issue.message).join(' ')
          }
        }
      }

      if (error instanceof AppError) {
        return {
          ok: false,
          error: { code: error.code, message: error.message }
        }
      }

      log.error(`IPC handler failed: ${channel}`, error)
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Une erreur interne est survenue.'
      return {
        ok: false,
        error: {
          code: 'INTERNAL_ERROR',
          message
        }
      }
    }
  })
}
