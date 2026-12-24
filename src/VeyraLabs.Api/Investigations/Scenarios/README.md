# Added investigations

One folder each, and no code to change. `scenario.yaml`, `questions.yaml` and `answer-key.yaml` are Veyra's format and
may only use actions Veyra already has; every id starts with `veyra.core/<folder name>`. When the request is about an alert, `"opens"` names the rule in `Soc/Alerts.cs` whose alert the logs open on; only
set it when the request already says what that rule would. `lab.json` is what Veyra Labs
shows: its title and teaser must not give the answer away, and its `id` is the folder name.

These also turn up in the SOC alert queue, if one of the rules in `Soc/Alerts.cs` fires on their records. For an
intrusion, `lab.json` also needs `"intruder"`: the ids of the questions whose answers are the intruder's addresses and
accounts, such as `["q-attacker-address", "q-compromised-account"]`. Without it the queue treats the case as harmless.
