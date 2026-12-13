import {
  memo, useEffect, useMemo, useRef, useState,
} from '../../lib/teact/teact';
import { getActions } from '../../global';

import { ApiMediaFormat } from '../../api/types';
import type { ApiDocument, ApiMessage, MediaContent } from '../../api/types';
import type { ObserveFn } from '../../hooks/useIntersectionObserver';
import type { MenuItemContextAction } from '../ui/ListItem';

import {
  getDocumentMediaHash,
  getMediaFormat,
  getMediaTransferState,
  isDocumentVideo,
} from '../../global/helpers';
import { isIpRevealingMedia } from '../../util/media/ipRevealingMedia';
import { getDocumentExtension, getDocumentHasPreview } from './helpers/documentInfo';
import { preloadDocumentMedia } from './helpers/preloadDocumentMedia';
import { parsePluginPackage, type PluginPackage } from '../../util/plugins';

import useFlag from '../../hooks/useFlag';
import { useIsIntersecting } from '../../hooks/useIntersectionObserver';
import useLang from '../../hooks/useLang';
import useLastCallback from '../../hooks/useLastCallback';
import useMediaWithLoadProgress from '../../hooks/useMediaWithLoadProgress';

import Checkbox from '../ui/Checkbox';
import ConfirmDialog from '../ui/ConfirmDialog';
import File from './File';
import PluginInstallDialog from './plugins/PluginInstallDialog';

type OwnProps = {
  document: ApiDocument;
  observeIntersection?: ObserveFn;
  fileSize?: 'small' | 'medium' | 'large';
  isSelected?: boolean;
  isSelectable?: boolean;
  canAutoLoad?: boolean;
  uploadProgress?: number;
  datetime?: number;
  className?: string;
  sender?: string;
  autoLoadFileMaxSizeMb?: number;
  isDownloading?: boolean;
  noDownload?: boolean;
  shouldWarnAboutFiles?: boolean;
  id?: string;
  mediaIndex?: number;
  onCancelUpload?: NoneToVoidFunction;
  contextActions?: MenuItemContextAction[];
} & ({
  message: ApiMessage;
  onDateClick: (arg: ApiMessage) => void;
  onMediaClick?: (messageId: number, chatId: string, mediaIndex?: number) => void;
} | {
  message?: ApiMessage;
  onDateClick?: never;
  onMediaClick?: NoneToVoidFunction;
});

const BYTES_PER_MB = 1024 * 1024;

const Document = ({
  document,
  observeIntersection,
  fileSize,
  canAutoLoad,
  autoLoadFileMaxSizeMb,
  uploadProgress,
  datetime,
  className,
  sender,
  isSelected,
  isSelectable,
  shouldWarnAboutFiles,
  isDownloading,
  noDownload,
  message,
  id,
  mediaIndex,
  onCancelUpload,
  onMediaClick,
  onDateClick,
  contextActions,
}: OwnProps) => {
  const { cancelMediaDownload, downloadMedia, setSharedSettingOption } = getActions();

  const ref = useRef<HTMLDivElement>();

  const lang = useLang();
  const [isFileIpDialogOpen, openFileIpDialog, closeFileIpDialog] = useFlag();
  const [shouldNotWarnAboutFiles, setShouldNotWarnAboutFiles] = useState(false);
  const [isPluginInstallRequested, setIsPluginInstallRequested] = useState(false);
  const [pluginPackage, setPluginPackage] = useState<PluginPackage>();
  const [pluginInstallError, setPluginInstallError] = useState<string>();

  const { fileName, size, mimeType } = document;
  const extension = getDocumentExtension(document) || '';
  const isPluginPackage = /\.tgplugin(?:\.json)?$/i.test(fileName);

  const isIntersecting = useIsIntersecting(ref, observeIntersection);
  const [wasIntersected, markIntersected] = useFlag();
  useEffect(() => {
    if (isIntersecting) {
      markIntersected();
    }
  }, [isIntersecting, markIntersected]);

  // Auto-loading does not use global download manager because requires additional click to save files locally
  const [isLoadAllowed, setIsLoadAllowed] = useState(
    canAutoLoad && (!autoLoadFileMaxSizeMb || size <= autoLoadFileMaxSizeMb * BYTES_PER_MB),
  );

  const shouldDownload = !isPluginPackage && Boolean(isDownloading || (isLoadAllowed && wasIntersected));

  const documentHash = getDocumentMediaHash(document, 'download');
  const { loadProgress: downloadProgress, mediaData } = useMediaWithLoadProgress(
    documentHash, !shouldDownload, getMediaFormat(document, 'download'), undefined, true,
  );
  const isLoaded = Boolean(mediaData);
  const { mediaData: pluginMediaData } = useMediaWithLoadProgress(
    isPluginPackage && document.id ? documentHash : undefined,
    !isPluginInstallRequested,
    ApiMediaFormat.BlobUrl,
    undefined,
    false,
  );

  useEffect(() => {
    if (!isPluginInstallRequested || !pluginMediaData) return undefined;
    let isCancelled = false;

    async function readPluginPackage() {
      try {
        const response = await fetch(pluginMediaData!);
        if (!response.ok) throw new Error('Failed to read plugin file');
        const parsed = parsePluginPackage(await response.text());
        if (!isCancelled) setPluginPackage(parsed);
      } catch {
        if (!isCancelled) setPluginInstallError(lang('PluginFileInvalid'));
      }
    }

    void readPluginPackage();
    return () => {
      isCancelled = true;
    };
  }, [isPluginInstallRequested, pluginMediaData, lang]);

  const {
    isUploading, isTransferring, transferProgress,
  } = getMediaTransferState(
    uploadProgress || downloadProgress,
    shouldDownload && !isLoaded,
    uploadProgress !== undefined,
  );

  const hasPreview = getDocumentHasPreview(document);
  const previewMedia = useMemo<MediaContent | undefined>(
    () => (hasPreview ? { document } : undefined),
    [document, hasPreview],
  );

  const shouldForceDownload = document.innerMediaType === 'photo' && document.mediaSize
    && !document.mediaSize.fromDocumentAttribute && !document.mediaSize.fromPreload;

  const withMediaViewer = onMediaClick && document.innerMediaType && !shouldForceDownload;

  useEffect(() => {
    const fileEl = ref.current;
    if (!withMediaViewer || !fileEl || !message) return;

    const onHover = () => {
      preloadDocumentMedia(message);
    };

    fileEl.addEventListener('mouseenter', onHover);

    return () => {
      fileEl.removeEventListener('mouseenter', onHover);
    };
  }, [withMediaViewer, message]);

  const handleDownload = useLastCallback(() => {
    if (noDownload) return;
    downloadMedia({ media: document, originMessage: message });
  });

  const handleClick = useLastCallback(() => {
    if (isUploading) {
      if (onCancelUpload) {
        onCancelUpload();
      }
      return;
    }

    if (isPluginPackage) {
      setIsPluginInstallRequested(true);
      return;
    }

    if (isDownloading) {
      cancelMediaDownload({ media: document });
      return;
    }

    if (isTransferring) {
      setIsLoadAllowed(false);
      return;
    }

    if (withMediaViewer) {
      if (message) {
        onMediaClick?.(message.id, message.chatId, mediaIndex);
      } else if (onMediaClick) {
        (onMediaClick as NoneToVoidFunction)();
      }
      return;
    }

    if (isIpRevealingMedia({ mimeType, extension }) && shouldWarnAboutFiles) {
      openFileIpDialog();
      return;
    }

    handleDownload();
  });

  const handleFileIpConfirm = useLastCallback(() => {
    setSharedSettingOption({ shouldWarnAboutFiles: !shouldNotWarnAboutFiles });
    closeFileIpDialog();
    handleDownload();
  });

  const handleDateClick = useLastCallback(() => {
    onDateClick?.(message);
  });

  return (
    <File
      ref={ref}
      id={id}
      name={fileName}
      extension={extension}
      size={size}
      timestamp={datetime}
      previewMedia={previewMedia}
      observeIntersection={observeIntersection}
      previewSize={fileSize}
      isTransferring={isTransferring}
      isUploading={isUploading}
      transferProgress={transferProgress}
      className={className}
      sender={sender}
      isSelectable={isSelectable}
      isSelected={isSelected}
      actionIcon={withMediaViewer ? (isDocumentVideo(document) ? 'play' : 'eye') : 'download'}
      contextActions={contextActions}
      onClick={!noDownload || withMediaViewer || isPluginPackage || (isUploading && onCancelUpload) ? handleClick : undefined}
      onDateClick={onDateClick ? handleDateClick : undefined}
    >
      <ConfirmDialog
        isOpen={isFileIpDialogOpen}
        onClose={closeFileIpDialog}
        confirmHandler={handleFileIpConfirm}
      >
        {lang('LaunchSvgWarning')}
        <Checkbox
          className="dialog-checkbox"
          checked={shouldNotWarnAboutFiles}
          label={lang('LaunchExeDontAsk')}
          onCheck={setShouldNotWarnAboutFiles}
        />
      </ConfirmDialog>
      <PluginInstallDialog
        plugin={pluginPackage}
        onClose={() => {
          setPluginPackage(undefined);
          setIsPluginInstallRequested(false);
        }}
      />
      <ConfirmDialog
        isOpen={Boolean(pluginInstallError)}
        title={lang('PluginInstallTitle')}
        text={pluginInstallError}
        isOnlyConfirm
        confirmHandler={() => {
          setPluginInstallError(undefined);
          setIsPluginInstallRequested(false);
        }}
        onClose={() => {
          setPluginInstallError(undefined);
          setIsPluginInstallRequested(false);
        }}
      />
    </File>
  );
};

export default memo(Document);
