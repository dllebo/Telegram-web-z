const PLUGIN_STORAGE_KEY = 'telegram-web-z:plugins:v1';
const MAX_PACKAGE_BYTES = 64 * 1024;
const MAX_SOURCE_LENGTH = 28 * 1024;
const PLUGIN_FORMAT = 'telegram-web-z-plugin';

export const PLUGIN_PERMISSION_INFO = {
  'ui.read': {
    labelKey: 'PluginPermUiRead',
    descriptionKey: 'PluginPermUiReadDesc',
  },
  'ui.modify': {
    labelKey: 'PluginPermUiModify',
    descriptionKey: 'PluginPermUiModifyDesc',
  },
  'ui.navigate': {
    labelKey: 'PluginPermUiNavigate',
    descriptionKey: 'PluginPermUiNavigateDesc',
  },
  'messages.read': {
    labelKey: 'PluginPermMessagesRead',
    descriptionKey: 'PluginPermMessagesReadDesc',
  },
  'messages.send': {
    labelKey: 'PluginPermMessagesSend',
    descriptionKey: 'PluginPermMessagesSendDesc',
  },
  'messages.delete': {
    labelKey: 'PluginPermMessagesDelete',
    descriptionKey: 'PluginPermMessagesDeleteDesc',
  },
  'chats.read': {
    labelKey: 'PluginPermChatsRead',
    descriptionKey: 'PluginPermChatsReadDesc',
  },
  'chats.manage': {
    labelKey: 'PluginPermChatsManage',
    descriptionKey: 'PluginPermChatsManageDesc',
  },
  'chats.delete': {
    labelKey: 'PluginPermChatsDelete',
    descriptionKey: 'PluginPermChatsDeleteDesc',
  },
  'channels.manage': {
    labelKey: 'PluginPermChannelsManage',
    descriptionKey: 'PluginPermChannelsManageDesc',
  },
  'channels.delete': {
    labelKey: 'PluginPermChannelsDelete',
    descriptionKey: 'PluginPermChannelsDeleteDesc',
  },
  'account.read': {
    labelKey: 'PluginPermAccountRead',
    descriptionKey: 'PluginPermAccountReadDesc',
  },
  'account.settings': {
    labelKey: 'PluginPermAccountSettings',
    descriptionKey: 'PluginPermAccountSettingsDesc',
  },
} as const;

export type PluginPermission = keyof typeof PLUGIN_PERMISSION_INFO;

function isPluginPermission(value: unknown): value is PluginPermission {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PLUGIN_PERMISSION_INFO, value);
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  icon?: string;
  permissions?: PluginPermission[];
}

export interface PluginPackage {
  format: typeof PLUGIN_FORMAT;
  apiVersion: 1;
  manifest: PluginManifest;
  source: string;
}

export interface InstalledPlugin {
  package: PluginPackage;
  enabled: boolean;
  grantedPermissions: PluginPermission[];
  installedAt: number;
}

function isSafeIcon(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 100 * 1024) return false;
  if (value.startsWith('data:image/')) {
    return /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
  }
  return value.length <= 12 && !/[<>]/.test(value);
}

export function parsePluginPackage(raw: string): PluginPackage {
  if (new TextEncoder().encode(raw).byteLength > MAX_PACKAGE_BYTES) {
    throw new Error('The plugin package is larger than 64 KB.');
  }

  let value: any;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('The plugin file is not valid JSON.');
  }

  const manifest = value?.manifest;
  if (value?.format !== PLUGIN_FORMAT || value?.apiVersion !== 1 || !manifest) {
    throw new Error('Unsupported plugin format or API version.');
  }

  if (
    typeof manifest.id !== 'string'
    || !/^[a-z0-9][a-z0-9._-]{1,63}$/.test(manifest.id)
    || typeof manifest.name !== 'string'
    || !manifest.name.trim()
    || manifest.name.length > 64
    || typeof manifest.version !== 'string'
    || !manifest.version.trim()
    || manifest.version.length > 24
    || typeof manifest.description !== 'string'
    || manifest.description.length > 240
    || (manifest.author !== undefined && (typeof manifest.author !== 'string' || manifest.author.length > 64))
    || (manifest.icon !== undefined && !isSafeIcon(manifest.icon))
    || (manifest.permissions !== undefined && (
      !Array.isArray(manifest.permissions) || !manifest.permissions.every(isPluginPermission)
    ))
  ) {
    throw new Error('The plugin manifest contains invalid or unsupported fields.');
  }

  if (typeof value.source !== 'string' || !value.source.trim() || value.source.length > MAX_SOURCE_LENGTH) {
    throw new Error('The plugin must contain JavaScript source code under 28 KB.');
  }

  return {
    format: PLUGIN_FORMAT,
    apiVersion: 1,
    manifest: {
      id: manifest.id,
      name: manifest.name.trim(),
      version: manifest.version.trim(),
      description: manifest.description.trim(),
      author: manifest.author?.trim(),
      icon: manifest.icon,
      permissions: [...new Set(manifest.permissions || [])],
    },
    source: value.source,
  };
}

export function getInstalledPlugins(): InstalledPlugin[] {
  try {
    const raw = localStorage.getItem(PLUGIN_STORAGE_KEY);
    if (!raw) return [];

    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];

    return saved.flatMap((item) => {
      try {
        const plugin = parsePluginPackage(JSON.stringify(item.package));
        return [{
          package: plugin,
          enabled: Boolean(item.enabled),
          grantedPermissions: Array.isArray(item.grantedPermissions)
            ? [...new Set(item.grantedPermissions.filter((permission: unknown): permission is PluginPermission => (
              isPluginPermission(permission) && plugin.manifest.permissions?.includes(permission)
            )))]
            : [],
          installedAt: Number(item.installedAt) || Date.now(),
        }];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

function saveInstalledPlugins(plugins: InstalledPlugin[]) {
  localStorage.setItem(PLUGIN_STORAGE_KEY, JSON.stringify(plugins));
}

export function installPlugin(
  plugin: PluginPackage,
  enabled: boolean,
  grantedPermissions: PluginPermission[] = [],
) {
  const installed = getInstalledPlugins();
  const existing = installed.find((item) => item.package.manifest.id === plugin.manifest.id);
  const next = installed.filter((item) => item.package.manifest.id !== plugin.manifest.id);

  next.push({
    package: plugin,
    enabled,
    grantedPermissions: [...new Set(grantedPermissions.filter((permission) => (
      plugin.manifest.permissions?.includes(permission)
    )))],
    installedAt: existing?.installedAt || Date.now(),
  });
  saveInstalledPlugins(next);
}

export function setPluginEnabled(pluginId: string, enabled: boolean) {
  const installed = getInstalledPlugins();
  saveInstalledPlugins(installed.map((item) => (
    item.package.manifest.id === pluginId ? { ...item, enabled } : item
  )));
}

export function setPluginPermissions(pluginId: string, grantedPermissions: PluginPermission[]) {
  const installed = getInstalledPlugins();
  saveInstalledPlugins(installed.map((item) => {
    if (item.package.manifest.id !== pluginId) return item;

    const requested = new Set(item.package.manifest.permissions || []);
    return {
      ...item,
      grantedPermissions: [...new Set(grantedPermissions.filter((permission) => requested.has(permission)))],
    };
  }));
}

export function hasPluginPermission(pluginId: string, permission: PluginPermission): boolean {
  const plugin = getInstalledPlugins().find((item) => item.package.manifest.id === pluginId);
  return Boolean(plugin?.enabled && plugin.grantedPermissions.includes(permission));
}

export function requirePluginPermission(pluginId: string, permission: PluginPermission) {
  if (!hasPluginPermission(pluginId, permission)) {
    throw new Error(`Plugin "${pluginId}" does not have the "${permission}" permission.`);
  }
}

export function removePlugin(pluginId: string) {
  saveInstalledPlugins(getInstalledPlugins().filter((item) => item.package.manifest.id !== pluginId));
}

