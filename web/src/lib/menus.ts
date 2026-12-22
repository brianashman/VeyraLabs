/** What belongs with each main tab, so related things are reached from one place. A `#` part names a section on the page. */
export const menus = {
  Today: [
    { to: '/', label: 'Today', note: 'What to work on next' },
    { to: '/history', label: 'Recent attempts', note: 'Pick up or review past work' },
    { to: '/skills', label: 'Your skills', note: 'Where you stand' },
  ],
  Problems: [
    { to: '/problems', label: 'Tickets', note: 'Fix a broken server' },
    { to: '/problems#investigations', label: 'Investigations', note: 'Work it out from the logs' },
    { to: '/problems?view=questions', label: 'Questions', note: 'Short checks on what you practiced' },
    { to: '/create', label: 'Create a problem', note: 'Draft one with your AI model' },
  ],
  Create: [
    { to: '/create', label: 'Draft with AI', note: 'Describe what you want to practice' },
    { to: '/problems', label: 'Your problems', note: 'Where published drafts go' },
    { to: '/settings#model', label: 'AI model', note: 'Which model does the drafting' },
  ],
  Skills: [
    { to: '/skills', label: 'Your skills', note: 'Estimates from what you fixed' },
    { to: '/skills#questions', label: 'Questions by topic', note: 'What you have answered' },
    { to: '/skills#summary', label: 'Strong points', note: 'A short summary by your AI model' },
    { to: '/skills#scoring', label: 'How it is scored', note: 'What moves a skill' },
    { to: '/problems?view=questions', label: 'Practice questions', note: 'A quick way to add to a skill' },
    { to: '/history', label: 'Past attempts', note: 'What the estimates come from' },
  ],
  History: [
    { to: '/history', label: 'Attempts', note: 'Every problem you took' },
    { to: '/history#answered', label: 'Answered questions', note: 'Right and wrong answers' },
    { to: '/skills', label: 'Skills', note: 'What it adds up to' },
  ],
  Settings: [
    { to: '/settings', label: 'General', note: 'AI model and lab machines' },
    { to: '/settings#labs', label: 'Lab VMs', note: 'Register and check real machines' },
    { to: '/settings/appearance', label: 'Appearance', note: 'Themes, reading, terminal, scrolling' },
    { to: '/settings/advanced', label: 'Advanced', note: 'Limits, history and reset' },
    { to: '/settings/advanced#data', label: 'Your data', note: 'Where it is kept, and clearing it' },
  ],
}
