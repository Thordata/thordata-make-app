import { readFile, readdir } from 'node:fs/promises';
import vm from 'node:vm';

export async function loadRuntime() {
  const root = new URL('reference-functions/', import.meta.url);
  const context = vm.createContext({ Buffer, iml: {} });
  for (const name of (await readdir(root)).filter(name => name.endsWith('.js')).sort()) {
    const code = await readFile(new URL(name, root), 'utf8');
    if (code.length > 5000) throw new Error(`Make function exceeds the size limit: ${name}`);
    const match = /^function\s+(\w+)\s*\(/.exec(code);
    if (!match) throw new Error(`Invalid Make function declaration: ${name}`);
    vm.runInContext(code, context, { filename: name, timeout: 1000 });
    context.iml[match[1]] = context[match[1]];
  }
  return context.iml;
}
