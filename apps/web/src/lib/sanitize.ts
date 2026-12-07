type DomPurifyLike = {
  sanitize: (
    dirty: string,
    config: {
      ALLOWED_TAGS: string[];
      ALLOWED_ATTR: string[];
      ALLOW_ARIA_ATTR: boolean;
      ALLOW_DATA_ATTR: boolean;
      KEEP_CONTENT: boolean;
    },
  ) => string;
};

let domPurifyPromise: Promise<DomPurifyLike> | undefined;

function loadDOMPurify(): Promise<DomPurifyLike> {
  domPurifyPromise ??= import('dompurify').then(
    (mod) => (mod.default ?? mod) as unknown as DomPurifyLike,
  );
  return domPurifyPromise;
}

const DEFAULT_ALLOWED_ELEMENTS = ['p', 'b', 'i', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'br'];
const DEFAULT_ALLOWED_ATTRIBUTES = ['class', 'href', 'rel', 'target'];

/**
 * Safely sanitizes and inserts untrusted HTML into a DOM container using the native
 * Sanitizer API (`Element.prototype.setHTML`) when available, falling back to a
 * code-split DOMPurify import matched to native stripping behavior.
 */
export async function safeSetHTML(
  el: HTMLElement,
  html: string,
  options?: { elements?: string[]; attributes?: string[] },
): Promise<void> {
  const elements = options?.elements ?? DEFAULT_ALLOWED_ELEMENTS;
  const attributes = options?.attributes ?? DEFAULT_ALLOWED_ATTRIBUTES;

  if ('setHTML' in Element.prototype) {
    const setHtmlFn = (
      el as HTMLElement & {
        setHTML?: (
          input: string,
          cfg: { sanitizer: { elements: string[]; attributes: string[] } },
        ) => void;
      }
    ).setHTML;

    if (typeof setHtmlFn === 'function') {
      setHtmlFn.call(el, html, { sanitizer: { elements, attributes } });
      return;
    }
  }

  const DOMPurify = await loadDOMPurify();
  el.innerHTML = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...elements, '#text'],
    ALLOWED_ATTR: attributes,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  });
}
