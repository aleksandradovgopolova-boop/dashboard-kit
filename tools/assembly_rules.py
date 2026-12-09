"""Render the owner-approved assembly rules, keeping one human-readable source."""
from pathlib import Path
from html import escape
import re

SOURCE = Path(__file__).resolve().parent.parent / 'docs/assembly-rules.md'

def inline(text):
    # Only the source's inline code and explicit links are supported.
    text = escape(text)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    return re.sub(r'\[([^]]+)\]\(([^)]+)\)', lambda m: '<a href="'+m[2]+'">'+m[1]+'</a>', text)

LAT = dict(zip('абвгдеёжзийклмнопрстуфхцчшщъыьэюя', ['a','b','v','g','d','e','e','zh','z','i','y','k','l','m','n','o','p','r','s','t','u','f','h','c','ch','sh','sch','','y','','e','yu','ya']))

def anchor(title):
    # Тот же адрес, что ставит заголовку js/docs.js: статья #rules, подраздел — slug заголовка.
    text = ''.join(LAT.get(c, c) for c in title.lower())
    return 'rules--' + re.sub(r'[^a-z0-9]+', '-', text).strip('-')

def summary():
    """Сводка восьми правил: заголовок и первая фраза первого пункта каждого."""
    rules, current = [], None
    for line in SOURCE.read_text().splitlines():
        line = line.strip()
        if line.startswith('## '):
            current = line[3:] if re.match(r'\d+\. ', line[3:]) else None
            if current: rules.append([current, ''])
        elif current and line.startswith('- ') and not rules[-1][1]:
            gist = re.sub(r'`([^`]+)`', r'\1', line[2:])
            rules[-1][1] = re.split(r'(?<=[.;:])\s', gist)[0].rstrip('.;:')
    items = ''.join('<li><a href="#'+anchor(t)+'"><span><strong>'+escape(re.sub(r'^\d+\. ', '', t))+'</strong><small>'+escape(g)+'</small></span></a></li>' for t, g in rules)
    return '<h3>Коротко</h3><ol class="sc-rules-summary">'+items+'</ol>'

def render():
    out, paragraph, listing, table = [], [], False, False
    def flush():
        if paragraph:
            out.append('<p>'+inline(' '.join(paragraph))+'</p>'); paragraph.clear()
    def close():
        nonlocal listing, table
        flush()
        if listing: out.append('</ul>'); listing = False
        if table: out.append('</tbody></table></div>'); table = False
    for line in SOURCE.read_text().splitlines():
        line = line.strip()
        if line.startswith('# '): continue
        if not line: close(); continue
        if line.startswith('## '):
            close()
            if line[3:] == 'Область действия': out.append(summary())
            out.append('<h3>'+inline(line[3:])+'</h3>')
        elif line.startswith('- '):
            flush()
            if not listing: out.append('<ul class="sc-list">'); listing = True
            out.append('<li>'+inline(line[2:])+'</li>')
        elif line.startswith('|'):
            flush()
            cells = [x.strip() for x in line.strip('|').split('|')]
            if all(re.fullmatch(r':?-+:?', x) for x in cells): continue
            if not table:
                out.append('<div class="dk-tablewrap"><table class="dk-table sc-api"><thead><tr>'+''.join('<th scope="col">'+inline(x)+'</th>' for x in cells)+'</tr></thead><tbody>'); table = True
            else: out.append('<tr>'+''.join('<td>'+inline(x)+'</td>' for x in cells)+'</tr>')
        else: paragraph.append(line)
    close()
    # Markdown links are relative to docs/; the live section is in index.html.
    return ''.join(out).replace('href="../','href="').replace('href="current-state.md"','href="docs/current-state.md"')
