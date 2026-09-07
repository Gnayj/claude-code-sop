// Read-only postcondition shared by init/update/lang. No dependencies or repo writes.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

const templateId = 'templates/gitattributes-block.txt';
// latin1 is a byte-preserving view: normalize CRLF without recoding consumer bytes.
const lf = bytes => Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
const sha = bytes => createHash('sha256').update(lf(bytes)).digest('hex');

function inspect(repo) {
  const manifest = JSON.parse(readFileSync(join(repo, '.ccsop/manifest.json'), 'utf8'));
  const entries = Array.isArray(manifest) ? manifest : manifest.files;
  if (!Array.isArray(entries)) throw new Error('manifest files must be an array');
  const matches = entries.filter(entry => entry && (
    (typeof entry.path === 'string' && posix.normalize(entry.path) === '.gitattributes') ||
    entry.template_id === templateId
  ));
  if (matches.length !== 1 || matches[0].path !== '.gitattributes') {
    throw new Error('expected one unambiguous .gitattributes manifest entry');
  }
  const entry = matches[0];
  if (entry.owner === 'overlay') return { ok: true, status: 'preserved (overlay)' };
  const errors = [];
  if (entry.owner !== 'ccsop') errors.push('owner must be ccsop or an explicit overlay');
  if (entry.template_id !== templateId) errors.push('noncanonical template_id; repair with /sop-update');
  if (entry.language !== 'en' || entry.translation_source !== 'none(en)' ||
      Object.hasOwn(entry, 'translation_source_sha')) {
    errors.push('.gitattributes must retain language-neutral provenance');
  }
  const template = readFileSync(new URL('../../templates/gitattributes-block.txt', import.meta.url));
  const raw = readFileSync(join(repo, '.gitattributes'));
  const rawSha = sha(raw);
  const templateSha = sha(template);
  if (entry.rendered_sha !== rawSha) errors.push('rendered_sha differs from complete LF-normalized raw file');
  if (entry.source_sha !== templateSha) errors.push('source_sha differs from canonical block template');
  const text = lf(raw).toString('latin1');
  const begins = [...text.matchAll(/^# ccsop:begin(?:[ \t][^\n]*)?$/gm)];
  const ends = [...text.matchAll(/^# ccsop:end[ \t]*$/gm)];
  if (begins.length !== 1 || ends.length !== 1 || begins[0].index >= ends[0].index) {
    errors.push('expected one complete ccsop attributes block');
  } else {
    const end = ends[0].index + ends[0][0].length;
    const block = Buffer.from(text.slice(begins[0].index, end + (text[end] === '\n' ? 1 : 0)), 'latin1');
    if (!block.equals(lf(template))) errors.push('managed block differs from canonical template');
  }
  return {
    ok: errors.length === 0,
    status: errors.length ? 'error (attributes provenance)' : 'up-to-date',
    template_id: entry.template_id,
    source_sha: templateSha,
    raw_sha: rawSha,
    recorded_rendered_sha: entry.rendered_sha,
    errors,
  };
}

if (process.argv.length !== 3) {
  console.error('Usage: node check-gitattributes.mjs <consumer-repo>');
  process.exitCode = 2;
} else {
  try {
    const result = inspect(resolve(process.argv[2]));
    console.log(JSON.stringify(result));
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.log(JSON.stringify({ ok: false, status: 'error (attributes provenance)', errors: [error.message] }));
    process.exitCode = 1;
  }
}
