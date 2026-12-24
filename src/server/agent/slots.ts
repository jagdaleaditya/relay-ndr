const labels = {
  morning: /\b(?:morning|subah)\b|सुबह|காலை/i,
  afternoon: /\b(?:afternoon|dopahar)\b|दोपहर|மதிய/i,
  evening: /\b(?:evening|shaam|sham)\b|शाम|மாலை/i,
};
type Slot = keyof typeof labels;
const unavailable =
  /\b(?:not|no|never|unavailable|away|avoid|except|cannot|won['’]?t|can['’]?t|don['’]?t|nahin?|nhi|mat)\b|नहीं|नही|मत |வேண்டாம்|மாட்ட|இல்லை|முடியாது/i;
const days =
  /\b(?:day after tomorrow|tomorrow|today|parso|kal|aaj|in (?:3|three) days)\b|परसों|कल|आज|நாளை\s+மறுநாள்|நாளை|இன்று|மறுநாள்|\d{4}-\d{2}-\d{2}/gi;

// undefined means no slot was supplied. null explicitly invalidates any earlier choice.
export function requestedSlot(text: string): Slot | null | undefined {
  const wanted = new Set<Slot>();
  const rejected = new Set<Slot>();
  let unclear = false;
  const clauses = text.split(
    /[,;.!?।\n]+|\b(?:but|instead|lekin)\b|लेकिन|ஆனால்/i,
  );
  for (const clause of clauses) {
    const hits = (Object.keys(labels) as Slot[]).filter((s) =>
      labels[s].test(clause),
    );
    if (!hits.length) {
      if (
        unavailable.test(clause) &&
        !/\b(?:nahi[n]? (?:tha|thi|the)|was not home|wasn['’]?t home)\b/i.test(
          clause,
        )
      )
        unclear = true;
      continue;
    }
    if (hits.length > 1) return null;
    const target = unavailable.test(clause) ? rejected : wanted;
    target.add(hits[0]!);
  }
  if (!wanted.size && !rejected.size) return undefined;
  if (
    unclear ||
    wanted.size !== 1 ||
    new Set(text.toLowerCase().match(days)).size > 1
  )
    return null;
  const [choice] = wanted;
  return choice && !rejected.has(choice) ? choice : null;
}
