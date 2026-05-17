export interface StorageAdapter {
  save(file: Buffer, key: string): Promise<string>
  load(key: string): Promise<Buffer>
  delete(key: string): Promise<void>
  getPublicUrl(key: string): string
}

export { LocalStorageAdapter } from './local-adapter'
