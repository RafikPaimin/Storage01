#!/usr/bin/env node
// Build Blogger XML template from dev files.
// Source of truth: index.html + css/ + js/ + data/ + fonts/.
// Usage: node build-blogger.js   ->   dist/blogspot-template.xml
// Blogger: Theme > Edit HTML > paste/upload dist/blogspot-template.xml.

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist', 'blogspot-template.xml');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const cdata = (s) => {
    if (s.includes(']]>')) throw new Error('Source contains "]]>", cannot wrap in CDATA');
    return s;
};

// ---- 1. Assets -------------------------------------------------------------
const fontB64 = fs.readFileSync(path.join(ROOT, 'fonts', 'SalamText.subset.woff2')).toString('base64');
const fontUrl = `url('data:font/woff2;base64,${fontB64}') format('woff2')`;

// Inline font: replace "url('../fonts/subset') format('woff2'), url('../fonts/otf') format('opentype')".
// OTF fallback dropped (120KB, would bloat template past Blogger limits).
const inlineFonts = (css) =>
    css.replace(
        /url\('\.\.\/fonts\/SalamText\.subset\.woff2'\)\s*format\('woff2'\)\s*,\s*url\('\.\.\/fonts\/SalamText\.otf'\)\s*format\('opentype'\)/g,
        fontUrl
    );

const desktopCss = inlineFonts(read('css/desktop.css'));
const windowCss = read('css/window.css');
const mobileCss = inlineFonts(read('css/mobile.css'));

// Same media gating as the <link media=...> tags in index.html.
const cssBlock =
    `@media screen and (min-width: 768px) {\n${desktopCss}\n${windowCss}\n}\n` +
    `@media screen and (max-width: 767px) {\n${mobileCss}\n}\n`;

if (/url\(['"]?\.\.\/fonts/.test(cssBlock)) throw new Error('Unresolved font url left in CSS');

const mainJs = read('js/main.js');
// Local images (images/xxx in data files) are inlined as data URIs so the single-file Blogger template needs no hosting.
const mimeOf = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
// Default: images/xxx -> jsDelivr URL of the RafikPaimin/Storage01 GitHub repo (Portfolio/Images/xxx).
// Pass --inline to embed as data URIs instead (template gets very large).
const CDN_BASE = 'https://cdn.jsdelivr.net/gh/RafikPaimin/Storage01@main/Portfolio/Images/';
const inlineImages = (js) => js.replace(/'(images\/[^']+)'/g, (m, p) => {
    if (!process.argv.includes('--inline')) {
        if (!fs.existsSync(path.join(ROOT, p))) throw new Error('Missing image: ' + p);
        return "'" + CDN_BASE + p.slice('images/'.length) + "'";
    }
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) throw new Error('Missing image: ' + p);
    return "'data:" + (mimeOf[path.extname(p).toLowerCase()] || 'application/octet-stream') + ';base64,' + fs.readFileSync(f).toString('base64') + "'";
});
const scripts = [read('data/updates.js'), inlineImages(read('data/games.js')), inlineImages(read('data/web.js')), mainJs, read('js/mobile.js')];

// ---- 2. Extract pieces from index.html ------------------------------------
const html = read('index.html');

const headInline = [];
const bodyOf = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];
const headOf = html.match(/<head>([\s\S]*?)<\/head>/)[1];

// Head: keep meta (except charset), fonts links, inline <style>. Drop local css links.
const headStyles = [...headOf.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
const headLinks = [...headOf.matchAll(/<link\s+[^>]*>/g)]
    .map((m) => m[0])
    .filter((l) => /^<link[^>]*href="https?:/.test(l) || /rel="preconnect"/.test(l));
const headMeta = [...headOf.matchAll(/<meta\s+[^>]*>/g)].map((m) => m[0]).filter((m) => !/charset/i.test(m));
const title = headOf.match(/<title>([\s\S]*?)<\/title>/)[1];

// ---- 3. XML-ify body --------------------------------------------------------
// Pull out <style>/<script> blocks first, process markup, reinsert wrapped in CDATA.
const stash = [];
let body = bodyOf
    .replace(/<script\b[^>]*\bsrc=[^>]*><\/script>\s*/g, '') // local scripts: inlined at end
    .replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => {
        stash.push(`<style type="text/css">/*<![CDATA[*/${cdata(css)}/*]]>*/</style>`);
        return `@@STASH${stash.length - 1}@@`;
    });

body = body
    .replace(/<!--[\s\S]*?-->/g, '') // comments may hold "--" (invalid XML)
    .replace(/<(meta|link|input|img|br|hr)\b([^>]*?)\s*(?<!\/)>/g, '<$1$2/>')
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
    .replace(/@@STASH(\d+)@@/g, (_, i) => stash[+i]);

// ---- 4. Assemble ------------------------------------------------------------
const xmlify = (tag) =>
    tag
        .replace(/\s+(crossorigin|defer|async)(?=\s|\/?>)/g, ' $1="$1"') // boolean attrs
        .replace(/\s*(?<!\/)>$/, '/>')
        .replace(/&(?!amp;)/g, '&amp;');

const out = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<html b:version='2' class='v2' expr:dir='data:blog.languageDirection' xmlns='http://www.w3.org/1999/xhtml' xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>
<head>
    <meta charset="UTF-8"/>
${headMeta.map((m) => '    ' + xmlify(m)).join('\n')}
    <title>${title}</title>
${headLinks.map((l) => '    ' + xmlify(l)).join('\n')}

    <style type="text/css">/*<![CDATA[*/
${cdata(headStyles.join('\n'))}
${cdata(cssBlock)}
    /*]]>*/</style>

    <!-- Required by Blogger; real styles are in the style block above. -->
    <b:skin version='1.0.0'><![CDATA[
/* Intentionally empty */
]]></b:skin>
</head>
<body>
${body.trim()}

    <!-- Required by Blogger: a Blog widget. Hidden; portfolio does not render posts. -->
    <div style='display:none'>
        <b:section class='main' id='main' showaddelement='no'>
            <b:widget id='Blog1' locked='true' title='Blog Posts' type='Blog' version='2'>
                <b:includable id='main'></b:includable>
            </b:widget>
        </b:section>
    </div>

${scripts.map((s) => `    <script type="text/javascript">//<![CDATA[\n${cdata(s)}\n//]]></script>`).join('\n')}
</body>
</html>
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out, 'utf8');
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(Buffer.byteLength(out) / 1024).toFixed(1)} KB)`);

// --preview: also write dist/preview.html with Google Fonts embedded (works offline,
// opens in a browser; .xml does not render as HTML).
if (process.argv.includes('--preview')) {
    (async () => {
        const gf = out.match(/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]*)"/)[1].replace(/&amp;/g, '&');
        let css = await (await fetch(gf, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/120' } })).text();
        const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
        for (const u of urls) {
            const b = Buffer.from(await (await fetch(u)).arrayBuffer()).toString('base64');
            css = css.split(u).join('data:font/ttf;base64,' + b);
        }
        const prev = out.replace(/\s*<link [^>]*fonts\.g[^>]*\/>/g, '').replace('<style type="text/css">/*<![CDATA[*/', () => '<style type="text/css">/*<![CDATA[*/\n' + css);
        fs.writeFileSync(path.join(ROOT, 'dist', 'preview.html'), prev, 'utf8');
        console.log('Wrote dist/preview.html');
    })();
}
