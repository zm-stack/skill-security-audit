#!/usr/bin/env node
'use strict';

// 组装安装 security-audit-zh：上游文件按仓库版本同步，zh-CN/*.md 在基准
// 新鲜时覆盖同名英文文档；基准过时时保持英文并警告，待手动移植后 --record。

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const zhDir = __dirname;
const skillRoot = path.resolve(zhDir, '..');
const destRoot = path.join(os.homedir(), '.claude', 'skills', 'security-audit-zh');
const manifestPath = path.join(zhDir, 'manifest.json');

function fail(msg) {
  console.error('错误: ' + msg);
  process.exit(1);
}

function walkFiles(root) {
  const files = new Map();
  const dirs = [''];
  while (dirs.length) {
    const rel = dirs.pop();
    const abs = path.join(root, rel);
    let entries;
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch (err) {
      fail('无法读取目录 ' + abs + ': ' + err.message);
    }
    for (const ent of entries) {
      const relPath = rel ? rel + '/' + ent.name : ent.name;
      if (root === skillRoot && relPath === 'zh-CN') continue;
      if (ent.isDirectory()) dirs.push(relPath);
      else if (ent.isFile()) files.set(relPath, path.join(abs, ent.name));
      else fail('未处理的目录项类型: ' + path.join(abs, ent.name));
    }
  }
  return files;
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// git blob 哈希（sha1("blob <len>\0" + 内容)），用于记录译文对应的英文版本
function gitBlobHash(buf) {
  return crypto.createHash('sha1').update('blob ' + buf.length + '\0').update(buf).digest('hex');
}

function printList(label, items) {
  if (!items.length) return;
  const shown = items.slice(0, 30).map((s) => '  - ' + s).join('\n');
  const more = items.length > 30 ? '\n  - …等共 ' + items.length + ' 项' : '';
  console.log(label + ':\n' + shown + more);
}

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  fs.chmodSync(dst, fs.statSync(src).mode);
}

function removeEmptyDirs(root) {
  const all = [];
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    for (const ent of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      if (ent.isDirectory()) {
        const r = rel ? rel + '/' + ent.name : ent.name;
        all.push(r);
        stack.push(r);
      }
    }
  }
  all.sort((a, b) => b.length - a.length);
  for (const rel of all) {
    try {
      fs.rmdirSync(path.join(root, rel));
    } catch {}
  }
}

function loadManifest() {
  try {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (!m || typeof m !== 'object' || typeof m.translatedFrom !== 'object') {
      fail(manifestPath + ' 格式不正确（需要 {"translatedFrom": {...}}）');
    }
    return m;
  } catch (err) {
    if (err.code === 'ENOENT') return { translatedFrom: {} };
    fail('无法解析 ' + manifestPath + ': ' + err.message);
  }
}

function saveManifest(m) {
  const ordered = {};
  for (const k of Object.keys(m.translatedFrom).sort()) ordered[k] = m.translatedFrom[k];
  fs.writeFileSync(manifestPath, JSON.stringify({ translatedFrom: ordered }, null, 2) + '\n');
}

function zhDocs() {
  return fs
    .readdirSync(zhDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => e.name)
    .sort();
}

function record(files) {
  const m = loadManifest();
  const docs = files.length ? files : zhDocs();
  const done = [];
  for (const name of docs) {
    const en = path.join(skillRoot, name);
    if (!fs.existsSync(en)) {
      console.log('跳过 ' + name + '：无对应英文文件');
      continue;
    }
    m.translatedFrom[name] = gitBlobHash(fs.readFileSync(en));
    done.push(name);
  }
  saveManifest(m);
  console.log('已记录基准: ' + (done.join(', ') || '无'));
}

function install(force) {
  const base = loadManifest().translatedFrom;
  const applied = [];
  const staleSkipped = [];
  const staleForced = [];
  for (const name of zhDocs()) {
    const en = path.join(skillRoot, name);
    if (!fs.existsSync(en)) {
      console.log('警告: zh-CN/' + name + ' 无对应英文文件，跳过');
      continue;
    }
    if (base[name] === gitBlobHash(fs.readFileSync(en))) applied.push(name);
    else if (force) staleForced.push(name);
    else staleSkipped.push(name);
  }

  // 组装镜像 = 英文源 + 生效的中文覆盖；差异和拷贝都针对镜像计算，
  // 使重复安装的报告为 0/0/0，而不是把已覆盖的文档误报为"更新"。
  const image = walkFiles(skillRoot);
  for (const name of applied.concat(staleForced)) image.set(name, path.join(zhDir, name));

  const dst = fs.existsSync(destRoot) ? walkFiles(destRoot) : new Map();
  const added = [];
  const updated = [];
  const deleted = [];
  for (const [rel, abs] of image) {
    const dabs = path.join(destRoot, rel);
    if (!dst.has(rel)) added.push(rel);
    else if (sha256(fs.readFileSync(abs)) !== sha256(fs.readFileSync(dabs))) updated.push(rel);
  }
  for (const rel of dst.keys()) if (!image.has(rel)) deleted.push(rel);

  for (const rel of added) copyFile(image.get(rel), path.join(destRoot, rel));
  for (const rel of updated) copyFile(image.get(rel), path.join(destRoot, rel));
  for (const rel of deleted) fs.unlinkSync(path.join(destRoot, rel));
  if (deleted.length) removeEmptyDirs(destRoot);

  console.log('文件同步: 新增 ' + added.length + ' / 更新 ' + updated.length + ' / 删除 ' + deleted.length);
  printList('新增', added);
  printList('更新', updated);
  printList('删除', deleted);

  console.log(
    '中文文档: 生效 ' + (applied.length + staleForced.length) +
    ' / 过时 ' + (staleSkipped.length + staleForced.length) +
    (staleForced.length ? '（--force 强制使用）' : staleSkipped.length ? '（过时文件保持英文，移植后 install.cjs --record）' : '')
  );
  printList('生效', applied);
  printList('过时(强制使用)', staleForced);
  printList('过时(回退英文, 待移植)', staleSkipped);
}

const args = process.argv.slice(2);
if (args.includes('--record')) record(args.filter((a) => !a.startsWith('--')));
else if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node install.cjs [--force] | --record [文件...]');
} else install(args.includes('--force'));
