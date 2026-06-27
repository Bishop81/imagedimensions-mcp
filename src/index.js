#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { scanUrl } from './api.js';
import { analyzeImages } from './analyze.js';

function renderReport(scan, analysis) {
  const lines = [];
  lines.push(`Image audit for ${scan.url}`);
  lines.push('');
  lines.push(`- Total images: ${analysis.totalImages} (${analysis.visibleImages} visible)`);
  lines.push(`- CSS background images: ${analysis.cssBackgrounds}`);
  lines.push(`- Modern format share (WebP/AVIF): ${analysis.modernFormatShare}%`);
  const fmt = Object.entries(analysis.formats)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}:${v}`)
    .join(', ');
  lines.push(`- Formats: ${fmt || 'none detected'}`);
  lines.push(
    `- Oversized images (>=4x area overshoot): ${analysis.oversizedCount} of ${analysis.measurableImages} measurable`
  );

  if (analysis.oversized.length) {
    lines.push('');
    lines.push('Top oversized images (natural -> rendered, overshoot):');
    for (const o of analysis.oversized.slice(0, 15)) {
      lines.push(`  ${o.overshoot}x  ${o.natural} -> ${o.rendered}  [${o.format}]  ${o.src}`);
    }
    if (analysis.oversized.length > 15) {
      lines.push(`  ...and ${analysis.oversized.length - 15} more.`);
    }
  }

  lines.push('');
  lines.push(`Full visual report: ${scan.reportUrl}`);
  return lines.join('\n');
}

const server = new McpServer({
  name: 'imagedimensions',
  version: '0.1.0',
});

server.registerTool(
  'scan_image_dimensions',
  {
    title: 'Scan image dimensions',
    description:
      'Audit the images on any public web page. Returns each image\'s natural vs rendered dimensions, flags oversized images (downloaded much larger than displayed — a common Largest Contentful Paint problem), and breaks down formats (WebP/AVIF adoption). Useful for web performance and image-optimization work.',
    inputSchema: {
      url: z.string().url().describe('The public URL of the page to audit.'),
      oversizedThreshold: z
        .number()
        .min(1)
        .optional()
        .describe(
          'Area-overshoot ratio above which an image is flagged oversized. Default 4 (≈2x in each dimension).'
        ),
    },
  },
  async ({ url, oversizedThreshold }) => {
    try {
      const scan = await scanUrl(url);
      const analysis = analyzeImages(scan.images, {
        oversizedThreshold: oversizedThreshold ?? 4,
      });
      return {
        content: [{ type: 'text', text: renderReport(scan, analysis) }],
        structuredContent: { url: scan.url, reportUrl: scan.reportUrl, ...analysis },
      };
    } catch (err) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Image scan failed: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
