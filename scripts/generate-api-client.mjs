import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

const require = createRequire(new URL('../apps/worker/package.json', import.meta.url))
const { parse } = require('yaml')

function pascalCase(name) {
  return name.replace(/(^|[_-])([a-zA-Z0-9])/g, (_, __, c) => c.toUpperCase())
}

function resolveSchema(spec, schema) {
  if (!schema) return null
  if (schema.$ref && schema.$ref.startsWith('#/components/schemas/')) {
    const key = schema.$ref.slice('#/components/schemas/'.length)
    return { name: key, schema: spec.components?.schemas?.[key] }
  }
  return { name: null, schema }
}

function tsTypeForProp(prop) {
  switch (prop.type) {
    case 'boolean':
      return 'boolean'
    case 'integer':
    case 'number':
      return 'number'
    case 'string':
      return 'string'
    case 'array':
      return `${tsTypeForProp(prop.items ?? { type: 'unknown' })}[]`
    case 'object': {
      const props = Object.entries(prop.properties ?? {})
      const req = new Set(prop.required ?? [])
      return `{ ${props
        .map(([k, v]) => `${k}${req.has(k) ? '' : '?'}: ${tsTypeForProp(v)}`)
        .join('; ')} }`
    }
    default:
      return 'unknown'
  }
}

function dartTypeForProp(prop) {
  switch (prop.type) {
    case 'boolean':
      return 'bool'
    case 'integer':
      return 'int'
    case 'number':
      return 'double'
    case 'string':
      return 'String'
    case 'array':
      return `List<${dartTypeForProp(prop.items ?? {})}>`
    default:
      return 'Object?'
  }
}

function checkSyntheticExamples(value, path, errors) {
  if (typeof value === 'string') {
    const emailMatch = value.match(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/)
    if (emailMatch && !emailMatch[1].endsWith('.invalid')) {
      errors.push(`Non-synthetic email domain in example at ${path}: ${value}`)
    }
    if (/\b(?:pk|sk)_live_|\bwhsec_|-----BEGIN/.test(value)) {
      errors.push(`Secret pattern in example at ${path}`)
    }
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => checkSyntheticExamples(item, `${path}[${idx}]`, errors))
    return
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      checkSyntheticExamples(v, `${path}.${k}`, errors)
    }
  }
}

export function validateOpenApiSpec(specText) {
  const errors = []
  let spec
  try {
    spec = parse(specText)
  } catch (err) {
    return { ok: false, errors: [`Invalid YAML: ${err.message}`], spec: null }
  }

  if (!spec || typeof spec !== 'object') {
    return { ok: false, errors: ['OpenAPI document must be an object'], spec: null }
  }
  if (spec.openapi !== '3.1.0') {
    errors.push(`Expected openapi version 3.1.0, got ${String(spec.openapi)}`)
  }
  if (!spec.components?.securitySchemes?.session) {
    errors.push('Missing components.securitySchemes.session')
  }
  const errSchema = spec.components?.schemas?.ErrorEnvelope?.properties?.error
  const errReq = new Set(errSchema?.required ?? [])
  if (!errReq.has('code') || !errReq.has('message') || !errReq.has('requestId')) {
    errors.push('ErrorEnvelope.error must require code, message, and requestId')
  }

  const seenOpIds = new Set()
  for (const [pathKey, pathItem] of Object.entries(spec.paths ?? {})) {
    if (!pathKey.startsWith('/api/v1/') && !pathKey.startsWith('/webhooks/')) {
      errors.push(`Path must start with /api/v1/ or /webhooks/: ${pathKey}`)
    }
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = pathItem?.[method]
      if (!op) continue
      if (!op.operationId) {
        errors.push(`Missing operationId for ${method.toUpperCase()} ${pathKey}`)
      } else if (seenOpIds.has(op.operationId)) {
        errors.push(`Duplicate operationId: ${op.operationId}`)
      } else {
        seenOpIds.add(op.operationId)
      }
      if (!op.responses?.default) {
        errors.push(`Operation ${op.operationId ?? pathKey} must declare default error response`)
      }
      for (const [statusCode, resp] of Object.entries(op.responses ?? {})) {
        const jsonMedia = resp?.content?.['application/json']
        if (jsonMedia?.example !== undefined) {
          checkSyntheticExamples(jsonMedia.example, `${pathKey}.${method}.responses.${statusCode}`, errors)
        }
      }
      const reqMedia = op.requestBody?.content?.['application/json']
      if (reqMedia?.example !== undefined) {
        checkSyntheticExamples(reqMedia.example, `${pathKey}.${method}.requestBody`, errors)
      }
    }
  }

  checkSyntheticExamples(spec.components?.responses ?? {}, 'components.responses', errors)
  return { ok: errors.length === 0, errors, spec }
}

export function generateContractArtifacts(specText) {
  const validation = validateOpenApiSpec(specText)
  if (!validation.ok) {
    throw new Error(`OpenAPI validation failed:\n${validation.errors.join('\n')}`)
  }
  const spec = validation.spec
  const schemas = spec.components?.schemas ?? {}

  // Generate TypeScript contract definitions
  const tsLines = [
    '// Generated from packages/api-contract/openapi.yaml. Do not edit.',
    ''
  ]
  for (const [name, schema] of Object.entries(schemas)) {
    const props = Object.entries(schema.properties ?? {})
    const req = new Set(schema.required ?? [])
    tsLines.push(`export interface ${name} {`)
    for (const [propName, propDef] of props) {
      tsLines.push(`  ${propName}${req.has(propName) ? '' : '?'}: ${tsTypeForProp(propDef)}`)
    }
    tsLines.push('}')
    tsLines.push('')
  }

  tsLines.push('export const CONTRACT_OPERATIONS = [')
  for (const [pathKey, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = pathItem?.[method]
      if (!op) continue
      tsLines.push(`  { id: '${op.operationId}', method: '${method.toUpperCase()}', path: '${pathKey}' },`)
    }
  }
  tsLines.push('] as const')
  tsLines.push('')

  // Generate Dart client and models
  const dartLines = [
    '// Generated from packages/api-contract/openapi.yaml. Do not edit.',
    "import 'dart:convert';",
    "import 'package:http/http.dart' as http;",
    '',
    'class ApiException implements Exception {',
    '  final int statusCode;',
    '  final String code;',
    '  final String message;',
    '  final String requestId;',
    '  const ApiException({',
    '    required this.statusCode,',
    '    required this.code,',
    '    required this.message,',
    '    required this.requestId,',
    '  });',
    '',
    '  @override',
    "  String toString() => 'ApiException($statusCode, $code, $requestId): $message';",
    '}',
    ''
  ]

  for (const [name, schema] of Object.entries(schemas)) {
    if (name === 'ErrorEnvelope') continue
    const props = Object.entries(schema.properties ?? {})
    const req = new Set(schema.required ?? [])
    dartLines.push(`class ${name} {`)
    for (const [propName, propDef] of props) {
      const baseType = dartTypeForProp(propDef)
      const nullable = req.has(propName) ? '' : '?'
      dartLines.push(`  final ${baseType}${nullable} ${propName};`)
    }
    dartLines.push(`  const ${name}({`)
    for (const [propName] of props) {
      const prefix = req.has(propName) ? 'required ' : ''
      dartLines.push(`    ${prefix}this.${propName},`)
    }
    dartLines.push('  });')
    dartLines.push('')
    dartLines.push(`  factory ${name}.fromJson(Map<String, dynamic> json) => ${name}(`)
    for (const [propName, propDef] of props) {
      const baseType = dartTypeForProp(propDef)
      const isReq = req.has(propName)
      const nullable = isReq ? '' : '?'
      let expr = `json['${propName}'] as ${baseType}${nullable}`
      if (propDef.type === 'array') {
        const itemType = dartTypeForProp(propDef.items ?? {})
        if (itemType !== 'Object?') {
          expr = isReq
            ? `(json['${propName}'] as List<dynamic>).cast<${itemType}>()`
            : `(json['${propName}'] as List<dynamic>?)?.cast<${itemType}>()`
        }
      }
      dartLines.push(`    ${propName}: ${expr},`)
    }
    dartLines.push('  );')
    dartLines.push('')
    dartLines.push('  Map<String, dynamic> toJson() => {')
    for (const [propName] of props) {
      dartLines.push(`    '${propName}': ${propName},`)
    }
    dartLines.push('  };')
    dartLines.push('}')
    dartLines.push('')
  }

  dartLines.push('class RotaApiClient {')
  dartLines.push('  final Uri origin;')
  dartLines.push('  final Future<String?> Function() tokenProvider;')
  dartLines.push('  final http.Client _client;')
  dartLines.push('')
  dartLines.push('  RotaApiClient({')
  dartLines.push('    required this.origin,')
  dartLines.push('    required this.tokenProvider,')
  dartLines.push('    http.Client? client,')
  dartLines.push('  }) : _client = client ?? http.Client();')
  dartLines.push('')
  dartLines.push('  Future<Map<String, dynamic>> _request(')
  dartLines.push('    String method,')
  dartLines.push('    String path, {')
  dartLines.push('    Map<String, dynamic>? body,')
  dartLines.push('    String? idempotencyKey,')
  dartLines.push('    bool authenticated = true,')
  dartLines.push('  }) async {')
  dartLines.push('    final uri = origin.resolve(path);')
  dartLines.push('    final req = http.Request(method, uri)..followRedirects = false;')
  dartLines.push("    if (idempotencyKey != null) req.headers['Idempotency-Key'] = idempotencyKey;")
  dartLines.push('    if (authenticated) {')
  dartLines.push('      final token = await tokenProvider();')
  dartLines.push("      if (token != null && token.isNotEmpty) {")
  dartLines.push("        req.headers['Authorization'] = 'Bearer $token';")
  dartLines.push('      }')
  dartLines.push('    }')
  dartLines.push('    if (body != null) {')
  dartLines.push("      req.headers['Content-Type'] = 'application/json';")
  dartLines.push('      req.bodyBytes = utf8.encode(jsonEncode(body));')
  dartLines.push('    }')
  dartLines.push('    final streamed = await _client.send(req).timeout(const Duration(seconds: 12));')
  dartLines.push('    final bytes = await streamed.stream.toBytes().timeout(const Duration(seconds: 12));')
  dartLines.push("    final decoded = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;")
  dartLines.push('    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {')
  dartLines.push("      final err = (decoded['error'] as Map<String, dynamic>?) ?? const <String, dynamic>{};")
  dartLines.push('      throw ApiException(')
  dartLines.push('        statusCode: streamed.statusCode,')
  dartLines.push("        code: (err['code'] as String?) ?? 'HTTP_ERROR',")
  dartLines.push("        message: (err['message'] as String?) ?? 'Request failed.',")
  dartLines.push("        requestId: (err['requestId'] as String?) ?? '',")
  dartLines.push('      );')
  dartLines.push('    }')
  dartLines.push('    return decoded;')
  dartLines.push('  }')
  dartLines.push('')

  for (const [pathKey, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = pathItem?.[method]
      if (!op) continue
      const respSchema = resolveSchema(spec, op.responses?.['200']?.content?.['application/json']?.schema)
      const reqSchema = resolveSchema(spec, op.requestBody?.content?.['application/json']?.schema)
      const respName = respSchema?.name ?? pascalCase(`${op.operationId}Response`)
      const reqName = reqSchema?.name
      const isPublic = Array.isArray(op.security) && op.security.length === 0
      const hasIdempotencyKey = op.parameters?.some((p) => p.in === 'header' && p.name === 'Idempotency-Key')
      const params = [reqName ? `${reqName} input` : '', hasIdempotencyKey ? 'String idempotencyKey' : ''].filter(Boolean).join(', ')
      const bodyArg = reqName ? 'body: input.toJson(), ' : ''
      const keyArg = hasIdempotencyKey ? 'idempotencyKey: idempotencyKey, ' : ''
      dartLines.push(`  Future<${respName}> ${op.operationId}(${params}) async {`)
      dartLines.push(
        `    final data = await _request('${method.toUpperCase()}', '${pathKey}', ${bodyArg}${keyArg}authenticated: ${!isPublic});`
      )
      dartLines.push(`    return ${respName}.fromJson(data);`)
      dartLines.push('  }')
      dartLines.push('')
    }
  }
  dartLines.push('}')
  dartLines.push('')

  return {
    ts: tsLines.join('\n'),
    dart: dartLines.join('\n')
  }
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? '').replace(/\\/g, '/')}` || process.argv[1]?.endsWith('generate-api-client.mjs')) {
  const repoRoot = resolve(import.meta.dirname, '..')
  const specPath = join(repoRoot, 'packages/api-contract/openapi.yaml')
  const tsPath = join(repoRoot, 'packages/api-contract/generated/contract.ts')
  const dartPath = join(repoRoot, 'apps/client/lib/core/api/api_client.g.dart')

  const specText = readFileSync(specPath, 'utf8')
  const { ts, dart } = generateContractArtifacts(specText)

  if (process.argv.includes('--check')) {
    const tsActual = readFileSync(tsPath, 'utf8').replaceAll('\r\n', '\n')
    const dartActual = readFileSync(dartPath, 'utf8').replaceAll('\r\n', '\n')
    if (tsActual !== ts || dartActual !== dart) {
      console.error('Generated API contract artifacts are out of date. Run: node scripts/generate-api-client.mjs')
      process.exit(1)
    }
    console.log('OpenAPI 3.1 contract validation and drift check passed.')
  } else {
    mkdirSync(dirname(tsPath), { recursive: true })
    mkdirSync(dirname(dartPath), { recursive: true })
    writeFileSync(tsPath, ts)
    writeFileSync(dartPath, dart)
    console.log('Generated TypeScript and Dart API contract artifacts.')
  }
}
