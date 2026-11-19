#!/usr/bin/env node
// Worker factice pour les tests : ne fait aucun appel reseau.
const prompt = process.argv[2] ?? ''

if (prompt.includes('sleep')) {
  setTimeout(() => process.exit(0), 30000)
} else if (prompt.includes('fail')) {
  process.stderr.write('echec simule\n')
  process.exit(1)
} else {
  process.stdout.write(`ok:${prompt}\n`)
  process.exit(0)
}
