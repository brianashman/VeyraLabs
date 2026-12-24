import { addressOf, linked, reaches, vlanName, vlanOf, type Site } from '../../site/model'
import { isBench } from './site'

/** Everything in the warehouse that can be read. What some of them say follows the network. */
export type ReadId = 'sticky' | 'system' | 'order' | 'changes' | 'portmap' | 'colours' | 'reel' | 'label' | 'accesspoint' | 'phone' | 'driver' | 'handheld'

/** `lines` is what shows on the thing in the room, `note` what goes in the notebook. */
export type Reading = { name: string; title: string; lines: string[]; text: string[]; note: string; paper?: string }

/** What stays blank while the second job is done: it belongs to the outage. */
export const outageOnly: ReadId[] = ['sticky', 'changes', 'colours', 'reel', 'driver']
export const readable = (id: ReadId, site: Site) => !(isBench(site) || site.power) || !outageOnly.includes(id)

export function read(id: ReadId, c: Site): Reading {
  const print = reaches(c, 'printer', 'server'), scan = reaches(c, 'scanners', 'server')
  if (isBench(c) && id === 'order') return { name: 'Work order in the tray', title: 'Work order: packing bench 2', lines: ['BENCH 2', 'A8 printer: STOCK', 'A9 access point: STOCK', 'A10 camera: CAMERAS', 'Secure, shut spares, save.'], text: ['Cable bench 2 from panel sockets A8 (printer), A9 (access point) and A10 (camera).', 'Printer and access point on STOCK, camera on CAMERAS. Give each a static address.', 'Port security on the three new ports. Shut every unused port. Visitors stay apart. Save the configuration.'], note: 'Bench 2: A8 printer and A9 access point on STOCK, A10 camera on CAMERAS, static addresses, port security, spares shut, saved.' }
  if (isBench(c) && id === 'portmap') return { name: 'Address plan on the cabinet door', title: 'Address plan', lines: ['ADDRESS PLAN', 'STOCK    192.168.10.0/24', 'CAMERAS  192.168.30.0/24', 'Gateway .1', 'Static .20 to .99'], text: ['STOCK is 192.168.10.0/24 and CAMERAS is 192.168.30.0/24. The gateway is .1.', 'Fixed addresses go in .20 to .99. DHCP hands out .100 to .199.', 'Taken: server .11, office PC .21, scanner AP .31, printer .41, bay camera .61.'], note: 'Static range .20 to .99, gateway .1, mask /24. Taken: .11 .21 .31 .41 (stock), .61 (cameras).' }
  if (c.power && id === 'order') return { name: 'Work order in the tray', title: 'Work order: comms room power', lines: ['POWER, COMMS ROOM', 'Dark 3 times', 'this week.', 'UPS beeps first.', 'Spare on shelf.'], text: ['“The comms room has gone dark three times this week. The battery backup beeps just before.”', '“There is a spare battery on the shelf. Please do not just pull plugs: the stock server hated that last time.”'], note: 'The UPS beeps before the room goes dark. A spare battery is on the comms room shelf.' }
  switch (id) {
    case 'sticky': return { name: 'Sticky note on the desk', title: 'Priya’s note', paper: '#f2df7a', lines: ['Server’s down', 'AGAIN.', 'Restart it?'], text: ['“Server’s down AGAIN. No labels, no scanners. Restart it? — P”'], note: 'Priya thinks the stock server crashed.' }
    case 'system': return { name: 'Stock system screen', title: 'Stock system', paper: '#dfe8ea', lines: ['STOCK SYSTEM   up', `Office PC      online`, `PACK-01 printer ${print ? 'online' : 'UNREACHABLE'}`, `Bay scanners    ${scan ? 'online' : 'OFFLINE'}`],
      text: ['The stock system is running, and this office PC is talking to it.', `Label printer PACK-01: ${print ? 'online.' : 'unreachable. Last label: Monday 17:12.'}`, `Loading-bay scanners: ${scan ? 'online.' : 'offline since Monday 17:36.'}`], note: scan && print ? 'The stock system sees the printer and the scanners.' : 'The server is up. It lost the scanners at 17:36 on Monday.' }
    case 'order': return { name: 'Work order in the tray', title: 'Electrician’s work order', lines: ['WORK ORDER  Mon 17:30', 'Fit camera over bay.', 'Needed a port. Moved a few', 'leads, put back by colour.', 'Tested: office PC online. VD'], text: ['Monday 17:30. Fit camera over the loading bay.', '“Needed a port on the switch. Moved a few leads, put them back by colour, used the map on the door.”', '“Tested: office PC online. — V. Doyle”'], note: 'On Monday at 17:30 leads were moved by colour and by the door map. Only the office PC was tested.' }
    case 'changes': return { name: 'Change log on the wall', title: 'Network change log', lines: ['CHANGE LOG', '12 Nov  Scanner AP moved', 'port 6 → port 3.', 'Port 6 shut down.', 'Map on door: not updated'], text: ['12 November: “Moved the scanner access point from port 6 to port 3. Shut port 6 down.”', 'Underneath, in another pen: “map on the door still old”.'], note: 'Scanners belong on port 3. Port 6 has been shut since November.' }
    case 'portmap': return { name: 'Port map on the cabinet door', title: 'Port map', lines: ['SWITCH PORTS   March', '1 server    2 office', '4 printer   6 scanners', '7 guest     9 camera', '11 router'], text: ['A printed map, dated March:', '1 server, 2 office PC, 4 label printer, 6 scanners, 7 guest Wi-Fi, 9 camera (planned), 11 router.'], note: 'The door map (March) puts the scanners on port 6.' }
    case 'colours': return { name: 'Cable colour poster', title: 'Cable colours', paper: '#e9edf2', lines: ['LEAD COLOURS', 'BLUE    stock', 'YELLOW  guest', 'RED     cameras'], text: ['Blue leads: stock. Yellow leads: guest. Red leads: cameras.'], note: 'House rule: blue for stock, yellow for guest, red for cameras.' }
    case 'reel': return { name: 'Note on the empty cable box', title: 'The yellow cable box', paper: '#f2df7a', lines: ['No yellow left.', 'Used BLUE for', 'guest Wi-Fi!'], text: ['An empty box of yellow leads. A note: “No yellow left. Used blue for the guest Wi-Fi.”'], note: 'The guest Wi-Fi lead is blue, so colour does not tell it apart.' }
    case 'label': {
      const ip = addressOf(c, 'printer')
      return { name: 'Label printer: print a test label', title: 'Test label', lines: ['PACK-01 TEST', `IP ${ip}`, linked(c, 'printer') ? `network ${vlanName(c, vlanOf(c, 'printer'))}` : 'NO LINK', print ? 'server: OK' : 'server: no answer'], text: ['The printer’s own test label:', `Address: ${ip}`, `Stock server: ${print ? 'answers' : 'no answer'}`], note: `The label printer has address ${ip}${print ? ' and reaches the server.' : '; stock addresses start 192.168.10.'}` }
    }
    case 'accesspoint': {
      const on = linked(c, 'scanners')
      return { name: 'Scanner access point', title: 'Access point on the pillar', lines: [on ? '● ON' : '○ off'], text: [on ? 'Its light is on.' : 'Its light is off. It takes its power from the switch port it is plugged into.'], note: on ? 'The scanner access point is powered.' : 'The scanner access point has no power: its port gives it nothing.' }
    }
    case 'handheld': return { name: 'Handheld scanner', title: 'Handheld scanner', paper: '#dfe8ea', lines: scan ? ['READY', 'synced'] : linked(c, 'scanners') ? ['Wi-Fi ok', 'no server'] : ['NO NETWORK'], text: [scan ? 'Ready. Stock list synced.' : linked(c, 'scanners') ? 'Wi-Fi connects, but the server does not answer.' : '“No network.” There is no Wi-Fi to join.'], note: scan ? 'The handhelds sync.' : 'The handhelds cannot reach anything.' }
    case 'phone': {
      const bad = reaches(c, 'guest', 'server')
      return { name: 'Driver’s phone on the counter', title: 'The driver’s phone', paper: '#e9edf2', lines: bad ? ['KESTREL-GUEST', `IP ${addressOf(c, 'guest')}`, 'Kestrel Stock', '[ Staff sign in ]'] : ['KESTREL-GUEST', `IP ${addressOf(c, 'guest')}`, 'Internet only'], text: bad ? ['Connected to KESTREL-GUEST, the visitors’ Wi-Fi.', `Address: ${addressOf(c, 'guest')}`, 'The browser is showing “Kestrel Stock: staff sign in”.'] : ['Connected to KESTREL-GUEST. The stock page does not load.', `Address: ${addressOf(c, 'guest')}`], note: bad ? 'Visitors on the guest Wi-Fi can open the stock system. Nobody has reported it.' : 'The guest Wi-Fi no longer reaches the stock system.' }
    }
    case 'driver': return { name: 'Visitor book', title: 'Visitor book', lines: ['07:25  Sam, haulier', '"Wi-Fi opens your', 'stock page? Is that', 'meant to happen?"'], text: ['07:25, a haulier has written beside their name: “Your Wi-Fi opens some stock page. Is that meant to happen?”'], note: 'A visitor saw the stock page from the guest Wi-Fi at 07:25.' }
  }
}


/** Where to look, what to look for, then what to do: for somebody who is stuck. */
export const HINTS: Record<'outage' | 'double' | 'uplink' | 'bench' | 'power', string[]> = {
  double: [
    'Where to look: the switch console, the cable colour poster and the change log. The map on the cabinet door is old.',
    'At the switch console type: show interfaces status   and: show mac address-table   Find each device that sits on the wrong network or a shut port.',
    'Stock equipment belongs on ports 1 to 5, guest Wi-Fi on 7 or 8, cameras on 9 or 10. Three leads are in the wrong place: the guest Wi-Fi, the scanner access point and the label printer.',
    'When everything works, keep it through a power cut. At the switch type: write memory',
  ],
  uplink: [
    'Where to look: the network cabinet. Is every lead plugged in?',
    'At the switch console type: show interfaces status   Port 11 is the uplink to the router, and nothing is connected to it.',
    'The router’s yellow lead goes in port 11. Then check the others: the label printer belongs on a STOCK port (1 to 5) and the guest Wi-Fi on 7 or 8.',
    'When everything works, keep it through a power cut. At the switch type: write memory',
  ],
  outage: [
    'Where to look: the change log, the colour poster and the electrician’s work order. The map on the cabinet door is old.',
    'At the switch console type: show interfaces status   Look for a port that is “disabled”, and for a device on a port whose VLAN is wrong for it.',
    'Stock equipment belongs on ports 1 to 5 (VLAN 10), guest Wi-Fi on 7 or 8 (VLAN 20), cameras on 9 or 10 (VLAN 30). The scanner access point moved to port 3 in November. Move the leads to match.',
    'When everything works, keep it through a power cut. At the switch type: write memory',
  ],
  bench: [
    'Where to look: the work order in the tray and the address plan on the cabinet door.',
    'Plug each new lead into a free switch port. At the switch type: configure terminal, then interface gi0/<port>, then switchport access vlan 10 (printer and access point) or 30 (camera), then switchport port-security',
    'Give each new device a fixed address from .20 to .99 that is not taken, mask 255.255.255.0, gateway .1. Use the device’s own setup screen.',
    'Shut every port with nothing on it: interface gi0/<port>, then shutdown. Then type: end, then write memory',
  ],
  power: [
    'Where to look: the battery box (UPS), its lamps and the work order. It beeps before the room goes dark.',
    'The camera was moved this morning and the switch never saved it. At the switch type: write memory   before the switch loses power.',
    'Do not pull power from anything running. Shut the server down first, then switch the switch off, then change the worn battery for the spare on the shelf.',
    'Turn the UPS back on, start the switch and the server, and check the label printer, scanners and camera.',
  ],
}
