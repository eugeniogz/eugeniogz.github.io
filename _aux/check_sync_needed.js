#!/usr/bin/env node
/**
 * Auditoria somente-leitura para verificar se há pendências de sincronização
 * entre index.md, _data/*.json e frontmatters .md (incluindo _posts/*.md).
 *
 * Exit code 0: tudo sincronizado e completo.
 * Exit code 1: existem pendências (lista impressa em stdout).
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, '_data');

const FOLDER_MAP = {
    'wingene': 'wingene',
    'cascudo': 'o-cascudo-e-outras-historias',
    'cronicas': 'cronicas',
    'ipes': 'ipes-e-tijolos',
    'poesias': 'poesias-e-aforismos',
    'reflexoes': 'reflexoes',
    'posts': '_posts'
};

function parseYamlFrontmatter(content) {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return { meta: {}, body: content };

    const yamlText = match[1];
    const body = content.slice(match[0].length);
    const lines = yamlText.split(/\r?\n/);
    const meta = {};

    let inTags = false;
    let tagsList = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (inTags) {
            const listMatch = line.match(/^\s*-\s*(.+)$/);
            if (listMatch) {
                const tagVal = listMatch[1].trim().replace(/^['"]|['"]$/g, '');
                if (tagVal) tagsList.push(tagVal);
                continue;
            } else if (/^\s*$/.test(line)) {
                continue;
            } else {
                inTags = false;
                meta.tags = tagsList;
            }
        }

        const kvMatch = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
        if (kvMatch) {
            const key = kvMatch[1].trim();
            let val = kvMatch[2].trim();

            if (key === 'tags') {
                if (val.startsWith('[') && val.endsWith(']')) {
                    const rawTags = val.slice(1, -1).split(',');
                    meta.tags = rawTags.map(t => t.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
                } else if (!val) {
                    inTags = true;
                    tagsList = [];
                }
                continue;
            }

            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                val = val.slice(1, -1);
            }
            meta[key] = val;
        }
    }

    if (inTags) {
        meta.tags = tagsList;
    }

    return { meta, body };
}

function parseIndexMd(indexMdPath) {
    if (!fs.existsSync(indexMdPath)) return [];

    const content = fs.readFileSync(indexMdPath, 'utf8');
    const lines = content.split(/\r?\n/);
    const items = [];
    const linkRegex = /(?:###?\s*📄?\s*)?\[([^\]]+)\]\(\s*(?:\.\/)?([^)\s]+)\s*\)(?:\s*<span[^>]*>\[?(\d+\s*min)\]?<\/span>)?/i;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        const match = line.match(linkRegex);
        if (!match) continue;

        const title = match[1].trim();
        const rawPath = match[2].trim();
        const time = match[3] ? match[3].trim() : null;

        const filenameOnly = rawPath.split('/').pop();
        const slug = filenameOnly.replace(/\.(html|md)$/i, '');

        if (!slug || slug === 'index' || rawPath.startsWith('http') || rawPath.startsWith('#')) {
            continue;
        }

        let desc = '';
        if (i + 1 < lines.length) {
            const nextLine = lines[i + 1].trim();
            if (
                nextLine &&
                !nextLine.startsWith('#') &&
                !nextLine.startsWith('<') &&
                !nextLine.startsWith('[') &&
                !nextLine.startsWith('-') &&
                !nextLine.startsWith('*') &&
                !nextLine.startsWith('---')
            ) {
                desc = nextLine;
            }
        }

        items.push({
            slug,
            title,
            time,
            filename: `${slug}.html`,
            desc
        });
    }

    return items;
}

function findMdFileForSlug(folderPath, slug) {
    const candidates = [
        path.join(folderPath, `${slug}.md`),
        path.join(folderPath, slug, 'index.md'),
        path.join(folderPath, slug, `${slug}.md`)
    ];

    for (const cand of candidates) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            return cand;
        }
    }

    try {
        const files = fs.readdirSync(folderPath);
        for (const f of files) {
            if (f.toLowerCase() === `${slug}.md`.toLowerCase()) {
                return path.join(folderPath, f);
            }
        }
    } catch (e) {}

    return null;
}

function findFileRecursively(dir, fileName) {
    try {
        const files = fs.readdirSync(dir);
        for (const f of files) {
            const fullPath = path.join(dir, f);
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                const res = findFileRecursively(fullPath, fileName);
                if (res) return res;
            } else if (f.toLowerCase() === fileName.toLowerCase()) {
                return fullPath;
            }
        }
    } catch (e) {}
    return null;
}

function findMdFileFromItem(jsonBaseName, item) {
    const folder = FOLDER_MAP[jsonBaseName] || jsonBaseName;
    const candidates = [];

    if (item.filename) {
        const cleanFn = item.filename.replace(/\.html$/i, '.md');
        candidates.push(path.join(ROOT_DIR, folder, cleanFn));
        candidates.push(path.join(ROOT_DIR, cleanFn));
    }

    if (item.id) {
        candidates.push(path.join(ROOT_DIR, folder, `${item.id}.md`));
        candidates.push(path.join(ROOT_DIR, `${item.id}.md`));
    }

    for (const cand of candidates) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            return cand;
        }
    }

    const searchFolder = path.join(ROOT_DIR, folder);
    if (fs.existsSync(searchFolder) && item.id) {
        return findFileRecursively(searchFolder, `${item.id}.md`);
    }

    return null;
}

function simulateUpdateTagsAndDesc(content, tags, desc) {
    const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!frontmatterMatch) return content;

    const originalFrontmatter = frontmatterMatch[0];
    const yamlLines = frontmatterMatch[1].split(/\r?\n/);

    if (desc && typeof desc === 'string' && desc.trim()) {
        const cleanDesc = desc.trim();
        const descIdx = yamlLines.findIndex(l => /^desc(ription)?\s*:/i.test(l));
        const formattedDesc = `description: "${cleanDesc.replace(/"/g, '\\"')}"`;
        if (descIdx !== -1) {
            yamlLines[descIdx] = formattedDesc;
        } else {
            yamlLines.push(formattedDesc);
        }
    }

    let tagsStartIdx = -1;
    let tagsEndIdx = -1;

    for (let i = 0; i < yamlLines.length; i++) {
        if (/^tags\s*:/i.test(yamlLines[i])) {
            tagsStartIdx = i;
            tagsEndIdx = i;
            for (let j = i + 1; j < yamlLines.length; j++) {
                if (/^\s+/.test(yamlLines[j]) || /^\s*-\s*/.test(yamlLines[j])) {
                    tagsEndIdx = j;
                } else {
                    break;
                }
            }
            break;
        }
    }

    const newTagsLines = [];
    if (tags.length === 0) {
        newTagsLines.push('tags: []');
    } else {
        newTagsLines.push('tags:');
        for (const t of tags) {
            newTagsLines.push(`  - ${t}`);
        }
    }

    if (tagsStartIdx !== -1) {
        yamlLines.splice(tagsStartIdx, tagsEndIdx - tagsStartIdx + 1, ...newTagsLines);
    } else {
        yamlLines.push(...newTagsLines);
    }

    const newFrontmatter = `---\n${yamlLines.join('\n')}\n---`;
    return content.replace(originalFrontmatter, newFrontmatter);
}

function collectItemsFromData(dataObj) {
    const items = [];
    if (Array.isArray(dataObj)) {
        for (const item of dataObj) {
            if (!item) continue;
            if (Array.isArray(item.stories)) {
                for (const story of item.stories) {
                    if (story && story.tags) items.push(story);
                }
            } else if (item.tags) {
                items.push(item);
            }
        }
    }
    return items;
}

function checkFlatSection(jsonBaseName, folderName, issues) {
    const jsonPath = path.join(DATA_DIR, `${jsonBaseName}.json`);
    const sectionFolder = path.join(ROOT_DIR, folderName);
    const indexMdPath = path.join(sectionFolder, 'index.md');

    if (!fs.existsSync(jsonPath) || !fs.existsSync(indexMdPath)) return;

    const rawJson = fs.readFileSync(jsonPath, 'utf8');
    let dataArray;
    try {
        dataArray = JSON.parse(rawJson);
        if (!Array.isArray(dataArray)) return;
    } catch (e) {
        issues.push(`JSON inválido: _data/${jsonBaseName}.json`);
        return;
    }

    const indexItems = parseIndexMd(indexMdPath);
    if (indexItems.length === 0) return;

    const existingMap = new Map();
    for (const item of dataArray) {
        const slug = item.id || (item.filename ? item.filename.replace(/\.html$/i, '') : '');
        if (slug) existingMap.set(slug, JSON.parse(JSON.stringify(item)));
    }

    const updatedArray = [];
    for (let idx = 0; idx < indexItems.length; idx++) {
        const indexItem = indexItems[idx];
        const slug = indexItem.slug;
        const number = idx + 1;

        const itemObj = existingMap.get(slug) || {
            id: slug,
            number,
            title: indexItem.title,
            time: indexItem.time || '1 min',
            filename: indexItem.filename,
            desc: indexItem.desc
        };

        itemObj.number = number;
        if (indexItem.title) itemObj.title = indexItem.title;
        if (indexItem.filename) itemObj.filename = indexItem.filename;

        const mdPath = findMdFileForSlug(sectionFolder, slug);
        let mdBody = '';

        if (mdPath) {
            const mdContent = fs.readFileSync(mdPath, 'utf8');
            const { meta, body } = parseYamlFrontmatter(mdContent);
            mdBody = body;

            if (!itemObj.tags || !Array.isArray(itemObj.tags) || itemObj.tags.length === 0) {
                if (meta.tags && Array.isArray(meta.tags) && meta.tags.length > 0) {
                    itemObj.tags = meta.tags;
                }
            }
            if (meta.description || meta.desc) {
                itemObj.desc = meta.description || meta.desc;
            } else if (indexItem.desc && !itemObj.desc) {
                itemObj.desc = indexItem.desc;
            }
            if (meta.reading_time) {
                itemObj.time = `${meta.reading_time} min`;
            } else if (indexItem.time) {
                itemObj.time = indexItem.time;
            }
        } else {
            if (indexItem.desc && !itemObj.desc) itemObj.desc = indexItem.desc;
            if (indexItem.time && !itemObj.time) itemObj.time = indexItem.time;
        }

        const needsDesc = !itemObj.desc || !String(itemObj.desc).trim();
        const needsTags = !itemObj.tags || !Array.isArray(itemObj.tags) || itemObj.tags.length === 0;
        if ((needsDesc || needsTags) && mdBody.trim()) {
            const missing = [needsDesc ? 'desc' : null, needsTags ? 'tags' : null].filter(Boolean).join('+');
            issues.push(`Metadados faltantes (${missing}) em ${path.relative(ROOT_DIR, mdPath)}`);
        }

        updatedArray.push(itemObj);
    }

    const newJson = JSON.stringify(updatedArray, null, 2) + '\n';
    if (rawJson.trim() !== newJson.trim()) {
        issues.push(`JSON dessincronizado com index.md/.md: _data/${jsonBaseName}.json`);
    }
}

function checkVolumeSection(jsonBaseName, folderName, issues) {
    const jsonPath = path.join(DATA_DIR, `${jsonBaseName}.json`);
    const cronicasFolder = path.join(ROOT_DIR, folderName);

    if (!fs.existsSync(jsonPath) || !fs.existsSync(cronicasFolder)) return;

    const rawJson = fs.readFileSync(jsonPath, 'utf8');
    let volumesArray;
    try {
        volumesArray = JSON.parse(rawJson);
        if (!Array.isArray(volumesArray)) return;
    } catch (e) {
        issues.push(`JSON inválido: _data/${jsonBaseName}.json`);
        return;
    }

    for (const volume of volumesArray) {
        if (!volume || !Array.isArray(volume.stories)) continue;

        const volFolderRel = volume.folder ? volume.folder.replace(/\/$/, '') : volume.id;
        const volFolderPath = path.join(cronicasFolder, volFolderRel);
        const indexMdPath = path.join(volFolderPath, 'index.md');
        if (!fs.existsSync(indexMdPath)) continue;

        const indexItems = parseIndexMd(indexMdPath);
        if (indexItems.length === 0) continue;

        const existingStoriesMap = new Map();
        for (const story of volume.stories) {
            const slug = story.id || (story.filename ? story.filename.split('/').pop().replace(/\.html$/i, '') : '');
            if (slug) existingStoriesMap.set(slug, JSON.parse(JSON.stringify(story)));
        }

        const newStories = [];
        for (const indexItem of indexItems) {
            const slug = indexItem.slug;
            const storyObj = existingStoriesMap.get(slug) || {
                id: slug,
                title: indexItem.title,
                time: indexItem.time || '1 min',
                filename: `${volFolderRel}/${slug}.html`,
                desc: indexItem.desc
            };

            if (indexItem.title) storyObj.title = indexItem.title;
            storyObj.filename = `${volFolderRel}/${slug}.html`;

            const mdPath = findMdFileForSlug(volFolderPath, slug);
            let mdBody = '';

            if (mdPath) {
                const mdContent = fs.readFileSync(mdPath, 'utf8');
                const { meta, body } = parseYamlFrontmatter(mdContent);
                mdBody = body;

                if (!storyObj.tags || !Array.isArray(storyObj.tags) || storyObj.tags.length === 0) {
                    if (meta.tags && Array.isArray(meta.tags) && meta.tags.length > 0) {
                        storyObj.tags = meta.tags;
                    }
                }
                if (meta.description || meta.desc) {
                    storyObj.desc = meta.description || meta.desc;
                } else if (indexItem.desc && !storyObj.desc) {
                    storyObj.desc = indexItem.desc;
                }
                if (meta.reading_time) {
                    storyObj.time = `${meta.reading_time} min`;
                } else if (indexItem.time) {
                    storyObj.time = indexItem.time;
                }
            } else {
                if (indexItem.desc && !storyObj.desc) storyObj.desc = indexItem.desc;
                if (indexItem.time && !storyObj.time) storyObj.time = indexItem.time;
            }

            const needsDesc = !storyObj.desc || !String(storyObj.desc).trim();
            const needsTags = !storyObj.tags || !Array.isArray(storyObj.tags) || storyObj.tags.length === 0;
            if ((needsDesc || needsTags) && mdBody.trim()) {
                const missing = [needsDesc ? 'desc' : null, needsTags ? 'tags' : null].filter(Boolean).join('+');
                issues.push(`Metadados faltantes (${missing}) em ${path.relative(ROOT_DIR, mdPath)}`);
            }

            newStories.push(storyObj);
        }

        volume.stories = newStories;
        volume.count = newStories.length;
    }

    const newJson = JSON.stringify(volumesArray, null, 2) + '\n';
    if (rawJson.trim() !== newJson.trim()) {
        issues.push(`JSON de volumes dessincronizado com index.md/.md: _data/${jsonBaseName}.json`);
    }
}

function checkPostsFolder(issues) {
    const postsFolder = path.join(ROOT_DIR, '_posts');
    if (!fs.existsSync(postsFolder)) return;

    const files = fs.readdirSync(postsFolder).sort();
    for (const file of files) {
        if (!file.endsWith('.md') || file === 'index.md') continue;

        const mdPath = path.join(postsFolder, file);
        const mdContent = fs.readFileSync(mdPath, 'utf8');
        const { meta, body } = parseYamlFrontmatter(mdContent);

        const needsDesc = !meta.description && !meta.desc;
        const needsTags = !meta.tags || !Array.isArray(meta.tags) || meta.tags.length === 0;

        if ((needsDesc || needsTags) && body.trim()) {
            const missing = [needsDesc ? 'desc' : null, needsTags ? 'tags' : null].filter(Boolean).join('+');
            issues.push(`Metadados faltantes (${missing}) em _posts/${file}`);
        }
    }
}

function checkReverseTagsSync(issues) {
    if (!fs.existsSync(DATA_DIR)) return;

    const files = fs.readdirSync(DATA_DIR);
    for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const jsonBaseName = file.replace(/\.json$/i, '').toLowerCase();
        if (!FOLDER_MAP[jsonBaseName]) continue;

        let dataObj;
        try {
            dataObj = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
        } catch (e) {
            continue;
        }

        const items = collectItemsFromData(dataObj);
        for (const item of items) {
            const tags = (item.tags || []).map(t => (typeof t === 'string' ? t.trim() : '')).filter(Boolean);
            const mdFile = findMdFileFromItem(jsonBaseName, item);
            if (!mdFile) continue;

            const content = fs.readFileSync(mdFile, 'utf8');
            const expected = simulateUpdateTagsAndDesc(content, tags, item.desc);
            if (content !== expected) {
                issues.push(`Frontmatter dessincronizado com _data/${file}: ${path.relative(ROOT_DIR, mdFile)}`);
            }
        }
    }
}

function main() {
    const issues = [];

    for (const [jsonBase, folderName] of Object.entries(FOLDER_MAP)) {
        if (jsonBase === 'posts') {
            checkPostsFolder(issues);
        } else if (jsonBase === 'cronicas') {
            checkVolumeSection(jsonBase, folderName, issues);
        } else {
            checkFlatSection(jsonBase, folderName, issues);
        }
    }

    checkReverseTagsSync(issues);

    if (issues.length === 0) {
        process.exit(0);
    }

    for (const issue of issues) {
        console.log(`- ${issue}`);
    }
    process.exit(1);
}

main();
