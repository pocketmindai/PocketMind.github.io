import type {AttachedDocument} from '../types/chat';
import {chunkText} from './rag';

/**
 * Extracts plain text from an uploaded .txt, .md, or .pdf file entirely on-device.
 * Lazily loads the legacy pdfjs-dist build so initial app startup stays fast and compatible
 * across older browsers without ES2025 Iterator globals.
 */
export async function extractDocumentFromFile(file: File): Promise<AttachedDocument> {
  const lowerName = file.name.toLowerCase();
  let text = '';

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const [pdfjsLib, workerModule] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]);

    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(arrayBuffer)});
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? (item as {str: string}).str : ''))
        .filter(Boolean);
      pages.push(strings.join(' '));
    }
    text = pages.join('\n\n').trim();
  } else {
    text = (await file.text()).trim();
  }

  if (!text) {
    throw new Error(
      `No readable text was found inside "${file.name}". If this is a scanned PDF, try exporting it as selectable text or a .txt file.`,
    );
  }

  const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const chunks = chunkText(docId, file.name, text);

  return {
    id: docId,
    name: file.name,
    sizeBytes: file.size,
    charCount: text.length,
    chunks,
    addedAt: Date.now(),
  };
}
