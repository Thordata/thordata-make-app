import { mkdir, readdir, lstat, realpath, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadProfile } from './profiles.mjs';
import { generateApp } from './generate.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));

function inside(parent, target) {
  const path = relative(parent, target);
  return path !== '' && !path.startsWith('..' + sep) && path !== '..' && !isAbsolute(path);
}

async function checkParents(path) {
  let current = path;
  while (current !== root) {
    if (!inside(root, current)) throw new Error('Build path is outside the Make workspace.');
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Build directories must be real directories.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    current = dirname(current);
  }
}

async function existingFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Build output must not contain symbolic links.');
    if (entry.isDirectory()) files.push(...await existingFiles(path));
    else if (entry.isFile()) files.push(path);
    else throw new Error('Unsupported build output file type.');
  }
  return files;
}

export async function build(environment) {
  const profile = loadProfile(environment);
  const files = await generateApp(profile);
  const target = resolve(root, 'build', profile.environment, 'app');
  await checkParents(target);
  await mkdir(target, { recursive: true });
  const resolvedTarget = await realpath(target);
  if (!inside(await realpath(root), resolvedTarget)) throw new Error('Build output resolves outside the Make workspace.');
  const destinations = new Map(Object.entries(files).map(([path, contents]) => {
    const destination = resolve(target, path);
    if (!inside(target, destination)) throw new Error('Generated path escapes the application directory.');
    return [destination, contents];
  }));
  const previous = await existingFiles(target);
  for (const [path, contents] of destinations) {
    await checkParents(dirname(path));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, contents, 'utf8');
  }
  for (const path of previous) {
    if (!inside(target, path)) throw new Error('Stale output path escapes the application directory.');
    if (!destinations.has(path)) await unlink(path);
  }
  return target;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log(`Built ${await build(process.argv[2])}`);
}
