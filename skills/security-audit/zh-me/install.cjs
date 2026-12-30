#!/usr/bin/env node
'use strict';

// 组装安装自用版 security-audit-zh（三层结构的唯一安装器）：
//   英文原版提供脚本、schema 和子目录；顶层 *.md 文档完全由 zh-me 决定
//   （zh-me 有则装其版本，无则不装）；其余路径 zh-me 同名文件覆盖或新增。
//   OPERATIONAL_MD 例外：脚本旁路的操作性 .md 默认英文原版，仅当 zh-me
//   显式提供时才覆盖——上游测试要求 prompt-parts 的共享文本全库唯一，
//   逐字节拷贝进 zh-me 会让 attack-classes.test.cjs 失败。
//   zh-CN 是纯参照层，不安装，只做过时报告。
// 基准：manifest.json 的 sources 为每个文件记录一组上游来源的 blob 哈希
//   {文件: {上游文件: 哈希}}；任一来源变化即过时。没有来源的是个人文件。
//   `_` 前缀的文件是层内元文件：不安装，也不计新鲜度。
// 过时语义：zh-me 过时照常安装并警告（自用版是权威，警告只是移植提醒）；
//   zh-CN 过时仅列入报告。移植完成后用 --record 重记基准。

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

const isLayerMeta = (rel) => path.posix.basename(rel).startsWith('_');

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
const meFiles = () => walkFiles(meDir, (r) => ME_META.has(r) || isLayerMeta(r));

function refDocs() {
  if (!fs.existsSync(refDir)) return [];
  return fs
    .readdirSync(refDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !isLayerMeta(e.name))
    .map((e) => e.name)
    .sort();
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// git blob 哈希（sha1("blob <len>\0" + 内容)），用于记录文件对应的上游版本
function gitBlobHash(buf) {
  return crypto.createHash('sha1').update('blob ' + buf.length + '\0').update(buf).digest('hex');
}

const blobOf = (rel) => {
  const abs = path.join(skillRoot, rel);
  return fs.existsSync(abs) ? gitBlobHash(fs.readFileSync(abs)) : null;
};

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

function loadSources(p) {
  try {
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!m || typeof m !== 'object' || typeof m.sources !== 'object') {
      fail(p + ' 格式不正确（需要 {"sources": {文件: {上游文件: 哈希}}}）');
    }
    return m.sources;
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    fail('无法解析 ' + p + ': ' + err.message);
  }
}

function saveSources(p, sources) {
  const ordered = {};
  for (const k of Object.keys(sources).sort()) {
    const entry = {};
    for (const s of Object.keys(sources[k]).sort()) entry[s] = sources[k][s];
    ordered[k] = entry;
  }
  fs.writeFileSync(p, JSON.stringify({ sources: ordered }, null, 2) + '\n');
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

// 返回 { fresh, stale, identical, personal }：identical 指与同名英文逐字节相同
// （天然新鲜）；personal 指没有上游来源的个人文件。
function checkLayer(rels, sources, layerDir) {
  const fresh = [];
  const stale = [];
  const identical = [];
  const personal = [];
  for (const rel of rels) {
    const src = sources[rel];
    if (!src || !Object.keys(src).length) {
      personal.push(rel);
      continue;
    }
    const changed = Object.keys(src).filter((s) => blobOf(s) !== src[s]);
    if (!changed.length) {
      fresh.push(rel);
      continue;
    }
    const same = path.join(skillRoot, rel);
    if (fs.existsSync(same) && sha256(fs.readFileSync(same)) === sha256(fs.readFileSync(path.join(layerDir, rel)))) {
      identical.push(rel);
    } else {
      stale.push(rel + '（来源有变: ' + changed.join(', ') + '）');
    }
  }
  return { fresh, stale, identical, personal };
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();

// 悬空链接检查（只警告）：zh-me 文档的相对链接须指向安装镜像内的文件；
// anchor 宽松匹配，兼容 `中文（English）` 双语标题。
function brokenLinks(mine, image) {
  const broken = [];
  for (const [rel, abs] of mine) {
    if (!rel.endsWith('.md')) continue;
    for (const m of fs.readFileSync(abs, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (/^(https?:|mailto:)/.test(target)) continue;
      const [filePart, anchor] = target.split('#');
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), filePart));
      if (!image.has(resolved)) {
        broken.push(rel + ' -> ' + target + '（目标未安装）');
        continue;
      }
      if (anchor && !norm(fs.readFileSync(image.get(resolved), 'utf8')).includes(norm(decodeURIComponent(anchor)))) {
        broken.push(rel + ' -> ' + target + '（章节未找到）');
      }
    }
  }
  return broken;
}

// 用法: --record [zh-CN/]<文件>... [--from <上游文件>...]
// 不给 --from 时沿用已记录的来源；新文件取同名英文文件（存在时）。
function recordLayer(dir, label, existing, targets, from) {
  if (!targets.length) return;
  const p = path.join(dir, 'manifest.json');
  const sources = loadSources(p);
  const done = [];
  for (const rel of targets) {
    if (!fs.existsSync(path.join(dir, rel))) {
      console.log('跳过 ' + rel + '：该层中不存在');
      continue;
    }
    let list = from;
    if (!list) {
      list = sources[rel] && Object.keys(sources[rel]).length
        ? Object.keys(sources[rel])
        : fs.existsSync(path.join(skillRoot, rel)) ? [rel] : [];
    }
    const entry = {};
    for (const s of list) {
      const hash = blobOf(s);
      if (!hash) {
        console.log('跳过来源 ' + s + '：英文树中不存在');
        continue;
      }
      entry[s] = hash;
    }
    if (!Object.keys(entry).length) {
      console.log('跳过 ' + rel + '：无上游来源（个人文件用 --from 指定）');
      continue;
    }
    sources[rel] = entry;
    done.push(rel);
  }
  for (const rel of Object.keys(sources)) {
    if (!existing.includes(rel)) delete sources[rel];
  }
  saveSources(p, sources);
  console.log(label + ' 已记录基准: ' + (done.join(', ') || '无'));
}

function record(args) {
  const at = args.indexOf('--from');
  const targets = at < 0 ? args : args.slice(0, at);
  const from = at < 0 ? null : args.slice(at + 1);
  if (from && !from.length) fail('--from 后面需要至少一个上游文件');

  const meTargets = [];
  const refTargets = [];
  if (!targets.length && !from) meTargets.push(...meFiles().keys());
  for (const t of targets) {
    if (t === 'zh-CN') refTargets.push(...refDocs());
    else if (t.startsWith('zh-CN/')) refTargets.push(t.slice('zh-CN/'.length));
    else meTargets.push(t);
  }
  recordLayer(meDir, 'zh-me', [...meFiles().keys()], meTargets, from);
  recordLayer(refDir, 'zh-CN', refDocs(), refTargets, from);
}

function reportLayer(name, result, staleNote) {
  console.log(
    name + ': 新鲜 ' + (result.fresh.length + result.identical.length) +
    ' / 过时 ' + result.stale.length +
    ' / 个人文件 ' + result.personal.length +
    (result.stale.length ? staleNote : '')
  );
  printList('过时(已照装, 待移植)', result.stale);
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

  const meRels = [...mine.keys()];
  reportLayer(
    '自用层(zh-me)',
    checkLayer(meRels, loadSources(path.join(meDir, 'manifest.json')), meDir),
    '（过时文件已照装，移植上游改动后 --record）'
  );
  reportLayer(
    '参照层(zh-CN)',
    checkLayer(refDocs(), loadSources(path.join(refDir, 'manifest.json')), refDir),
    '（仅提醒，按新英文重译后 --record zh-CN/<文件>）'
  );

  printList('警告: 悬空链接', brokenLinks(mine, image));
}

const args = process.argv.slice(2);
if (args.includes('--record')) record(args.filter((a) => a !== '--record'));
else if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node install.cjs                                   # 安装自用版并报告两层新鲜度');
  console.log('      node install.cjs --record [zh-CN/]<文件>... [--from <上游文件>...]   # 重记基准');
} else install();
