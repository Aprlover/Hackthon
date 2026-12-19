/**
 * IndexedDB Storage for Student-Uploaded Local Short Videos in TeaHouse (Req 7).
 * Avoids localStorage 5MB quota limits and supports clean wipe inside `clearLocalLearningCaches()`.
 */

const DB_NAME = 'axiom_teahouse_videos_db'
const STORE_NAME = 'videos'
const DB_VERSION = 1

export const LOCAL_VIDEO_MAX_BYTES = 25 * 1024 * 1024 // 25 MB

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB 本地视频存储'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onerror = () => reject(req.error || new Error('打开视频库失败'))
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
  })
}

export async function saveLocalVideoBlob(id: string, file: File): Promise<void> {
  if (file.size > LOCAL_VIDEO_MAX_BYTES) {
    throw new Error('本地视频单文件不能超过 25 MB，请压缩后上传或粘贴 B 站 / 外部视频链接。')
  }
  const db = await openVideoDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(file, id)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error || new Error('保存本地视频失败'))
    }
  })
}

export async function loadLocalVideoObjectUrl(id: string): Promise<string | null> {
  try {
    const db = await openVideoDb()
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(id)
      req.onsuccess = () => {
        db.close()
        const blob = req.result as Blob | undefined
        resolve(blob ? URL.createObjectURL(blob) : null)
      }
      req.onerror = () => {
        db.close()
        resolve(null)
      }
    })
  } catch {
    return null
  }
}

export async function deleteLocalVideoBlob(id: string): Promise<void> {
  try {
    const db = await openVideoDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        resolve()
      }
    })
  } catch {
    // ignore
  }
}

export async function clearAllLocalVideos(): Promise<void> {
  try {
    const db = await openVideoDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        resolve()
      }
    })
  } catch {
    // ignore
  }
}
