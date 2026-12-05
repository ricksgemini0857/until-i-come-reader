// Read a reflowable EPUB's text spine without loading remote resources.
const utf8 = new TextDecoder();
const entryLimit = 2 * 1024 * 1024;
const archiveLimit = 24 * 1024 * 1024;
const nodes = (doc, name) => [...doc.getElementsByTagNameNS('*', name)];
const xml = source => {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (nodes(doc, 'parsererror').length) throw new Error('電子書內有無法辨識的 XML。');
  return doc;
};

export async function readEpub(file) {
  if (file.size > archiveLimit) throw new Error('電子書超過 24 MB。');
  const view = new DataView(await file.arrayBuffer());
  const bytes = new Uint8Array(view.buffer);
  let eocd = view.byteLength - 22;
  const start = Math.max(0, eocd - 65535);
  while (eocd >= start && (view.getUint32(eocd, true) !== 0x06054b50 ||
      eocd + 22 + view.getUint16(eocd + 20, true) !== bytes.length)) eocd--;
  if (eocd < start) throw new Error('檔案不是有效的 EPUB 壓縮檔。');

  const count = view.getUint16(eocd + 10, true);
  if (count > 2000 || view.getUint16(eocd + 4, true) !== 0 || view.getUint16(eocd + 6, true) !== 0) {
    throw new Error('這個電子書封裝格式目前不支援。');
  }
  let cursor = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > eocd || view.getUint32(cursor, true) !== 0x02014b50) throw new Error('電子書目錄損壞。');
    const nameLength = view.getUint16(cursor + 28, true);
    const name = utf8.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    entries.set(name, {
      flag: view.getUint16(cursor + 8, true),
      method: view.getUint16(cursor + 10, true),
      compressed: view.getUint32(cursor + 20, true),
      expanded: view.getUint32(cursor + 24, true),
      offset: view.getUint32(cursor + 42, true)
    });
    cursor += 46 + nameLength + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
  }

  let expandedTotal = 0;
  async function unpack(name) {
    const e = entries.get(name);
    if (!e || e.expanded > entryLimit || e.flag & 1 || e.offset + 30 > bytes.length ||
        view.getUint32(e.offset, true) !== 0x04034b50) throw new Error('電子書缺少必要檔案，或含加密內容。');
    expandedTotal += e.expanded;
    if (expandedTotal > archiveLimit) throw new Error('電子書正文超過可匯入大小。');
    const from = e.offset + 30 + view.getUint16(e.offset + 26, true) + view.getUint16(e.offset + 28, true);
    if (from + e.compressed > bytes.length) throw new Error('電子書壓縮檔損壞。');
    const compressed = bytes.subarray(from, from + e.compressed);
    if (e.method === 0 && e.expanded === compressed.length) return utf8.decode(compressed);
    if (e.method !== 8) throw new Error('電子書使用了不支援的壓縮方式。');
    const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const pieces = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > e.expanded) throw new Error('電子書封裝大小不符。');
        pieces.push(utf8.decode(value, { stream: true }));
      }
      pieces.push(utf8.decode());
      if (length !== e.expanded) throw new Error('電子書封裝大小不符。');
      return pieces.join('');
    } finally {
      await reader.cancel();
      reader.releaseLock();
    }
  }
  const pathFor = (href, from) => {
    const url = new URL(href, new URL(from, 'https://epub.invalid/'));
    if (url.origin !== 'https://epub.invalid') throw new Error('電子書包含外部章節。');
    return decodeURIComponent(url.pathname.slice(1));
  };
  if ((await unpack('mimetype')).trim() !== 'application/epub+zip') throw new Error('檔案不是 EPUB。');
  const directory = xml(await unpack('META-INF/container.xml'));
  const packagePath = nodes(directory, 'rootfile')[0]?.getAttribute('full-path');
  if (!packagePath) throw new Error('電子書缺少閱讀順序。');
  const book = xml(await unpack(packagePath));
  const title = nodes(book, 'title')[0]?.textContent.trim() || file.name.replace(/\.epub$/i, '');
  const author = nodes(book, 'creator')[0]?.textContent.trim() || '';
  const manifest = new Map(nodes(book, 'item').map(item => [item.getAttribute('id'), item]));
  const spine = nodes(book, 'itemref').filter(item => item.getAttribute('linear') !== 'no');
  if (spine.length > 300) throw new Error('目前支援最多 300 個閱讀段落檔。');
  let volume = '正文';
  const chapters = [];
  for (const item of spine) {
    const entry = manifest.get(item.getAttribute('idref'));
    if (!entry || entry.getAttribute('media-type') !== 'application/xhtml+xml') continue;
    if ((entry.getAttribute('properties') || '').split(/\s+/).includes('nav')) continue;
    const href = entry.getAttribute('href');
    if (!href) continue;
    const doc = xml(await unpack(pathFor(href, packagePath)));
    const section = nodes(doc, 'section')[0];
    const type = section?.getAttributeNS('http://www.idpf.org/2007/ops', 'type');
    if (type === 'titlepage' || type === 'cover') continue;
    const name = (nodes(doc, 'h1')[0]?.textContent || nodes(doc, 'title')[0]?.textContent || '').trim() || `第 ${chapters.length + 1} 節`;
    if (type === 'part') {
      volume = name;
      continue;
    }
    const body = nodes(doc, 'body')[0];
    const blocks = [...(body?.querySelectorAll('p, h2, h3, dt, dd, blockquote') || [])]
      .filter(node => !node.closest('blockquote p'))
      .map(node => [node.localName, node.textContent.trim()])
      .filter(([, value]) => value);
    if (blocks.length) chapters.push({ title: name, volume: ['作者後記', '聖經與歷史考據附錄'].includes(name) ? '書末資料' : volume, blocks });
  }
  if (!chapters.length) throw new Error('這本 EPUB 沒有可匯入的文字章節。');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const id = Array.from(hash.slice(0, 10), b => b.toString(16).padStart(2, '0')).join('');
  return { id, title, author, chapters };
}
