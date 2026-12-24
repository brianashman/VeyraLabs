# Kestrel Freight: the bay that went quiet

A small warehouse, Tuesday 07:40. Labels will not print, the loading-bay scanners are offline, and the first lorry
is due at 08:30. You have the run of the building.

## Who works there
- **Priya Nair**, shift manager. Sure the server has crashed.
- **Vic Doyle**, electrician. Fitted a camera on Monday at 17:30 and went home.
- **Dana Cole**, packer. Prints the parcel labels.
- **A visiting driver**, waiting at reception on the guest Wi-Fi.

## What really happened
Vic needed a switch port for the new camera. He pulled several patch leads, then put them back "by colour" and from
the old port map on the cabinet door. Guest Wi-Fi had a blue lead like the stock devices, because the yellow ones had
run out. So:

| Lead | Should be on | Vic left it on | Effect |
|---|---|---|---|
| Scanner access point | port 3 (stock) | port 6 (shut down) | No power, no scanners |
| New camera | port 9 or 10 (cameras) | port 3 (stock) | A camera on the stock network |
| Label printer | port 4 or 5 (stock) | port 7 (guest) | No labels |
| Guest Wi-Fi | port 7 or 8 (guest) | port 4 (stock) | **Visitors can reach the stock server** |

He tested only that the office PC was online.

## Evidence
| Clue | Where | What it says | Why it matters |
|---|---|---|---|
| Sticky note | Priya's monitor, dispatch office | "Server's down AGAIN. Restart it?" | **Wrong theory** |
| Stock system screen | Dispatch office | Server up, office PC connected, printer and scanners unreachable | The server is not the problem |
| Work order | Dispatch office tray | Camera fitted 17:30, "moved a few leads, put back by colour" | What changed, and when |
| Change log | Comms room wall | In November scanners moved from port 6 to 3, port 6 shut down | **Disagrees** with the port map |
| Port map | Cabinet door | Scanners on port 6 (dated March) | **Out of date**, and why Vic used 6 |
| Cable colour poster | Comms room | Blue stock, yellow guest, red cameras | Why "by colour" went wrong |
| Note on the yellow reel | Comms room shelf | "None left, used blue for guest" | The colour of the guest lead lies |
| Switch console | Laptop by the cabinet | Port status, VLANs, what each port sees | **The truth**, live |
| Printer's test label | Press the button, packing bench | Its address is 192.168.20.x | It is on the guest network |
| Access point | Column in the bay | Light off | No power from its port |
| Driver's phone | Reception | Guest Wi-Fi shows the stock sign-in page | The security hole nobody reported |
| Visitor book | Reception | A haulier saw the stock page at 07:25 | A second witness to the hole |
| Handheld scanner | Charging table | No network | What the bay staff see |

## Tools
- **Cable tracer.** Some patch panel labels have faded. Clip the tracer on a device's wall socket and its panel
  port lights up.
- **Patch leads.** Pull one out of the switch, carry it, push it into another port.
- **Morning check.** Run it from the notebook. It tests what can reach what, so any arrangement that works passes.

## Solving it
The check must show: printer, scanners and office PC reach the stock server, the camera is on the camera network,
visitors cannot reach stock, and the internet link is up. Then say what happened.

## What is simulated
Veyra has no engine for switches, so the network is a model in the browser (`net.ts`). Grading reads that model, not
your clicks. No real machine is involved.
