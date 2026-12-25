/** Who wrote the page, by its address. */
const publishers: [string, string][] = [
  ['attack.mitre.org', 'MITRE ATT&CK'], ['owasp.org', 'OWASP'], ['nist.gov', 'NIST'], ['cisa.gov', 'CISA'], ['rfc-editor.org', 'RFC'],
  ['iana.org', 'IANA port registry'], ['learn.microsoft.com', 'Microsoft Learn'], ['manpages.ubuntu.com', 'Ubuntu manual'],
  ['ubuntu.com', 'Ubuntu documentation'], ['docs.redhat.com', 'Red Hat documentation'], ['rockylinux.org', 'Rocky Linux documentation'],
  ['man7.org', 'Linux manual'], ['firewalld.org', 'firewalld documentation'], ['readthedocs.io', 'DNF documentation'],
  ['sudo.ws', 'sudo manual'], ['kernel.org', 'Linux kernel documentation'], ['debian.org', 'Debian documentation'],
  ['apache.org', 'Apache documentation'], ['zeek.org', 'Zeek documentation'], ['nmap.org', 'Nmap documentation'],
]

/** A manual page or an RFC is named too, such as "chmod" or "RFC 5280". */
function sourceName(url: string) {
  const { hostname, pathname, hash } = new URL(url)
  const publisher = publishers.find(([host]) => hostname === host || hostname.endsWith(`.${host}`))?.[1] ?? hostname
  if (publisher === 'RFC') return `RFC ${pathname.match(/rfc(\d+)/)?.[1] ?? ''}`
  // A NIST publication is long, so say which one and which page of the file.
  const nist = pathname.match(/(800-\d+)(?:r\d)?\.pdf$/)
  if (publisher === 'NIST' && nist) return `NIST SP ${nist[1]}${hash.replace('#page=', ', page ')}`
  const page = publisher.endsWith('manual') ? pathname.match(/\/([^/]+?)\.\d\w*(\.html)?$/)?.[1] : undefined
  return page ? `${publisher}, ${page}` : publisher
}

/** The page an explanation was checked against. It is extra reading: nothing here needs the internet. */
export default function SourceLink({ url }: { url: string }) {
  if (!url) return null
  return <p className="mt-1 text-sm text-muted">Source: <a className="underline" href={url} target="_blank" rel="noreferrer">{sourceName(url)}</a></p>
}
