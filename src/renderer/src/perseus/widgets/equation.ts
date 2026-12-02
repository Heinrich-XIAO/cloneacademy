// Evaluates the simple y = f(x) equations Khan uses for locked graph figures, e.g. "3x + 2",
// "-(x-1)^2", "sqrt(x)". A small recursive-descent parser, so content is never run as code.

type Node = (x: number) => number;

/** Returns y = f(x) for an equation like "y = 3x + 2", or null when it is not understood. */
export function parseFunction(equation: string): Node | null {
  const body = equation.replace(/^\s*y\s*=/, "").trim();
  const tokens = tokenize(body);
  if (!tokens) return null;
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = (kind?: string) => {
    const t = tokens[pos];
    if (!t || (kind !== undefined && t.kind !== kind)) return null;
    pos++;
    return t;
  };

  // Each parse function returns a Node; failures return null and abort the whole parse.
  const primary = (): Node | null => {
    const t = eat();
    if (!t) return null;
    if (t.kind === "num") {
      const v = Number(t.text);
      return () => v;
    }
    if (t.kind === "x") return (x) => x;
    if (t.kind === "(") {
      const inner = expr();
      return inner && eat(")") ? inner : null;
    }
    if (t.kind === "fn") {
      const arg = eat("(") ? expr() : null;
      if (!arg || !eat(")")) return null;
      const fn = FUNCTIONS[t.text];
      return fn ? (x) => fn(arg(x)) : null;
    }
    return null;
  };

  const unary = (): Node | null => {
    if (eat("-")) {
      const inner = unary();
      return inner ? (x) => -inner(x) : null;
    }
    return power();
  };

  const power = (): Node | null => {
    const base = primary();
    if (!base) return null;
    if (!eat("^")) return base;
    const exponent = unary();
    return exponent ? (x) => base(x) ** exponent(x) : null;
  };

  // Implicit multiplication: "3x", "2(x+1)", "3sqrt(x)".
  const term = (): Node | null => {
    let left = unary();
    while (left) {
      const next = peek();
      if (next?.kind === "*" || next?.kind === "/") {
        pos++;
        const right = unary();
        if (!right) return null;
        const l = left;
        left = next.kind === "*" ? (x) => l(x) * right(x) : (x) => l(x) / right(x);
      } else if (next && (next.kind === "num" || next.kind === "x" || next.kind === "(" || next.kind === "fn")) {
        const right = unary();
        if (!right) return null;
        const l = left;
        left = (x) => l(x) * right(x);
      } else {
        break;
      }
    }
    return left;
  };

  const expr = (): Node | null => {
    let left = term();
    while (left) {
      const op = eat("+") ?? eat("-");
      if (!op) break;
      const right = term();
      if (!right) return null;
      const l = left;
      left = op.kind === "+" ? (x) => l(x) + right(x) : (x) => l(x) - right(x);
    }
    return left;
  };

  const result = expr();
  return result && pos === tokens.length ? result : null;
}

type Token = { kind: string; text: string };

const FUNCTIONS: Record<string, (v: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
};

function tokenize(src: string): Token[] | null {
  const out: Token[] = [];
  const re = /\s*(?:(\d+\.?\d*|\.\d+)|(sqrt|abs)|([x])|([-+*/^()]))/y;
  let i = 0;
  while (i < src.length) {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) return src.slice(i).trim() ? null : out;
    i = re.lastIndex;
    if (m[1]) out.push({ kind: "num", text: m[1] });
    else if (m[2]) out.push({ kind: "fn", text: m[2] });
    else if (m[3]) out.push({ kind: "x", text: m[3] });
    else if (m[4]) out.push({ kind: m[4], text: m[4] });
  }
  return out;
}
