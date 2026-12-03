import assert from 'node:assert/strict'
import { readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, sep } from 'node:path'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const manifestPath = require.resolve('ngx-better-auth/package.json')
const requireFromPackage = createRequire(manifestPath)
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
for (const name of process.argv.slice(2)) {
  assert.equal(manifest.peerDependenciesMeta?.[name]?.optional, true, `Expected optional peer: ${name}`)
  assert.throws(
    () => requireFromPackage.resolve(name),
    { code: 'MODULE_NOT_FOUND' },
    `Unexpected installed peer: ${name}`,
  )
}

const project = ts.readConfigFile('tsconfig.json', ts.sys.readFile)
assert.equal(project.error, undefined)
const { fileNames, options, errors } = ts.parseJsonConfigFileContent(project.config, ts.sys, process.cwd(), {
  skipLibCheck: false,
})
const program = ts.createProgram(fileNames, options)
const packagePath = realpathSync(dirname(manifestPath)) + sep
const declarations = program
  .getSourceFiles()
  .filter((source) => source.isDeclarationFile && realpathSync(source.fileName).startsWith(packagePath))
assert.ok(declarations.length, 'The fixture must import the packed declarations')

// Check the library declarations without making upstream dependency diagnostics part of the smoke test.
const diagnostics = [...errors, ...declarations.flatMap((source) => program.getSemanticDiagnostics(source))]
if (diagnostics.length) {
  console.error(
    ts.formatDiagnostics(diagnostics, {
      getCanonicalFileName: (fileName) => fileName,
      getCurrentDirectory: process.cwd,
      getNewLine: () => '\n',
    }),
  )
  process.exitCode = 1
} else {
  console.log('packed declarations ok without optional peers')
}
