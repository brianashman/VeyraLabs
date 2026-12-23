# Add a lesson

**Add** `src/VeyraLabs.Api/Learning/Content/<id>.lesson.json`. It is found automatically.

**Copy** `Learning/Content/addresses.lesson.json`. For Windows copy a `windows-*.lesson.json` that has `"os": "windows"`.

- `order` places it in the list. `after`: ids of lessons with a **lower** order.
- `parts`: `title`, `text` (paragraphs), and optionally `walk`: a `command`, its real `output` and a `note`.
- `checks`: `prompt`, `answer`, three `wrong`, and `why`.
- `practice`: ids of problems or projects. `investigations`: investigation ids. At least one of the two.

**Test**

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~LessonTests|FullyQualifiedName~OperatingSystemTests"
```

**Traps**

- Command output must be real: run it on a real system, or ask the owner to. Never invent it.
- A Windows lesson's id starts `windows-` and sets `"os"`.
- Say why as well as how.
- Today's "next step" is built from lessons and their `practice` lists (`Services/LearningPath.cs`): a problem in no
  list comes late in the path.
