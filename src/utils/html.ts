/** Makes HTML that an app built safe to show: an app may come from anywhere and may show what a person typed. */
const GONE = 'script,iframe,object,embed,link,meta,base,form,frame,frameset,noscript,template,foreignObject';

export function safeHtml(html: unknown): string {
    if (html == null || typeof html === 'object') return '';
    const doc = new DOMParser().parseFromString(String(html), 'text/html');
    doc.querySelectorAll(GONE).forEach(n => n.remove());
    doc.querySelectorAll('*').forEach(n => {
        for (const a of [...n.attributes]) {
            const name = a.name.toLowerCase(), value = a.value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
            if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' || (/^(href|src|xlink:href|action|to|from|values)$/.test(name) && /^(javascript|vbscript|data:text)/.test(value))) n.removeAttribute(a.name);
        }
        if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer'); }
    });
    // A <style> would restyle the player as well as the app.
    doc.querySelectorAll('style').forEach(n => { if (!n.closest('svg')) n.remove(); });
    return doc.body.innerHTML;
}
