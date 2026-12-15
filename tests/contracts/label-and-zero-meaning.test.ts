import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const FORM = path.join(ROOT, 'packages', 'ui', 'src', 'FormPrimitives.tsx');
const DIALOG = path.join(
  ROOT,
  'packages',
  'blocks',
  'src',
  'model-views',
  'ModelFormDialog.tsx'
);

/**
 * A label has to name the control it stands for.
 *
 * The label kept pointing at the identifier it had made, while the
 * control kept the identifier the caller had brought — so clicking the
 * label did nothing and a screen reader announced the field as
 * unlabelled.
 */
test('The label of a field names the control the caller brought', () => {
  const source = fs.readFileSync(FORM, 'utf8');

  // The identifier of the control is read first.
  assert.match(
    source,
    /const childId = React\.isValidElement\(children\)[\s\S]*?\.id/,
    'the identifier of the control the caller brought is read'
  );

  // And it wins over the one the field made for itself.
  assert.match(
    source,
    /const controlId = childId \?\? htmlFor \?\? `craft-field-\$\{generatedId\}`/,
    'the label and the control name the same control'
  );

  // And the control is given the very same one.
  assert.match(
    source,
    /React\.cloneElement\(children as React\.ReactElement<\{ id\?: string \}>, \{ id: controlId \}\)/,
    'the control carries the identifier of the label'
  );
});

/**
 * The text of a switch and of a box has to name its control.
 *
 * Both carried no `for` at all when the caller brought no identifier, so
 * the text was loose text and a screen reader announced it as such.
 */
test('The text of a switch names the switch', () => {
  const source = fs.readFileSync(FORM, 'utf8');

  assert.match(
    source,
    /const controlId = id \?\? `craft-switch-\$\{generatedId\}`/,
    'the switch makes an identifier when the caller brings none'
  );
  assert.match(
    source,
    /<label\s+htmlFor=\{controlId\}[\s\S]*?<button\s+id=\{controlId\}/,
    'the label and the switch carry the same identifier'
  );
});

test('The text of a box names the box', () => {
  const source = fs.readFileSync(FORM, 'utf8');

  assert.match(
    source,
    /const controlId = id \?\? `craft-checkbox-\$\{generatedId\}`/,
    'the box makes an identifier when the caller brings none'
  );
  assert.match(
    source,
    /<label\s+htmlFor=\{controlId\}[\s\S]*?<input\s+id=\{controlId\}/,
    'the label and the box carry the same identifier'
  );
});

/**
 * A zero the person chose is a value.
 *
 * It was reported as missing, so a legitimate zero could not be saved at
 * all — while the field that had never been filled in held the same
 * zero.
 */
test('A zero the person chose is not reported as missing', () => {
  const source = fs.readFileSync(DIALOG, 'utf8');

  // The fields the person has been in are kept.
  assert.match(source, /const \[touched, setTouched\]/, 'the filled fields are kept');
  assert.match(
    source,
    /setTouched\(\(prev\) => \(\{ \.\.\.prev, \[key\]: true \}\)\)/,
    'the field is marked as filled in when it is changed'
  );

  // And the check asks whether the person has been in it.
  assert.match(
    source,
    /def\.type === 'integer' &&\s*values\[key\] === 0 &&\s*def\.default === undefined &&\s*!touched\[key\]/,
    'a zero the person chose is not missing'
  );
});
