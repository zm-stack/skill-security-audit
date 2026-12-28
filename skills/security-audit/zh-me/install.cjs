#!/usr/bin/env node
'use strict';

// 组装安装自用版 security-audit-zh（三层结构的唯一安装器）：
//   英文原版提供脚本、schema 和子目录；顶层 *.md 文档完全由 zh-me 决定
//   （zh-me 有则装其版本，无则不装）；其余路径 zh-me 同名文件覆盖或新增。
//   OPERATIONAL_MD 例外：脚本旁路的操作性 .md 默认英文原版，仅当 zh-me
//   显式提供时才覆盖——上游测试要求 prompt-parts 的共享文本全库唯一，
//   逐字节拷贝进 zh-me 会让 attack-classes.test.cjs 失败。
//   zh-CN 是纯参照层，不安装，只做过时报告。
// 过时语义：zh-me 过时照常安装并警告（自用版是权威，警告只是移植提醒）；
//   zh-CN 过时仅列入报告。移植/重译完成后用 --record 重记基准。

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const meDir = __dirname;
const refDir = path.resolve(meDir, '..', 'zh-CN');
const skillRoot = path.resolve(meDir, '..');
const destRoot = path.join(os.homedir(), '.claude', 'skills', 'security-audit-zh');

const ME_META = new Set(['install.cjs', 'manifest.json']);

function fail(msg) {
  console.error('错误: ' + msg);
  process.exit(1);
}

function walkFiles(root, skip) {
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
      if (skip && skip(relPath)) continue;
      if (ent.isDirectory()) dirs.push(relPath);
      else if (ent.isFile()) files.set(relPath, path.join(abs, ent.name));
      else fail('未处理的目录项类型: ' + path.join(abs, ent.name));
    }
  }
  return files;
}

const enFiles = () => walkFiles(skillRoot, (r) => r === 'zh-CN' || r === 'zh-me');
const meFiles = () => walkFiles(meDir, (r) => ME_META.has(r));

// `_` 前缀的 .md 是层内元文件（如说明报告），不是译文，不参与新鲜度跟踪
function refDocs() {
  if (!fs.existsSync(refDir)) return [];
  return fs
    .readdirSync(refDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !e.name.startsWith('_'))
    .map((e) => e.name)
    .sort();
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// git blob 哈希（sha1("blob <len>\0" + 内容)），用于记录文件对应的英文版本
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

function loadManifest(p) {
  try {
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!m || typeof m !== 'object' || typeof m.translatedFrom !== 'object') {
      fail(p + ' 格式不正确（需要 {"translatedFrom": {...}}）');
    }
    return m;
  } catch (err) {
    if (err.code === 'ENOENT') return { translatedFrom: {} };
    fail('无法解析 ' + p + ': ' + err.message);
  }
}

function saveManifest(p, m) {
  const ordered = {};
  for (const k of Object.keys(m.translatedFrom).sort()) ordered[k] = m.translatedFrom[k];
  fs.writeFileSync(p, JSON.stringify({ translatedFrom: ordered }, null, 2) + '\n');
}

const OPERATIONAL_MD = new Set(['prompt-parts.md']);

function buildImage(en, mine) {
  const image = new Map();
  for (const [rel, abs] of en) {
    const isTopDocMd = !rel.includes('/') && rel.endsWith('.md') && !OPERATIONAL_MD.has(rel);
    if (isTopDocMd) continue;
    image.set(rel, mine.has(rel) ? mine.get(rel) : abs);
  }
  for (const [rel, abs] of mine) image.set(rel, abs);
  return image;
}

// 返回 { fresh, stale, identical }：identical 指与当前英文逐字节相同（天然新鲜）
function checkLayer(docRels, base, layerDir) {
  const fresh = [];
  const stale = [];
  const identical = [];
  for (const rel of docRels) {
    const enAbs = path.join(skillRoot, rel);
    if (!fs.existsSync(enAbs)) {
      stale.push(rel + '（英文原文件已不存在）');
      continue;
    }
    const enBuf = fs.readFileSync(enAbs);
    if (base[rel] === gitBlobHash(enBuf)) fresh.push(rel);
    else if (sha256(fs.readFileSync(path.join(layerDir, rel))) === sha256(enBuf)) identical.push(rel);
    else stale.push(rel);
  }
  return { fresh, stale, identical };
}

function record(args) {
  const meTargets = [];
  const refTargets = [];
  if (!args.length) meTargets.push(...meFiles().keys());
  for (const a of args) {
    if (a === 'zh-CN') refTargets.push(...refDocs());
    else if (a.startsWith('zh-CN/')) refTargets.push(a.slice('zh-CN/'.length));
    else meTargets.push(a);
  }

  if (meTargets.length) {
    const m = loadManifest(path.join(meDir, 'manifest.json'));
    const done = [];
    for (const rel of meTargets) {
      if (!fs.existsSync(path.join(meDir, rel))) {
        console.log('跳过 ' + rel + '：zh-me 中不存在');
        continue;
      }
      const enAbs = path.join(skillRoot, rel);
      if (!fs.existsSync(enAbs)) {
        console.log('跳过 ' + rel + '：无英文对应文件（个人新增，无需基准）');
        continue;
      }
      m.translatedFrom[rel] = gitBlobHash(fs.readFileSync(enAbs));
      done.push(rel);
    }
    saveManifest(path.join(meDir, 'manifest.json'), m);
    console.log('zh-me 已记录基准: ' + (done.join(', ') || '无'));
  }

  if (refTargets.length) {
    const m = loadManifest(path.join(refDir, 'manifest.json'));
    const done = [];
    for (const rel of refTargets) {
      const enAbs = path.join(skillRoot, rel);
      if (!fs.existsSync(enAbs)) {
        console.log('跳过 ' + rel + '：无英文对应文件');
        continue;
      }
      m.translatedFrom[rel] = gitBlobHash(fs.readFileSync(enAbs));
      done.push(rel);
    }
    saveManifest(path.join(refDir, 'manifest.json'), m);
    console.log('zh-CN 已记录基准: ' + (done.join(', ') || '无'));
  }
}

function install() {
  const en = enFiles();
  const mine = meFiles();
  const image = buildImage(en, mine);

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

  const meBase = loadManifest(path.join(meDir, 'manifest.json')).translatedFrom;
  const meResult = checkLayer(
    [...mine.keys()].filter((rel) => en.has(rel)),
    meBase,
    meDir
  );
  console.log(
    '自用层(zh-me): 新鲜 ' + (meResult.fresh.length + meResult.identical.length) +
    ' / 过时 ' + meResult.stale.length +
    (meResult.stale.length ? '（过时文件已照装，参照 zh-CN 移植上游改动后 --record）' : '')
  );
  printList('过时(已照装, 待移植)', meResult.stale);

  const refBase = loadManifest(path.join(refDir, 'manifest.json')).translatedFrom;
  const refResult = checkLayer(refDocs(), refBase, refDir);
  console.log(
    '参照层(zh-CN): 新鲜 ' + (refResult.fresh.length + refResult.identical.length) +
    ' / 过时 ' + refResult.stale.length +
    (refResult.stale.length ? '（仅提醒，按新英文重译后 --record zh-CN/<文件>）' : '')
  );
  printList('过时(待重译)', refResult.stale);
}

const args = process.argv.slice(2);
if (args.includes('--record')) record(args.filter((a) => !a.startsWith('--')));
else if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node install.cjs            # 安装自用版并报告两层新鲜度');
  console.log('      node install.cjs --record [文件|zh-CN/文件|zh-CN]   # 重记基准');
} else install();
