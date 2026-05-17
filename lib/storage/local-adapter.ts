import fs from 'fs/promises'
import path from 'path'
import type { StorageAdapter } from './index'

const BASE_PATH = process.env.STORAGE_BASE_PATH ?? './storage'

export class LocalStorageAdapter implements StorageAdapter {
  private basePath: string

  constructor() {
    this.basePath = path.resolve(BASE_PATH)
  }

  async save(file: Buffer, key: string): Promise<string> {
    const fullPath = this.resolveSafe(key)
    await fs.mkdir(path.dirname(fullPath), { recursive: true })
    await fs.writeFile(fullPath, file)
    return key
  }

  async load(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafe(key)
    return fs.readFile(fullPath)
  }

  async delete(key: string): Promise<void> {
    const fullPath = this.resolveSafe(key)
    await fs.unlink(fullPath)
  }

  getPublicUrl(key: string): string {
    return `/api/storage/${key}`
  }

  // パストラバーサル対策: basePath 配下に収まることを保証
  private resolveSafe(key: string): string {
    const resolved = path.resolve(this.basePath, key)
    if (!resolved.startsWith(this.basePath + path.sep) && resolved !== this.basePath) {
      throw new Error(`Invalid storage key: ${key}`)
    }
    return resolved
  }
}
