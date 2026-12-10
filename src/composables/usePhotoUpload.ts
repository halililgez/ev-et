import { ref } from 'vue'
import { compressImage } from '@/lib/image'
import { useSession } from '@/stores/session'
import { useToast } from '@/stores/toast'

export const MAX_PHOTOS = 6

/** Seçilen fotoğrafları sıkıştırıp yükler ve depolama yollarını döndürür. */
export function usePhotoUpload(workspaceId: () => string) {
  const session = useSession()
  const toast = useToast()
  const uploading = ref(0)

  async function upload(files: FileList | File[], already: number): Promise<string[]> {
    const list = Array.from(files).slice(0, Math.max(0, MAX_PHOTOS - already))
    if (files.length > list.length) toast.push(`En fazla ${MAX_PHOTOS} fotoğraf ekleyebilirsiniz.`)
    const out: string[] = []
    for (const f of list) {
      uploading.value++
      try {
        const blob = await compressImage(f)
        out.push(await session.r().uploadPhoto(workspaceId(), blob))
      } catch (e) {
        toast.error(e)
      } finally {
        uploading.value--
      }
    }
    return out
  }

  return { upload, uploading }
}
