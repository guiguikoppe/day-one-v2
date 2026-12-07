// Transpila src/**/*.ts para .tmp-verify/**/*.mjs removendo os tipos (Node >= 22.13).
// NÃO faz checagem de tipos: isso é papel do `tsc` (npm run build). Serve para
// detectar erros de sintaxe, imports quebrados e para executar a lógica pura em testes.
import fs from 'node:fs';
import path from 'node:path';
import module from 'node:module';

const SKIP_WARN = (() => {
  const orig = process.emitWarning;
  process.emitWarning = (w, ...rest) => {
    if (String(w).includes('stripTypeScriptTypes') || String(w).includes('Type Stripping')) return;
    return orig.call(process, w, ...rest);
  };
})();

export function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, ext, out);
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

function resolveSpecifier(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  if (fs.existsSync(base + '.ts')) return { kind: 'ts', rel: spec + '.mjs' };
  if (fs.existsSync(base) && fs.statSync(base).isFile()) {
    if (base.endsWith('.json')) return { kind: 'json', rel: spec };
    return { kind: 'asset', rel: spec };
  }
  if (fs.existsSync(path.join(base, 'index.ts'))) return { kind: 'ts', rel: spec + '/index.mjs' };
  return null;
}

/** Retorna { errors: string[], outDir } */
export function transpileAll(root) {
  const srcDir = path.join(root, 'src');
  const outDir = path.join(root, '.tmp-verify');
  fs.rmSync(outDir, { recursive: true, force: true });
  const errors = [];
  if (typeof module.stripTypeScriptTypes !== 'function') {
    return { errors: ['Node >= 22.13 é necessário para a verificação estática (module.stripTypeScriptTypes).'], outDir, unsupported: true };
  }
  for (const file of walk(srcDir, '.ts')) {
    if (file.endsWith('.d.ts')) continue;
    const rel = path.relative(srcDir, file);
    let code = fs.readFileSync(file, 'utf8');
    try {
      code = module.stripTypeScriptTypes(code, { mode: 'transform' });
    } catch (e) {
      errors.push(`Sintaxe inválida em src/${rel}: ${String(e.message).split('\n')[0]}`);
      continue;
    }
    // reescreve imports relativos
    code = code.replace(/(\bfrom\s*|\bimport\s*)(['"])(\.{1,2}\/[^'"]+)\2(\s*;?)/g, (m, pre, q, spec, post) => {
      const r = resolveSpecifier(file, spec);
      if (!r) {
        errors.push(`Import não resolvido em src/${rel}: '${spec}'`);
        return m;
      }
      if (r.kind === 'json') return `${pre}${q}${r.rel}${q} with { type: 'json' }${post}`;
      return `${pre}${q}${r.rel}${q}${post}`;
    });
    const out = path.join(outDir, rel.replace(/\.ts$/, '.mjs'));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, code);
  }
  // copia JSON
  for (const file of walk(srcDir, '.json')) {
    const out = path.join(outDir, path.relative(srcDir, file));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(file, out);
  }
  return { errors, outDir };
}
