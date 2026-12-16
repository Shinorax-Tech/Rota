import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const modPromise = import('../../../scripts/generate-api-client.mjs')
const repoRoot = join(import.meta.dirname, '../../..')

test('contract validator accepts product OpenAPI 3.1 spec and detects drift', async () => {
  const { validateOpenApiSpec, generateContractArtifacts } = await modPromise
  const specText = readFileSync(join(repoRoot, 'packages/api-contract/openapi.yaml'), 'utf8')
  const validation = validateOpenApiSpec(specText)
  assert.equal(validation.ok, true, `Contract validation failed: ${validation.errors.join('; ')}`)

  const artifacts = generateContractArtifacts(specText)
  const tsCurrent = readFileSync(join(repoRoot, 'packages/api-contract/generated/contract.ts'), 'utf8').replaceAll('\r\n', '\n')
  const dartCurrent = readFileSync(join(repoRoot, 'apps/client/lib/core/api/api_client.g.dart'), 'utf8').replaceAll('\r\n', '\n')
  assert.equal(tsCurrent, artifacts.ts)
  assert.equal(dartCurrent, artifacts.dart)
})

test('contract validator rejects missing ErrorEnvelope, duplicate operationId, and unsafe examples', async () => {
  const { validateOpenApiSpec } = await modPromise
  const badSpec = `
openapi: 3.0.3
info:
  title: Bad
  version: 0.1.0
paths:
  /bad/path:
    get:
      operationId: dupOp
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
              example:
                email: realuser@gmail.com
    post:
      operationId: dupOp
      responses:
        '200':
          description: ok
`
  const result = validateOpenApiSpec(badSpec)
  assert.equal(result.ok, false)
  assert.ok(result.errors.some((e) => e.includes('3.1.0')))
  assert.ok(result.errors.some((e) => e.includes('/api/v1/')))
  assert.ok(result.errors.some((e) => e.includes('dupOp')))
  assert.ok(result.errors.some((e) => e.includes('example')))
})
