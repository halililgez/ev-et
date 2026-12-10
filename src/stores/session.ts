import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { getRepo, isLocal, type Repository } from '@/repo'
import type { AppUser } from '@/repo/types'

export const useSession = defineStore('session', () => {
  const repo = shallowRef<Repository | null>(null)
  const user = ref<AppUser | null>(null)
  const ready = ref(false)
  let initPromise: Promise<void> | null = null

  const mode = computed(() => repo.value?.mode ?? 'local')
  const signedIn = computed(() => !!user.value)

  function init() {
    if (!initPromise) {
      initPromise = (async () => {
        const r = await getRepo()
        repo.value = r
        user.value = await r.currentUser()
        r.onAuthChange((u) => (user.value = u))
        ready.value = true
      })()
    }
    return initPromise
  }

  function r(): Repository {
    if (!repo.value) throw new Error('Veri katmanı hazır değil.')
    return repo.value
  }

  async function startGuest(name: string) {
    const rp = r()
    if (!isLocal(rp)) throw new Error('Bu mod yalnızca yerel kullanım içindir.')
    user.value = await rp.startGuest(name)
  }

  async function signIn(email: string, password: string) {
    await r().signInWithPassword(email.trim(), password)
    user.value = await r().currentUser()
  }

  async function signUp(email: string, password: string, name: string) {
    const res = await r().signUp(email.trim(), password, name.trim())
    user.value = await r().currentUser()
    return res
  }

  async function signOut() {
    await r().signOut()
    user.value = null
    localStorage.removeItem('cheasy:workspace')
  }

  async function rename(name: string) {
    await r().updateDisplayName(name)
    if (user.value) user.value = { ...user.value, display_name: name }
  }

  return { repo, user, ready, mode, signedIn, init, r, startGuest, signIn, signUp, signOut, rename }
})
