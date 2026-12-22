import { useCapabilities } from '../lib/studio'
import { cn } from './ui'

/** What the saved model reports it can do. Things it cannot do are shown greyed out. */
export default function ModelAbilities({ model }: { model: string }) {
  const { data, error } = useCapabilities(model)
  if (error) return null // the connection test already explains an unreachable server
  if (!data) return <p className="text-sm text-muted">Checking what the model can do…</p>
  const abilities = [['Read pictures', data.vision], ['Switch thinking on and off', data.thinking]] as const
  return (
    <div className="text-sm">
      <p className="font-semibold">{data.model}{data.contextLength > 0 && <span className="font-normal text-muted"> · reads up to {data.contextLength.toLocaleString()} tokens</span>}</p>
      <ul className="mt-1">
        {abilities.map(([label, on]) => (
          <li key={label} className={cn(!on && 'text-muted line-through opacity-60')}>{label}<span className="sr-only">{on ? ': supported' : ': not supported'}</span></li>
        ))}
      </ul>
      {!data.known && <p className="mt-1 text-muted">This server does not describe its models, so extra features stay off. LM Studio does.</p>}
    </div>
  )
}
