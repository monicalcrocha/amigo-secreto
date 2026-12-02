// Sorteio com restrições.
// - ninguém tira a si próprio
// - pessoas do mesmo grupo de exclusão não se tiram entre si
// - não há pares mútuos (se A dá a B, B não dá a A)
// - se possível, evita repetir o par do ano anterior (restrição "suave")

export type Pair = { giver: number; receiver: number };

function shuffle<T>(a: T[]): T[] {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function solve(ids: number[], forbidden: Set<string>, noMutual: boolean): Pair[] | null {
  const key = (a: number, b: number) => `${a}>${b}`;
  // Ordena quem dá pelo número de opções (mais restrito primeiro), com desempate aleatório
  const options = new Map<number, number[]>();
  for (const g of ids) options.set(g, ids.filter((r) => r !== g && !forbidden.has(key(g, r))));
  const givers = shuffle(ids).sort((a, b) => options.get(a)!.length - options.get(b)!.length);

  const taken = new Set<number>();
  const result = new Map<number, number>();
  let steps = 0;

  const bt = (i: number): boolean => {
    if (++steps > 200000) return false;
    if (i === givers.length) return true;
    const g = givers[i];
    for (const r of shuffle(options.get(g)!)) {
      if (taken.has(r)) continue;
      if (noMutual && result.get(r) === g) continue;
      taken.add(r);
      result.set(g, r);
      if (bt(i + 1)) return true;
      taken.delete(r);
      result.delete(g);
    }
    return false;
  };

  return bt(0) ? givers.map((g) => ({ giver: g, receiver: result.get(g)! })) : null;
}

export function draw(
  ids: number[],
  groups: number[][],
  previous: Pair[] = []
): Pair[] | null {
  const hard = new Set<string>();
  for (const g of groups)
    for (const a of g) for (const b of g) if (a !== b) hard.add(`${a}>${b}`);

  const soft = new Set(hard);
  for (const p of previous) soft.add(`${p.giver}>${p.receiver}`);

  return solve(ids, soft, true) ?? solve(ids, hard, true) ?? solve(ids, hard, false);
}
