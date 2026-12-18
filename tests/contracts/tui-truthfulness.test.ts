import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const AUTH = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'auth.rs');
const SSE = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'sse.rs');
const APP = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'app.rs');
const MAIN = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'main.rs');

/**
 * The answer of the server can be read.
 *
 * The server answers with `access_token`, `token_type` and `expires_in`
 * — the names of the answer of the standard of OAuth. They used to be
 * read as the camel case of them — so the answer of the server could
 * never be read, and the sign-in of the interface was a code that could
 * never succeed.
 */
test('The answer of the server can be read', () => {
  const source = fs.readFileSync(AUTH, 'utf8');

  const tokenStart = source.indexOf('pub(crate) struct CraftAccessToken');
  const tokenBlock = source.slice(
    source.lastIndexOf('#[derive', tokenStart),
    tokenStart + 400
  );
  assert.match(
    tokenBlock,
    /#\[serde\(rename_all = "snake_case"\)\]/,
    'the token is read with the names the server answers with'
  );

  // The code is answered with a name of its own.
  const codeStart = source.indexOf('pub(crate) struct CraftAuthorizationCode');
  const codeBlock = source.slice(source.lastIndexOf('#[derive', codeStart), codeStart + 400);
  assert.match(
    codeBlock,
    /#\[serde\(rename_all = "camelCase"\)\]/,
    'and the code with the name the server answers it with'
  );
});

/**
 * A frame of the stream is one frame.
 *
 * A frame whose data is spread over several lines is one frame, and the
 * lines are joined with a newline. Every line used to be a frame of its
 * own — so the data of the frame was torn into pieces, and the summary
 * that was shown was of a piece of it.
 *
 * And the last frame of a stream that ends without the empty line that
 * ends a frame was dropped — so the last change of the workspace was
 * never told to the interface.
 */
test('A frame of the stream is one frame', () => {
  const source = fs.readFileSync(SSE, 'utf8');

  assert.match(
    source,
    /let mut data_lines: Vec<String> = Vec::new\(\);/,
    'the lines of the data of a frame are gathered'
  );
  assert.match(
    source,
    /data_lines\.join\("\\n"\)/,
    'and joined into one frame'
  );
  assert.match(
    source,
    /else if line\.is_empty\(\) && !data_lines\.is_empty\(\)/,
    'the frame ends at the empty line'
  );
  assert.match(
    source,
    /if !data_lines\.is_empty\(\) \{[\s\S]{0,400}data_lines\.join\("\\n"\)/,
    'and what is left when the stream ends is a frame of its own'
  );
});

/**
 * The interface is not held up by the answer of the gateway.
 *
 * The request was made in the loop of the drawing — so a gateway that
 * was slow or down left the interface frozen for as long as the request
 * waited, with no key to press and nothing to draw. And every change
 * of the stream asked again, so every change froze the interface once
 * more.
 */
test('The interface is not held up by the answer of the gateway', () => {
  const app = fs.readFileSync(APP, 'utf8');
  const main = fs.readFileSync(MAIN, 'utf8');

  assert.match(
    app,
    /pub\(crate\) fn request_agent_status\(&self, tx: &mpsc::Sender<AgentStatusUpdate>\)/,
    'the request is made in a task of its own'
  );
  assert.match(app, /tokio::spawn\(async move \{/, 'and it is spawned');
  assert.match(
    main,
    /while let Ok\(update\) = status_rx\.try_recv\(\)/,
    'and the answer is taken out of the channel without waiting'
  );
  assert.match(
    main,
    /state\.ingest_sse_message\(msg, &status_tx\);/,
    'and the message of the stream does not wait for it either'
  );
});

/**
 * An answer that was refused is said so.
 *
 * The lists were left as they were — so the interface showed nothing,
 * which is the same as a workspace that has nothing waiting. So a person
 * who was not let in was told that nothing was pending.
 */
test('An answer that was refused is said so', () => {
  const source = fs.readFileSync(APP, 'utf8');

  assert.match(
    source,
    /Agent status refused \(\{status\}\)/,
    'the refusal of the answer is shown'
  );
  assert.match(
    source,
    /Agent status unreachable/,
    'and so is a gateway that could not be reached'
  );

  // The detail of the failure is NOT put in the message of the screen.
  //
  // The detail of the failure of the client carries the whole address —
  // and the token of the caller travels in the address of a stream. So a
  // message that carried the error carried the token of the caller, on
  // the screen of the person.
  assert.doesNotMatch(
    source,
    /Agent status unreachable: \{err\}/,
    'the detail of the failure is not put on the screen — it carries the token of the caller'
  );
  assert.doesNotMatch(
    source,
    /Agent status unreachable \{err\}/,
    'and the detail of the failure is not put on the screen either'
  );
});
