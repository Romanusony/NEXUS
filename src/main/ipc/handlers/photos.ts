import { IPC_CHANNELS } from '@shared/constants/channels'
import { devicePhotoFileSchema, devicePhotoQuerySchema, devicePhotoUploadSchema } from '@shared/schemas/mqtt'
import type { DevicePhotoService } from '../../services/device-photo-service'
import { handle } from '../handle'

export function registerPhotoHandlers(photos: DevicePhotoService): void {
  handle<{ deviceId: string }, Awaited<ReturnType<DevicePhotoService['list']>>>(IPC_CHANNELS.PHOTO_LIST, devicePhotoQuerySchema, ({ deviceId }) => photos.list(deviceId))
  handle<{ deviceId: string; name: string }, Awaited<ReturnType<DevicePhotoService['preview']>>>(IPC_CHANNELS.PHOTO_PREVIEW, devicePhotoFileSchema, ({ deviceId, name }) => photos.preview(deviceId, name))
  handle<{ deviceId: string; jpegBase64: string }, Awaited<ReturnType<DevicePhotoService['upload']>>>(IPC_CHANNELS.PHOTO_UPLOAD, devicePhotoUploadSchema, ({ deviceId, jpegBase64 }) => photos.upload(deviceId, jpegBase64))
  handle<{ deviceId: string; name: string }, Awaited<ReturnType<DevicePhotoService['delete']>>>(IPC_CHANNELS.PHOTO_DELETE, devicePhotoFileSchema, ({ deviceId, name }) => photos.delete(deviceId, name))
}
