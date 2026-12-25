# Security

Veyra Labs is a single-user tool for your own computer.

- It listens on `localhost` only and has no sign-in. Do not expose it with port forwarding or a reverse proxy.
- Lab VMs should be disposable: the lab user has passwordless sudo, and exercises deliberately break things.
- Use **NAT** while installing a VM and **Host-only** for exercises. Avoid Bridged, which puts the VM on your
  home network. Host-only still lets the VM reach services on your computer that listen on that network.
- The lab SSH key has no passphrase. Do not use it for anything else.
- History, explanations and any AI API key are stored unencrypted in the data folder. Settings, Advanced, Delete data can remove them.
- The 3D places keep their progress and reports in your browser. Delete data and progress export include them.
- A remote AI endpoint receives your explanations and questions. Do not type real passwords or secrets into them.
- The setup script gives whoever holds the lab key root access to that VM. Read it before you run it.
