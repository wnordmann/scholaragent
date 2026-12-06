type DomPurifyLike = {
  sanitize: (
    dirty: string,
    config?: Record<string, unknown>,
  ) => string;
};

let domPurifyPromise: Promise<DomPurifyLike> | null = null;

function loadDOMPurify(): Promise<DomPurifyLike> {
  domPurifyPromise ??= import('dompurify').then(
    (mod) => (mod.default ?? mod) as DomPurifyLike,
  );
  return domPurifyPromise;
}

const ALLOWED_ELEMENTS = [
  'div',
  'span',
  'p',
  'a',
  'b',
  'strong',
  'em',
  'i',
  'ul',
  'ol',
  'li',
  'svg',
  'path',
  'circle',
  'rect',
  'style',
];

const ALLOWED_ATTRIBUTES = [
  'class',
  'href',
  'target',
  'rel',
  'viewBox',
  'd',
  'fill',
  'width',
  'height',
];

interface ElementWithSetHTML extends HTMLElement {
  setHTML?: (
    input: string,
    options?: {
      sanitizer?: {
        elements?: string[];
        attributes?: string[];
      };
    },
  ) => void;
}

/**
 * Safely renders untrusted or third-party HTML (such as Google Search Grounding
 * searchEntryPoint.renderedContent) using the native Sanitizer API when available,
 * falling back to lazy-loaded DOMPurify.
 */
export async function safeSetHTML(el: HTMLElement, html: string): Promise<void> {
  const sanitizerElements = ALLOWED_ELEMENTS.filter((tag) => tag !== 'style');
  const candidate = el as ElementWithSetHTML;

  if (typeof candidate.setHTML === 'function') {
    candidate.setHTML(html, {
      sanitizer: {
        elements: sanitizerElements,
        attributes: ALLOWED_ATTRIBUTES,
      },
    });
  } else {
    const DOMPurify = await loadDOMPurify();
    el.innerHTML = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [...sanitizerElements, '#text'],
      ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: false,
    });
  }

  // Enforce safe external link attributes on all rendered anchors
  el.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? '';
    if (!/^https?:\/\//i.test(href)) {
      anchor.removeAttribute('href');
    } else {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });
}
