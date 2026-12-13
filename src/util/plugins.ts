const PLUGIN_STORAGE_KEY = 'telegram-web-z:plugins:v1';
const MAX_PACKAGE_BYTES = 256 * 1024;
const MAX_SOURCE_LENGTH = 160 * 1024;
const PLUGIN_FORMAT = 'telegram-web-z-plugin';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  icon?: string;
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
    throw new Error('The plugin package is larger than 256 KB.');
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
  ) {
    throw new Error('The plugin manifest contains invalid or unsupported fields.');
  }

  if (typeof value.source !== 'string' || !value.source.trim() || value.source.length > MAX_SOURCE_LENGTH) {
    throw new Error('The plugin must contain JavaScript source code under 160 KB.');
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

export function installPlugin(plugin: PluginPackage, enabled: boolean) {
  const installed = getInstalledPlugins();
  const existing = installed.find((item) => item.package.manifest.id === plugin.manifest.id);
  const next = installed.filter((item) => item.package.manifest.id !== plugin.manifest.id);

  next.push({
    package: plugin,
    enabled,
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

export function removePlugin(pluginId: string) {
  saveInstalledPlugins(getInstalledPlugins().filter((item) => item.package.manifest.id !== pluginId));
}

