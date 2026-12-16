import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TRANSPORT = path.join(ROOT, 'packages', 'sdk', 'src', 'transport.ts');

/**
 * A frame that is not JSON does not end the stream.
 *
 * It used to be parsed without a guard — so a frame that was not JSON
 * (a heartbeat, a comment, a frame of another kind) threw, and the
 * stream ended with the failure, and the text that had already come was
 * lost with it.
 */
test('A frame that is not JSON does not end the stream', () => {
  const source = fs.readFileSync(TRANSPORT, 'utf8');

  const streamBlock = source.slice(
    source.indexOf('async streamPostSse'),
    source.indexOf('subscribeEventSource')
  );

  assert.match(
    streamBlock,
    /try \{[\s\S]{0,200}JSON\.parse\(dataStr\)[\s\S]{0,120}catch \{[\s\S]{0,80}continue;/,
    'the frame of the stream is read with a guard'
  );
});

/**
 * The frames of the stream of the browser are read with a guard too.
 *
 * The two paths of the stream have to read a frame the same way — so a
 * frame that is not JSON is skipped by both of them, and not by one.
 */
test('The frames of the stream of the browser are read with a guard too', () => {
  const source = fs.readFileSync(TRANSPORT, 'utf8');

  const eventSourceBlock = source.slice(source.indexOf('subscribeEventSource'));

  assert.match(
    eventSourceBlock,
    /try \{[\s\S]{0,160}JSON\.parse\(raw\)[\s\S]{0,160}catch \{/,
    'the frame of the browser is read with a guard'
  );
});
