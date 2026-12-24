import { address, linked, portOf, reaches, vlanName, type Cabling, type DeviceId } from './net'

/** Everything in the warehouse that can be read. What some of them say follows the cabling. */
export type ReadId = 'sticky' | 'system' | 'order' | 'changes' | 'portmap' | 'colours' | 'reel' | 'label' | 'accesspoint' | 'phone' | 'driver' | 'handheld'

/** `lines` is what shows on the thing in the room, `note` what goes in the notebook. */
export type Reading = { name: string; title: string; lines: string[]; text: string[]; note: string; paper?: string }

export function read(id: ReadId, c: Cabling): Reading {
  const print = reaches(c, 'printer', 'server'), scan = reaches(c, 'scanners', 'server')
  switch (id) {
    case 'sticky': return { name: 'Sticky note on the monitor', title: 'Priya’s note', paper: '#f2df7a', lines: ['Server’s down', 'AGAIN.', 'Restart it?'], text: ['“Server’s down AGAIN. No labels, no scanners. Restart it? — P”'], note: 'Priya thinks the stock server crashed.' }
    case 'system': return { name: 'Stock system screen', title: 'Stock system', paper: '#dfe8ea', lines: ['STOCK SYSTEM   up', `Office PC      online`, `PACK-01 printer ${print ? 'online' : 'UNREACHABLE'}`, `Bay scanners    ${scan ? 'online' : 'OFFLINE'}`],
      text: ['The stock system is running, and this office PC is talking to it.', `Label printer PACK-01: ${print ? 'online.' : 'unreachable. Last label: Monday 17:12.'}`, `Loading-bay scanners: ${scan ? 'online.' : 'offline since Monday 17:36.'}`], note: scan && print ? 'The stock system sees the printer and the scanners.' : 'The server is up. It lost the scanners at 17:36 on Monday.' }
    case 'order': return { name: 'Work order in the tray', title: 'Electrician’s work order', lines: ['WORK ORDER  Mon 17:30', 'Fit camera over bay.', 'Needed a port. Moved a few', 'leads, put back by colour.', 'Tested: office PC online. VD'], text: ['Monday 17:30. Fit camera over the loading bay.', '“Needed a port on the switch. Moved a few leads, put them back by colour, used the map on the door.”', '“Tested: office PC online. — V. Doyle”'], note: 'On Monday at 17:30 leads were moved by colour and by the door map. Only the office PC was tested.' }
    case 'changes': return { name: 'Change log on the wall', title: 'Network change log', lines: ['CHANGE LOG', '12 Nov  Scanner AP moved', 'port 6 → port 3.', 'Port 6 shut down.', 'Map on door: not updated'], text: ['12 November: “Moved the scanner access point from port 6 to port 3. Shut port 6 down.”', 'Underneath, in another pen: “map on the door still old”.'], note: 'Scanners belong on port 3. Port 6 has been shut since November.' }
    case 'portmap': return { name: 'Port map on the cabinet door', title: 'Port map', lines: ['SWITCH PORTS   March', '1 server    2 office', '4 printer   6 scanners', '7 guest     9 camera', '11 router'], text: ['A printed map, dated March:', '1 server, 2 office PC, 4 label printer, 6 scanners, 7 guest Wi-Fi, 9 camera (planned), 11 router.'], note: 'The door map (March) puts the scanners on port 6.' }
    case 'colours': return { name: 'Cable colour poster', title: 'Cable colours', paper: '#e9edf2', lines: ['LEAD COLOURS', 'BLUE    stock', 'YELLOW  guest', 'RED     cameras'], text: ['Blue leads: stock. Yellow leads: guest. Red leads: cameras.'], note: 'House rule: blue for stock, yellow for guest, red for cameras.' }
    case 'reel': return { name: 'Note on the empty cable box', title: 'The yellow cable box', paper: '#f2df7a', lines: ['No yellow left.', 'Used BLUE for', 'guest Wi-Fi!'], text: ['An empty box of yellow leads. A note: “No yellow left. Used blue for the guest Wi-Fi.”'], note: 'The guest Wi-Fi lead is blue, so colour does not tell it apart.' }
    case 'label': {
      const ip = address(c, 'printer')
      return { name: 'Label printer: print a test label', title: 'Test label', lines: ['PACK-01 TEST', `IP ${ip.split(' ')[0]}`, linked(c, 'printer') ? `network ${vlanName[portOf(c, 'printer')!.vlan]}` : 'NO LINK', print ? 'server: OK' : 'server: no answer'], text: ['The printer’s own test label:', `Address: ${ip}`, `Stock server: ${print ? 'answers' : 'no answer'}`], note: `The label printer has address ${ip.split(' ')[0]}${print ? ' and reaches the server.' : '; stock addresses start 192.168.10.'}` }
    }
    case 'accesspoint': {
      const on = linked(c, 'scanners')
      return { name: 'Scanner access point', title: 'Access point on the pillar', lines: [on ? '● ON' : '○ off'], text: [on ? 'Its light is on.' : 'Its light is off. It takes its power from the switch port it is plugged into.'], note: on ? 'The scanner access point is powered.' : 'The scanner access point has no power: its port gives it nothing.' }
    }
    case 'handheld': return { name: 'Handheld scanner', title: 'Handheld scanner', paper: '#dfe8ea', lines: scan ? ['READY', 'synced'] : linked(c, 'scanners') ? ['Wi-Fi ok', 'no server'] : ['NO NETWORK'], text: [scan ? 'Ready. Stock list synced.' : linked(c, 'scanners') ? 'Wi-Fi connects, but the server does not answer.' : '“No network.” There is no Wi-Fi to join.'], note: scan ? 'The handhelds sync.' : 'The handhelds cannot reach anything.' }
    case 'phone': {
      const bad = reaches(c, 'guest', 'server')
      return { name: 'Driver’s phone on the counter', title: 'The driver’s phone', paper: '#e9edf2', lines: bad ? ['KESTREL-GUEST', `IP ${address(c, 'guest')}`, 'Kestrel Stock', '[ Staff sign in ]'] : ['KESTREL-GUEST', `IP ${address(c, 'guest').split(' ')[0]}`, 'Internet only'], text: bad ? ['Connected to KESTREL-GUEST, the visitors’ Wi-Fi.', `Address: ${address(c, 'guest')}`, 'The browser is showing “Kestrel Stock: staff sign in”.'] : ['Connected to KESTREL-GUEST. The stock page does not load.', `Address: ${address(c, 'guest')}`], note: bad ? 'Visitors on the guest Wi-Fi can open the stock system. Nobody has reported it.' : 'The guest Wi-Fi no longer reaches the stock system.' }
    }
    case 'driver': return { name: 'Visitor book', title: 'Visitor book', lines: ['07:25  Sam, haulier', '"Wi-Fi opens your', 'stock page? Is that', 'meant to happen?"'], text: ['07:25, a haulier has written beside their name: “Your Wi-Fi opens some stock page. Is that meant to happen?”'], note: 'A visitor saw the stock page from the guest Wi-Fi at 07:25.' }
  }
}

export const what = {
  ask: 'What happened?',
  choices: [
    { text: 'The stock server crashed overnight', why: 'The office PC has been talking to it all along.' },
    { text: 'The electrician put moved leads back in the wrong ports, going by colour and an old map', right: true, why: 'Port 6 had been shut since November, the guest lead was blue, and only the office PC was tested.' },
    { text: 'Someone broke in through the guest Wi-Fi and changed the switch', why: 'The switch needs a password to change, and every fault is a lead in the wrong port.' },
    { text: 'The new camera is faulty and floods the network', why: 'The camera works. It is simply in the scanners’ port.' },
  ],
}

export const jackName = (id: DeviceId) => ({ server: 'server', office: 'office PC', scanners: 'scanner access point', printer: 'label printer', guest: 'guest Wi-Fi', camera: 'bay camera', router: 'internet router' })[id]
