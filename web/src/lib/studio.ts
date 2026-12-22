import { useCallback, useEffect, useState } from 'react'
import { request } from './api'

export type Capabilities = { model: string; known: boolean; vision: boolean; thinking: boolean; contextLength: number }
export type Draft = {
  title: string; ticket: string; category: string; difficulty: number; estimatedMinutes: number
  faults: string[]; rootCause: string; exerciseId: string; removed: boolean
}
export type Message = { seq: number; role: 'user' | 'assistant'; content: string; image: string; at: string; draft: Draft | null }
export type SessionSummary = { id: string; title: string; updatedAt: string }
export type Session = { id: string; title: string; messages: Message[] }

/** Asks what the model can do, again whenever the model changes or the window is returned to. */
export function useCapabilities(model: string) {
  const [data, setData] = useState<Capabilities>()
  const [error, setError] = useState('')
  const check = useCallback(() => {
    request<Capabilities>(`/api/ai/capabilities${model ? `?model=${encodeURIComponent(model)}` : ''}`).then(
      (value) => { setData(value); setError('') },
      (e: Error) => { setData(undefined); setError(e.message) },
    )
  }, [model])
  useEffect(() => {
    setData(undefined)
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [check])
  return { data, error, check }
}

export const pictureReason = (c?: Capabilities) =>
  !c ? 'Checking what the model can do…'
    : c.vision ? ''
      : c.known ? `${c.model} cannot read pictures.`
        : 'This AI server does not say whether the model can read pictures.'

export const thinkingReason = (c?: Capabilities) =>
  !c ? 'Checking what the model can do…'
    : c.thinking ? ''
      : c.known ? `${c.model} has no thinking switch.`
        : 'This AI server does not say whether thinking can be switched.'

/** Shrinks a picture before it is sent: large screenshots cost context and add nothing. */
export async function readPicture(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Attach a PNG, JPEG or WebP picture.')
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be read.') })
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff' // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}
