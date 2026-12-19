import { expect, it } from 'vitest';
import { jsonLd, wallPath } from '../src/lib/seo';

it('keeps pagination and meaningful filters in canonical URLs', () => {
  expect(wallPath(1)).toBe('/');
  expect(wallPath(2)).toBe('/?page=2');
  expect(wallPath(2, 'AI & tech')).toBe('/?category=AI+%26+tech&page=2');
  expect(wallPath(1, '', 'coding-agents')).toBe('/?topic=coding-agents');
});

it('keeps post text inside the structured data script', () => {
  const headline = 'A & B </script><script>alert(1)</script>';
  const data = jsonLd({ '@type': 'BlogPosting', headline });
  expect(data).not.toContain('<');
  expect(JSON.parse(data)).toEqual({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline });
});
