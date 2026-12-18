import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');
const ENV_EXAMPLE = path.join(ROOT, '.env.example');

interface EnvVariable {
  key: string;
  sensitivity?: string;
  inEnvExample?: boolean;
  requiredInProd?: boolean;
  description?: string;
}

function declaredVariables(): EnvVariable[] {
  const schema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: EnvVariable[];
  };
  return schema.variables;
}

/**
 * Every variable the code reads is named by the contract.
 *
 * A variable that is read but not named is a variable nobody knows it
 * exists — so it is not in the example of the environment, and a
 * deployment that has to set it has no way of learning that.
 */
test('Every variable the code reads is named by the contract', () => {
  const declared = new Set(declaredVariables().map((variable) => variable.key));

  // The places the code reads a variable.
  const roots = ['apps', 'packages', 'crates', 'tooling', 'scripts'];
  const sources: string[] = [];

  // The compose file names the variables of a deployment — so a variable
  // that is only named there is read by something.
  const composeFiles = fs
    .readdirSync(path.join(ROOT, 'deploy'))
    .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
    .map((name) => path.join(ROOT, 'deploy', name));
  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      // The folder of the build of the interface is the output of the
      // framework — and it holds the variables the framework reads, which
      // are not ours.
      if (['node_modules', 'target', 'dist', '.git', '.next'].includes(entry.name)) continue;
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|go|rs|mjs|js)$/.test(entry.name)) sources.push(full);
    }
  };
  for (const root of roots) walk(root);

  const read = new Set<string>();
  for (const file of [...sources, ...composeFiles]) {
    const text = fs.readFileSync(file, 'utf8');
    for (const pattern of [
      /process\.env\.([A-Z_][A-Z0-9_]*)/g,
      /env::var\("([A-Z_][A-Z0-9_]*)"\)/g,
      /os\.Getenv\("([A-Z_][A-Z0-9_]*)"\)/g,
      // The compose file names a variable as ${NAME} — and a variable
      // of the workspace always begins with CRAFT_ or with the prefix
      // the framework of the interface publishes.
      /\$\{((?:CRAFT|NEXT_PUBLIC)_[A-Z0-9_]*)(?::[^}]*)?\}/g,
      // And it passes one on under another name — "NAME: ${OTHER}".
      /^\s*((?:CRAFT|NEXT_PUBLIC)_[A-Z0-9_]*):/gm,
    ]) {
      for (const match of text.matchAll(pattern)) read.add(match[1]);
    }
  }

  // The variables every program reads of the language it runs in.
  const ofTheLanguage = new Set(['NODE_ENV', 'PORT', 'RUST_LOG', 'LOCO_ENV']);
  const notNamed = [...read]
    .filter((key) => !declared.has(key) && !ofTheLanguage.has(key))
    .sort();

  assert.deepEqual(
    notNamed,
    [],
    `every variable the code reads is named by the contract: ${notNamed.join(', ')}`
  );
});

/**
 * Every variable the contract names is read by something.
 *
 * A variable that is named but never read is a promise the contract
 * makes and the code does not keep — and it is in the example of the
 * environment, so somebody sets it for nothing.
 */
test('Every variable the contract names is read by something', () => {
  const roots = ['apps', 'packages', 'crates', 'tooling', 'scripts'];
  const sources: string[] = [];
  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'target', 'dist', '.git', '.next'].includes(entry.name)) continue;
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|go|rs|mjs|js)$/.test(entry.name)) sources.push(full);
    }
  };
  for (const root of roots) walk(root);

  // The compose file names the variables of a deployment — so a variable
  // that is only named there is read by something.
  const composeFiles = fs
    .readdirSync(path.join(ROOT, 'deploy'))
    .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
    .map((name) => path.join(ROOT, 'deploy', name));

  const read = new Set<string>();
  for (const file of [...sources, ...composeFiles]) {
    const text = fs.readFileSync(file, 'utf8');
    for (const pattern of [
      /process\.env\.([A-Z_][A-Z0-9_]*)/g,
      /env::var\("([A-Z_][A-Z0-9_]*)"\)/g,
      /os\.Getenv\("([A-Z_][A-Z0-9_]*)"\)/g,
      // The compose file names a variable as ${NAME} — and a variable
      // of the workspace always begins with CRAFT_ or with the prefix
      // the framework of the interface publishes.
      /\$\{((?:CRAFT|NEXT_PUBLIC)_[A-Z0-9_]*)(?::[^}]*)?\}/g,
      // And it passes one on under another name — "NAME: ${OTHER}".
      /^\s*((?:CRAFT|NEXT_PUBLIC)_[A-Z0-9_]*):/gm,
    ]) {
      for (const match of text.matchAll(pattern)) read.add(match[1]);
    }
  }

  const neverRead = declaredVariables()
    .map((variable) => variable.key)
    .filter((key) => !read.has(key))
    .sort();

  assert.deepEqual(
    neverRead,
    [],
    `every variable the contract names is read by something: ${neverRead.join(', ')}`
  );
});

/**
 * The example of the environment carries every variable of the contract.
 */
test('The example of the environment carries every variable of the contract', () => {
  const example = fs.readFileSync(ENV_EXAMPLE, 'utf8');
  const inExample = new Set(
    example
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split('=')[0] ?? '')
      .filter(Boolean)
  );

  const missing = declaredVariables()
    .filter((variable) => variable.inEnvExample !== false)
    .map((variable) => variable.key)
    .filter((key) => !inExample.has(key))
    .sort();

  assert.deepEqual(
    missing,
    [],
    `the example of the environment carries every variable of the contract: ${missing.join(', ')}`
  );
});
