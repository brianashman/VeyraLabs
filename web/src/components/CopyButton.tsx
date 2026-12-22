import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from './ui'

/** Copies a command and shows that it did, since the clipboard itself gives no sign. */
export default function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <Button size="sm" variant="ghost" aria-label={copied ? 'Copied' : 'Copy command'} onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}>
      {copied ? <><Check size={14} strokeWidth={3} aria-hidden className="pop text-good" /><span className="text-good">Copied</span></> : <Copy size={14} aria-hidden />}
    </Button>
  )
}
