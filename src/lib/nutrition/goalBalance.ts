/** Ce qu'il reste d'un objectif, ou de combien il est dépassé (jamais les deux), et la part remplie. */
export function goalBalance(goal: number, eaten: number) {
  const left = Math.round(goal - eaten);
  return {
    left: Math.max(0, left),
    over: Math.max(0, -left),
    ratio: goal > 0 ? Math.min(1, Math.max(0, eaten / goal)) : 0,
  };
}
