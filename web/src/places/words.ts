/** One line for each term the 3D jobs use, shown when somebody asks what the words mean. */
const WORDS: [term: string, found: RegExp, means: string][] = [
  ['Firewall', /firewall/i, 'The guard between your network and the internet. It decides which connections get through.'],
  ['Port forward', /port forward|forward 3389/i, 'A firewall rule that passes connections from the internet on to one machine inside.'],
  ['Port 3389', /3389/, 'The network door that remote desktop listens on.'],
  ['Remote desktop', /remote desktop/i, 'Using a computer’s screen and keyboard from somewhere else.'],
  ['IP address', /address/i, 'The number that says where a machine is on a network, such as 10.20.1.15.'],
  ['Domain name', /domain name|internet domain/i, 'A name such as example.com that stands for an address.'],
  ['DNS lookup', /DNS/, 'Asking for the address behind a domain name.'],
  ['Domain controller', /domain controller/i, 'The server that keeps the accounts and passwords of a Windows network.'],
  ['Isolate', /isolat/i, 'Cutting a machine off the network so nothing can reach it and it can reach nothing.'],
  ['Log', /\blogs?\b/i, 'The list a computer keeps of what happened and when.'],
  ['Backup', /backup/i, 'A separate copy of files, kept so they can be put back.'],
  ['Service', /service/i, 'A program that runs in the background, often starting by itself.'],
  ['Scheduled task', /scheduled task|ScheduledTask/i, 'A command the computer runs by itself at set times.'],
  ['Switch', /switch/i, 'The box that network cables plug into. It passes traffic between them.'],
  ['Switch port', /port/i, 'One socket on a switch, with its own settings.'],
  ['VLAN', /VLAN/i, 'A separate network inside one switch. Machines on different VLANs cannot talk without a router.'],
  ['Port security', /port security|port-security/i, 'A switch port that accepts only the first device it sees.'],
  ['Gateway', /gateway/i, 'The address a machine sends traffic to when it is meant for another network.'],
  ['UPS', /\bUPS\b/, 'A battery box that keeps equipment running through a power cut.'],
  ['Share', /\bshare/i, 'A folder that other computers can open over the network.'],
  ['NTFS permissions', /NTFS|folder permissions/i, 'Who may read or change a folder, set on the disk itself.'],
  ['Group', /\bgroup\b/i, 'A named set of accounts that get the same permissions.'],
  ['Breaker', /breaker|B4\b/i, 'A switch in the power board that turns itself off when too much current flows.'],
  ['Feed A and feed B', /feed [AB]\b/i, 'Two separate power supplies to a server, so one can fail.'],
  ['Mirror', /mirror/i, 'Two drives holding the same files, so one can die without losing them.'],
  ['SMART readings', /smart/i, 'A drive’s own report of its health.'],
]

/** The terms that appear in what a job says. */
export const wordsIn = (text: string) => WORDS.filter(([, found]) => found.test(text)).map(([term, , means]) => ({ term, means }))
