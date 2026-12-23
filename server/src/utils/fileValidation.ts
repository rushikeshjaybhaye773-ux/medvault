import path from 'path';
import { MediaType } from '../models/Content.js';

export const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.js', '.mjs', '.cjs',
  '.html', '.htm', '.svg', '.xhtml', '.xml', '.php', '.asp', '.aspx',
  '.jsp', '.py', '.rb', '.pl', '.dll', '.so', '.dylib', '.msi', '.app',
  '.jar', '.war', '.scr', '.pif', '.com', '.hta',
]);

export const ALLOWED_MEDIA_RULES: Record<
  MediaType,
  { extensions: string[]; mimeTypes: string[] }
> = {
  video: {
    extensions: ['.mp4', '.webm', '.mov', '.mkv'],
    mimeTypes: [
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/x-matroska',
      'application/octet-stream', // some browsers send octet-stream for mkv
    ],
  },
  image: {
    extensions: ['.jpg', '.jpeg', '.png', '.webp'],
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  },
  pdf: {
    extensions: ['.pdf'],
    mimeTypes: ['application/pdf'],
  },
  document: {
    extensions: ['.docx', '.txt'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ],
  },
  presentation: {
    extensions: ['.pptx'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
  },
};

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  extension: string;
  isCompatiblePlayback: boolean;
  conversionNote: string | null;
}

export function validateUploadFile(
  fileName: string,
  mimeType: string,
  mediaType: MediaType,
  fileSizeBytes: number,
  maxFileSizeBytes: number
): FileValidationResult {
  const ext = path.extname(fileName).toLowerCase();

  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `File extension "${ext || 'none'}" is blocked for security reasons.`,
      extension: ext,
      isCompatiblePlayback: false,
      conversionNote: null,
    };
  }

  if (fileSizeBytes <= 0) {
    return {
      valid: false,
      error: 'File size must be greater than 0 bytes.',
      extension: ext,
      isCompatiblePlayback: false,
      conversionNote: null,
    };
  }

  if (fileSizeBytes > maxFileSizeBytes) {
    return {
      valid: false,
      error: `File exceeds maximum allowed individual file size (${Math.round(
        maxFileSizeBytes / (1024 * 1024)
      )} MB).`,
      extension: ext,
      isCompatiblePlayback: false,
      conversionNote: null,
    };
  }

  const rule = ALLOWED_MEDIA_RULES[mediaType];
  if (!rule) {
    return {
      valid: false,
      error: `Unsupported media type: ${mediaType}`,
      extension: ext,
      isCompatiblePlayback: false,
      conversionNote: null,
    };
  }

  if (!rule.extensions.includes(ext)) {
    return {
      valid: false,
      error: `Extension "${ext}" is not allowed for ${mediaType}. Allowed: ${rule.extensions.join(', ')}`,
      extension: ext,
      isCompatiblePlayback: false,
      conversionNote: null,
    };
  }

  if (!rule.mimeTypes.includes(mimeType.toLowerCase())) {
    return {
      valid: false,
      error: `MIME type "${mimeType}" is not valid for ${mediaType}.`,
      extension: ext,
      isCompatiblePlayback: false,
      conversionNote: null,
    };
  }

  let isCompatiblePlayback = true;
  let conversionNote: string | null = null;

  if (mediaType === 'video' && (ext === '.mov' || ext === '.mkv')) {
    isCompatiblePlayback = false;
    conversionNote =
      ext === '.mkv'
        ? 'MKV containers have limited browser playback support. Download or convert to MP4 (H.264/AAC) for universal playback.'
        : 'MOV files may not play in all browsers. MP4 (H.264/AAC) or WebM is recommended for universal browser playback.';
  }

  return {
    valid: true,
    extension: ext,
    isCompatiblePlayback,
    conversionNote,
  };
}
