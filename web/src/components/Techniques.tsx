import { techniqueName, techniqueUrl } from '../lib/attack'

/** ATT&CK techniques by id and name, each linked to its page. Only shown once a job is over. */
export default function Techniques({ ids }: { ids: string[] }) {
  return <>{ids.map((id, i) => (
    <span key={id}>{i > 0 && ', '}<a className="underline" href={techniqueUrl(id)} target="_blank" rel="noreferrer">{techniqueName(id)}</a></span>
  ))}</>
}
