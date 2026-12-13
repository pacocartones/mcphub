import fs from 'fs';
import path from 'path';

// Fork-only proof helpers: read the examples a reader copies straight from the docs.
export const docSection = (file: string, heading: string): string => {
  const text = fs.readFileSync(path.join(__dirname, '../../docs', file), 'utf8');
  const start = text.indexOf(`\n${heading}\n`);
  if (start < 0) throw new Error(`${file}: heading not found: ${heading}`);
  const rest = text.slice(start + heading.length + 2);
  const end = rest.search(/\n#{2,3} /);
  return end < 0 ? rest : rest.slice(0, end);
};

export const firstJsonBlock = (section: string): any => {
  const match = section.match(/```json\n([\s\S]*?)```/);
  if (!match) throw new Error('no json block');
  return JSON.parse(match[1]);
};

export const curlBody = (section: string): any => {
  const match = section.match(/-d '([^']*)'/);
  if (!match) throw new Error('no curl -d body');
  return JSON.parse(match[1]);
};
