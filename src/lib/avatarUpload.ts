import { supabase } from './supabase'

async function resizeImageToSquareBlob(file: File, targetSize = 256): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const side = Math.min(img.width, img.height)
      const sx = Math.floor((img.width - side) / 2)
      const sy = Math.floor((img.height - side) / 2)

      const canvas = document.createElement('canvas')
      canvas.width = targetSize
      canvas.height = targetSize
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Canvas dəstəklənmir.'))
        return
      }

      ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Şəkil emal edilə bilmədi.'))
            return
          }
          resolve(blob)
        },
        'image/jpeg',
        0.86,
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Şəkil faylı oxunmadı.'))
    }

    img.src = objectUrl
  })
}

export async function uploadCustomAvatar(
  userId: string,
  file: File,
): Promise<{ url: string | null; error: string | null }> {
  if (!supabase) {
    return { url: null, error: 'Supabase bağlantısı yoxdur.' }
  }

  if (!file.type.startsWith('image/')) {
    return { url: null, error: 'Yalnız şəkil faylı seçin (JPG, PNG, WebP).' }
  }

  if (file.size > 8 * 1024 * 1024) {
    return { url: null, error: 'Şəkil 8 MB-dan böyük olmamalıdır.' }
  }

  try {
    const compressedBlob = await resizeImageToSquareBlob(file, 256)
    const filePath = `${userId}/avatar_${Date.now()}.jpg`

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, compressedBlob, {
        contentType: 'image/jpeg',
        upsert: true,
      })

    if (uploadError) {
      return { url: null, error: uploadError.message }
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath)
    return { url: data.publicUrl, error: null }
  } catch (err) {
    return {
      url: null,
      error: err instanceof Error ? err.message : 'Şəkil yüklənmədi.',
    }
  }
}
