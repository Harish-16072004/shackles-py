/**
 * Validates user- or admin-supplied URLs before rendering in <a href>.
 * Allows only:
 *   - same-origin relative paths starting with a single `/` (e.g. `/rules/event.pdf`), or
 *   - absolute `http:` / `https:` URLs.
 * Rejects `javascript:`, `data:`, `vbscript:`, protocol-relative `//...`, and control chars.
 */
export function safeHref(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('/')) {
        if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;
        for (let i = 0; i < trimmed.length; i += 1) {
            const code = trimmed.charCodeAt(i);
            if (code < 0x20 || code === 0x7f) return null;
        }
        return trimmed;
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return null;
        }
        return parsed.toString();
    } catch {
        return null;
    }
}
