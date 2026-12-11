#!/usr/bin/env node
/**
 * Fallback renderer cho bước cuối của build web-mobile (Cocos Creator 3.7.3).
 *
 * Hook gốc `web-mobile:onAfterBuild` của Creator sinh `index.<md5>.js`, `style.<md5>.css` và render
 * `build-templates/web-mobile/index.ejs` → `index.html`. Trên một số máy (VD có extension can thiệp build),
 * hook này không chạy khi build bằng CLI. Script này tái tạo đúng hành vi đó, không cần package ngoài:
 *   - index.js: SystemJS module y hệt output babel của Creator 3.7.3.
 *   - style.css: copy từ template engine, gắn md5 5 ký tự như md5Cache.
 *   - index.html: render EJS (hỗ trợ <%= %>, <%- %>, <% %>, include()) với đúng biến của Creator.
 *
 * Usage: node scripts/render-web-template.js <buildDir> <projectDir> <creatorEngineDir> <projectName>
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const [buildDir, projectDir, engineDir, projectName] = process.argv.slice(2);
if (!buildDir || !projectDir || !engineDir) {
    console.error('Usage: render-web-template.js <buildDir> <projectDir> <engineDir> <projectName>');
    process.exit(1);
}

const templateDir = path.join(engineDir, 'templates', 'web-mobile');
const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex').slice(0, 5);

function findOne(dir, re) {
    const hit = fs.readdirSync(dir).find((f) => re.test(f));
    if (!hit) throw new Error(`Cannot find ${re} in ${dir}`);
    return hit;
}

// ---------------------------------------------------------------- Mini EJS
function escapeHtml(v) {
    return String(v == null ? '' : v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&#34;')
        .replace(/'/g, '&#39;');
}

function compile(src) {
    let code = "var __out = '';\nwith (__data) {\n";
    let last = 0;
    const re = /<%([=-]?)([\s\S]*?)%>/g;
    let m;
    while ((m = re.exec(src))) {
        code += '__out += ' + JSON.stringify(src.slice(last, m.index)) + ';\n';
        const body = m[2].trim();
        if (m[1] === '=') code += '__out += __esc(' + body + ');\n';
        else if (m[1] === '-') code += '__out += (' + body + ');\n';
        else code += body + '\n';
        last = re.lastIndex;
    }
    code += '__out += ' + JSON.stringify(src.slice(last)) + ';\n}\nreturn __out;';
    // eslint-disable-next-line no-new-func
    return new Function('__data', '__esc', 'include', code);
}

function render(file, data) {
    const src = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
    const fn = compile(src);
    const include = (p, extra) => render(path.isAbsolute(p) ? p : path.join(path.dirname(file), p), Object.assign({}, data, extra || {}));
    return fn(data, escapeHtml, include);
}

// ---------------------------------------------------------------- index.js
const applicationJS = findOne(buildDir, /^application(\.[0-9a-f]{5})?\.js$/);
const varName = '_' + applicationJS.replace(/\.js$/, '').replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')) + 'Js';
const indexJsCode = `System.register(["./${applicationJS}"], function (_export, _context) {
  "use strict";

  var Application, canvas, $p, bcr, application;

  function topLevelImport(url) {
    return System["import"](url);
  }

  return {
    setters: [function (${varName}) {
      Application = ${varName}.Application;
    }],
    execute: function () {
      canvas = document.getElementById('GameCanvas');
      $p = canvas.parentElement;
      bcr = $p.getBoundingClientRect();
      canvas.width = bcr.width;
      canvas.height = bcr.height;
      application = new Application();
      topLevelImport('cc').then(function (engine) {
        return application.init(engine);
      }).then(function () {
        return application.start();
      })["catch"](function (err) {
        console.error(err);
      });
    }
  };
});`;
const indexJsName = `index.${md5(indexJsCode)}.js`;
fs.writeFileSync(path.join(buildDir, indexJsName), indexJsCode, 'utf8');

// ---------------------------------------------------------------- style.css
const css = fs.readFileSync(path.join(templateDir, 'style.css'));
const cssUrl = `style.${md5(css)}.css`;
fs.writeFileSync(path.join(buildDir, cssUrl), css);

// ---------------------------------------------------------------- index.html
const srcDir = path.join(buildDir, 'src');
const polyfills = fs.readdirSync(srcDir).find((f) => /^polyfills\.bundle(\.[0-9a-f]{5})?\.js$/.test(f));
const data = {
    polyfillsBundleFile: polyfills ? 'src/' + polyfills : false,
    systemJsBundleFile: 'src/' + findOne(srcDir, /^system\.bundle(\.[0-9a-f]{5})?\.js$/),
    projectName: projectName || path.basename(projectDir),
    orientation: 'auto',
    engineName: 'cocos-js',
    webDebuggerSrc: '',
    cocosTemplate: path.join(templateDir, 'index-plugin.ejs'),
    importMapFile: 'src/' + findOne(srcDir, /^import-map(\.[0-9a-f]{5})?\.json$/),
    indexJsName,
    cssUrl,
};

let template = path.join(projectDir, 'build-templates', 'web-mobile', 'index.ejs');
if (!fs.existsSync(template)) template = path.join(templateDir, 'index.ejs');
fs.writeFileSync(path.join(buildDir, 'index.html'), render(template, data), 'utf8');

// Copy các file khác trong build-templates/web-mobile (trừ index.ejs) như hook gốc.
const btDir = path.join(projectDir, 'build-templates', 'web-mobile');
if (fs.existsSync(btDir)) {
    for (const f of fs.readdirSync(btDir)) {
        if (f === 'index.ejs') continue;
        fs.cpSync(path.join(btDir, f), path.join(buildDir, f), { recursive: true });
    }
}

console.log(`Rendered index.html (template: ${path.relative(projectDir, template)}), ${indexJsName}, ${cssUrl}`);
