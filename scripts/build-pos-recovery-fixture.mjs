import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
// tsx pins esbuild through the committed lock; no additional runtime package.
const esbuild = require(require.resolve("esbuild", {paths:[require.resolve("tsx/package.json")]}));
const directory = process.argv[2];
if (!directory) throw new Error("Fixture output directory required");
await esbuild.build({
  entryPoints:["tests/browser/pos-recovery-fixture.tsx"],
  bundle:true, platform:"browser", jsx:"automatic",
  outfile:resolve(directory,"fixture.js"),
  define:{"process.env.NODE_ENV":'"production"'},
  plugins:[{
    name:"fixture-next-navigation",
    setup(build) {
      build.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:"fixture-next"}));
      build.onLoad({filter:/.*/,namespace:"fixture-next"},args=>({
        loader:"jsx",resolveDir:process.cwd(),contents:args.path.endsWith("navigation")
          ? 'const router={refresh(){},push(url){location.assign(url)}}; export function useRouter(){return router}'
          : 'export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}'
      }));
    }
  }]
});
writeFileSync(resolve(directory,"index.html"),'<!doctype html><html lang="id"><meta charset="utf-8"><title>Recovery fixture</title><div id="root"></div><script src="/fixture.js"></script></html>');
writeFileSync(resolve(directory,"away.html"),'<!doctype html><title>Away</title><p>Navigation fixture</p>');
