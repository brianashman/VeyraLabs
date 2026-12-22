import ConfirmButton from './ConfirmButton'

export default function DeleteProblem({ title, action }: { title: string; action: () => Promise<void> }) {
  return (
    <ConfirmButton variant="ghost" title="Delete this problem?" confirm="Delete problem"
      description={`"${title}" leaves Problems. You can restore it from Deleted at the bottom of the page. Past results, skills and any open attempt are kept.`}
      action={action}>
      Delete<span className="sr-only"> {title}</span>
    </ConfirmButton>
  )
}
