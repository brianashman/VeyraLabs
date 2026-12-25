/** The MITRE ATT&CK techniques named in security reports. Names as ATT&CK version 19 gives them. */
const names: Record<string, string> = {
  T1016: 'System Network Configuration Discovery', T1018: 'Remote System Discovery', T1033: 'System Owner/User Discovery',
  T1046: 'Network Service Discovery', T1049: 'System Network Connections Discovery', 'T1053.005': 'Scheduled Task',
  'T1069.002': 'Domain Groups', T1071: 'Application Layer Protocol', 'T1071.004': 'DNS', T1078: 'Valid Accounts',
  'T1078.002': 'Domain Accounts', 'T1078.003': 'Local Accounts', T1083: 'File and Directory Discovery',
  'T1087.001': 'Local Account Discovery', 'T1087.002': 'Domain Account Discovery', 'T1098.004': 'SSH Authorized Keys',
  'T1098.007': 'Additional Local or Domain Groups', T1110: 'Brute Force', 'T1110.001': 'Password Guessing',
  'T1110.003': 'Password Spraying', T1133: 'External Remote Services', T1136: 'Create Account', 'T1136.001': 'Local Account',
  T1200: 'Hardware Additions', T1486: 'Data Encrypted for Impact', 'T1543.002': 'Systemd Service', 'T1543.003': 'Windows Service',
  'T1558.003': 'Kerberoasting', 'T1685.005': 'Clear Windows Event Logs', 'T1685.006': 'Clear Linux or Mac System Logs',
}

export const techniqueName = (id: string) => names[id] ? `${id} ${names[id]}` : id
export const techniqueUrl = (id: string) => `https://attack.mitre.org/techniques/${id.replace('.', '/')}/`
