'use strict';
/**
 * 干净打包：只把运行时需要的东西（src + icon + 精简 package.json）放进 asar，
 * 避免把 electron / electron-packager 等开发依赖一起塞进安装包。
 */
const fs = require('fs');
const path = require('path');
const packager = require('@electron/packager');

const ROOT = path.join(__dirname, '..');
const STAGE = path.join(ROOT, '.stage');
const OUT = path.join(ROOT, 'dist-portable');

const copyDir = (from, to) =>
  fs.cpSync(from, to, { recursive: true, filter: (src) => !src.includes('node_modules') });

async function main() {
  fs.rmSync(STAGE, { recursive: true, force: true });
  fs.mkdirSync(path.join(STAGE, 'build'), { recursive: true });

  copyDir(path.join(ROOT, 'src'), path.join(STAGE, 'src'));
  fs.copyFileSync(path.join(ROOT, 'build', 'icon.ico'), path.join(STAGE, 'build', 'icon.ico'));

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const runtimePkg = {
    name: pkg.name,
    productName: pkg.productName,
    version: pkg.version,
    description: pkg.description,
    main: pkg.main,
    author: pkg.author,
    license: pkg.license
  };
  fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify(runtimePkg, null, 2), 'utf8');

  const appPaths = await packager({
    dir: STAGE,
    name: 'Luogu',
    platform: 'win32',
    arch: 'x64',
    out: OUT,
    overwrite: true,
    asar: true,
    icon: path.join(STAGE, 'build', 'icon.ico'),
    appVersion: pkg.version,
    prune: true,
    quiet: true
  });

  console.log('OK ->', appPaths.join(', '));
}

main().catch((err) => {
  console.error('FAIL', err);
  process.exit(1);
});
