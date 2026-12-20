import React from 'react';
import {
  Folder,
  FileText,
  Film,
  Music,
  Archive,
  FileCode,
  FileSpreadsheet,
  Presentation,
  Image as ImageIcon,
} from 'lucide-react';
import { CloudNode } from '@/types';

export const HR_CLOUD_DRAG_MIME = 'application/x-hr-cloud-nodes';

export const WORDCRAFT_EXT_REGEX = /\.(docx|doc|odt|rtf|md|txt|html|htm|tex)$/i;
export const GRIDCRAFT_EXT_REGEX = /\.(xlsx|xlsm|xls|xlsb|ods|csv|tsv|slk|scjson)$/i;
export const DECKCRAFT_EXT_REGEX = /\.(pptx|deckcraft)$/i;
export const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i;
export const VIDEO_EXT_REGEX = /\.(mp4|webm|mov|mkv|avi|m4v)$/i;
export const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|m4a|flac|aac)$/i;
export const DOC_EXT_REGEX = /\.(pdf|docx|doc|odt|rtf|xlsx|xls|ods|csv|pptx|ppt|odp|txt|md)$/i;

export type FileViewMode = 'list' | 'grid' | 'gallery';
export type FileSortField = 'name' | 'updatedAt' | 'size' | 'type';
export type FileSortDir = 'asc' | 'desc';
export type FileQuickFilter = 'all' | 'folders' | 'images' | 'documents' | 'media';

export function isPreviewableImage(node: CloudNode): boolean {
  return (
    node.type === 'file' &&
    (node.mimeType.startsWith('image/') || IMAGE_EXT_REGEX.test(node.name))
  );
}

export function isDocumentNode(node: CloudNode): boolean {
  return (
    node.type === 'file' &&
    (node.mimeType === 'application/pdf' ||
      node.mimeType.startsWith('text/') ||
      DOC_EXT_REGEX.test(node.name))
  );
}

export function isMediaNode(node: CloudNode): boolean {
  return (
    node.type === 'file' &&
    (node.mimeType.startsWith('video/') ||
      node.mimeType.startsWith('audio/') ||
      VIDEO_EXT_REGEX.test(node.name) ||
      AUDIO_EXT_REGEX.test(node.name))
  );
}

export function getFileInlineUrl(node: CloudNode): string {
  return `/api/files/${encodeURIComponent(node._id)}/download?inline=1&v=${node.version || 1}`;
}

export function getFileDownloadUrl(node: CloudNode): string {
  return `/api/files/${encodeURIComponent(node._id)}/download`;
}

export function NodeIcon({ node, large }: { node: CloudNode; large?: boolean }) {
  const cls = large ? 'h-9 w-9' : 'h-5 w-5 shrink-0';
  if (node.type === 'folder')
    return <Folder className={`${cls} text-[#1473e6] fill-[#1473e6]/20`} />;
  if (isPreviewableImage(node))
    return <ImageIcon className={`${cls} text-sky-600 dark:text-sky-400`} />;
  if (node.mimeType.startsWith('video/') || VIDEO_EXT_REGEX.test(node.name))
    return <Film className={`${cls} text-purple-700 dark:text-purple-400`} />;
  if (node.mimeType.startsWith('audio/') || AUDIO_EXT_REGEX.test(node.name))
    return <Music className={`${cls} text-pink-700 dark:text-pink-400`} />;
  if (
    /zip|tar|gz|rar|7z/i.test(node.mimeType) ||
    /\.(zip|rar|7z|tar|gz)$/i.test(node.name)
  )
    return <Archive className={`${cls} text-amber-700 dark:text-amber-400`} />;
  if (
    /presentation|powerpoint|odp/i.test(node.mimeType) ||
    /\.(odp|pptx|ppt)$/i.test(node.name)
  )
    return <Presentation className={`${cls} text-amber-700 dark:text-amber-400`} />;
  if (
    /sheet|excel|csv|ods/i.test(node.mimeType) ||
    /\.(xlsx|xls|ods|csv)$/i.test(node.name)
  )
    return <FileSpreadsheet className={`${cls} text-emerald-700 dark:text-emerald-400`} />;
  if (
    /json|javascript|xml|markdown/i.test(node.mimeType) ||
    /\.(md|ts|tsx|js|py|java|json|sh|bat)$/i.test(node.name)
  )
    return <FileCode className={`${cls} text-indigo-700 dark:text-indigo-400`} />;
  return <FileText className={`${cls} text-[#444444] dark:text-[#CCCCCC]`} />;
}
