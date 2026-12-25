import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const src = path.resolve("src");
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() && entry.name !== "generated" ? files(path.join(dir, entry.name)) :
    entry.isFile() && /\.tsx?$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
}
const violations = [];
const feature = (file) => file.startsWith("features/") ? file.split("/")[1] : null;
for (const absolute of files(src)) {
  const file = path.relative(src, absolute).replaceAll(path.sep, "/");
  const ast = ts.createSourceFile(file, fs.readFileSync(absolute, "utf8"), ts.ScriptTarget.Latest, true);
  const inspect = (node) => {
    let name;
    const isTransport = file.startsWith("app/") || file.startsWith("server/api/routers/");
    if (isTransport && ts.isPropertyAccessExpression(node)) {
      const base = node.expression.getText(ast);
      if (base === "prisma" || base === "ctx.db") violations.push(file + " -> direct database access " + node.getText(ast));
    }
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) name = node.moduleSpecifier.text;
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) name = node.arguments[0].text;
    if (name && (name.startsWith("@/") || name.startsWith("."))) {
      const target = name.startsWith("@/") ? name.slice(2) : path.posix.normalize(path.posix.join(path.posix.dirname(file), name));
      const own = feature(file), other = feature(target);
      if (own && (target.startsWith("app/") || target.startsWith("server/"))) violations.push(file + " -> " + target);
      if (other && own !== other && target !== "features/" + other && target !== "features/" + other + "/index") violations.push(file + " -> private " + target);
      if (file.startsWith("server/modules/") && !file.endsWith(".test.ts") && (target.startsWith("app/") || target.startsWith("server/api/") || target.startsWith("server/db"))) violations.push(file + " -> " + target);
      if (file.startsWith("components/ui/") && other) violations.push(file + " -> feature " + target);
    }
    ts.forEachChild(node, inspect);
  };
  inspect(ast);
}
if (violations.length) { console.error(violations.join("\n")); process.exit(1); }
console.log("Feature public imports and transport database boundaries OK");
