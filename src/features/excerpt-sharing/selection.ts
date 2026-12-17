const paragraphSelector = 'p[data-excerpt-paragraph]';

function boundaryBlock(article: HTMLElement, node: Node, offset: number, end: boolean) {
  // Ranges que selecionam um parágrafo inteiro também podem apontar para o artigo.
  const boundary = node === article ? node.childNodes[offset - Number(end)] : node;
  const element = boundary instanceof Element ? boundary : boundary?.parentElement;
  const paragraph = element?.closest(paragraphSelector);
  return paragraph?.parentElement === article ? paragraph : null;
}

export function readExcerpt(article: HTMLElement, selection: Selection | null) {
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const first = boundaryBlock(article, range.startContainer, range.startOffset, false);
  const last = boundaryBlock(article, range.endContainer, range.endOffset, true);
  if (!first || !last) return null;
  for (let block: Element | null = first; block; block = block.nextElementSibling) {
    if (!block.matches(paragraphSelector)) return null;
    if (block === last) {
      const text = selection.toString();
      return text.trim() ? { text, range } : null;
    }
  }
  return null;
}
