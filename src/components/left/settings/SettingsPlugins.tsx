import { memo, useEffect, useRef, useState } from '../../../lib/teact/teact';

import type { PluginPackage, PluginPermission } from '../../../util/plugins';
import type { InstalledPlugin } from '../../../util/plugins';
import { SettingsScreens } from '../../../types';
import type { ThemeKey } from '../../../types';

import {
  getInstalledPlugins, hasPluginPermission, parsePluginPackage, removePlugin, setPluginEnabled, setPluginPermissions,
} from '../../../util/plugins';

import { getActions, getGlobal, withGlobal } from '../../../global';
import { selectChatMessage, selectCurrentMessageList, selectViewportIds } from '../../../global/selectors';
import { forceMutation } from '../../../lib/fasterdom/fasterdom';
import type { PluginSettingsScreen, WidgetHost } from '../../../lib/widget-sandbox';
import { selectSharedSettings } from '../../../global/selectors/sharedState';
import loadWidgetSandbox from '../../../util/loadWidgetSandbox';

import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';

import Island, { IslandDescription, IslandTitle } from '../../gili/layout/Island';
import Button from '../../ui/Button';
import Checkbox from '../../ui/Checkbox';
import PluginInstallDialog from '../../common/plugins/PluginInstallDialog';
import PluginPermissionList from '../../common/plugins/PluginPermissionList';

import styles from './SettingsPlugins.module.scss';

type OwnProps = {
  isActive?: boolean;
  onReset: () => void;
  isEmbedded?: boolean;
};

type CatalogEntry = {
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  icon?: string;
  packageUrl: string;
};

const PLUGIN_SETTINGS_SCREEN_MAP: Record<PluginSettingsScreen, SettingsScreens> = {
  general: SettingsScreens.General,
  privacy: SettingsScreens.Privacy,
  notifications: SettingsScreens.Notifications,
  storage: SettingsScreens.DataStorage,
  language: SettingsScreens.Language,
  plugins: SettingsScreens.Plugins,
  performance: SettingsScreens.Performance,
};

function getCatalogUrl() {
  return new URL('plugin-catalog.json', window.location.href.split('#')[0]);
}

function renderPluginIcon(icon?: string) {
  return icon?.startsWith('data:image/') ? (
    <img src={icon} alt="" className={styles.icon} />
  ) : (
    <span className={styles.iconFallback}>{icon || '🧩'}</span>
  );
}

function PluginRuntime({
  plugin, grantedPermissions, theme,
}: { plugin: PluginPackage; grantedPermissions: PluginPermission[]; theme: ThemeKey }) {
  const { setSharedSettingOption, openSettingsScreen } = getActions();
  const lang = useLang();
  const mountRef = useRef<HTMLDivElement>();
  const hostRef = useRef<WidgetHost>();
  const [height, setHeight] = useState(160);
  const [runtimeError, setRuntimeError] = useState<string>();
  const [pluginNotice, setPluginNotice] = useState<string>();

  const canReadUi = grantedPermissions.includes('ui.read');
  const canModifyUi = grantedPermissions.includes('ui.modify');
  const canNavigateUi = grantedPermissions.includes('ui.navigate');
  const canReadMessages = grantedPermissions.includes('messages.read');

  useEffect(() => {
    let isCancelled = false;
    setHeight(160);
    setRuntimeError(undefined);
    setPluginNotice(undefined);

    async function startPlugin() {
      try {
        const { WidgetHost: Runtime } = await loadWidgetSandbox();
        const mount = mountRef.current;
        if (isCancelled || !mount) return;

        // Script tags are parsed by the existing QuickJS widget sandbox, never by
        // the page's JavaScript engine. Escape closing tags before HTML parsing.
        const safeSource = plugin.source.replace(/<\/script/gi, '<\\/script');
        const html = `<div id="plugin-root"></div><script>${safeSource}</script>`;
        let host: WidgetHost;
        forceMutation(() => {
          host = new Runtime(mount, html, {
            theme: selectSharedSettings(getGlobal()).theme,
            pluginPermissions: { uiRead: canReadUi, uiModify: canModifyUi, uiNavigate: canNavigateUi, messagesRead: canReadMessages },
            locale: lang.code,
            features: ['webAnimations', 'telegramWebZ'],
            context: { preview: false, canQuery: false },
            visible: true,
            stoppedLabel: lang('WidgetStopped'),
            onResize: (nextHeight) => setHeight(Math.min(600, Math.max(50, nextHeight))),
            onError: (message) => setRuntimeError(message),
            onDead: (reason) => setRuntimeError(reason),
            onLoaded: () => setRuntimeError(undefined),
            onDiag: (kind) => {
              if (kind === 'activation-blocked') {
                setPluginNotice(lang('PluginActionNeedsTap'));
              } else if (kind === 'plugin-api-rejected') {
                setPluginNotice(lang('PluginActionRejected'));
              }
            },
            onPluginCall: (action) => {
              if (action.operation === 'messages.getRecent') {
                if (!hasPluginPermission(plugin.manifest.id, 'messages.read')) {
                  throw new Error(lang('PluginMessagesReadDenied'));
                }

                const currentGlobal = getGlobal();
                const currentMessageList = selectCurrentMessageList(currentGlobal);
                if (!currentMessageList || currentMessageList.type !== 'thread') {
                  return { messages: [] };
                }

                const viewportIds = selectViewportIds(
                  currentGlobal,
                  currentMessageList.chatId,
                  currentMessageList.threadId,
                ) || [];

                const messages = viewportIds.slice(-action.limit).flatMap((messageId) => {
                  const message = selectChatMessage(currentGlobal, currentMessageList.chatId, messageId);
                  if (!message || message.isDeleted || message.isEphemeral) return [];

                  const content = message.content;
                  const text = content.text?.text || '';
                  return [{
                    id: message.id,
                    date: message.date,
                    outgoing: message.isOutgoing,
                    text: text.slice(0, 1000),
                    hasMedia: Boolean(
                      content.photo || content.video || content.document || content.sticker
                      || content.audio || content.voice || content.contact || content.pollId
                      || content.todo || content.webPage || content.invoice || content.location
                      || content.game || content.storyData || content.giveaway || content.giveawayResults
                      || content.paidMedia || content.dice,
                    ),
                  }];
                });

                return { messages };
              }

              if (action.operation === 'ui.openSettings') {
                if (!hasPluginPermission(plugin.manifest.id, 'ui.navigate')) {
                  setPluginNotice(lang('PluginNavigationDenied'));
                  return;
                }

                openSettingsScreen({ screen: PLUGIN_SETTINGS_SCREEN_MAP[action.screen] });
                setPluginNotice(lang('PluginNavigationRequested'));
                return;
              }

              if (action.operation !== 'ui.setTheme') return;
              if (!hasPluginPermission(plugin.manifest.id, 'ui.modify')) {
                setPluginNotice(lang('PluginPermissionDenied'));
                return;
              }

              setPluginNotice(undefined);
              setSharedSettingOption({
                theme: action.theme,
                shouldUseSystemTheme: false,
              });
              setPluginNotice(lang('PluginThemeCommandSent'));
            },
          });
          host.element.setAttribute('role', 'region');
          host.element.setAttribute('aria-label', plugin.manifest.name);
        }, mount);
        hostRef.current = host!;
      } catch {
        if (!isCancelled) setRuntimeError(lang('PluginRuntimeFailed'));
      }
    }

    void startPlugin();

    return () => {
      isCancelled = true;
      hostRef.current?.destroy();
      hostRef.current = undefined;
    };
  }, [plugin.manifest.id, plugin.source, lang.code, canReadUi, canModifyUi, canNavigateUi, canReadMessages]);

  useEffect(() => {
    hostRef.current?.setTheme(theme);
  }, [theme]);

  return (
    <>
      <div className={styles.pluginRuntime} style={`--plugin-height: ${height}px`}>
        <div ref={mountRef} className={styles.pluginRuntimeMount} />
      </div>
      {plugin.manifest.permissions?.includes('ui.modify') && !canModifyUi && (
        <p className={styles.error}>{lang('PluginPermissionDenied')}</p>
      )}
      {plugin.manifest.permissions?.includes('ui.navigate') && !canNavigateUi && (
        <p className={styles.error}>{lang('PluginNavigationDenied')}</p>
      )}
      {plugin.manifest.permissions?.includes('messages.read') && !canReadMessages && (
        <p className={styles.error}>{lang('PluginMessagesReadDenied')}</p>
      )}
      {pluginNotice && <p className={styles.error}>{pluginNotice}</p>}
      {runtimeError && <p className={styles.error}>{lang('PluginRuntimeFailed')}</p>}
    </>
  );
}

type StateProps = { theme: ThemeKey; arePluginsEnabled: boolean };

const SettingsPlugins = ({ isActive, onReset, theme, arePluginsEnabled, isEmbedded }: OwnProps & StateProps) => {
  const lang = useLang();
  const { setSharedSettingOption } = getActions();
  const [activeSection, setActiveSection] = useState<'active' | 'catalog'>('active');
  const [installed, setInstalled] = useState<InstalledPlugin[]>([]);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string>();
  const [loadingPluginId, setLoadingPluginId] = useState<string>();
  const [pendingPlugin, setPendingPlugin] = useState<PluginPackage>();
  const [activePluginId, setActivePluginId] = useState<string>();
  const [managingPermissionsPluginId, setManagingPermissionsPluginId] = useState<string>();

  const refreshInstalled = () => setInstalled(getInstalledPlugins());

  useEffect(() => {
    refreshInstalled();
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function loadCatalog() {
      setIsCatalogLoading(true);
      setCatalogError(undefined);
      try {
        const response = await fetch(getCatalogUrl().toString(), { cache: 'no-store' });
        if (!response.ok) throw new Error('Catalog request failed');
        const result = await response.json();
        if (!Array.isArray(result.plugins)) throw new Error('Invalid catalog');

        const entries = result.plugins.filter((item: any) => (
          typeof item?.id === 'string'
          && typeof item?.name === 'string'
          && typeof item?.version === 'string'
          && typeof item?.description === 'string'
          && typeof item?.packageUrl === 'string'
        )) as CatalogEntry[];

        if (!isCancelled) setCatalog(entries);
      } catch {
        if (!isCancelled) setCatalogError(lang('PluginCatalogLoadFailed'));
      } finally {
        if (!isCancelled) setIsCatalogLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      isCancelled = true;
    };
  }, [lang]);

  useHistoryBack({ isActive: isEmbedded ? false : isActive, onBack: onReset });

  const handleCatalogInstall = async (entry: CatalogEntry) => {
    if (loadingPluginId) return;

    setLoadingPluginId(entry.id);
    setCatalogError(undefined);
    try {
      const url = new URL(entry.packageUrl, getCatalogUrl());
      if (url.origin !== window.location.origin) {
        throw new Error('Catalog packages must be hosted on the app origin.');
      }

      const response = await fetch(url.toString());
      if (!response.ok) throw new Error('Plugin package request failed');
      const plugin = parsePluginPackage(await response.text());
      if (plugin.manifest.id !== entry.id) {
        throw new Error('Catalog entry does not match the plugin manifest.');
      }
      setPendingPlugin(plugin);
    } catch {
      setCatalogError(lang('PluginCatalogLoadFailed'));
    } finally {
      setLoadingPluginId(undefined);
    }
  };

  const handleTogglePlugin = (pluginId: string, enabled: boolean) => {
    setPluginEnabled(pluginId, enabled);
    refreshInstalled();
    if (!enabled && activePluginId === pluginId) setActivePluginId(undefined);
  };

  const handlePermissionChange = (pluginId: string, permission: PluginPermission, isGranted: boolean) => {
    const currentPlugin = installed.find((item) => item.package.manifest.id === pluginId);
    if (!currentPlugin) return;

    const grantedPermissions = isGranted
      ? [...currentPlugin.grantedPermissions.filter((item) => item !== permission), permission]
      : currentPlugin.grantedPermissions.filter((item) => item !== permission);

    setPluginPermissions(pluginId, grantedPermissions);
    refreshInstalled();
  };

  const handleRemovePlugin = (pluginId: string) => {
    removePlugin(pluginId);
    refreshInstalled();
    if (activePluginId === pluginId) setActivePluginId(undefined);
    if (managingPermissionsPluginId === pluginId) setManagingPermissionsPluginId(undefined);
  };

  const activePlugin = installed.find((item) => item.package.manifest.id === activePluginId);
  const installedIds = new Set(installed.map((item) => item.package.manifest.id));
  const availableCatalog = catalog.filter((entry) => !installedIds.has(entry.id));

  return (
    <div className="settings-content custom-scroll">
      <IslandTitle>{lang('SettingsPlugins')}</IslandTitle>
      <Island>
        <Checkbox label={lang('NPluginsToggle')} subLabel={lang('NPluginsToggleAbout')}
          checked={arePluginsEnabled} onCheck={(value) => setSharedSettingOption({ arePluginsEnabled: value })} />
        {!arePluginsEnabled && <IslandDescription>{lang('NPluginsGlobalDisabled')}</IslandDescription>}
      </Island>
      <div className={styles.subTabs} role="tablist" aria-label={lang('SettingsPlugins')}>
        <button type="button" role="tab" aria-selected={activeSection === 'active'}
          className={activeSection === 'active' ? styles.subTabActive : styles.subTab}
          onClick={() => setActiveSection('active')}>{lang('NPluginsActive')}</button>
        <button type="button" role="tab" aria-selected={activeSection === 'catalog'}
          className={activeSection === 'catalog' ? styles.subTabActive : styles.subTab}
          onClick={() => setActiveSection('catalog')}>{lang('NPluginsCatalog')}</button>
      </div>
      {activeSection === 'active' && (
        <>
          <IslandTitle>{lang('PluginsInstalled')}</IslandTitle><Island>
            <div className={styles.pluginList}>
              {installed.length ? installed.map(({ package: plugin, enabled, grantedPermissions }) => (
                <div key={plugin.manifest.id}>
                  <div className={styles.pluginRow}>
                    <div className={styles.pluginIdentity}>{renderPluginIcon(plugin.manifest.icon)}
                      <div className={styles.pluginDetails}><strong>{plugin.manifest.name}</strong>
                        <span>{plugin.manifest.version}{plugin.manifest.author ? ' · ' + plugin.manifest.author : ''}</span>
                        <p>{plugin.manifest.description}</p>
                      </div>
                    </div>
                    <div className={styles.pluginControls}>
                      <Checkbox label={lang('PluginEnabled')} checked={enabled}
                        onCheck={(value) => handleTogglePlugin(plugin.manifest.id, value)} />
                      {enabled && arePluginsEnabled && <Button size="smaller" color="primary" isText
                        onClick={() => setActivePluginId(plugin.manifest.id)}>{lang('PluginOpen')}</Button>}
                      {plugin.manifest.permissions?.length && <Button size="smaller" color="secondary" isText
                        onClick={() => setManagingPermissionsPluginId(managingPermissionsPluginId === plugin.manifest.id ? undefined : plugin.manifest.id)}>
                        {lang('PluginManagePermissions')}</Button>}
                      <Button size="smaller" color="danger" isText
                        onClick={() => handleRemovePlugin(plugin.manifest.id)}>{lang('PluginRemove')}</Button>
                    </div>
                  </div>
                  {managingPermissionsPluginId === plugin.manifest.id && <div className={styles.permissionsPanel}>
                    <PluginPermissionList requestedPermissions={plugin.manifest.permissions || []}
                      grantedPermissions={grantedPermissions}
                      onChange={(permission, isGranted) => handlePermissionChange(plugin.manifest.id, permission, isGranted)} />
                  </div>}
                </div>
              )) : <IslandDescription>{lang('PluginsEmpty')}</IslandDescription>}
            </div>
          </Island>
          {isActive !== false && arePluginsEnabled && activePlugin && activePlugin.enabled && <>
            <IslandTitle>{activePlugin.package.manifest.name}</IslandTitle><Island>
              <PluginRuntime plugin={activePlugin.package} grantedPermissions={activePlugin.grantedPermissions} theme={theme} />
              <Button isText color="secondary" onClick={() => setActivePluginId(undefined)}>{lang('PluginClose')}</Button>
            </Island>
          </>}
        </>
      )}
      {activeSection === 'catalog' && (
        <>
          <IslandTitle>{lang('PluginsCatalog')}</IslandTitle>
          <IslandDescription>{lang('SettingsPluginsDesc')}</IslandDescription><Island>
            {isCatalogLoading && <IslandDescription>{lang('PluginCatalogLoading')}</IslandDescription>}
            {!isCatalogLoading && !availableCatalog.length && <IslandDescription>{lang('PluginCatalogEmpty')}</IslandDescription>}
            <div className={styles.pluginList}>
              {availableCatalog.map((entry) => <div className={styles.catalogRow} key={entry.id}>
                <div className={styles.pluginIdentity}>{renderPluginIcon(entry.icon)}
                  <div className={styles.pluginDetails}><strong>{entry.name}</strong>
                    <span>{entry.version}{entry.author ? ' · ' + entry.author : ''}</span>
                    <p>{entry.description}</p>
                  </div>
                </div>
                <Button size="smaller" color="primary" isText isLoading={loadingPluginId === entry.id}
                  disabled={Boolean(loadingPluginId)} onClick={() => handleCatalogInstall(entry)}>{lang('PluginInstall')}</Button>
              </div>)}
            </div>
            {catalogError && <p className={styles.error}>{catalogError}</p>}
          </Island>
        </>
      )}
      <PluginInstallDialog plugin={pendingPlugin} onClose={() => setPendingPlugin(undefined)} onInstalled={refreshInstalled} />
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => ({
    theme: selectSharedSettings(global).theme,
    arePluginsEnabled: selectSharedSettings(global).arePluginsEnabled !== false,
  }),
)(SettingsPlugins));
