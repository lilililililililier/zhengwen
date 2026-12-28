'use strict';
/**
 * 《正文楼层 · 稿》自动化校验 · 10 条（与 docs/03-测试报告.md T-01…T-10 对应）
 * 只测纯函数与静态约束，零依赖，离线可跑。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

/** 从 IIFE 中取出解析与统计纯函数段，在隔离作用域求值 */
function core() {
  const a = app.indexOf('const escapeHTML');
  const b = app.indexOf('/* ---------- 渲染：纸面 ---------- */');
  assert.ok(a > 0 && b > a, '找不到解析纯函数段');
  return new Function(app.slice(a, b) + '\nreturn {escapeHTML, inline, countChars, parseDoc};')();
}
const { escapeHTML, inline, countChars, parseDoc } = core();
const nodes = s => parseDoc(s);
const classOf = n => ({
  chapter: 't-chapter', quote: 't-quote', rule: 't-rule', li: 't-li', p: 't-p', gap: 't-gap'
}[n.type]);

test('T-01 # 行解析为 chapter / t-chapter', () => {
  const [n] = nodes('# 一 · 楼梯间的光');
  assert.equal(n.type, 'chapter');
  assert.equal(n.level, 1);
  assert.equal(classOf(n), 't-chapter');
});

test('T-02 > 行解析为 quote / t-quote', () => {
  const [n] = nodes('> 写下的每一段，都是往上爬的一级台阶。');
  assert.equal(n.type, 'quote');
  assert.equal(n.text, '写下的每一段，都是往上爬的一级台阶。');
  assert.equal(classOf(n), 't-quote');
});

test('T-03 --- 与 *** 均解析为 rule', () => {
  const a = nodes('---')[0];
  const b = nodes('***')[0];
  assert.equal(a.type, 'rule');
  assert.equal(b.type, 'rule');
  assert.equal(a.text, undefined);
});

test('T-04 - 行解析为 li / t-li', () => {
  const [n] = nodes('- 第一项');
  assert.equal(n.type, 'li');
  assert.equal(n.text, '第一项');
  assert.equal(classOf(n), 't-li');
});

test('T-05 普通行解析为 p，首尾空白剥除', () => {
  const [n] = nodes('  有些房子是被光照亮的。  ');
  assert.equal(n.type, 'p');
  assert.equal(n.text, '有些房子是被光照亮的。');
  assert.equal(classOf(n), 't-p');
});

test('T-06 inline 加粗、行内代码与 HTML 转义顺序', () => {
  assert.ok(inline('这是**重点**内容').includes('<strong>重点</strong>'));
  assert.ok(inline('用`code`标记').includes('<code>code</code>'));
  assert.equal(inline('<script>'), '&lt;script&gt;');
  assert.equal(escapeHTML('<script>'), '&lt;script&gt;');
});

test('T-07 空行只产生 gap，不产生空段', () => {
  const list = nodes('第一段\n\n第二段');
  assert.equal(list.filter(n => n.type === 'p').length, 2);
  assert.equal(list.filter(n => n.type === 'gap').length, 1);
  assert.equal(nodes('第一段\n　　 \n第二段').filter(n => n.type === 'gap').length, 1);
});

test('T-08 countChars 剔除标点与空白', () => {
  assert.equal(countChars('你好，世界！'), 4);
  assert.equal(countChars('一段话。\n\n第二段…'), 6);
  assert.equal(countChars('  全角　空格  '), 4);
});

test('T-09 三个 localStorage 键前缀一致且可 JSON 回环', () => {
  const keys = [...app.matchAll(/const (K_[A-Z]+) = '([^']+)'/g)].map(m => m[2]);
  assert.deepEqual(keys, ['zw2.docs', 'zw2.active', 'zw2.settings']);
  assert.ok(keys.every(k => k.startsWith('zw2.')));
  const doc = { id: 'd1', title: '标题', body: '正文' };
  assert.deepEqual(JSON.parse(JSON.stringify(doc)), doc);
});

test('T-10 无外部请求与 eval', () => {
  const files = ['index.html', 'app.js', 'styles.css'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const src = files.join('\n');
  assert.equal((src.match(/\beval\s*\(/g) || []).length, 0);
  assert.equal((src.match(/new Function/g) || []).length, 0);
  assert.equal((src.match(/\bfetch\s*\(/g) || []).length, 0);
  assert.equal((src.match(/XMLHttpRequest/g) || []).length, 0);
});
