import ts from 'typescript';

/** Every text the code hands to `t`, `tx` or `msg`, read from the source itself. */
export function readKeys(file: string, source: string): { keys: string[]; notLiteral: string[] } {
  const keys: string[] = [];
  const notLiteral: string[] = [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(t|tx|msg)$/.test(node.expression.text)) {
      const first = node.arguments[0];
      if (first && ts.isStringLiteralLike(first)) keys.push(first.text);
      else notLiteral.push(node.getText());
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return { keys, notLiteral };
}
