import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DESKTOP_DIR = path.join(ROOT, 'apps', 'desktop', 'src-tauri');
const MOBILE_DIR = path.join(ROOT, 'apps', 'mobile', 'src-tauri');

/**
 * The desktop has to be an application.
 *
 * The harness was a library with nineteen command names that nothing could
 * call: there was no binary, no handler, and no way for a window to reach
 * the gateway, the compute sidecar or the local outbox. The application
 * exists now, and the names it binds are the names the gateway exposes.
 */
test('The desktop is an application with a binary and a handler', () => {
  const manifest = fs.readFileSync(path.join(DESKTOP_DIR, 'Cargo.toml'), 'utf8');
  assert.match(manifest, /\[\[bin\]\]/, 'the crate declares a binary');
  assert.match(manifest, /tauri\.workspace = true/, 'the crate depends on Tauri');
  assert.match(
    manifest,
    /\[build-dependencies\][\s\S]*tauri-build/,
    'the crate has the build script Tauri needs'
  );

  // The binary starts the application.
  const mainRs = fs.readFileSync(path.join(DESKTOP_DIR, 'src', 'main.rs'), 'utf8');
  assert.match(mainRs, /craft_desktop_lib::run\(\)/, 'the binary starts the library');

  // The library binds the handler.
  const libRs = fs.readFileSync(path.join(DESKTOP_DIR, 'src', 'lib.rs'), 'utf8');
  assert.match(
    libRs,
    /tauri::Builder::default\(\)/,
    'the library builds the application'
  );
  assert.match(
    libRs,
    /invoke_handler\(tauri::generate_handler!\[/,
    'the library binds the handler'
  );
  assert.match(
    libRs,
    /\.manage\(state\)/,
    'the application holds the state the commands work with'
  );
});

test('Every command of the harness is a command the application binds', () => {
  const libRs = fs.readFileSync(path.join(DESKTOP_DIR, 'src', 'lib.rs'), 'utf8');
  const commandsRs = fs.readFileSync(path.join(DESKTOP_DIR, 'src', 'commands.rs'), 'utf8');

  // The names the harness declares.
  const cmdBlock = /DESKTOP_HARNESS_COMMANDS:\s*&\[&str\]\s*=\s*&\[([\s\S]*?)\];/.exec(libRs);
  assert.ok(cmdBlock, 'the harness declares its commands');
  const declared = Array.from(cmdBlock[1].matchAll(/"([^"]+)"/g)).map((m) => m[1]);
  assert.equal(declared.length, 19, `the harness declares nineteen commands, found ${declared.length}`);

  // The handler binds them.
  const handlerBlock = /invoke_handler\(tauri::generate_handler!\[([\s\S]*?)\]\)/.exec(libRs);
  assert.ok(handlerBlock, 'the application binds a handler');
  const bound = Array.from(handlerBlock[1].matchAll(/commands::([a-z_]+)/g)).map((m) => m[1]);

  // The application may bind commands of its own, but it binds at least the
  // ones the harness declares.
  assert.ok(
    bound.length >= declared.length,
    `the handler binds at least as many commands as the harness declares: bound ${bound.length}, declared ${declared.length}`
  );

  // Every bound command is declared with the attribute that makes it a
  // command, and every declared command is bound.
  for (const name of bound) {
    assert.match(
      commandsRs,
      new RegExp(`#\\[tauri::command\\][\\s\\S]{0,120}fn ${name}\\b`),
      `the command '${name}' is a command of the application`
    );
  }
  for (const name of declared) {
    assert.ok(
      bound.includes(name),
      `the harness command '${name}' is bound by the application`
    );
  }
});

test('The mobile surface is a crate that can be built', () => {
  // The mobile folder held a configuration and a source file, and nothing
  // that could be built, so the scripts that named it could never run.
  assert.ok(
    fs.existsSync(path.join(MOBILE_DIR, 'Cargo.toml')),
    'the mobile surface is a crate'
  );

  const manifest = fs.readFileSync(path.join(MOBILE_DIR, 'Cargo.toml'), 'utf8');
  assert.match(manifest, /\[\[bin\]\]/, 'the mobile crate declares a binary');
  assert.match(manifest, /tauri\.workspace = true/, 'the mobile crate depends on Tauri');

  const mainRs = fs.readFileSync(path.join(MOBILE_DIR, 'src', 'main.rs'), 'utf8');
  assert.match(mainRs, /craft_mobile_lib::run\(\)/, 'the mobile binary starts the library');

  const libRs = fs.readFileSync(path.join(MOBILE_DIR, 'src', 'lib.rs'), 'utf8');
  assert.match(
    libRs,
    /invoke_handler\(tauri::generate_handler!\[/,
    'the mobile application binds a handler'
  );

  // The crate is a member of the workspace, so it is built with it.
  const workspaceManifest = fs.readFileSync(path.join(ROOT, 'Cargo.toml'), 'utf8');
  assert.match(
    workspaceManifest,
    /"apps\/mobile\/src-tauri"/,
    'the mobile crate is a member of the workspace'
  );
  assert.match(
    workspaceManifest,
    /"apps\/desktop\/src-tauri"/,
    'the desktop crate is a member of the workspace'
  );
});

test('The desktop does not start itself from its own build command', () => {
  // The build command ran `npm run dev`, and the dev script was
  // `tauri dev`, so starting the application started the application again.
  const conf = JSON.parse(
    fs.readFileSync(path.join(DESKTOP_DIR, 'tauri.conf.json'), 'utf8')
  ) as { build: { beforeDevCommand: string; beforeBuildCommand: string } };

  assert.equal(
    conf.build.beforeDevCommand,
    'npm --workspace @craft/web run dev',
    'the build command starts the web surface, not the application again'
  );
  assert.equal(
    conf.build.beforeBuildCommand,
    'npm --workspace @craft/web run build',
    'the build command builds the web surface'
  );

  const mobileConf = JSON.parse(
    fs.readFileSync(path.join(MOBILE_DIR, 'tauri.conf.json'), 'utf8')
  ) as { build: { beforeDevCommand: string } };
  assert.equal(
    mobileConf.build.beforeDevCommand,
    'npm --workspace @craft/web run dev',
    'the mobile build command starts the web surface too'
  );
});

test('The application has the icons its configuration asks for', () => {
  const iconsDir = path.join(DESKTOP_DIR, 'icons');
  for (const icon of ['icon.png', '128x128.png', '128x128@2x.png']) {
    const iconPath = path.join(iconsDir, icon);
    assert.ok(fs.existsSync(iconPath), `the desktop has the icon '${icon}'`);
    const header = fs.readFileSync(iconPath).subarray(0, 8);
    assert.deepEqual(
      Array.from(header),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      `the icon '${icon}' is a PNG`
    );
  }
});
